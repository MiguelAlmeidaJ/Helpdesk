import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AppError, notFound } from '../../shared/errors/app-error.js';
import { requirePermission } from '../../shared/security/authorization.js';
import { safeLegacyHtml } from '../../shared/security/sanitize.js';
import { mapInteractionType } from '../interactions/interaction-types.js';
import { AtendimentoRepository, type AtendimentoRow } from './atendimento.repository.js';
import {
  closeSchema,
  createSchema,
  directionSchema,
  holdSchema,
  idSchema,
  interactionSchema,
  listSchema,
  patchSchema,
  reasonSchema,
  versionSchema,
} from './atendimento.schemas.js';
import { MutationService } from './mutation.service.js';
import { calculateSla } from './sla.js';
import { mapStatus } from './status.js';
import { allowedActions } from './atendimento.policy.js';

function idempotency(request: FastifyRequest) {
  const key = request.headers['idempotency-key'];
  if (typeof key !== 'string') {
    throw new AppError('VALIDATION_ERROR', 400, 'Cabeçalho Idempotency-Key obrigatório.');
  }
  return {
    key,
    method: request.method,
    path: request.routeOptions.url ?? request.url,
    body: request.body,
  };
}

function requireBusinessWrites(app: FastifyInstance): void {
  if (!app.env.BUSINESS_WRITES_ENABLED) {
    throw new AppError(
      'BUSINESS_WRITES_DISABLED',
      503,
      'Alterações temporariamente desabilitadas neste ambiente.',
    );
  }
}

function present(row: AtendimentoRow) {
  return {
    id: row.id,
    protocol: String(row.id),
    version: row.version,
    client: { id: row.clientId, name: row.clientName },
    clientDetails: {
      corporateName: row.clientCorporateName,
      taxId: row.clientTaxId,
    },
    requester: row.requesterId
      ? {
          id: row.requesterId,
          name: row.requesterName,
          phone: row.requesterPhone,
          email: row.requesterEmail,
        }
      : null,
    location: row.locationId
      ? { id: row.locationId, name: row.locationName, address: row.locationAddress }
      : null,
    description: safeLegacyHtml(row.summary),
    closingDescription: row.closingDescription ? safeLegacyHtml(row.closingDescription) : null,
    openedAt: row.openedAt,
    closedAt: row.closedAt,
    type: row.type,
    category: row.categoryId ? { id: row.categoryId, name: row.categoryName } : null,
    subcategory: row.subcategoryId ? { id: row.subcategoryId, name: row.subcategoryName } : null,
    item: row.itemId ? { id: row.itemId, name: row.itemName } : null,
    level: row.level,
    priority: row.priority,
    serviceMode: row.serviceMode,
    technician: row.technicianId ? { id: row.technicianId, name: row.technicianName } : null,
    status: mapStatus(row.statusCode),
    recurrenceHint: { isRecurrence: row.incidentRecurrence === 1 },
    attachments: { total: row.attachmentCount },
    sla: calculateSla({
      openedAt: row.openedAt,
      slaMinutes: row.slaMinutes,
      closedHoldSeconds: row.closedHoldSeconds,
      status: row.statusCode,
      bellMinutes: row.bellMinutes,
      attentionMinutes: row.alertAttentionMinutes,
      warningMinutes: row.alertWarningMinutes,
      criticalMinutes: row.alertCriticalMinutes,
    }),
  };
}

