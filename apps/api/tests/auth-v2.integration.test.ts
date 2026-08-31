import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import type { FastifyInstance } from 'fastify';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { createPool } from '../src/database/pool.js';
import {
  bearer,
  createV2IntegrationApp,
  idempotency,
  login,
  resetAuthDatabase,
  resetDatabase,
  seedAuthUsers,
  testEnv,
} from './helpers/integration.js';

interface AttendanceStateRow extends RowDataPacket {
  status: number;
  tecnico: number | null;
  fechamento: Date | null;
}

describe('Auth and authorization V2', () => {
  let app: FastifyInstance | undefined;
  let legacyPool: Pool | undefined;
  let authPool: Pool | undefined;

  beforeAll(async () => {
    legacyPool = createPool(testEnv);
    await resetDatabase(legacyPool);
    authPool = await resetAuthDatabase();
    await seedAuthUsers(legacyPool, authPool);
    app = await createV2IntegrationApp();
  });

  afterAll(async () => {
    if (app) await app.close();
    await Promise.all([legacyPool?.end(), authPool?.end()]);
  });

  it('authenticates with the legacy password but resolves permissions only from V2', async () => {
    if (!app) throw new Error('App não inicializado.');
    const tokens = await login(app);
    const me = await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: bearer(tokens) });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ authorizationVersion: 'v2', features: { access: true } });
    expect(me.json<{ permissions: string[] }>().permissions).toContain('atendimentos.finalizar');

    const users = await app.inject({ method: 'GET', url: '/api/v1/access/users', headers: bearer(tokens) });
    expect(users.statusCode).toBe(200);
    const userRows = users.json<{ data: { id: number; login: string }[] }>().data;
    expect(userRows.length).toBeGreaterThan(0);

    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/access/roles',
      headers: bearer(tokens),
      payload: { name: 'Supervisor NOC', description: 'Fixture', permissions: ['atendimentos.visualizar'] },
    });
    expect(created.statusCode).toBe(201);
    const audit = await app.inject({ method: 'GET', url: '/api/v1/access/audit', headers: bearer(tokens) });
    expect(audit.json<{ data: { action: string }[] }>().data.some(({ action }) => action === 'role.created')).toBe(true);

    const administrator = userRows.find(({ login }) => login === 'internal');
    expect(administrator).toBeDefined();
    const removeLastAdministrator = await app.inject({
      method: 'PUT', url: `/api/v1/access/users/${String(administrator?.id)}/roles`,
      headers: bearer(tokens), payload: { roleIds: [] },
    });
    expect(removeLastAdministrator.statusCode).toBe(409);
  });

  it('uses the backend policy as the authority for actions and routes', async () => {
    if (!app || !legacyPool) throw new Error('Fixtures não inicializadas.');
    const tokens = await login(app);
    const execution = await app.inject({ method: 'GET', url: '/api/v1/atendimentos/1003', headers: bearer(tokens) });
    const executionBody = execution.json<{ version: number; allowedActions: string[] }>();
    expect(executionBody.allowedActions).toEqual(expect.arrayContaining(['conclude', 'putOnHold', 'interact', 'attach', 'deleteAttachment', 'refuse']));
    expect(executionBody.allowedActions).not.toContain('finalize');
    const invalidFinalize = await app.inject({
      method: 'POST', url: '/api/v1/atendimentos/1003/finalizar',
      headers: { ...bearer(tokens), ...idempotency('v2-invalid-finalize') },
      payload: { version: executionBody.version, description: 'Não deveria finalizar' },
    });
    expect(invalidFinalize.statusCode).toBe(409);

    const waiting = await app.inject({ method: 'GET', url: '/api/v1/atendimentos/1004', headers: bearer(tokens) });
    const waitingBody = waiting.json<{ version: number; allowedActions: string[] }>();
    expect(waitingBody.allowedActions).toEqual(expect.arrayContaining(['resume', 'refuse', 'edit']));
    expect(waitingBody.allowedActions).not.toEqual(expect.arrayContaining(['interact', 'attach', 'finalize', 'conclude']));
    const refuseWaiting = await app.inject({
      method: 'POST', url: '/api/v1/atendimentos/1004/recusar',
      headers: { ...bearer(tokens), ...idempotency('v2-refuse-waiting-unassigned') },
      payload: { version: waitingBody.version, reason: 'Retornar para a fila' },
    });
    expect(refuseWaiting.statusCode).toBe(200);
    const [waitingRows] = await legacyPool.query<AttendanceStateRow[]>(
      'SELECT status, tecnico, fechamento FROM atendimentos WHERE id = 1004',
    );
    expect(waitingRows[0]).toMatchObject({ status: 1, tecnico: null });
    const [closedWait] = await legacyPool.query<RowDataPacket[]>(
      'SELECT COUNT(1) AS total FROM espera WHERE espera_atd = 1004 AND espera_end IS NULL',
    );
    expect(closedWait[0]?.['total']).toBe(0);

    const concluded = await app.inject({ method: 'GET', url: '/api/v1/atendimentos/1006', headers: bearer(tokens) });
    const concludedBody = concluded.json<{ version: number; allowedActions: string[] }>();
    expect(concludedBody.allowedActions).toEqual(expect.arrayContaining(['finalize', 'interact', 'refuse']));
    expect(concludedBody.allowedActions).not.toEqual(expect.arrayContaining(['edit', 'attach']));
    const finishConcluded = await app.inject({
      method: 'POST', url: '/api/v1/atendimentos/1006/finalizar',
      headers: { ...bearer(tokens), ...idempotency('v2-finish-concluded') },
      payload: { version: concludedBody.version, description: 'Validado pela qualidade' },
    });
    expect(finishConcluded.statusCode).toBe(200);
    const [finishedRows] = await legacyPool.query<AttendanceStateRow[]>(
      'SELECT status, tecnico, fechamento FROM atendimentos WHERE id = 1006',
    );
    expect(finishedRows[0]?.status).toBe(4);
    expect(finishedRows[0]?.fechamento).toBeInstanceOf(Date);

    const finalized = await app.inject({ method: 'GET', url: '/api/v1/atendimentos/1005', headers: bearer(tokens) });
    const finalizedBody = finalized.json<{ version: number; allowedActions: string[] }>();
    expect(finalizedBody.allowedActions).toEqual(['refuse']);
    const reopened = await app.inject({
      method: 'POST', url: '/api/v1/atendimentos/1005/recusar',
      headers: { ...bearer(tokens), ...idempotency('v2-reopen-finalized') },
      payload: { version: finalizedBody.version, reason: 'Redistribuição necessária', technicianId: 107 },
    });
    expect(reopened.statusCode).toBe(200);
    const [rows] = await legacyPool.query<AttendanceStateRow[]>(
      'SELECT status, tecnico, fechamento FROM atendimentos WHERE id = 1005',
    );
    expect(rows[0]).toMatchObject({ status: 1, tecnico: 107, fechamento: null });
  });

  it('invalidates a stale V2 password when the legacy credential changes', async () => {
    if (!app || !legacyPool || !authPool) throw new Error('Fixtures não inicializadas.');
    const changedPassword = 'ChangedPass!456';
    const changedHash = await bcrypt.hash(changedPassword, 10);
    await legacyPool.execute('UPDATE usuarios SET user_pass = ? WHERE user_id = 101', [changedHash]);

    const stale = await app.inject({
      method: 'POST', url: '/api/v1/auth/login',
      headers: { 'x-forwarded-for': '127.0.1.10' },
      payload: { identifier: 'internal', password: 'TestPass!123' },
    });
    expect(stale.statusCode).toBe(401);

    const refreshed = await app.inject({
      method: 'POST', url: '/api/v1/auth/login',
      headers: { 'x-forwarded-for': '127.0.1.11' },
      payload: { identifier: 'internal', password: changedPassword },
    });
    expect(refreshed.statusCode).toBe(200);
    const [users] = await authPool.query<RowDataPacket[]>(
      'SELECT password_hash AS passwordHash FROM auth_users WHERE legacy_user_id = 101',
    );
    expect(users[0]?.['passwordHash']).toBe(changedHash);
  });
});
