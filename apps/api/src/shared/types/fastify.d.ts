import type { Pool } from 'mysql2/promise';
import type { Env } from '../../config/env.js';
import type { AuthContext } from '../security/authorization.js';

declare module 'fastify' {
  interface FastifyInstance {
    env: Env;
    db: Pool;
    authDb: Pool | null;
    authenticate: (request: FastifyRequest) => Promise<void>;
  }
  interface FastifyRequest {
    auth: AuthContext;
  }
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: { sub: string; sid: string; kind: 'access' };
    user: { sub: string; sid: string; kind: string };
  }
}
