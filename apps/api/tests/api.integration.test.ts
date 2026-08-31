import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { RowDataPacket } from 'mysql2/promise';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { processOutboxBatch } from '../src/outbox/outbox-processor.js';
import {
  bearer,
  createIntegrationApp,
  idempotency,
  login,
  resetDatabase,
  temporaryUploads,
  type TokenResponse,
} from './helpers/integration.js';

interface CountRow extends RowDataPacket {
  total: number;
}

interface TextRow extends RowDataPacket {
  description: string;
}

interface CreatedStorageRow extends RowDataPacket {
  localId: number;
  itemId: number;
  technicianId: number;
  recurrenceDate: Date;
  intervalCode: number;
  times: number;
  week: number;
}

interface OutboxStateRow extends RowDataPacket {
  attempts: number;
  processed: number;
  lastError: string | null;
}

let app: FastifyInstance;

beforeAll(async () => {
  app = await createIntegrationApp();
});

beforeEach(async () => {
  await resetDatabase(app.db);
});

afterAll(async () => {
  await app.close();
});

async function detail(id: number, token: TokenResponse) {
  const response = await app.inject({
    method: 'GET',
    url: `/api/v1/atendimentos/${String(id)}`,
    headers: bearer(token),
  });
  expect(response.statusCode).toBe(200);
  return response.json<{
    version: number;
    status: { code: number; key: string };
    allowedActions: string[];
  }>();
}

