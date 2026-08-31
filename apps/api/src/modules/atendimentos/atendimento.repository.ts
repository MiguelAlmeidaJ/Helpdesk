import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { AuthContext } from '../../shared/security/authorization.js';
import { sqlClientScope } from '../../shared/security/authorization.js';

export const VERSION_SQL =
  "CRC32(CONCAT_WS('|', a.status, COALESCE(a.tecnico, 0), a.abertura, COALESCE(a.fechamento, ''), COALESCE(a.pessoa, 0), COALESCE(a.tipo, 0), COALESCE(a.categoria, 0), COALESCE(a.subcategoria, 0), COALESCE(a.item, 0), COALESCE(a.nivel, 0), COALESCE(a.prioridade, 0), COALESCE(a.forma, 0), COALESCE(a.desc_abertura, ''), COALESCE(a.desc_fechamento, '')))";

export interface AtendimentoRow extends RowDataPacket {
  id: number;
  clientId: number;
  clientName: string;
  clientCorporateName: string | null;
  clientTaxId: string | null;
  requesterId: number | null;
  requesterName: string | null;
  requesterPhone: string | null;
  requesterEmail: string | null;
  locationId: number | null;
  locationName: string | null;
  locationAddress: string | null;
  summary: string;
  closingDescription: string | null;
  openedAt: Date;
  closedAt: Date | null;
  type: number;
  categoryId: number | null;
  categoryName: string | null;
  subcategoryId: number | null;
  subcategoryName: string | null;
  itemId: number | null;
  itemName: string | null;
  level: number;
  priority: number | null;
  serviceMode: number;
  technicianId: number | null;
  technicianName: string | null;
  technicianFeedbackLink: string | null;
  statusCode: number;
  incidentRecurrence: number;
  version: number;
  slaMinutes: number;
  closedHoldSeconds: number;
  bellMinutes: number;
  alertAttentionMinutes: number;
  alertWarningMinutes: number;
  alertCriticalMinutes: number;
  slaOrder: number;
  attachmentCount: number;
}

export interface HistoryRow extends RowDataPacket {
  id: number;
  authorId: number;
  author: string | null;
  occurredAt: Date;
  typeCode: number;
  description: string;
}

interface StatusCountRow extends RowDataPacket {
  statusCode: number;
  total: number;
}

export interface ListFilters {
  id?: number | undefined;
  q?: string | undefined;
  status?: number | undefined;
  clientId?: number | undefined;
  requesterId?: number | undefined;
  technicianId?: number | 'me' | 'unassigned' | undefined;
  type?: number | undefined;
  openedFrom?: string | undefined;
  openedTo?: string | undefined;
  page: number;
  limit: number;
  sort:
    | 'id'
    | 'client'
    | 'openedAt'
    | 'level'
    | 'priority'
    | 'serviceMode'
    | 'technician'
    | 'status'
    | 'sla';
  direction: 'asc' | 'desc';
}

const SORTS = {
  id: 'a.id',
  client: 'c.clt_nomef',
  openedAt: 'a.abertura',
  level: 'a.nivel',
  serviceMode: 'a.forma',
  technician: 'u.user_nome',
  status: 'a.status',
  priority: 'a.prioridade',
  sla: 'slaOrder',
} as const;

const BELL_MINUTES_SQL = `COALESCE(TIMESTAMPDIFF(MINUTE,
  CASE WHEN a.subcategoria = 97 THEN
    (SELECT MAX(ix.inter_data) FROM interatividade ix
     WHERE ix.inter_atd = a.id AND ix.inter_tipo > 0)
  ELSE
    (SELECT MAX(ix.inter_data) FROM interatividade ix
     WHERE ix.inter_atd = a.id AND ix.inter_tipo IN (1, 6))
  END, NOW()), 0)`;

const BELL_ORDER_SQL = `CASE
  WHEN ${BELL_MINUTES_SQL} >= COALESCE(cfg.sla_n3, 0) THEN 0
  WHEN ${BELL_MINUTES_SQL} >= COALESCE(cfg.sla_n2, 0) THEN 1
  WHEN ${BELL_MINUTES_SQL} >= COALESCE(cfg.sla_n1, 0) THEN 2
  ELSE 3 END`;

