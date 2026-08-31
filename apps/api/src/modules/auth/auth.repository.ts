import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';

export interface User {
  id: number;
  name: string;
  login: string;
  email: string | null;
  passwordHash: string;
  type: number;
  functionCode: number;
  active: boolean;
}

interface UserRow extends RowDataPacket {
  user_id: number;
  user_nome: string;
  user_login: string | null;
  user_mail: string | null;
  user_pass: string | null;
  tipo_usuario: number | null;
  user_funcao: number | null;
  user_sts: number;
}

interface PermissionRow extends RowDataPacket {
  slug: string;
}

interface ClientRow extends RowDataPacket {
  cliente_id: number;
}

interface SessionRow extends RowDataPacket {
  id: string;
  family_id: string;
  user_id: number;
  refresh_token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
  replaced_by_id: string | null;
  device_name: string | null;
}

const USER_COLUMNS = `
  u.user_id, u.user_nome, u.user_login, u.user_mail, u.user_pass,
  u.tipo_usuario, u.user_funcao, u.user_sts`;

function mapUser(row: UserRow): User {
  const email = row.user_mail?.trim();
  return {
    id: row.user_id,
    name: row.user_nome,
    login: row.user_login?.trim() ?? '',
    email: email ?? null,
    passwordHash: row.user_pass ?? '',
    type: row.tipo_usuario ?? 1,
    functionCode: row.user_funcao ?? 0,
    active: row.user_sts === 1,
  };
}

export class AuthRepository {
  constructor(private readonly pool: Pool) {}

  async findByIdentifier(identifier: string): Promise<User | null> {
    const [rows] = await this.pool.execute<UserRow[]>(
      `SELECT ${USER_COLUMNS} FROM usuarios u
       WHERE (u.user_login = ? OR LOWER(u.user_mail) = LOWER(?)) LIMIT 1`,
      [identifier, identifier],
    );
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async findById(id: number): Promise<User | null> {
    const [rows] = await this.pool.execute<UserRow[]>(
      `SELECT ${USER_COLUMNS} FROM usuarios u WHERE u.user_id = ? LIMIT 1`,
      [id],
    );
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async allUsers(afterId = 0, limit = 500): Promise<User[]> {
    const [rows] = await this.pool.execute<UserRow[]>(
      `SELECT ${USER_COLUMNS} FROM usuarios u
       WHERE u.user_id > ? ORDER BY u.user_id LIMIT ?`,
      [afterId, limit],
    );
    return rows.map(mapUser);
  }

  async permissions(userId: number): Promise<Set<string>> {
    const [rows] = await this.pool.execute<PermissionRow[]>(
      `SELECT DISTINCT p.slug
       FROM permissions p
       WHERE (
         EXISTS (
           SELECT 1 FROM user_roles ur
           INNER JOIN role_permissions rp ON rp.role_id = ur.role_id
           WHERE ur.user_id = ? AND rp.permission_id = p.id
         )
         OR EXISTS (
           SELECT 1 FROM user_permissions up
           WHERE up.user_id = ? AND up.permission_id = p.id AND up.effect = 'allow'
         )
       )
       AND NOT EXISTS (
         SELECT 1 FROM user_permissions up
         WHERE up.user_id = ? AND up.permission_id = p.id AND up.effect = 'deny'
       )`,
      [userId, userId, userId],
    );
    return new Set(rows.map((row) => row.slug));
  }

  async clientIds(userId: number): Promise<number[]> {
    const [rows] = await this.pool.execute<ClientRow[]>(
      'SELECT cu.cliente_id FROM clientes_usuarios cu WHERE cu.usuario_id = ?',
      [userId],
    );
    return rows.map((row) => row.cliente_id);
  }

  async sessionIsActive(sessionId: string, userId: number): Promise<boolean> {
    const [rows] = await this.pool.execute<CountRow[]>(
      `SELECT COUNT(1) AS total FROM api_sessions
       WHERE id = ? AND user_id = ? AND revoked_at IS NULL AND expires_at > NOW(6)`,
      [sessionId, userId],
    );
    return (rows[0]?.total ?? 0) === 1;
  }

  async insertSession(
    connection: PoolConnection,
    session: {
      id: string;
      familyId: string;
      userId: number;
      tokenHash: string;
      expiresAt: Date;
      deviceName?: string;
      userAgent?: string;
      ip?: string;
    },
  ): Promise<void> {
    await connection.execute(
      `INSERT INTO api_sessions
       (id, family_id, user_id, refresh_token_hash, expires_at, device_name, user_agent, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        session.id,
        session.familyId,
        session.userId,
        session.tokenHash,
        session.expiresAt,
        session.deviceName ?? null,
        session.userAgent ?? null,
        session.ip ?? null,
      ],
    );
  }

  async lockSession(connection: PoolConnection, id: string): Promise<SessionRow | null> {
    const [rows] = await connection.execute<SessionRow[]>(
      `SELECT id, family_id, user_id, refresh_token_hash, expires_at, revoked_at,
              replaced_by_id, device_name
       FROM api_sessions WHERE id = ? FOR UPDATE`,
      [id],
    );
    return rows[0] ?? null;
  }

  async rotateSession(
    connection: PoolConnection,
    oldId: string,
    replacement: Parameters<AuthRepository['insertSession']>[1],
  ): Promise<void> {
    await this.insertSession(connection, replacement);
    await connection.execute(
      `UPDATE api_sessions SET revoked_at = NOW(6), revoke_reason = 'rotated',
       replaced_by_id = ?, last_used_at = NOW(6) WHERE id = ? AND revoked_at IS NULL`,
      [replacement.id, oldId],
    );
  }

  async revokeSession(id: string, userId: number, reason = 'logout'): Promise<void> {
    await this.pool.execute(
      `UPDATE api_sessions SET revoked_at = NOW(6), revoke_reason = ?
       WHERE id = ? AND user_id = ? AND revoked_at IS NULL`,
      [reason, id, userId],
    );
  }

  async revokeAll(userId: number, reason = 'logout_all'): Promise<void> {
    await this.pool.execute(
      `UPDATE api_sessions SET revoked_at = NOW(6), revoke_reason = ?
       WHERE user_id = ? AND revoked_at IS NULL`,
      [reason, userId],
    );
  }

  async revokeFamily(connection: PoolConnection, familyId: string): Promise<void> {
    await connection.execute(
      `UPDATE api_sessions SET revoked_at = NOW(6), revoke_reason = 'refresh_reuse'
       WHERE family_id = ? AND revoked_at IS NULL`,
      [familyId],
    );
  }
}

interface CountRow extends RowDataPacket {
  total: number;
}
