import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

export type RecurrencePeriod = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

interface RecurrenceRow extends RowDataPacket {
  recurrenceId: number;
  modelId: number;
  period: RecurrencePeriod;
  nextAt: Date;
  quantityMode: 'fixa' | 'continua';
  remaining: number;
  clientId: number;
  requesterId: number;
  locationId: number;
  type: number;
  categoryId: number;
  subcategoryId: number;
  itemId: number;
  level: number;
  priority: number;
  serviceMode: number;
  description: string;
  week: number | null;
}

function addMonths(value: Date, months: number): Date {
  const result = new Date(value);
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + months);
  result.setDate(Math.min(day, new Date(result.getFullYear(), result.getMonth() + 1, 0).getDate()));
  return result;
}

export function calculateNextRecurrence(
  value: Date,
  period: RecurrencePeriod,
  configuredWeek?: number | null,
): Date {
  const result = new Date(value);
  if (period === 1) result.setDate(result.getDate() + 1);
  else if (period === 6) result.setDate(result.getDate() + 7);
  else if (period === 2) return addMonths(result, 1);
  else if (period === 3) return addMonths(result, 3);
  else if (period === 4) return addMonths(result, 6);
  else if (period === 5) return addMonths(result, 12);
  else if (period === 8) {
    do result.setDate(result.getDate() + 1);
    while (result.getDay() === 0 || result.getDay() === 6);
  } else {
    const weekday = result.getDay();
    const week = configuredWeek && configuredWeek > 0 ? Math.min(configuredWeek, 5) : 0;
    const nextMonth = new Date(
      result.getFullYear(),
      result.getMonth() + 1,
      1,
      result.getHours(),
      result.getMinutes(),
      result.getSeconds(),
    );
    if (week === 0) {
      nextMonth.setMonth(nextMonth.getMonth() + 1, 0);
      while (nextMonth.getDay() !== weekday) nextMonth.setDate(nextMonth.getDate() - 1);
    } else {
      while (nextMonth.getDay() !== weekday) nextMonth.setDate(nextMonth.getDate() + 1);
      nextMonth.setDate(nextMonth.getDate() + (week - 1) * 7);
      if (nextMonth.getMonth() !== (result.getMonth() + 1) % 12) {
        nextMonth.setDate(nextMonth.getDate() - 7);
      }
    }
    return nextMonth;
  }
  return result;
}

export async function registerRecurrence(
  connection: PoolConnection,
  input: {
    modelId: number;
    name: string;
    clientId: number;
    period: RecurrencePeriod;
    nextAt: string;
    mode: 'fixed' | 'continuous';
    times?: number;
    userId: number;
  },
): Promise<void> {
  const continuous = input.mode === 'continuous';
  const quantity = continuous ? 999 : (input.times ?? 1);
  await connection.execute(
    `INSERT INTO atendimento_recorrencias
     (atendimento_modelo_id, nome, cliente_id, periodo, proxima_reabertura,
      quantidade_modo, quantidade_total, quantidade_restante, ativo, criado_por, atualizado_por)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
     ON DUPLICATE KEY UPDATE nome = VALUES(nome), cliente_id = VALUES(cliente_id),
       periodo = VALUES(periodo), proxima_reabertura = VALUES(proxima_reabertura),
       quantidade_modo = VALUES(quantidade_modo), quantidade_total = VALUES(quantidade_total),
       quantidade_restante = VALUES(quantidade_restante), ativo = 1,
       atualizado_por = VALUES(atualizado_por)`,
    [
      input.modelId,
      input.name.slice(0, 180),
      input.clientId,
      input.period,
      new Date(input.nextAt),
      continuous ? 'continua' : 'fixa',
      continuous ? null : quantity,
      quantity,
      input.userId,
      input.userId,
    ],
  );
}

async function processRow(connection: PoolConnection, row: RecurrenceRow): Promise<boolean> {
  const next = calculateNextRecurrence(row.nextAt, row.period, row.week);
  const [claim] = await connection.execute<ResultSetHeader>(
    `UPDATE atendimento_recorrencias
     SET proxima_reabertura = ?,
       ativo = CASE WHEN quantidade_modo = 'fixa' AND quantidade_restante <= 1 THEN 0 ELSE ativo END,
       quantidade_restante = CASE WHEN quantidade_modo = 'continua' THEN 999
                                  ELSE GREATEST(quantidade_restante - 1, 0) END
     WHERE id = ? AND ativo = 1
       AND (quantidade_modo = 'continua' OR quantidade_restante > 0)
       AND proxima_reabertura = ?`,
    [next, row.recurrenceId, row.nextAt],
  );
  if (claim.affectedRows !== 1) return false;

  const [created] = await connection.execute<ResultSetHeader>(
    `INSERT INTO atendimentos
     (cliente, pessoa, local, tipo, categoria, subcategoria, item, nivel, prioridade,
      forma, desc_abertura, abertura, tecnico, reincidente, status, recorrente,
      data_recorrencia, vezes_reabrir, vezes, semana)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 1, 1, NULL, 0, 0, ?)`,
    [
      row.clientId, row.requesterId, row.locationId, row.type, row.categoryId,
      row.subcategoryId, row.itemId, row.level, row.priority, row.serviceMode,
      row.description, row.nextAt, row.week ?? 0,
    ],
  );
  await connection.execute(
    `INSERT INTO interatividade
     (inter_tipo, inter_atd, inter_user, inter_data, inter_desc)
     VALUES (1, ?, 1, ?, ?)`,
    [created.insertId, row.nextAt, 'Chamado aberto automaticamente conforme regra de recorrencia.'],
  );
  return true;
}

export async function processDueRecurrences(pool: Pool): Promise<number> {
  const connection = await pool.getConnection();
  let locked = false;
  try {
    const [lockRows] = await connection.query<RowDataPacket[]>(
      `SELECT GET_LOCK('n3ti_atd_recorrencias', 5) AS acquired`,
    );
    locked = Number(lockRows[0]?.['acquired']) === 1;
    if (!locked) return 0;
    const [rows] = await connection.execute<RecurrenceRow[]>(
      `SELECT r.id AS recurrenceId, r.atendimento_modelo_id AS modelId,
        r.periodo AS period, r.proxima_reabertura AS nextAt,
        r.quantidade_modo AS quantityMode, r.quantidade_restante AS remaining,
        r.cliente_id AS clientId, a.pessoa AS requesterId, a.local AS locationId,
        a.tipo AS type, a.categoria AS categoryId, a.subcategoria AS subcategoryId,
        a.item AS itemId, a.nivel AS level, a.prioridade AS priority,
        a.forma AS serviceMode, a.desc_abertura AS description, a.semana AS week
       FROM atendimento_recorrencias r
       INNER JOIN atendimentos a ON a.id = r.atendimento_modelo_id
       WHERE r.ativo = 1 AND r.proxima_reabertura <= NOW()
         AND (r.quantidade_modo = 'continua' OR r.quantidade_restante > 0)
       ORDER BY r.proxima_reabertura, r.id`,
    );
    let created = 0;
    for (const row of rows) {
      await connection.beginTransaction();
      try {
        if (await processRow(connection, row)) created += 1;
        await connection.commit();
      } catch (error) {
        await connection.rollback();
        throw error;
      }
    }
    return created;
  } finally {
    if (locked) await connection.query(`SELECT RELEASE_LOCK('n3ti_atd_recorrencias')`);
    connection.release();
  }
}
