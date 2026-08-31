import type { Pool, PoolConnection, RowDataPacket } from 'mysql2/promise';
import type { User } from './auth.repository.js';

export interface AuthV2User {
  id: number;
  legacyUserId: number;
  name: string;
  login: string;
  email: string | null;
  passwordHash: string;
  type: number;
  functionCode: number;
  active: boolean;
}

interface UserRow extends RowDataPacket {
  id: number;
  legacy_user_id: number;
  name: string;
  login: string;
  email: string | null;
  password_hash: string;
  legacy_user_type: number;
  legacy_function_code: number;
  active: number;
}

export interface V2SessionRow extends RowDataPacket {
  id: string;
  family_id: string;
  user_id: number;
  legacy_user_id: number;
  refresh_token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
  replaced_by_id: string | null;
  device_name: string | null;
}

interface PermissionRow extends RowDataPacket { slug: string }
interface CountRow extends RowDataPacket { total: number }

const columns = `id, legacy_user_id, name, login, email, password_hash,
  legacy_user_type, legacy_function_code, active`;

function mapUser(row: UserRow): AuthV2User {
  return {
    id: row.id,
    legacyUserId: row.legacy_user_id,
    name: row.name,
    login: row.login,
    email: row.email,
    passwordHash: row.password_hash,
    type: row.legacy_user_type,
    functionCode: row.legacy_function_code,
    active: row.active === 1,
  };
}

export class AuthV2Repository {
  constructor(private readonly pool: Pool) {}

  async findByIdentifier(identifier: string): Promise<AuthV2User | null> {
    const [rows] = await this.pool.execute<UserRow[]>(
      `SELECT ${columns} FROM auth_users
       WHERE login = ? OR LOWER(email) = LOWER(?) LIMIT 1`,
      [identifier, identifier],
    );
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async findByLegacyId(legacyUserId: number): Promise<AuthV2User | null> {
    const [rows] = await this.pool.execute<UserRow[]>(
      `SELECT ${columns} FROM auth_users WHERE legacy_user_id = ? LIMIT 1`,
      [legacyUserId],
    );
    return rows[0] ? mapUser(rows[0]) : null;
  }

  async materialize(user: User, refreshPassword = false): Promise<AuthV2User> {
    await this.pool.execute(
      `INSERT INTO auth_users
       (legacy_user_id, login, email, password_hash, name, active,
        legacy_user_type, legacy_function_code)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE login = VALUES(login), email = VALUES(email),
         name = VALUES(name), active = VALUES(active),
         legacy_user_type = VALUES(legacy_user_type),
         legacy_function_code = VALUES(legacy_function_code),
         password_hash = IF(?, VALUES(password_hash), password_hash),
         last_legacy_sync_at = NOW(6)`,
      [
        user.id, user.login.trim(), user.email, user.passwordHash, user.name, user.active ? 1 : 0,
        user.type, user.functionCode, refreshPassword ? 1 : 0,
      ],
    );
    const materialized = await this.findByLegacyId(user.id);
    if (!materialized) throw new Error('Falha ao materializar usuário no Auth V2.');
    return materialized;
  }

  async permissions(userId: number): Promise<Set<string>> {
    const [rows] = await this.pool.execute<PermissionRow[]>(
      `SELECT DISTINCT p.slug
       FROM permissions p
       WHERE (
         EXISTS (
           SELECT 1 FROM user_roles ur
           INNER JOIN roles r ON r.id = ur.role_id AND r.active = 1
           INNER JOIN role_permissions rp ON rp.role_id = ur.role_id
           WHERE ur.user_id = ? AND rp.permission_id = p.id
         )
         OR EXISTS (
           SELECT 1 FROM user_permissions up
           WHERE up.user_id = ? AND up.permission_id = p.id AND up.effect = 'ALLOW'
         )
       )
       AND NOT EXISTS (
         SELECT 1 FROM user_permissions up
         WHERE up.user_id = ? AND up.permission_id = p.id AND up.effect = 'DENY'
       )`,
      [userId, userId, userId],
    );
    return new Set(rows.map(({ slug }) => slug));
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
      id: string; familyId: string; userId: number; tokenHash: string; expiresAt: Date;
      deviceName?: string; userAgent?: string; ip?: string;
    },
  ): Promise<void> {
    await connection.execute(
      `INSERT INTO api_sessions
       (id, family_id, user_id, refresh_token_hash, expires_at, device_name, user_agent, ip_address)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [session.id, session.familyId, session.userId, session.tokenHash, session.expiresAt,
        session.deviceName ?? null, session.userAgent ?? null, session.ip ?? null],
    );
  }

  async lockSession(connection: PoolConnection, id: string): Promise<V2SessionRow | null> {
    const [rows] = await connection.execute<V2SessionRow[]>(
      `SELECT s.id, s.family_id, s.user_id, u.legacy_user_id, s.refresh_token_hash,
              s.expires_at, s.revoked_at, s.replaced_by_id, s.device_name
       FROM api_sessions s INNER JOIN auth_users u ON u.id = s.user_id
       WHERE s.id = ? FOR UPDATE`,
      [id],
    );
    return rows[0] ?? null;
  }

  async rotateSession(
    connection: PoolConnection,
    oldId: string,
    replacement: Parameters<AuthV2Repository['insertSession']>[1],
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
