import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { inTransaction } from '../../database/transaction.js';
import { validateFile, resolveInside } from '../attachments/file-security.js';
import { AppError, notFound } from '../../shared/errors/app-error.js';
import {
  claimIdempotency,
  completeIdempotency,
  requestHash,
} from '../../shared/security/idempotency.js';
import { requirePermission } from '../../shared/security/authorization.js';
import { plainText } from '../../shared/security/sanitize.js';
import { RdRepository, type RdAttachment, type RdRow } from './rd.repository.js';
import {
  rdAttachmentSchema,
  rdClientListSchema,
  rdIdSchema,
  rdInputSchema,
  rdListSchema,
} from './rd.schemas.js';

const statusLabels: Record<number, string> = {
  1: 'Aguardando aprovação',
  2: 'Aprovado para pagamento',
  3: 'Pagamento negado',
  4: 'Pagamento concluído',
};

const attachmentListSchema = z.array(z.object({ url: z.string().url(), nome: z.string().min(1) }));

function attachments(value: string | null): RdAttachment[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    const result = attachmentListSchema.safeParse(parsed);
    return result.success ? result.data : [];
  } catch {
    return [];
  }
}

function present(row: RdRow) {
  const files = attachments(row.attachmentsJson);
  return {
    id: row.id,
    remarks: plainText(row.remarks),
    amount: Number(row.amount),
    client: row.clientId ? { id: row.clientId, name: row.clientName } : null,
    category: { id: row.categoryId, name: row.categoryName ?? 'Categoria indisponível' },
    pix: row.pix,
    pixType: row.pixTypeId
      ? { id: row.pixTypeId, name: row.pixTypeName ?? 'Tipo indisponível' }
      : null,
    status: {
      code: row.status ?? 0,
      label: statusLabels[row.status ?? 0] ?? `Status desconhecido (${String(row.status ?? 0)})`,
    },
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    attachments: files.map((file, index) => ({
      id: index,
      name: basename(file.nome),
      downloadPath: `/api/v1/rd/${String(row.id)}/anexos/${String(index)}/download`,
    })),
    allowedActions: row.status === 1 ? ['edit', 'delete', 'attach', 'duplicate'] : ['duplicate'],
  };
}

function monthPeriod() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const end = new Date(year, now.getMonth() + 1, 0).getDate();
  return { start: `${String(year)}-${month}-01`, end: `${String(year)}-${month}-${String(end)}` };
}

function period(input: { start?: string | undefined; end?: string | undefined }) {
  const defaults = monthPeriod();
  const value = { start: input.start ?? defaults.start, end: input.end ?? defaults.end };
  if (value.start > value.end) {
    throw new AppError('VALIDATION_ERROR', 400, 'A data inicial deve ser anterior à final.');
  }
  return value;
}

function idempotency(request: FastifyRequest, body: unknown = request.body) {
  const key = request.headers['idempotency-key'];
  if (typeof key !== 'string' || key.length < 8 || key.length > 200) {
    throw new AppError('VALIDATION_ERROR', 400, 'Cabeçalho Idempotency-Key obrigatório.');
  }
  return {
    key,
    method: request.method,
    path: request.routeOptions.url ?? request.url,
    hash: requestHash(body),
  };
}

function requireWrites(app: FastifyInstance) {
  if (!app.env.BUSINESS_WRITES_ENABLED) {
    throw new AppError(
      'BUSINESS_WRITES_DISABLED',
      503,
      'Alterações temporariamente desabilitadas neste ambiente.',
    );
  }
}

function attachmentRelative(url: string) {
  const pathname = new URL(url).pathname.replaceAll('\\', '/');
  const marker = '/uploads_rd/';
  const index = pathname.toLowerCase().indexOf(marker);
  if (index < 0) throw new AppError('FILE_NOT_FOUND', 404, 'Comprovante não encontrado.');
  return decodeURIComponent(pathname.slice(index + marker.length));
}

async function removeFile(root: string, file: RdAttachment, request: FastifyRequest) {
  try {
    await unlink(resolveInside(root, attachmentRelative(file.url)));
  } catch (error) {
    request.log.warn({ err: error, file: file.nome }, 'rd attachment file already missing');
  }
}