const SELECT_COLUMNS = `
 a.id, a.cliente AS clientId, COALESCE(c.clt_nomef, c.clt_nomer) AS clientName,
 c.clt_nomer AS clientCorporateName, c.clt_cnpj AS clientTaxId,
 a.pessoa AS requesterId, p.pessoa_nom AS requesterName,
 p.pessoa_tel AS requesterPhone, p.pessoa_mail AS requesterEmail,
 a.local AS locationId, l.local_nom AS locationName,
 CONCAT_WS(', ', l.local_end, l.local_city, l.local_uf) AS locationAddress,
 a.desc_abertura AS summary, a.desc_fechamento AS closingDescription,
 a.abertura AS openedAt, a.fechamento AS closedAt, a.tipo AS type,
 a.categoria AS categoryId, ca.cat_nome AS categoryName,
 a.subcategoria AS subcategoryId, sc.scat_nome AS subcategoryName,
 a.item AS itemId, i.itens_nome AS itemName, a.nivel AS level,
 a.prioridade AS priority, a.forma AS serviceMode,
 NULLIF(a.tecnico, 0) AS technicianId, u.user_nome AS technicianName,
 u.link AS technicianFeedbackLink,
 a.status AS statusCode, a.reincidente AS incidentRecurrence, ${VERSION_SQL} AS version,
 CASE
   WHEN a.nivel <= 1 THEN cfg.sla_n1 WHEN a.nivel = 2 THEN cfg.sla_n2
   WHEN a.nivel = 3 THEN cfg.sla_n3 WHEN a.nivel = 4 THEN cfg.sla_n4
   WHEN a.nivel = 5 THEN cfg.sla_n5 WHEN a.nivel = 6 THEN cfg.sla_n12
   ELSE cfg.sla_n1
 END AS slaMinutes,
 COALESCE((SELECT SUM(TIMESTAMPDIFF(SECOND, e.espera_start, e.espera_end))
           FROM espera e WHERE e.espera_atd = a.id AND e.espera_end IS NOT NULL), 0)
           AS closedHoldSeconds,
 ${BELL_MINUTES_SQL} AS bellMinutes,
 cfg.sla_n1 AS alertAttentionMinutes, cfg.sla_n2 AS alertWarningMinutes,
 cfg.sla_n3 AS alertCriticalMinutes,
 CASE
   WHEN a.status = 1 THEN 0
   WHEN a.status = 2 THEN 1 + (${BELL_ORDER_SQL})
   WHEN a.status = 5 THEN 10
   WHEN a.status = 3 THEN 11
   WHEN a.status = 4 THEN 12
   WHEN a.status = 0 THEN 13
   ELSE 14
 END AS slaOrder,
 ((SELECT COUNT(1) FROM documentos d WHERE d.atd_id = a.id) +
  (SELECT COUNT(1) FROM imagens im WHERE im.atd_id = a.id)) AS attachmentCount`;

const JOINS = `
 INNER JOIN clientes c ON c.clt_id = a.cliente
 LEFT JOIN pessoas p ON p.pessoa_id = a.pessoa
 LEFT JOIN locais l ON l.local_id = a.local
 LEFT JOIN categorias ca ON ca.cat_id = a.categoria
 LEFT JOIN subcategorias sc ON sc.scat_id = a.subcategoria
 LEFT JOIN itens i ON i.itens_id = a.item
 LEFT JOIN usuarios u ON u.user_id = a.tecnico
 LEFT JOIN configuracao cfg ON cfg.id = (SELECT MIN(cfg0.id) FROM configuracao cfg0)`;

export class AtendimentoRepository {
  constructor(private readonly pool: Pool) {}

  async list(auth: AuthContext, filters: ListFilters): Promise<AtendimentoRow[]> {
    const scope = sqlClientScope(auth, 'a.cliente');
    const conditions = [scope.sql];
    const values: (string | number)[] = [...scope.values];
    const add = (sql: string, ...parameters: (string | number)[]) => {
      conditions.push(sql);
      values.push(...parameters);
    };
    if (filters.id !== undefined) add('a.id = ?', filters.id);
    if (filters.q)
      add(
        `(CAST(a.id AS CHAR) LIKE ?
          OR COALESCE(c.clt_nomef, '') LIKE ?
          OR COALESCE(c.clt_nomer, '') LIKE ?
          OR COALESCE(p.pessoa_nom, '') LIKE ?
          OR COALESCE(p.pessoa_mail, '') LIKE ?
          OR COALESCE(u.user_nome, '') LIKE ?
          OR a.desc_abertura LIKE ?
          OR COALESCE(a.desc_fechamento, '') LIKE ?)`,
        `%${filters.q}%`,
        `%${filters.q}%`,
        `%${filters.q}%`,
        `%${filters.q}%`,
        `%${filters.q}%`,
        `%${filters.q}%`,
        `%${filters.q}%`,
        `%${filters.q}%`,
      );
    if (filters.status !== undefined) add('a.status = ?', filters.status);
    else conditions.push('a.status IN (1, 2, 3, 5)');
    if (filters.clientId !== undefined) add('a.cliente = ?', filters.clientId);
    if (filters.requesterId !== undefined) add('a.pessoa = ?', filters.requesterId);
    if (filters.technicianId === 'me') add('a.tecnico = ?', auth.userId);
    else if (filters.technicianId === 'unassigned') conditions.push('COALESCE(a.tecnico, 0) = 0');
    else if (typeof filters.technicianId === 'number') add('a.tecnico = ?', filters.technicianId);
    if (filters.type !== undefined) add('a.tipo = ?', filters.type);
    else conditions.push('a.tipo IN (0, 1, 2, 3, 4, 5, 6)');
    if (filters.openedFrom) add('a.abertura >= ?', filters.openedFrom);
    if (filters.openedTo) add('a.abertura < DATE_ADD(?, INTERVAL 1 DAY)', filters.openedTo);
    values.push(filters.limit, (filters.page - 1) * filters.limit);
    const [rows] = await this.pool.execute<AtendimentoRow[]>(
      `SELECT ${SELECT_COLUMNS}
       FROM atendimentos a ${JOINS}
       WHERE ${conditions.join(' AND ')}
       ORDER BY ${SORTS[filters.sort]} ${filters.direction.toUpperCase()}, a.id ASC
       LIMIT ? OFFSET ?`,
      values,
    );
    return rows;
  }

