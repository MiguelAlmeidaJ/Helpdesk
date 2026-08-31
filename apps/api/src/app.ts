import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import Fastify, { type FastifyInstance, type FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import type { Env } from './config/env.js';
import { loadEnv } from './config/env.js';
import { createAuthPool, createPool } from './database/pool.js';
import { atendimentoRoutes } from './modules/atendimentos/atendimento.routes.js';
import { accessRoutes } from './modules/access/access.routes.js';
import { metadataRoutes } from './modules/atendimentos/metadata.routes.js';
import { attachmentRoutes } from './modules/attachments/attachment.routes.js';
import { authRoutes } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { dashboardRoutes } from './modules/dashboard/dashboard.routes.js';
import { lookupRoutes } from './modules/lookups/lookup.routes.js';
import { rdRoutes } from './modules/rd/rd.routes.js';
import { enforceSupportedAppVersion, versionRoutes } from './modules/version/version.routes.js';
import { AppError } from './shared/errors/app-error.js';
import { registerErrorHandler } from './shared/http/error-handler.js';

export async function buildApp(
  options: { env?: Env; swaggerMode?: 'static' | 'dynamic' } = {},
): Promise<FastifyInstance> {
  const env = options.env ?? loadEnv();
  const app = Fastify({
    logger: {
      level: env.LOG_LEVEL,
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'body.password',
          'body.refreshToken',
          '*.passwordHash',
        ],
        censor: '[REDACTED]',
      },
    },
    requestIdHeader: 'x-request-id',
    genReqId: () => randomUUID(),
    trustProxy: true,
  });
  app.decorate('env', env);
  app.decorate('db', createPool(env));
  app.decorate('authDb', env.AUTHZ_V2_ENABLED ? createAuthPool(env) : null);

  await app.register(helmet);
  await app.register(cors, {
    origin: env.CORS_ALLOWED_ORIGINS.split(',')
      .map((value) => value.trim())
      .filter(Boolean),
    credentials: false,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });
  await app.register(rateLimit, { max: 120, timeWindow: '1 minute' });
  await app.register(multipart, { limits: { fileSize: env.MAX_UPLOAD_SIZE, files: 1 } });
  await app.register(jwt, { secret: env.JWT_ACCESS_SECRET });
  if (options.swaggerMode === 'dynamic') {
    await app.register(swagger, {
      openapi: {
        info: { title: 'Allterus API', version: '1.0.0' },
        servers: [{ url: '/' }],
        components: {
          securitySchemes: {
            bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
          },
        },
      },
    });
  } else {
    await app.register(swagger, {
      mode: 'static',
      specification: {
        path: resolve(process.cwd(), 'docs', 'openapi.json'),
        baseDir: resolve(process.cwd(), 'docs'),
      },
    });
  }
  if (env.SWAGGER_ENABLED) {
    await app.register(swaggerUi, {
      routePrefix: '/docs',
      uiConfig: { docExpansion: 'list', deepLinking: true },
    });
  }

  const authService = new AuthService(
    app.db,
    app.authDb,
    env.JWT_REFRESH_EXPIRES_IN,
    env.AUTHZ_V2_ENABLED,
  );
  app.decorate('authenticate', async (request: FastifyRequest) => {
    try {
      await request.jwtVerify();
      if (request.user.kind !== 'access') throw new Error('wrong token kind');
      const userId = Number(request.user.sub);
      if (!Number.isSafeInteger(userId)) throw new Error('invalid subject');
      const context = await authService.context(userId, request.user.sid);
      request.auth = context.auth;
    } catch (error) {
      request.log.info({ err: error }, 'authentication rejected');
      throw new AppError('AUTH_SESSION_EXPIRED', 401, 'Sessão expirada.');
    }
  });

  app.get('/health', () => ({ status: 'ok' }));
  app.get('/ready', async () => {
    try {
      await app.db.query('SELECT 1 AS ready');
      if (app.authDb) await app.authDb.query('SELECT 1 AS authReady');
      return { status: 'ready' };
    } catch {
      throw new AppError('DATABASE_UNAVAILABLE', 503, 'Banco de dados indisponível.');
    }
  });
  registerErrorHandler(app);
  app.addHook('onRequest', (request, _reply, done) => {
    const isVersionCheck = request.url.startsWith('/api/v1/app/version');
    const isApiRequest = request.url.startsWith('/api/v1/');
    if (
      env.MOBILE_VERSION_ENFORCEMENT_ENABLED &&
      isApiRequest &&
      !isVersionCheck &&
      request.method !== 'OPTIONS'
    ) {
      enforceSupportedAppVersion(request.headers, env);
    }
    done();
  });
  await app.register(versionRoutes, { prefix: '/api/v1/app' });
  await app.register(authRoutes, { prefix: '/api/v1/auth' });
  await app.register(accessRoutes, { prefix: '/api/v1/access' });
  await app.register(dashboardRoutes, { prefix: '/api/v1/dashboard' });
  await app.register(metadataRoutes, { prefix: '/api/v1/atendimentos' });
  await app.register(atendimentoRoutes, { prefix: '/api/v1/atendimentos' });
  await app.register(attachmentRoutes, { prefix: '/api/v1/atendimentos' });
  await app.register(lookupRoutes, { prefix: '/api/v1' });
  await app.register(rdRoutes, { prefix: '/api/v1/rd' });

  app.addHook('onClose', async () => {
    await app.db.end();
    if (app.authDb) await app.authDb.end();
  });
  return app;
}