export function atendimentoRoutes(app: FastifyInstance): void {
  const repository = new AtendimentoRepository(app.db);
  const mutations = new MutationService(app.db, app.authDb);

  app.get('/', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'atendimentos.visualizar');
    const filters = listSchema.parse(request.query);
    const rows = await repository.list(request.auth, filters);
    return {
      data: rows.map(present),
      pagination: {
        page: filters.page,
        limit: filters.limit,
        hasMore: rows.length === filters.limit,
      },
    };
  });

  app.get('/resumo', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'atendimentos.visualizar');
    const counts = await repository.statusCounts(request.auth);
    const value = (status: number) => counts[status] ?? 0;
    return {
      waiting: value(1),
      inProgress: value(2),
      onHold: value(3),
      concluded: value(5),
      finalized: value(4),
      scheduled: value(0),
      open: value(1) + value(2) + value(3) + value(5),
      allLegacyCard: value(0) + value(1) + value(2) + value(3) + value(4),
    };
  });

  app.get('/:id', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'atendimentos.visualizar');
    const { id } = idSchema.parse(request.params);
    const row = await repository.find(request.auth, id);
    if (!row) throw notFound();
    const known = row.statusCode >= 0 && row.statusCode <= 5;
    if (!known)
      request.log.warn({ atendimentoId: id, status: row.statusCode }, 'unknown legacy status');
    const actions = known ? allowedActions(row, request.auth) : [];
    const phone = row.requesterPhone?.replace(/\D/g, '') ?? '';
    const normalizedPhone = phone.startsWith('55') ? phone : `55${phone}`;
    const feedbackUrl =
      actions.includes('feedback') && phone && row.technicianFeedbackLink
        ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(
            `Olá, poderia avaliar meu atendimento através do link: ${row.technicianFeedbackLink}`,
          )}`
        : null;
    return {
      ...present(row),
      permissions: [...request.auth.permissions],
      allowedActions: actions,
      feedbackUrl,
    };
  });

  app.post('/', { preHandler: app.authenticate }, async (request, reply) => {
    requireBusinessWrites(app);
    requirePermission(request.auth, 'atendimentos.criar');
    const response = await mutations.create(
      request.auth,
      createSchema.parse(request.body),
      idempotency(request),
    );
    return reply.status(201).send(response);
  });

  app.patch('/:id', { preHandler: app.authenticate }, async (request) => {
    requireBusinessWrites(app);
    requirePermission(request.auth, 'atendimentos.editar');
    const { id } = idSchema.parse(request.params);
    return mutations.patch(request.auth, id, patchSchema.parse(request.body), idempotency(request));
  });

  const stateRoute = (
    path: string,
    action: Parameters<MutationService['stateAction']>[2],
    schema: z.ZodType,
  ) => {
    app.post(path, { preHandler: app.authenticate }, async (request) => {
      requireBusinessWrites(app);
      const { id } = idSchema.parse(request.params);
      const input = schema.parse(request.body) as Parameters<MutationService['stateAction']>[3];
      return mutations.stateAction(request.auth, id, action, input, idempotency(request));
    });
  };
  stateRoute('/:id/assumir', 'assume', versionSchema);
  stateRoute('/:id/direcionar', 'direct', directionSchema);
  stateRoute('/:id/recusar', 'refuse', reasonSchema);
  stateRoute('/:id/esperas', 'putOnHold', holdSchema);
  stateRoute('/:id/retomar', 'resume', versionSchema);
  stateRoute('/:id/concluir', 'conclude', closeSchema);
  stateRoute('/:id/finalizar', 'finalize', closeSchema);

  app.post('/:id/interacoes', { preHandler: app.authenticate }, async (request, reply) => {
    requireBusinessWrites(app);
    const { id } = idSchema.parse(request.params);
    const input = interactionSchema.parse(request.body);
    const response = await mutations.interact(request.auth, id, input.text, idempotency(request));
    return reply.status(201).send(response);
  });

  app.get('/:id/historico', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'atendimentos.visualizar');
    const { id } = idSchema.parse(request.params);
    if (!(await repository.find(request.auth, id))) throw notFound();
    const query = z
      .object({
        cursor: z.coerce.number().int().positive().optional(),
        limit: z.coerce.number().int().min(1).max(100).default(25),
      })
      .parse(request.query);
    const rows = await repository.historyPage(id, query.cursor, query.limit);
    return {
      data: rows.map((row) => ({
        id: row.id,
        author: { id: row.authorId, name: row.author },
        occurredAt: row.occurredAt,
        type: { code: row.typeCode, ...mapInteractionType(row.typeCode) },
        description: safeLegacyHtml(row.description),
      })),
      nextCursor: rows.length === query.limit ? rows.at(-1)?.id : null,
    };
  });
}
