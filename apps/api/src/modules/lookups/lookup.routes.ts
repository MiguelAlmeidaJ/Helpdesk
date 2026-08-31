import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { assertClientScope, requirePermission } from '../../shared/security/authorization.js';
import { LookupRepository } from './lookup.repository.js';

const searchSchema = z.object({
  q: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  page: z.coerce.number().int().positive().default(1),
});
const parentSchema = z.object({ id: z.coerce.number().int().positive() });

export function lookupRoutes(app: FastifyInstance): void {
  const repository = new LookupRepository(app.db, app.authDb);
  const allowed = (request: FastifyRequest) => {
    requirePermission(request.auth, 'atendimentos.visualizar');
  };
  const search = (request: FastifyRequest) => {
    const query = searchSchema.parse(request.query);
    return { q: query.q ?? '', limit: query.limit, page: query.page };
  };
  const response = async (
    request: FastifyRequest,
    load: (q: string, limit: number, offset: number) => Promise<unknown[]>,
  ) => {
    const { q, limit, page } = search(request);
    const data = await load(q, limit, (page - 1) * limit);
    return { data, pagination: { page, limit, hasMore: data.length === limit } };
  };

  app.get('/clientes', { preHandler: app.authenticate }, async (request) => {
    allowed(request);
    return response(request, (q, limit, offset) =>
      repository.clients(request.auth, q, limit, offset),
    );
  });
  app.get('/clientes/:id/solicitantes', { preHandler: app.authenticate }, async (request) => {
    allowed(request);
    const { id } = parentSchema.parse(request.params);
    assertClientScope(request.auth, id);
    return response(request, (q, limit, offset) => repository.requesters(id, q, limit, offset));
  });
  app.get('/clientes/:id/locais', { preHandler: app.authenticate }, async (request) => {
    allowed(request);
    const { id } = parentSchema.parse(request.params);
    assertClientScope(request.auth, id);
    return response(request, (q, limit, offset) => repository.locations(id, q, limit, offset));
  });
  app.get('/tecnicos', { preHandler: app.authenticate }, async (request) => {
    allowed(request);
    return response(request, (q, limit, offset) =>
      app.env.AUTHZ_V2_ENABLED
        ? repository.techniciansV2(q, limit, offset)
        : repository.technicians(q, limit, offset),
    );
  });
  app.get('/categorias', { preHandler: app.authenticate }, async (request) => {
    allowed(request);
    return response(request, (q, limit, offset) => repository.categories(q, limit, offset));
  });
  app.get('/categorias/:id/subcategorias', { preHandler: app.authenticate }, async (request) => {
    allowed(request);
    const { id } = parentSchema.parse(request.params);
    return response(request, (q, limit, offset) => repository.subcategories(id, q, limit, offset));
  });
  app.get('/subcategorias/:id/itens', { preHandler: app.authenticate }, async (request) => {
    allowed(request);
    const { id } = parentSchema.parse(request.params);
    return response(request, (q, limit, offset) => repository.items(id, q, limit, offset));
  });
}
