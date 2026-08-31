import { existsSync } from 'node:fs';
import { copyFile, mkdir, readFile, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
import type { FastifyInstance } from 'fastify';
import mysql, { type Pool } from 'mysql2/promise';
import { buildApp } from '../../src/app.js';
import { loadEnv, type Env } from '../../src/config/env.js';
import { createAuthPool } from '../../src/database/pool.js';
import { seedAuthorization } from '../../src/modules/access/seed.js';
import { AuthRepository } from '../../src/modules/auth/auth.repository.js';
import { AuthV2Repository } from '../../src/modules/auth/auth-v2.repository.js';

const localTestEnv = resolve(process.cwd(), '.env.test.local');
if (existsSync(localTestEnv)) loadEnvFile(localTestEnv);

export function assertSafeTestEnvironment(): void {
  const testName = process.env['TEST_DATABASE_NAME'];
  const databaseName = process.env['DATABASE_NAME'];
  if (
    process.env['NODE_ENV'] !== 'test' ||
    !testName ||
    testName.toLowerCase() === 'nivel3' ||
    databaseName !== testName
  ) {
    throw new Error(
      'Integration tests require NODE_ENV=test and matching TEST_DATABASE_NAME/DATABASE_NAME distinct from nivel3.',
    );
  }
}

assertSafeTestEnvironment();
export const testEnv: Env = { ...loadEnv(), BUSINESS_WRITES_ENABLED: true };

const seedPath = resolve(process.cwd(), 'tests', 'fixtures', 'seed.sql');
const fixtureUploads = resolve(process.cwd(), 'tests', 'fixtures', 'uploads');
export const temporaryUploads = resolve(process.cwd(), 'tests', '.tmp', 'uploads');
export const temporaryRdUploads = resolve(process.cwd(), 'tests', '.tmp', 'rd-uploads');

export async function resetDatabase(pool: Pool): Promise<void> {
  assertSafeTestEnvironment();
  await pool.query(`CREATE TABLE IF NOT EXISTS atendimento_recorrencias (
    id int unsigned NOT NULL AUTO_INCREMENT,
    atendimento_modelo_id int NOT NULL,
    nome varchar(180) NOT NULL,
    cliente_id int NOT NULL,
    periodo tinyint unsigned NOT NULL,
    proxima_reabertura datetime NOT NULL,
    quantidade_modo enum('fixa','continua') NOT NULL DEFAULT 'fixa',
    quantidade_total smallint unsigned DEFAULT NULL,
    quantidade_restante smallint unsigned NOT NULL DEFAULT 1,
    ativo tinyint(1) NOT NULL DEFAULT 1,
    criado_por int DEFAULT NULL,
    atualizado_por int DEFAULT NULL,
    criado_em datetime NOT NULL DEFAULT current_timestamp(),
    atualizado_em datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
    PRIMARY KEY (id),
    UNIQUE KEY uq_atendimento_recorrencias_modelo (atendimento_modelo_id),
    KEY idx_atendimento_recorrencias_execucao (ativo, proxima_reabertura)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`);
  const sql = await readFile(seedPath, 'utf8');
  for (const statement of sql
    .split(';')
    .map((value) => value.trim())
    .filter(Boolean)) {
    await pool.query(statement);
  }
  await rm(temporaryUploads, { recursive: true, force: true });
  await mkdir(temporaryUploads, { recursive: true });
  await rm(temporaryRdUploads, { recursive: true, force: true });
  await mkdir(temporaryRdUploads, { recursive: true });
  await copyFile(
    resolve(fixtureUploads, 'test-document.pdf'),
    resolve(temporaryUploads, 'test-document.pdf'),
  );
}

export async function createIntegrationApp(): Promise<FastifyInstance> {
  const app = await buildApp({
    env: {
      ...testEnv,
      ALLTERUS_UPLOADS_PATH: temporaryUploads,
      RD_UPLOADS_PATH: temporaryRdUploads,
      RD_PUBLIC_BASE_URL: 'https://example.test/uploads_rd',
    },
  });
  await app.ready();
  return app;
}

export async function resetAuthDatabase(): Promise<Pool> {
  const name = testEnv.AUTH_DATABASE_NAME;
  if (
    testEnv.NODE_ENV !== 'test' || !name || !/^[A-Za-z0-9_]+$/.test(name) ||
    name === testEnv.DATABASE_NAME || name.toLowerCase() === 'helpdeskv2'
  ) throw new Error('Auth V2 integration database is not safely configured.');
  if (!testEnv.AUTH_DATABASE_HOST || !testEnv.AUTH_DATABASE_PORT || !testEnv.AUTH_DATABASE_USER) {
    throw new Error('Auth V2 test credentials are missing.');
  }
  const admin = await mysql.createConnection({
    host: testEnv.AUTH_DATABASE_HOST,
    port: testEnv.AUTH_DATABASE_PORT,
    user: testEnv.AUTH_DATABASE_USER,
    password: testEnv.AUTH_DATABASE_PASSWORD,
  });
  await admin.query(`CREATE DATABASE IF NOT EXISTS \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await admin.end();
  const pool = createAuthPool(testEnv);
  await pool.query('SET FOREIGN_KEY_CHECKS = 0');
  for (const table of ['api_sessions', 'authorization_audit', 'user_permissions', 'role_permissions', 'user_roles', 'permissions', 'roles', 'auth_users']) {
    await pool.query(`DROP TABLE IF EXISTS \`${table}\``);
  }
  await pool.query('SET FOREIGN_KEY_CHECKS = 1');
  const sql = await readFile(resolve(process.cwd(), 'migrations', 'auth', '001_auth_v2.sql'), 'utf8');
  for (const statement of sql.split(';').map((value) => value.trim()).filter(Boolean)) {
    await pool.query(statement);
  }
  await seedAuthorization(pool);
  return pool;
}

