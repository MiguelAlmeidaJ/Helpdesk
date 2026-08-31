import { randomUUID } from 'node:crypto';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { inTransaction } from '../../database/transaction.js';
import { AtendimentoRepository } from '../atendimentos/atendimento.repository.js';
import { assertAllowed, type AtendimentoUiAction } from '../atendimentos/atendimento.policy.js';
import { AppError, notFound } from '../../shared/errors/app-error.js';
import { requirePermission } from '../../shared/security/authorization.js';
import { plainText } from '../../shared/security/sanitize.js';
import {
  claimIdempotency,
  completeIdempotency,
  requestHash,
} from '../../shared/security/idempotency.js';
import { AttachmentRepository } from './attachment.repository.js';
import { resolveInside, validateFile } from './file-security.js';

const paramsSchema = z.object({
  id: z.coerce.number().int().positive(),
  attachmentId: z
    .string()
    .regex(/^(document|image):[1-9]\d*$/)
    .optional(),
});

function requireBusinessWrites(app: FastifyInstance): void {
  if (!app.env.BUSINESS_WRITES_ENABLED) {
    throw new AppError(
      'BUSINESS_WRITES_DISABLED',
      503,
      'Alterações temporariamente desabilitadas neste ambiente.',
    );
  }
}

async function accessible(
  app: FastifyInstance,
  request: FastifyRequest,
  id: number,
  action?: AtendimentoUiAction,
) {
  const atendimentoRepository = new AtendimentoRepository(app.db);
  const row = await atendimentoRepository.find(request.auth, id);
  if (!row) throw notFound();
  if (action && (row.statusCode < 0 || row.statusCode > 5)) {
    throw new AppError(
      'INVALID_STATUS_TRANSITION',
      409,
      'Atendimento com status legado desconhecido não pode ser alterado.',
    );
  }
  if (action) assertAllowed(row, request.auth, action);
  return row;
}

