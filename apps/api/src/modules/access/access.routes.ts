import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AppError } from '../../shared/errors/app-error.js';
import { requirePermission } from '../../shared/security/authorization.js';
import { AccessService } from './access.service.js';

const idSchema = z.object({ id: z.coerce.number().int().positive() });
const permissionSlugs = z.array(z.string().min(1).max(180)).max(200);
const roleInput = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional(),
  permissions: permissionSlugs,
});
const roleUpdate = roleInput.extend({ active: z.boolean() });
const rolesInput = z.object({ roleIds: z.array(z.number().int().positive()).max(100) });
const overridesInput = z.object({
  overrides: z.array(z.object({
    permission: z.string().min(1).max(180),
    effect: z.enum(['ALLOW', 'DENY']),
  })).max(200),
});

export function accessRoutes(app: FastifyInstance): void {
  const db = () => {
    if (!app.env.AUTHZ_V2_ENABLED || !app.authDb) {
      throw new AppError('AUTHZ_V2_DISABLED', 404, 'Administração de acesso V2 não está ativa.');
    }
    return app.authDb;
  };
  const actor = (request: { auth: { authUserId: number | null } }) => {
    if (!request.auth.authUserId) throw new AppError('FORBIDDEN', 403, 'Sessão Auth V2 obrigatória.');
    return request.auth.authUserId;
  };

  app.get('/permissions', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'acesso.visualizar');
    return { data: await new AccessService(db()).permissions() };
  });
  app.get('/roles', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'acesso.visualizar');
    return { data: await new AccessService(db()).roles() };
  });
  app.post('/roles', { preHandler: app.authenticate }, async (request, reply) => {
    requirePermission(request.auth, 'acesso.papeis.gerenciar');
    const result = await new AccessService(db()).createRole(actor(request), roleInput.parse(request.body));
    return reply.status(201).send(result);
  });
  app.patch('/roles/:id', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'acesso.papeis.gerenciar');
    const { id } = idSchema.parse(request.params);
    return new AccessService(db()).updateRole(actor(request), id, roleUpdate.parse(request.body));
  });
  app.get('/users', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'acesso.visualizar');
    const { q } = z.object({ q: z.string().trim().max(160).default('') }).parse(request.query);
    return { data: await new AccessService(db()).users(q) };
  });
  app.get('/users/:id', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'acesso.visualizar');
    const { id } = idSchema.parse(request.params);
    return new AccessService(db()).user(id);
  });
  app.put('/users/:id/roles', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'acesso.usuarios.gerenciar');
    const { id } = idSchema.parse(request.params);
    return new AccessService(db()).replaceUserRoles(actor(request), id, rolesInput.parse(request.body).roleIds);
  });
  app.put('/users/:id/permissions', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'acesso.permissoes.atribuir');
    const { id } = idSchema.parse(request.params);
    return new AccessService(db()).replaceUserOverrides(actor(request), id, overridesInput.parse(request.body).overrides);
  });
  app.get('/audit', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'acesso.auditoria.visualizar');
    const query = z.object({
      cursor: z.coerce.number().int().positive().optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }).parse(request.query);
    const data = await new AccessService(db()).audit(query.cursor, query.limit);
    return { data, nextCursor: data.length === query.limit ? data.at(-1)?.id ?? null : null };
  });
}
