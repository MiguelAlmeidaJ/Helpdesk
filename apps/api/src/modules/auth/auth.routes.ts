import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { AppError } from '../../shared/errors/app-error.js';
import { AuthService } from './auth.service.js';

const loginSchema = z.object({
  identifier: z.string().trim().min(1).max(254),
  password: z.string().min(1).max(4096),
  deviceName: z.string().trim().max(160).optional(),
});
const refreshSchema = z.object({ refreshToken: z.string().min(20).max(1000) });

export function authRoutes(app: FastifyInstance): void {
  const service = new AuthService(
    app.db,
    app.authDb,
    app.env.JWT_REFRESH_EXPIRES_IN,
    app.env.AUTHZ_V2_ENABLED,
  );
  const tokenResponse = (userId: number, sessionId: string, refreshToken: string) => ({
    accessToken: app.jwt.sign(
      { sub: String(userId), sid: sessionId, kind: 'access' },
      { expiresIn: app.env.JWT_ACCESS_EXPIRES_IN },
    ),
    refreshToken,
    tokenType: 'Bearer',
  });

  app.post(
    '/login',
    { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } },
    async (request) => {
      const input = loginSchema.parse(request.body);
      const user = await service.authenticate(input.identifier, input.password);
      const session = await service.createSession(user.id, {
        ...(input.deviceName ? { deviceName: input.deviceName } : {}),
        ...(request.headers['user-agent'] ? { userAgent: request.headers['user-agent'] } : {}),
        ip: request.ip,
      });
      return tokenResponse(user.id, session.sessionId, session.refreshToken);
    },
  );

  app.post(
    '/refresh',
    { config: { rateLimit: { max: 15, timeWindow: '1 minute' } } },
    async (request) => {
      const input = refreshSchema.parse(request.body);
      const rotated = await service.rotate(input.refreshToken, {
        ...(request.headers['user-agent'] ? { userAgent: request.headers['user-agent'] } : {}),
        ip: request.ip,
      });
      return tokenResponse(rotated.userId, rotated.sessionId, rotated.refreshToken);
    },
  );

  app.post('/logout', { preHandler: app.authenticate }, async (request, reply) => {
    await service.revoke(request.auth.sessionId, request.auth.userId);
    return reply.status(204).send();
  });

  app.post('/logout-all', { preHandler: app.authenticate }, async (request, reply) => {
    await service.revokeAll(request.auth.userId);
    return reply.status(204).send();
  });

  app.get('/me', { preHandler: app.authenticate }, async (request) => {
    const { user, auth } = await service.context(request.auth.userId, request.auth.sessionId);
    if (auth.userId !== request.auth.userId) throw new AppError('FORBIDDEN', 403, 'Acesso negado.');
    return {
      user: {
        id: user.id,
        name: user.name,
        login: user.login,
        email: user.email,
        type: user.type,
        function: user.functionCode,
      },
      clientIds: auth.clientIds,
      permissions: [...auth.permissions],
      authorizationVersion: app.env.AUTHZ_V2_ENABLED ? 'v2' : 'legacy',
      features: {
        dashboard: auth.permissions.has('relatorios.visualizar'),
        atendimentos: auth.permissions.has('atendimentos.visualizar'),
        rd: auth.permissions.has('logistica.rd'),
        access: auth.permissions.has('acesso.visualizar'),
      },
    };
  });
}
