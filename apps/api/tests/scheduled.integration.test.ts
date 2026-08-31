import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Pool, RowDataPacket } from 'mysql2/promise';
import { createPool } from '../src/database/pool.js';
import { processDueScheduledAttendances } from '../src/scheduling/scheduled-processor.js';
import { resetDatabase, testEnv } from './helpers/integration.js';

interface StatusRow extends RowDataPacket { id: number; status: number }

describe('scheduled attendance worker', () => {
  let pool: Pool;
  beforeAll(async () => {
    pool = createPool(testEnv);
    await resetDatabase(pool);
  });
  afterAll(async () => pool.end());

  it('activates due records once and keeps future records scheduled', async () => {
    await pool.execute("UPDATE atendimentos SET status = 0, abertura = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE id = 1001");
    await pool.execute("UPDATE atendimentos SET status = 0, abertura = DATE_ADD(NOW(), INTERVAL 1 HOUR) WHERE id = 1002");
    expect(await processDueScheduledAttendances(pool)).toBe(1);
    expect(await processDueScheduledAttendances(pool)).toBe(0);
    const [rows] = await pool.query<StatusRow[]>(
      'SELECT id, status FROM atendimentos WHERE id IN (1001, 1002) ORDER BY id',
    );
    expect(rows.map((row) => [row.id, row.status])).toEqual([[1001, 1], [1002, 0]]);
    const [history] = await pool.query<RowDataPacket[]>(
      "SELECT COUNT(1) AS total FROM interatividade WHERE inter_atd = 1001 AND inter_desc LIKE 'Atendimento agendado ativado%'",
    );
    expect(history[0]?.['total']).toBe(1);
  });
});