export function rdRoutes(app: FastifyInstance): void {
  const repository = new RdRepository(app.db);

  app.get('/metadata', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'logistica.rd');
    const [categories, pixTypes, defaults] = await Promise.all([
      repository.categories(),
      repository.pixTypes(),
      repository.userDefaults(request.auth.userId),
    ]);
    return { categories, pixTypes, defaults };
  });

  app.get('/clientes', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'logistica.rd');
    const query = rdClientListSchema.parse(request.query);
    const rows = await repository.clients(query.q, query.limit, (query.page - 1) * query.limit);
    return {
      data: rows,
      pagination: { page: query.page, limit: query.limit, hasMore: rows.length === query.limit },
    };
  });

  app.get('/resumo', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'logistica.rd');
    const query = rdListSchema.pick({ start: true, end: true }).parse(request.query);
    const dates = period(query);
    const totals = await repository.totals(request.auth.userId, dates.start, dates.end);
    return {
      period: dates,
      awaiting: Number(totals.awaiting),
      approved: Number(totals.approved),
      rejected: Number(totals.rejected),
      received: Number(totals.received),
    };
  });

  app.get('/', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'logistica.rd');
    const query = rdListSchema.parse(request.query);
    const dates = period(query);
    const rows = await repository.list(
      request.auth.userId,
      dates.start,
      dates.end,
      query.limit,
      (query.page - 1) * query.limit,
    );
    return {
      data: rows.map(present),
      period: dates,
      pagination: { page: query.page, limit: query.limit, hasMore: rows.length === query.limit },
    };
  });

  app.get('/:id', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'logistica.rd');
    const { id } = rdIdSchema.parse(request.params);
    const row = await repository.find(request.auth.userId, id);
    if (!row) throw notFound();
    return present(row);
  });

  app.post('/', { preHandler: app.authenticate }, async (request, reply) => {
    requireWrites(app);
    requirePermission(request.auth, 'logistica.rd');
    const input = rdInputSchema.parse(request.body);
    const operation = idempotency(request, input);
    const id = await inTransaction(app.db, async (connection) => {
      await claimIdempotency(connection, { userId: request.auth.userId, ...operation });
      const clientName = await repository.validateReferences(input, connection);
      if (!clientName) {
        throw new AppError('VALIDATION_ERROR', 400, 'Cliente, categoria ou tipo PIX inválido.');
      }
      const createdId = await repository.create(connection, request.auth.userId, input, clientName);
      await completeIdempotency(connection, request.auth.userId, operation.key, 201, {
        id: createdId,
      });
      return createdId;
    });
    const row = await repository.find(request.auth.userId, id);
    if (!row) throw notFound();
    return reply.status(201).send(present(row));
  });

  app.patch('/:id', { preHandler: app.authenticate }, async (request) => {
    requireWrites(app);
    requirePermission(request.auth, 'logistica.rd');
    const { id } = rdIdSchema.parse(request.params);
    const input = rdInputSchema.parse(request.body);
    const operation = idempotency(request, input);
    await inTransaction(app.db, async (connection) => {
      await claimIdempotency(connection, { userId: request.auth.userId, ...operation });
      const clientName = await repository.validateReferences(input, connection);
      if (!clientName) {
        throw new AppError('VALIDATION_ERROR', 400, 'Cliente, categoria ou tipo PIX inválido.');
      }
      const changed = await repository.update(
        connection,
        request.auth.userId,
        id,
        input,
        clientName,
      );
      if (!changed) throw new AppError('RD_LOCKED', 409, 'Esta despesa não pode mais ser editada.');
      await completeIdempotency(connection, request.auth.userId, operation.key, 200, { id });
    });
    const updated = await repository.find(request.auth.userId, id);
    if (!updated) throw notFound();
    return present(updated);
  });

  app.delete('/:id', { preHandler: app.authenticate }, async (request, reply) => {
    requireWrites(app);
    requirePermission(request.auth, 'logistica.rd');
    const { id } = rdIdSchema.parse(request.params);
    const row = await repository.find(request.auth.userId, id);
    if (!row) throw notFound();
    const operation = idempotency(request, { id });
    await inTransaction(app.db, async (connection) => {
      await claimIdempotency(connection, { userId: request.auth.userId, ...operation });
      if (!(await repository.remove(connection, request.auth.userId, id))) {
        throw new AppError('RD_LOCKED', 409, 'Esta despesa não pode mais ser excluída.');
      }
      await completeIdempotency(connection, request.auth.userId, operation.key, 204, null);
    });
    for (const file of attachments(row.attachmentsJson)) {
      await removeFile(app.env.RD_UPLOADS_PATH, file, request);
    }
    return reply.status(204).send();
  });

  app.post('/:id/anexos', { preHandler: app.authenticate }, async (request, reply) => {
    requireWrites(app);
    requirePermission(request.auth, 'logistica.rd');
    const { id } = rdIdSchema.parse(request.params);
    const row = await repository.find(request.auth.userId, id);
    if (!row) throw notFound();
    if (row.status !== 1)
      throw new AppError('RD_LOCKED', 409, 'Esta despesa não aceita novos comprovantes.');
    const part = await request.file({ limits: { fileSize: app.env.MAX_UPLOAD_SIZE } });
    if (!part) throw new AppError('VALIDATION_ERROR', 400, 'Comprovante PDF obrigatório.');
    const buffer = await part.toBuffer();
    await validateFile(buffer, part.filename, {
      maxSize: app.env.MAX_UPLOAD_SIZE,
      mimeTypes: new Set(['application/pdf']),
      extensions: new Set(['.pdf']),
    });
    const operation = idempotency(request, {
      id,
      name: part.filename,
      sha256: createHash('sha256').update(buffer).digest('hex'),
    });
    const now = new Date();
    const months = [
      'janeiro',
      'fevereiro',
      'marco',
      'abril',
      'maio',
      'junho',
      'julho',
      'agosto',
      'setembro',
      'outubro',
      'novembro',
      'dezembro',
    ];
    const subfolder = row.categoryId === 43 ? 'notas_servico' : 'comprov_diversos';
    const monthName = months[now.getMonth()] ?? 'mes';
    const periodFolder = `${monthName}_${String(now.getFullYear())}`;
    const fileName = `${subfolder}_${periodFolder}_u${String(request.auth.userId)}_${randomUUID()}.pdf`;
    const relative = `${subfolder}/${periodFolder}/${fileName}`;
    const target = resolveInside(app.env.RD_UPLOADS_PATH, relative);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, buffer, { flag: 'wx' });
    const file: RdAttachment = {
      url: `${app.env.RD_PUBLIC_BASE_URL.replace(/\/$/, '')}/${relative}`,
      nome: basename(part.filename),
    };
    try {
      await inTransaction(app.db, async (connection) => {
        await claimIdempotency(connection, { userId: request.auth.userId, ...operation });
        const next = [...attachments(row.attachmentsJson), file];
        if (!(await repository.setAttachments(connection, request.auth.userId, id, next))) {
          throw new AppError('RD_LOCKED', 409, 'Esta despesa não aceita novos comprovantes.');
        }
        await completeIdempotency(connection, request.auth.userId, operation.key, 201, {
          id: next.length - 1,
        });
      });
    } catch (error) {
      await unlink(target).catch(() => undefined);
      throw error;
    }
    const updated = await repository.find(request.auth.userId, id);
    if (!updated) throw notFound();
    return reply.status(201).send(present(updated));
  });

  app.get(
    '/:id/anexos/:attachmentIndex/download',
    { preHandler: app.authenticate },
    async (request, reply) => {
      requirePermission(request.auth, 'logistica.rd');
      const { id, attachmentIndex } = rdAttachmentSchema.parse(request.params);
      const row = await repository.find(request.auth.userId, id);
      if (!row) throw notFound();
      const file = attachments(row.attachmentsJson)[attachmentIndex];
      if (!file) throw notFound();
      const buffer = await readFile(
        resolveInside(app.env.RD_UPLOADS_PATH, attachmentRelative(file.url)),
      ).catch(() => null);
      if (!buffer) throw new AppError('FILE_NOT_FOUND', 404, 'Comprovante não encontrado.');
      const safeName = basename(file.nome).replaceAll(/["\r\n]/g, '_');
      return reply
        .type('application/pdf')
        .header('Content-Disposition', `attachment; filename="${safeName}"`)
        .send(buffer);
    },
  );

  app.delete(
    '/:id/anexos/:attachmentIndex',
    { preHandler: app.authenticate },
    async (request, reply) => {
      requireWrites(app);
      requirePermission(request.auth, 'logistica.rd');
      const { id, attachmentIndex } = rdAttachmentSchema.parse(request.params);
      const row = await repository.find(request.auth.userId, id);
      if (!row) throw notFound();
      const current = attachments(row.attachmentsJson);
      const file = current[attachmentIndex];
      if (!file) throw notFound();
      const operation = idempotency(request, { id, attachmentIndex, file: file.url });
      const next = current.filter((_, index) => index !== attachmentIndex);
      await inTransaction(app.db, async (connection) => {
        await claimIdempotency(connection, { userId: request.auth.userId, ...operation });
        if (!(await repository.setAttachments(connection, request.auth.userId, id, next))) {
          throw new AppError('RD_LOCKED', 409, 'Esta despesa não pode mais ser editada.');
        }
        await completeIdempotency(connection, request.auth.userId, operation.key, 204, null);
      });
      await removeFile(app.env.RD_UPLOADS_PATH, file, request);
      return reply.status(204).send();
    },
  );
}