export async function seedAuthUsers(legacyPool: Pool, authPool: Pool): Promise<void> {
  const legacy = new AuthRepository(legacyPool);
  const v2 = new AuthV2Repository(authPool);
  for (const legacyId of [101, 102, 103, 104, 107, 108]) {
    const user = await legacy.findById(legacyId);
    if (user) await v2.materialize(user, true);
  }
  await authPool.query(
    `INSERT INTO user_roles (user_id, role_id, assigned_by)
     SELECT u.id, r.id, u.id FROM auth_users u CROSS JOIN roles r
     WHERE u.legacy_user_id = 101 AND r.slug IN ('usuario-app','tecnico','qualidade','administrador-acesso')`,
  );
  await authPool.query(
    `INSERT INTO user_roles (user_id, role_id, assigned_by)
     SELECT u.id, r.id, NULL FROM auth_users u CROSS JOIN roles r
     WHERE u.legacy_user_id IN (103,107) AND r.slug IN ('usuario-app','tecnico')`,
  );
}

export async function createV2IntegrationApp(): Promise<FastifyInstance> {
  const app = await buildApp({
    env: {
      ...testEnv,
      AUTHZ_V2_ENABLED: true,
      ALLTERUS_UPLOADS_PATH: temporaryUploads,
      RD_UPLOADS_PATH: temporaryRdUploads,
      RD_PUBLIC_BASE_URL: 'https://example.test/uploads_rd',
    },
  });
  await app.ready();
  return app;
}

export interface TokenResponse {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
}

let loginAddress = 10;

export async function login(
  app: FastifyInstance,
  identifier = 'internal',
  password = 'TestPass!123',
): Promise<TokenResponse> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/login',
    headers: { 'x-forwarded-for': `127.0.0.${String(loginAddress++)}` },
    payload: { identifier, password, deviceName: 'Vitest' },
  });
  if (response.statusCode !== 200) {
    throw new Error(`Fixture login failed: ${String(response.statusCode)} ${response.body}`);
  }
  return response.json<TokenResponse>();
}

export function bearer(token: TokenResponse): { authorization: string } {
  return { authorization: `Bearer ${token.accessToken}` };
}

export function idempotency(suffix: string): { 'idempotency-key': string } {
  return { 'idempotency-key': `vitest-${suffix}-0001` };
}