function multipart(
  filename: string,
  mime: string,
  content: Buffer,
): {
  headers: Record<string, string>;
  payload: Buffer;
} {
  const boundary = '----allterus-vitest-boundary';
  return {
    headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
    payload: Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\nContent-Type: ${mime}\r\n\r\n`,
      ),
      content,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]),
  };
}

describe('authentication and sessions', () => {
  it('supports login name/email, rejects invalid and inactive users, and returns /me', async () => {
    const byLogin = await login(app);
    const byEmail = await login(app, 'internal@example.test');
    expect(byLogin.tokenType).toBe('Bearer');
    expect(byEmail.accessToken).not.toBe(byLogin.accessToken);

    const invalid = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { identifier: 'internal', password: 'wrong' },
    });
    expect(invalid.statusCode).toBe(401);

    const inactive = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { identifier: 'inactive', password: 'Inactive!123' },
    });
    expect(inactive.statusCode).toBe(401);

    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: bearer(byLogin),
    });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({
      user: { id: 101, login: 'internal' },
      features: { dashboard: true, atendimentos: true },
    });
  });

  it('rotates refresh tokens, detects reuse, and revokes the family', async () => {
    const initial = await login(app);
    const refreshed = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: initial.refreshToken },
    });
    expect(refreshed.statusCode).toBe(200);
    const rotated = refreshed.json<TokenResponse>();
    expect(rotated.refreshToken).not.toBe(initial.refreshToken);

    const reuse = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/refresh',
      payload: { refreshToken: initial.refreshToken },
    });
    expect(reuse.statusCode).toBe(401);
    expect(reuse.json()).toMatchObject({ error: { code: 'AUTH_REFRESH_REUSED' } });

    const me = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: bearer(rotated),
    });
    expect(me.statusCode).toBe(401);
  });

  it('supports logout and logout-all', async () => {
    const first = await login(app);
    const second = await login(app);
    const logout = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout',
      headers: bearer(first),
    });
    expect(logout.statusCode).toBe(204);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/me',
          headers: bearer(first),
        })
      ).statusCode,
    ).toBe(401);

    const logoutAll = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/logout-all',
      headers: bearer(second),
    });
    expect(logoutAll.statusCode).toBe(204);
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/auth/me',
          headers: bearer(second),
        })
      ).statusCode,
    ).toBe(401);
  });
});

describe('permissions and client scope', () => {
  it('denies a user without permission', async () => {
    const token = await login(app, 'denied');
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/atendimentos',
      headers: bearer(token),
    });
    expect(response.statusCode).toBe(403);
  });

  it('restricts external users and returns empty scope for no links', async () => {
    const external = await login(app, 'external');
    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/atendimentos?status=1',
      headers: bearer(external),
    });
    expect(list.statusCode).toBe(200);
    const ids = list.json<{ data: { id: number }[] }>().data.map((row) => row.id);
    expect(ids).toContain(1002);
    expect(ids).not.toContain(1008);

    for (const path of [
      '/api/v1/atendimentos/1008',
      '/api/v1/atendimentos/1008/historico',
      '/api/v1/atendimentos/1008/anexos',
    ]) {
      const response = await app.inject({ method: 'GET', url: path, headers: bearer(external) });
      expect(response.statusCode).toBe(404);
    }

    const empty = await login(app, 'emptyexternal');
    const emptyList = await app.inject({
      method: 'GET',
      url: '/api/v1/atendimentos',
      headers: bearer(empty),
    });
    expect(emptyList.json<{ data: unknown[] }>().data).toHaveLength(0);
  });

  it('publishes only RBAC-authorized actions and denies ungranted interactions', async () => {
    const manager = await login(app, 'internal');
    const execution = await detail(1003, manager);
    expect(execution.allowedActions).toEqual(
      expect.arrayContaining([
        'direct',
        'refuse',
        'putOnHold',
        'conclude',
        'finalize',
        'interact',
        'edit',
        'attach',
        'feedback',
      ]),
    );

    const external = await login(app, 'external');
    const externalDetail = await detail(1002, external);
    expect(externalDetail.allowedActions).toEqual([]);
    const interaction = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1002/interacoes',
      headers: { ...bearer(external), ...idempotency('external-interaction') },
      payload: { text: 'Complemento do solicitante' },
    });
    expect(interaction.statusCode).toBe(403);
  });

  it('gives an individual deny precedence over permissions inherited from roles', async () => {
    const token = await login(app, 'internal');
    await app.db.execute(
      `INSERT INTO user_permissions (user_id, permission_id, effect, assigned_by)
       VALUES (101, 1, 'deny', 103)`,
    );
    const dashboard = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard',
      headers: bearer(token),
    });
    expect(dashboard.statusCode).toBe(403);
  });

  it('searches and paginates lookup data on the server', async () => {
    const token = await login(app, 'internal');
    const page = await app.inject({
      method: 'GET',
      url: '/api/v1/clientes?limit=1&page=2&q=Cliente',
      headers: bearer(token),
    });
    expect(page.statusCode).toBe(200);
    expect(page.json()).toMatchObject({
      data: [{ id: 202 }],
      pagination: { page: 2, limit: 1 },
    });
  });
});

describe('dashboard and read models', () => {
  it('returns the eight known rankings for deterministic monthly/quarterly fixtures', async () => {
    const token = await login(app);
    const response = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard?startDate=2026-07-01&endDate=2026-07-31',
      headers: bearer(token),
    });
    expect(response.statusCode).toBe(200);
    const body = response.json<{
      monthly: Record<string, { name: string; score: number }[]>;
      quarterly: Record<string, unknown>;
    }>();
    expect(Object.keys(body.monthly).sort()).toEqual(['devops', 'marketing', 'qa', 'ti']);
    expect(body.monthly['ti']?.[0]).toMatchObject({ name: 'Operador Interno', score: 2 });
    expect(body.monthly['devops']?.[0]).toMatchObject({
      name: 'DevOps Fixture',
      score: 2,
    });
    expect(body.monthly['marketing']?.[0]).toMatchObject({
      name: 'Marketing Fixture',
      score: 1,
    });
    expect(Object.keys(body.quarterly)).toEqual(
      expect.arrayContaining(['period', 'ti', 'devops', 'marketing', 'qa']),
    );
  });

  it('enforces dashboard permission and handles a period without data', async () => {
    const external = await login(app, 'external');
    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/dashboard',
          headers: bearer(external),
        })
      ).statusCode,
    ).toBe(403);

    const internal = await login(app);
    const empty = await app.inject({
      method: 'GET',
      url: '/api/v1/dashboard?startDate=2000-01-01&endDate=2000-01-31',
      headers: bearer(internal),
    });
    expect(empty.statusCode).toBe(200);
    expect(empty.json<{ monthly: { ti: unknown[] } }>().monthly.ti).toHaveLength(0);
  });

  it('lists, filters, paginates, sorts, summarizes and exposes an unknown status safely', async () => {
    const token = await login(app);
    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/atendimentos?limit=2&page=1&sort=priority&direction=desc',
      headers: bearer(token),
    });
    expect(list.statusCode).toBe(200);
    expect(list.json<{ data: unknown[]; pagination: { limit: number } }>().pagination.limit).toBe(
      2,
    );

    const filtered = await app.inject({
      method: 'GET',
      url: '/api/v1/atendimentos?status=1&technicianId=unassigned&q=fixture',
      headers: bearer(token),
    });
    expect(
      filtered.json<{ data: { status: { code: number }; technician: unknown }[] }>().data,
    ).toSatisfy((rows: { status: { code: number }; technician: unknown }[]) =>
      rows.every((row) => row.status.code === 1 && row.technician === null),
    );

    const summary = await app.inject({
      method: 'GET',
      url: '/api/v1/atendimentos/resumo',
      headers: bearer(token),
    });
    expect(summary.json()).toMatchObject({ scheduled: 1, onHold: 1, concluded: 1 });

    const unknown = await detail(1007, token);
    expect(unknown.status).toMatchObject({ code: 2287, key: 'unknown' });
    expect(unknown.allowedActions).toEqual([]);
  });
});

describe('attendance mutations and concurrency', () => {
  it('opens, schedules and edits with relationship validation', async () => {
    const token = await login(app);
    const create = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos',
      headers: { ...bearer(token), ...idempotency('create') },
      payload: {
        clientId: 201,
        requesterId: 301,
        locationId: 401,
        type: 3,
        categoryId: 501,
        subcategoryId: 601,
        itemId: 701,
        level: 1,
        priority: 2,
        serviceMode: 1,
        description: '<strong>Novo fixture</strong>',
        technicianId: 107,
      },
    });
    expect(create.statusCode).toBe(201);
    const createdId = create.json<{ id: number }>().id;
    const created = await detail(createdId, token);
    expect(created.status.code).toBe(1);

    const patch = await app.inject({
      method: 'PATCH',
      url: `/api/v1/atendimentos/${String(createdId)}`,
      headers: { ...bearer(token), ...idempotency('patch') },
      payload: { version: created.version, priority: 4, description: 'Editado fixture' },
    });
    expect(patch.statusCode).toBe(200);
    const [historyRows] = await app.db.execute<TextRow[]>(
      `SELECT inter_desc AS description FROM interatividade
       WHERE inter_atd = ? ORDER BY inter_id ASC`,
      [createdId],
    );
    expect(historyRows.map((row) => row.description)).toEqual([
      'Registrou solicitação de Atendimento.',
      'Direcionou o atendimento para Tecnico Elegivel.',
      'Editou a Prioridade: <s>De: Média</s> para Urgente.',
      'Editou a Descrição de Abertura: <s>De: Novo fixture</s> para: Editado fixture.',
    ]);

    const invalid = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos',
      headers: { ...bearer(token), ...idempotency('invalid-relation') },
      payload: {
        clientId: 201,
        requesterId: 302,
        locationId: 401,
        type: 3,
        categoryId: 501,
        subcategoryId: 601,
        itemId: 701,
        level: 1,
        priority: 1,
        serviceMode: 1,
        description: 'Inválido',
      },
    });
    expect(invalid.statusCode).toBe(422);

    const scheduled = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos',
      headers: { ...bearer(token), ...idempotency('scheduled') },
      payload: {
        clientId: 201,
        requesterId: 301,
        locationId: 401,
        type: 3,
        categoryId: 501,
        subcategoryId: 601,
        itemId: 701,
        level: 1,
        priority: 1,
        serviceMode: 1,
        description: 'Agendado',
        scheduledFor: '2027-01-01T09:00:00-03:00',
      },
    });
    expect(scheduled.json<{ status: number }>().status).toBe(0);
    const scheduledId = scheduled.json<{ id: number }>().id;
    const [stored] = await app.db.execute<CreatedStorageRow[]>(
      `SELECT local AS localId, item AS itemId, tecnico AS technicianId,
              data_recorrencia AS recurrenceDate, vezes_reabrir AS intervalCode,
              vezes AS times, semana AS week
       FROM atendimentos WHERE id = ?`,
      [scheduledId],
    );
    expect(stored[0]).toMatchObject({
      localId: 401,
      itemId: 701,
      technicianId: 0,
      intervalCode: 0,
      times: 1,
      week: 0,
    });
    expect(stored[0]?.recurrenceDate).toBeInstanceOf(Date);
  });

  it('allows only one winner in a concurrent assume and rejects stale versions', async () => {
    const operator = await login(app);
    const administrator = await login(app, 'admin');
    const current = await detail(1009, operator);
    const request = (token: TokenResponse, suffix: string) =>
      app.inject({
        method: 'POST',
        url: '/api/v1/atendimentos/1009/assumir',
        headers: { ...bearer(token), ...idempotency(suffix) },
        payload: { version: current.version },
      });
    const responses = await Promise.all([
      request(operator, 'race-one'),
      request(administrator, 'race-two'),
    ]);
    expect(responses.map((response) => response.statusCode).sort()).toEqual([200, 409]);
  });

  it('validates routing, refusal, hold, duplicate hold, resume, conclude and finalize', async () => {
    const token = await login(app);

    const waiting = await detail(1002, token);
    const directed = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1002/direcionar',
      headers: { ...bearer(token), ...idempotency('direct') },
      payload: { version: waiting.version, technicianId: 107 },
    });
    expect(directed.statusCode).toBe(200);
    const refused = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1002/recusar',
      headers: { ...bearer(token), ...idempotency('refuse') },
      payload: {
        version: (await detail(1002, token)).version,
        reason: 'Recusa fixture',
      },
    });
    expect(refused.statusCode).toBe(200);

    const invalidTechnician = await detail(1009, token);
    expect(
      (
        await app.inject({
          method: 'POST',
          url: '/api/v1/atendimentos/1009/direcionar',
          headers: { ...bearer(token), ...idempotency('bad-tech') },
          payload: { version: invalidTechnician.version, technicianId: 108 },
        })
      ).statusCode,
    ).toBe(422);

    const execution = await detail(1003, token);
    const hold = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1003/esperas',
      headers: { ...bearer(token), ...idempotency('hold') },
      payload: {
        version: execution.version,
        reason: 'Aguardando fixture',
        cause: 'Terceiro',
        resumeAt: '2026-07-31T12:00:00-03:00',
      },
    });
    expect(hold.statusCode).toBe(200);
    const held = await detail(1003, token);
    expect(held.status.code).toBe(3);

    const duplicate = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1004/esperas',
      headers: { ...bearer(token), ...idempotency('duplicate-hold') },
      payload: {
        version: (await detail(1004, token)).version,
        reason: 'Duplicada',
        cause: 'Terceiro',
        resumeAt: '2026-07-31T12:00:00-03:00',
      },
    });
    expect(duplicate.statusCode).toBe(409);

    const resumed = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1004/retomar',
      headers: { ...bearer(token), ...idempotency('resume') },
      payload: { version: (await detail(1004, token)).version },
    });
    expect(resumed.statusCode).toBe(200);

    const resumeHeld = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1003/retomar',
      headers: { ...bearer(token), ...idempotency('resume-held') },
      payload: { version: held.version },
    });
    expect(resumeHeld.statusCode).toBe(200);

    const concluded = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1003/concluir',
      headers: { ...bearer(token), ...idempotency('conclude') },
      payload: {
        version: (await detail(1003, token)).version,
        description: 'Conclusão fixture',
      },
    });
    expect(concluded.statusCode).toBe(200);

    const finalized = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1006/finalizar',
      headers: { ...bearer(token), ...idempotency('finalize') },
      payload: {
        version: (await detail(1006, token)).version,
        description: 'Finalização fixture',
      },
    });
    expect(finalized.statusCode).toBe(200);
  });

  it('enforces idempotency and rolls back outbox on invalid transitions', async () => {
    const token = await login(app);
    const current = await detail(1009, token);
    const headers = { ...bearer(token), ...idempotency('same-key') };
    const first = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1009/assumir',
      headers,
      payload: { version: current.version },
    });
    expect(first.statusCode).toBe(200);
    const duplicate = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1009/assumir',
      headers,
      payload: { version: current.version },
    });
    expect(duplicate.statusCode).toBe(409);

    const [outbox] = await app.db.execute<CountRow[]>(
      "SELECT COUNT(*) AS total FROM api_outbox_events WHERE aggregate_id = '1009'",
    );
    expect(outbox[0]?.total).toBe(1);

    const invalid = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1005/assumir',
      headers: { ...bearer(token), ...idempotency('invalid-state') },
      payload: { version: (await detail(1005, token)).version },
    });
    expect(invalid.statusCode).toBe(409);
    const [rolledBack] = await app.db.execute<CountRow[]>(
      "SELECT COUNT(*) AS total FROM api_outbox_events WHERE aggregate_id = '1005'",
    );
    expect(rolledBack[0]?.total).toBe(0);
  });
});

describe('history and attachments', () => {
  it('creates and paginates sanitized history with mapped types', async () => {
    const token = await login(app);
    const interaction = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1003/interacoes',
      headers: { ...bearer(token), ...idempotency('interaction') },
      payload: { text: '<script>drop</script><strong>Mensagem segura</strong>' },
    });
    expect(interaction.statusCode).toBe(201);

    const history = await app.inject({
      method: 'GET',
      url: '/api/v1/atendimentos/1003/historico?limit=5',
      headers: bearer(token),
    });
    expect(history.statusCode).toBe(200);
    const body = history.json<{
      data: { id: number; type: { code: number; key: string }; description: string }[];
      nextCursor: number;
    }>();
    expect(body.data).toHaveLength(5);
    expect(body.data[0]?.description).toBe('Mensagem segura');
    expect(body.data.map((row) => row.type.key)).not.toContain('unknown');

    const next = await app.inject({
      method: 'GET',
      url: `/api/v1/atendimentos/1003/historico?limit=5&cursor=${String(body.nextCursor)}`,
      headers: bearer(token),
    });
    expect(next.statusCode).toBe(200);
    expect(next.json<{ data: { id: number }[] }>().data[0]?.id).toBeLessThan(body.nextCursor);
  });

  it('lists and downloads disk documents and BLOB images with authentication/scope', async () => {
    const token = await login(app);
    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/atendimentos/1003/anexos',
      headers: bearer(token),
    });
    expect(list.statusCode).toBe(200);
    expect(
      list
        .json<{ data: { id: string }[] }>()
        .data.map((row) => row.id)
        .sort(),
    ).toEqual(['document:1', 'image:1']);

    for (const attachmentId of ['document:1', 'image:1']) {
      const download = await app.inject({
        method: 'GET',
        url: `/api/v1/atendimentos/1003/anexos/${attachmentId}/download`,
        headers: bearer(token),
      });
      expect(download.statusCode).toBe(200);
      expect(download.rawPayload.length).toBeGreaterThan(4);
    }

    expect(
      (
        await app.inject({
          method: 'GET',
          url: '/api/v1/atendimentos/1003/anexos/document:1/download',
        })
      ).statusCode,
    ).toBe(401);
  });

  it('uploads, validates and deletes a protected attachment', async () => {
    const token = await login(app);
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nWQAAAAASUVORK5CYII=',
      'base64',
    );
    const valid = multipart('fixture.png', 'image/png', png);
    const uploaded = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1003/anexos',
      headers: { ...bearer(token), ...idempotency('upload'), ...valid.headers },
      payload: valid.payload,
    });
    expect(uploaded.statusCode).toBe(201);
    const attachmentId = uploaded.json<{ id: string }>().id;

    const filesBeforeConflict = await readdir(temporaryUploads);
    const conflicting = multipart('conflicting.png', 'image/png', png);
    const conflict = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1003/anexos',
      headers: { ...bearer(token), ...idempotency('upload'), ...conflicting.headers },
      payload: conflicting.payload,
    });
    expect(conflict.statusCode).toBe(409);
    expect(await readdir(temporaryUploads)).toEqual(filesBeforeConflict);

    const forbidden = multipart('../fixture.exe', 'application/octet-stream', png);
    const invalid = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1003/anexos',
      headers: { ...bearer(token), ...idempotency('bad-upload'), ...forbidden.headers },
      payload: forbidden.payload,
    });
    expect(invalid.statusCode).toBe(415);

    const oversized = multipart(
      'oversized.png',
      'image/png',
      Buffer.concat([png, Buffer.alloc(app.env.MAX_UPLOAD_SIZE)]),
    );
    const tooLarge = await app.inject({
      method: 'POST',
      url: '/api/v1/atendimentos/1003/anexos',
      headers: { ...bearer(token), ...idempotency('large-upload'), ...oversized.headers },
      payload: oversized.payload,
    });
    expect(tooLarge.statusCode).toBe(413);

    const removed = await app.inject({
      method: 'DELETE',
      url: `/api/v1/atendimentos/1003/anexos/${attachmentId}`,
      headers: { ...bearer(token), ...idempotency('delete-upload') },
    });
    expect(removed.statusCode).toBe(204);

    const files = await readFile(resolve(temporaryUploads, 'test-document.pdf'));
    expect(files.length).toBeGreaterThan(0);
  });
});

describe('RD expenses', () => {
  it('exposes RD only with logistica.rd and scopes rows to the owner', async () => {
    const token = await login(app);
    const me = await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: bearer(token) });
    expect(me.statusCode).toBe(200);
    expect(me.json<{ features: { rd: boolean } }>().features.rd).toBe(true);

    const list = await app.inject({
      method: 'GET',
      url: '/api/v1/rd?start=2000-01-01&end=2099-12-31',
      headers: bearer(token),
    });
    expect(list.statusCode).toBe(200);
    expect(list.json<{ data: { id: number }[] }>().data.map((item) => item.id)).toEqual([
      8002, 8001,
    ]);

    const outside = await app.inject({
      method: 'GET',
      url: '/api/v1/rd/8003',
      headers: bearer(token),
    });
    expect(outside.statusCode).toBe(404);

    const deniedToken = await login(app, 'denied');
    const denied = await app.inject({
      method: 'GET',
      url: '/api/v1/rd',
      headers: bearer(deniedToken),
    });
    expect(denied.statusCode).toBe(403);
  });

  it('creates, edits, uploads a PDF and deletes only an awaiting own expense', async () => {
    const token = await login(app);
    const metadata = await app.inject({
      method: 'GET',
      url: '/api/v1/rd/metadata',
      headers: bearer(token),
    });
    expect(metadata.statusCode).toBe(200);
    expect(metadata.json<{ categories: { id: number }[] }>().categories).toHaveLength(2);

    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/rd',
      headers: { ...bearer(token), ...idempotency('rd-create') },
      payload: {
        amount: 35.75,
        categoryId: 44,
        clientId: 201,
        pixTypeId: 1,
        pix: 'pix-fixture',
        remarks: 'Despesa criada pelo app',
      },
    });
    expect(created.statusCode).toBe(201);
    const expenseId = created.json<{ id: number }>().id;

    const edited = await app.inject({
      method: 'PATCH',
      url: `/api/v1/rd/${String(expenseId)}`,
      headers: { ...bearer(token), ...idempotency('rd-edit') },
      payload: {
        amount: 40.25,
        categoryId: 43,
        clientId: 201,
        pixTypeId: 1,
        pix: 'pix-alterado',
        remarks: 'Despesa atualizada',
      },
    });
    expect(edited.statusCode).toBe(200);
    expect(edited.json<{ amount: number }>().amount).toBe(40.25);

    const pdf = await readFile(
      resolve(process.cwd(), 'tests', 'fixtures', 'uploads', 'test-document.pdf'),
    );
    const upload = multipart('comprovante.pdf', 'application/pdf', pdf);
    const uploaded = await app.inject({
      method: 'POST',
      url: `/api/v1/rd/${String(expenseId)}/anexos`,
      headers: { ...bearer(token), ...idempotency('rd-upload'), ...upload.headers },
      payload: upload.payload,
    });
    expect(uploaded.statusCode).toBe(201);
    expect(uploaded.json<{ attachments: unknown[] }>().attachments).toHaveLength(1);

    const downloaded = await app.inject({
      method: 'GET',
      url: `/api/v1/rd/${String(expenseId)}/anexos/0/download`,
      headers: bearer(token),
    });
    expect(downloaded.statusCode).toBe(200);
    expect(downloaded.headers['content-type']).toContain('application/pdf');

    const removedAttachment = await app.inject({
      method: 'DELETE',
      url: `/api/v1/rd/${String(expenseId)}/anexos/0`,
      headers: { ...bearer(token), ...idempotency('rd-delete-file') },
    });
    expect(removedAttachment.statusCode).toBe(204);

    const removed = await app.inject({
      method: 'DELETE',
      url: `/api/v1/rd/${String(expenseId)}`,
      headers: { ...bearer(token), ...idempotency('rd-delete') },
    });
    expect(removed.statusCode).toBe(204);

    const gone = await app.inject({
      method: 'GET',
      url: `/api/v1/rd/${String(expenseId)}`,
      headers: bearer(token),
    });
    expect(gone.statusCode).toBe(404);
  });
});

describe('outbox processor', () => {
  it('claims once across concurrent workers and supports failure followed by retry', async () => {
    const id = randomUUID();
    const payload = JSON.stringify({
      notification: {
        channel: 'email',
        to: 'fixture@example.test',
        subject: 'Fixture',
        text: 'Synthetic event',
      },
    });
    await app.db.execute(
      `INSERT INTO api_outbox_events
       (id, idempotency_key, aggregate_type, aggregate_id, event_type, payload)
       VALUES (?, ?, 'attendance', '1003', 'fixture.notification', ?)`,
      [id, `vitest-worker-${id}`, payload],
    );

    let deliveries = 0;
    const deliver = (): Promise<void> => {
      deliveries += 1;
      return Promise.resolve();
    };
    const results = await Promise.all([
      processOutboxBatch(app.db, deliver),
      processOutboxBatch(app.db, deliver),
    ]);
    expect(results.reduce((total, result) => total + result.claimed, 0)).toBe(1);
    expect(deliveries).toBe(1);

    const failedId = randomUUID();
    await app.db.execute(
      `INSERT INTO api_outbox_events
       (id, idempotency_key, aggregate_type, aggregate_id, event_type, payload)
       VALUES (?, ?, 'attendance', '1003', 'fixture.retry', ?)`,
      [failedId, `vitest-worker-${failedId}`, payload],
    );
    const failed = await processOutboxBatch(app.db, () =>
      Promise.reject(new Error('synthetic SMTP failure')),
    );
    expect(failed.failed).toBe(1);

    const [afterFailure] = await app.db.execute<OutboxStateRow[]>(
      `SELECT attempts, processed_at IS NOT NULL AS processed, last_error AS lastError
       FROM api_outbox_events WHERE id = ?`,
      [failedId],
    );
    expect(afterFailure[0]).toMatchObject({
      attempts: 1,
      processed: 0,
      lastError: 'synthetic SMTP failure',
    });

    await app.db.execute('UPDATE api_outbox_events SET available_at = NOW(6) WHERE id = ?', [
      failedId,
    ]);
    const retried = await processOutboxBatch(app.db, deliver);
    expect(retried.processed).toBe(1);
    const [afterRetry] = await app.db.execute<OutboxStateRow[]>(
      `SELECT attempts, processed_at IS NOT NULL AS processed, last_error AS lastError
       FROM api_outbox_events WHERE id = ?`,
      [failedId],
    );
    expect(afterRetry[0]).toMatchObject({ attempts: 2, processed: 1, lastError: null });
  });
});
