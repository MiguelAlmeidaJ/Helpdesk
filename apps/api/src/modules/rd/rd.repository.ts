import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type { RdInput } from './rd.schemas.js';

export interface RdAttachment {
  url: string;
  nome: string;
}

export interface RdRow extends RowDataPacket {
  id: number;
  remarks: string;
  clientId: number | null;
  clientName: string;
  amount: string;
  categoryId: number;
  categoryName: string | null;
  createdAt: Date;
  updatedAt: Date | null;
  pix: string | null;
  pixTypeId: number | null;
  pixTypeName: string | null;
  status: number | null;
  attachmentsJson: string | null;
}

interface LookupRow extends RowDataPacket {
  id: number;
  name: string;
}

interface UserDefaultsRow extends RowDataPacket {
  pix: string | null;
  pixTypeId: number | null;
}

interface TotalsRow extends RowDataPacket {
  awaiting: string;
  approved: string;
  rejected: string;
  received: string;
}

const select = `
  SELECT r.id, r.remarks, r.clt_id AS clientId, r.cliente AS clientName,
         r.amount, r.category_id AS categoryId, c.nome AS categoryName,
         r.date_created AS createdAt, r.date_updated AS updatedAt,
         r.pix, r.pix_type AS pixTypeId, tk.name_type AS pixTypeName,
         r.status, r.anexos AS attachmentsJson
  FROM running_balance r
  LEFT JOIN categorias_subgrupo c ON c.id = r.category_id
  LEFT JOIN type_keys tk ON tk.id = r.pix_type`;

export class RdRepository {
  constructor(private readonly pool: Pool) {}

  async list(userId: number, start: string, end: string, limit: number, offset: number) {
    const [rows] = await this.pool.execute<RdRow[]>(
      `${select}
       WHERE r.user_id = ? AND r.aj = 1
         AND r.date_created BETWEEN ? AND CONCAT(?, ' 23:59:59')
       ORDER BY r.date_created DESC, r.id DESC LIMIT ? OFFSET ?`,
      [userId, start, end, limit, offset],
    );
    return rows;
  }

  async find(userId: number, id: number, connection: Pool | PoolConnection = this.pool) {
    const [rows] = await connection.execute<RdRow[]>(
      `${select} WHERE r.id = ? AND r.user_id = ? AND r.aj = 1 LIMIT 1`,
      [id, userId],
    );
    return rows[0] ?? null;
  }

  async totals(userId: number, start: string, end: string) {
    const [rows] = await this.pool.execute<TotalsRow[]>(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 1 THEN amount ELSE 0 END), 0) AS awaiting,
         COALESCE(SUM(CASE WHEN status = 2 THEN amount ELSE 0 END), 0) AS approved,
         COALESCE(SUM(CASE WHEN status = 3 AND date_created BETWEEN ? AND CONCAT(?, ' 23:59:59') THEN amount ELSE 0 END), 0) AS rejected,
         COALESCE(SUM(CASE WHEN status = 4 AND date_created BETWEEN ? AND CONCAT(?, ' 23:59:59') THEN amount ELSE 0 END), 0) AS received
       FROM running_balance WHERE user_id = ? AND aj = 1`,
      [start, end, start, end, userId],
    );
    return rows[0] ?? { awaiting: '0', approved: '0', rejected: '0', received: '0' };
  }

  async categories() {
    const [rows] = await this.pool.execute<LookupRow[]>(
      `SELECT id, nome AS name FROM categorias_subgrupo
       WHERE status = 1 AND aplicavel IN ('Ambos', 'RD') ORDER BY nome`,
    );
    return rows;
  }

  async pixTypes() {
    const [rows] = await this.pool.execute<LookupRow[]>(
      'SELECT id, name_type AS name FROM type_keys ORDER BY id',
    );
    return rows;
  }

  async userDefaults(userId: number) {
    const [rows] = await this.pool.execute<UserDefaultsRow[]>(
      'SELECT chavepix AS pix, pix_type AS pixTypeId FROM usuarios WHERE user_id = ? LIMIT 1',
      [userId],
    );
    return rows[0] ?? { pix: null, pixTypeId: null };
  }

  async clients(q: string, limit: number, offset: number) {
    const [rows] = await this.pool.execute<LookupRow[]>(
      `SELECT clt_id AS id, clt_nomef AS name FROM clientes
       WHERE clt_sts = 1 AND (? = '' OR clt_nomef LIKE ?)
       ORDER BY clt_nomef LIMIT ? OFFSET ?`,
      [q, `%${q}%`, limit, offset],
    );
    return rows;
  }

  async validateReferences(input: RdInput, connection: PoolConnection): Promise<string> {
    const [clients] = await connection.execute<LookupRow[]>(
      'SELECT clt_id AS id, clt_nomef AS name FROM clientes WHERE clt_id = ? AND clt_sts = 1 LIMIT 1',
      [input.clientId],
    );
    if (!clients[0]) return '';
    const [categories] = await connection.execute<LookupRow[]>(
      `SELECT id, nome AS name FROM categorias_subgrupo
       WHERE id = ? AND status = 1 AND aplicavel IN ('Ambos', 'RD') LIMIT 1`,
      [input.categoryId],
    );
    if (!categories[0]) return '';
    const [pixTypes] = await connection.execute<LookupRow[]>(
      'SELECT id, name_type AS name FROM type_keys WHERE id = ? LIMIT 1',
      [input.pixTypeId],
    );
    return pixTypes[0] ? clients[0].name : '';
  }

  async create(connection: PoolConnection, userId: number, input: RdInput, clientName: string) {
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO running_balance
       (remarks, clt_id, cliente, amount, user_id, category_id, pix_type, pix, anexos, status, aj)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 1, 1)`,
      [
        input.remarks,
        input.clientId,
        clientName,
        input.amount,
        userId,
        input.categoryId,
        input.pixTypeId,
        input.pix,
      ],
    );
    return result.insertId;
  }

  async update(
    connection: PoolConnection,
    userId: number,
    id: number,
    input: RdInput,
    clientName: string,
  ) {
    const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE running_balance SET remarks = ?, clt_id = ?, cliente = ?, amount = ?,
       category_id = ?, pix_type = ?, pix = ?, date_updated = NOW()
       WHERE id = ? AND user_id = ? AND aj = 1 AND status = 1`,
      [
        input.remarks,
        input.clientId,
        clientName,
        input.amount,
        input.categoryId,
        input.pixTypeId,
        input.pix,
        id,
        userId,
      ],
    );
    return result.affectedRows;
  }

  async remove(connection: PoolConnection, userId: number, id: number) {
    const [result] = await connection.execute<ResultSetHeader>(
      'DELETE FROM running_balance WHERE id = ? AND user_id = ? AND aj = 1 AND status = 1',
      [id, userId],
    );
    return result.affectedRows;
  }

  async setAttachments(
    connection: PoolConnection,
    userId: number,
    id: number,
    attachments: RdAttachment[],
  ) {
    const [result] = await connection.execute<ResultSetHeader>(
      `UPDATE running_balance SET anexos = ?, date_updated = NOW()
       WHERE id = ? AND user_id = ? AND aj = 1 AND status = 1`,
      [attachments.length ? JSON.stringify(attachments) : null, id, userId],
    );
    return result.affectedRows;
  }
}