export function attachmentRoutes(app: FastifyInstance): void {
  const repository = new AttachmentRepository(app.db);

  app.get('/:id/anexos', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'atendimentos.visualizar');
    const { id } = paramsSchema.parse(request.params);
    await accessible(app, request, id);
    const rows = await repository.list(id);
    return {
      data: rows.map((row) => ({
        id: `${row.source}:${String(row.id)}`,
        source: row.source,
        originalName: row.originalName,
        mimeType: row.mimeType,
        size: row.size,
        createdAt: row.createdAt,
      })),
    };
  });

  app.get(
    '/:id/anexos/:attachmentId/download',
    { preHandler: app.authenticate },
    async (request, reply) => {
      requirePermission(request.auth, 'atendimentos.visualizar');
      const { id, attachmentId } = paramsSchema.parse(request.params);
      if (!attachmentId) throw notFound();
      await accessible(app, request, id);
      const targetAttachment = parseAttachmentId(attachmentId);
      const attachment = await repository.find(targetAttachment.source, id, targetAttachment.id);
      if (!attachment) throw notFound();
      const content =
        attachment.source === 'image'
          ? attachment.blobContent
          : await readDiskAttachment(app.env.ALLTERUS_UPLOADS_PATH, attachment.storedName ?? '');
      if (!content) throw notFound();
      const safeName = basename(attachment.originalName).replaceAll(/["\r\n]/g, '_');
      return reply
        .header('Content-Type', attachment.mimeType ?? 'application/octet-stream')
        .header('Content-Disposition', `attachment; filename="${safeName}"`)
        .header('X-Content-Type-Options', 'nosniff')
        .send(content);
    },
  );

  app.post(
    '/:id/anexos',
    {
      preHandler: app.authenticate,
      config: { rateLimit: { max: 10, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      requireBusinessWrites(app);
      const { id } = paramsSchema.parse(request.params);
      await accessible(app, request, id, 'attach');
      const part = await request.file({ limits: { fileSize: app.env.MAX_UPLOAD_SIZE } });
      if (!part) throw new AppError('VALIDATION_ERROR', 400, 'Arquivo obrigatório.');
      const buffer = await part.toBuffer();
      const validated = await validateFile(buffer, part.filename, {
        maxSize: app.env.MAX_UPLOAD_SIZE,
        mimeTypes: new Set(
          app.env.ALLOWED_UPLOAD_MIME_TYPES.split(',').map((value) => value.trim()),
        ),
        extensions: new Set(
          app.env.ALLOWED_UPLOAD_EXTENSIONS.split(',').map((value) => value.trim().toLowerCase()),
        ),
      });
      const storedName = `${randomUUID()}${validated.extension}`;
      const target = resolveInside(app.env.ALLTERUS_UPLOADS_PATH, storedName);
      const key = idempotencyKey(request);
      await writeFile(target, buffer, { flag: 'wx' });
      try {
        const attachmentId = await inTransaction(app.db, async (connection) => {
          await claimIdempotency(connection, {
            userId: request.auth.userId,
            key,
            method: request.method,
            path: request.routeOptions.url ?? request.url,
            hash: requestHash({
              atendimentoId: id,
              name: basename(part.filename),
              mime: validated.mime,
              size: buffer.length,
            }),
          });
          const createdId = await repository.insertDocument(connection, {
            atendimentoId: id,
            userId: request.auth.userId,
            storedPath: `../uploads/${storedName}`,
            originalName: basename(part.filename),
            mimeType: validated.mime,
          });
          await repository.history(
            connection,
            id,
            request.auth.userId,
            12,
            `Adicionou um anexo: ${plainText(basename(part.filename))}`,
          );
          await repository.outbox(connection, key, id, 'attachment.added', request.auth.userId);
          await completeIdempotency(connection, request.auth.userId, key, 201, {
            id: `document:${String(createdId)}`,
          });
          return createdId;
        });
        return await reply.status(201).send({
          id: `document:${String(attachmentId)}`,
          originalName: basename(part.filename),
          mimeType: validated.mime,
          size: buffer.length,
        });
      } catch (error) {
        await unlink(target).catch(() => undefined);
        throw error;
      }
    },
  );

  app.delete(
    '/:id/anexos/:attachmentId',
    { preHandler: app.authenticate },
    async (request, reply) => {
      requireBusinessWrites(app);
      const { id, attachmentId } = paramsSchema.parse(request.params);
      if (!attachmentId) throw notFound();
      await accessible(app, request, id, 'deleteAttachment');
      const targetAttachment = parseAttachmentId(attachmentId);
      const attachment = await repository.find(targetAttachment.source, id, targetAttachment.id);
      if (!attachment) throw notFound();
      const key = idempotencyKey(request);
      await inTransaction(app.db, async (connection) => {
        await claimIdempotency(connection, {
          userId: request.auth.userId,
          key,
          method: request.method,
          path: request.routeOptions.url ?? request.url,
          hash: requestHash({ atendimentoId: id, attachmentId }),
        });
        await repository.remove(connection, attachment.source, id, targetAttachment.id);
        await repository.history(
          connection,
          id,
          request.auth.userId,
          11,
          attachment.source === 'document'
            ? `Excluiu o anexo: ${plainText(attachment.originalName)}`
            : `Deletou uma imagem: <del>Imagem #${String(targetAttachment.id)}</del>`,
        );
        await repository.outbox(connection, key, id, 'attachment.deleted', request.auth.userId);
        await completeIdempotency(connection, request.auth.userId, key, 204, null);
      });
      if (attachment.source === 'document' && attachment.storedName) {
        await unlink(
          resolveInside(app.env.ALLTERUS_UPLOADS_PATH, diskRelativeName(attachment.storedName)),
        ).catch((error: unknown) => {
          request.log.warn({ err: error, attachmentId }, 'attachment file already missing');
        });
      }
      return reply.status(204).send();
    },
  );
}

function idempotencyKey(request: FastifyRequest): string {
  const key = request.headers['idempotency-key'];
  if (typeof key !== 'string' || !/^[\x21-\x7E]{8,128}$/.test(key)) {
    throw new AppError('VALIDATION_ERROR', 400, 'Cabeçalho Idempotency-Key obrigatório.');
  }
  return key;
}

function diskRelativeName(storedPath: string): string {
  return storedPath
    .replaceAll('\\', '/')
    .replace(/^(\.\.\/)+uploads\//, '')
    .replace(/^uploads\//, '');
}

async function readDiskAttachment(root: string, storedPath: string): Promise<Buffer> {
  try {
    return await readFile(resolveInside(root, diskRelativeName(storedPath)));
  } catch {
    throw notFound();
  }
}

function parseAttachmentId(value: string): {
  source: 'document' | 'image';
  id: number;
} {
  const [source, rawId] = value.split(':');
  return { source: source as 'document' | 'image', id: Number(rawId) };
}