  async find(auth: AuthContext, id: number): Promise<AtendimentoRow | null> {
    const scope = sqlClientScope(auth, 'a.cliente');
    const [rows] = await this.pool.execute<AtendimentoRow[]>(
      `SELECT ${SELECT_COLUMNS}
       FROM atendimentos a ${JOINS}
       WHERE a.id = ? AND ${scope.sql} LIMIT 1`,
      [id, ...scope.values],
    );
    return rows[0] ?? null;
  }

  async statusCounts(auth: AuthContext): Promise<Record<number, number>> {
    const scope = sqlClientScope(auth, 'a.cliente');
    const [rows] = await this.pool.execute<StatusCountRow[]>(
      `SELECT a.status AS statusCode, COUNT(1) AS total
       FROM atendimentos a
       WHERE ${scope.sql} AND a.status IN (0, 1, 2, 3, 4, 5)
       GROUP BY a.status`,
      scope.values,
    );
    return Object.fromEntries(rows.map((row) => [row.statusCode, row.total]));
  }

  async historyPage(
    atendimentoId: number,
    cursor: number | undefined,
    limit: number,
  ): Promise<HistoryRow[]> {
    const cursorSql = cursor ? 'AND it.inter_id < ?' : '';
    const values: number[] = [atendimentoId];
    if (cursor) values.push(cursor);
    values.push(limit);
    const [rows] = await this.pool.execute<HistoryRow[]>(
      `SELECT it.inter_id AS id, it.inter_user AS authorId, u.user_nome AS author,
              it.inter_data AS occurredAt, it.inter_tipo AS typeCode,
              it.inter_desc AS description
       FROM interatividade it
       LEFT JOIN usuarios u ON u.user_id = it.inter_user
       WHERE it.inter_atd = ? ${cursorSql}
       ORDER BY it.inter_id DESC LIMIT ?`,
      values,
    );
    return rows;
  }

  async lock(
    connection: PoolConnection,
    auth: AuthContext,
    id: number,
  ): Promise<AtendimentoRow | null> {
    const scope = sqlClientScope(auth, 'a.cliente');
    const [rows] = await connection.execute<AtendimentoRow[]>(
      `SELECT ${SELECT_COLUMNS}
       FROM atendimentos a ${JOINS}
       WHERE a.id = ? AND ${scope.sql} FOR UPDATE`,
      [id, ...scope.values],
    );
    return rows[0] ?? null;
  }

  async updateStatus(
    connection: PoolConnection,
    id: number,
    oldStatus: number,
    newStatus: number,
    technicianId?: number | null,
  ): Promise<boolean> {
    const technicianSql = technicianId === undefined ? '' : ', tecnico = ?';
    const values =
      technicianId === undefined
        ? [newStatus, id, oldStatus]
        : [newStatus, technicianId, id, oldStatus];
    const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE atendimentos SET status = ?${technicianSql}
       WHERE id = ? AND status = ?`,
      values,
    );
    return result.affectedRows === 1;
  }

  async history(
    connection: PoolConnection,
    atendimentoId: number,
    userId: number,
    type: number,
    description: string,
  ): Promise<number> {
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO interatividade (inter_atd, inter_user, inter_tipo, inter_desc, inter_data)
       VALUES (?, ?, ?, ?, NOW())`,
      [atendimentoId, userId, type, description],
    );
    return result.insertId;
  }

  async outbox(
    connection: PoolConnection,
    event: { id: string; key: string; aggregateId: number; type: string; payload: string },
  ): Promise<void> {
    await connection.execute(
      `INSERT INTO api_outbox_events
       (id, idempotency_key, aggregate_type, aggregate_id, event_type, payload)
       VALUES (?, ?, 'atendimento', ?, ?, ?)`,
      [event.id, event.key, String(event.aggregateId), event.type, event.payload],
    );
  }
}
