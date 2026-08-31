import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { inTransaction } from '../../database/transaction.js';
import { AppError, notFound } from '../../shared/errors/app-error.js';
import { isAppPermission, permissionCatalog } from '../permissions/permission.service.js';

interface IdRow extends RowDataPacket { id: number }
interface CountRow extends RowDataPacket { total: number }
interface RoleGrantRow extends RowDataPacket { roleId: number; slug: string }
interface RoleIdRow extends RowDataPacket { roleId: number }
interface AccessAuditRow extends RowDataPacket {
  id: number; action: string; targetType: string; targetId: string;
  oldValue: unknown; newValue: unknown; createdAt: Date;
  actorId: number | null; actorName: string | null;
}
export interface AccessAuditItem {
  id: number; action: string; targetType: string; targetId: string;
  oldValue: unknown; newValue: unknown; createdAt: Date;
  actorId: number | null; actorName: string | null;
}

export interface PermissionOverride { permission: string; effect: 'ALLOW' | 'DENY' }

export function resolveEffectivePermissions(
  rolePermissions: Iterable<string>,
  overrides: Iterable<PermissionOverride>,
): Set<string> {
  const effective = new Set(rolePermissions);
  const allow = new Set<string>();
  const deny = new Set<string>();
  for (const override of overrides) {
    (override.effect === 'DENY' ? deny : allow).add(override.permission);
  }
  for (const permission of allow) effective.add(permission);
  for (const permission of deny) effective.delete(permission);
  return effective;
}

export class AccessService {
  constructor(private readonly db: Pool) {}

  async permissions() {
    const [rows] = await this.db.query<RowDataPacket[]>(
      `SELECT id, slug, name, module, permission_group AS permissionGroup, description
       FROM permissions ORDER BY module, permission_group, name`,
    );
    return rows;
  }

  async roles() {
    const [roles] = await this.db.query<RowDataPacket[]>(
      `SELECT id, name, slug, description, is_system AS isSystem, active,
        (SELECT COUNT(1) FROM user_roles ur WHERE ur.role_id = r.id) AS userCount
       FROM roles r ORDER BY active DESC, name`,
    );
    const [grants] = await this.db.query<RoleGrantRow[]>(
      `SELECT rp.role_id AS roleId, p.slug FROM role_permissions rp
       INNER JOIN permissions p ON p.id = rp.permission_id ORDER BY p.slug`,
    );
    return roles.map((role) => ({
      ...role,
      active: Boolean(role['active']),
      isSystem: Boolean(role['isSystem']),
      permissions: grants.filter((grant) => grant.roleId === Number(role['id'])).map((grant) => grant.slug),
    }));
  }

  async users(query = '') {
    const like = `%${query}%`;
    const [rows] = await this.db.execute<AccessAuditRow[]>(
      `SELECT u.id, u.legacy_user_id AS legacyUserId, u.name, u.login, u.email, u.active,
        GROUP_CONCAT(DISTINCT r.name ORDER BY r.name SEPARATOR '||') AS roleNames
       FROM auth_users u
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
       WHERE (? = '' OR u.name LIKE ? OR u.login LIKE ? OR COALESCE(u.email, '') LIKE ?)
       GROUP BY u.id ORDER BY u.active DESC, u.name LIMIT 200`,
      [query, like, like, like],
    );
    return rows.map((row) => ({
      ...row,
      active: Boolean(row['active']),
      roles: typeof row['roleNames'] === 'string' && row['roleNames'] ? row['roleNames'].split('||') : [],
      roleNames: undefined,
    }));
  }

  async user(id: number) {
    const [users] = await this.db.execute<RowDataPacket[]>(
      `SELECT id, legacy_user_id AS legacyUserId, name, login, email, active
       FROM auth_users WHERE id = ? LIMIT 1`,
      [id],
    );
    const user = users[0];
    if (!user) throw notFound();
    const [roles] = await this.db.execute<RowDataPacket[]>(
      `SELECT r.id, r.name, r.slug FROM user_roles ur
       INNER JOIN roles r ON r.id = ur.role_id WHERE ur.user_id = ? ORDER BY r.name`,
      [id],
    );
    const [roleGrants] = await this.db.execute<RowDataPacket[]>(
      `SELECT p.slug, GROUP_CONCAT(DISTINCT r.name ORDER BY r.name SEPARATOR '||') AS sources
       FROM user_roles ur INNER JOIN roles r ON r.id = ur.role_id AND r.active = 1
       INNER JOIN role_permissions rp ON rp.role_id = r.id
       INNER JOIN permissions p ON p.id = rp.permission_id
       WHERE ur.user_id = ? GROUP BY p.id`,
      [id],
    );
    const [overrides] = await this.db.execute<RowDataPacket[]>(
      `SELECT p.slug AS permission, up.effect FROM user_permissions up
       INNER JOIN permissions p ON p.id = up.permission_id
       WHERE up.user_id = ? ORDER BY p.slug`,
      [id],
    );
    const overrideValues = overrides as PermissionOverride[];
    const roleSlugs = roleGrants.map((grant) => String(grant['slug']));
    const effective = resolveEffectivePermissions(roleSlugs, overrideValues);
    const origins = permissionCatalog.map((permission) => {
      const role = roleGrants.find((grant) => grant['slug'] === permission.slug);
      const override = overrideValues.find((candidate) => candidate.permission === permission.slug);
      return {
        permission: permission.slug,
        allowed: effective.has(permission.slug),
        source: override?.effect ?? (role ? 'ROLE' : 'NONE'),
        roles: role && typeof role['sources'] === 'string' ? role['sources'].split('||') : [],
      };
    });
    return { ...user, active: Boolean(user['active']), roles, overrides, effectivePermissions: [...effective], origins };
  }

  async audit(cursor?: number, limit = 50): Promise<AccessAuditItem[]> {
    const values: number[] = [];
    const cursorSql = cursor ? 'WHERE a.id < ?' : '';
    if (cursor) values.push(cursor);
    values.push(limit);
    const [rows] = await this.db.execute<RowDataPacket[]>(
      `SELECT a.id, a.action, a.target_type AS targetType, a.target_id AS targetId,
        a.old_value AS oldValue, a.new_value AS newValue, a.created_at AS createdAt,
        u.id AS actorId, u.name AS actorName
       FROM authorization_audit a LEFT JOIN auth_users u ON u.id = a.actor_user_id
       ${cursorSql} ORDER BY a.id DESC LIMIT ?`,
      values,
    );
    return rows.map((row) => ({
      id: Number(row['id']),
      action: String(row['action']),
      targetType: String(row['targetType']),
      targetId: String(row['targetId']),
      oldValue: row['oldValue'] as unknown,
      newValue: row['newValue'] as unknown,
      createdAt: new Date(String(row['createdAt'])),
      actorId: row['actorId'] === null ? null : Number(row['actorId']),
      actorName: row['actorName'] === null ? null : String(row['actorName']),
    }));
  }

  async createRole(actorId: number, input: { name: string; description?: string | undefined; permissions: string[] }) {
    validatePermissionSlugs(input.permissions);
    return inTransaction(this.db, async (connection) => {
      const slug = await uniqueSlug(connection, input.name);
      const [result] = await connection.execute<ResultSetHeader>(
        'INSERT INTO roles (name, slug, description) VALUES (?, ?, ?)',
        [input.name, slug, input.description ?? null],
      );
      await replaceRolePermissions(connection, result.insertId, input.permissions, actorId);
      await audit(connection, actorId, 'role.created', 'role', result.insertId, null, input);
      return { id: result.insertId, slug };
    });
  }

  async updateRole(
    actorId: number,
    id: number,
    input: { name: string; description?: string | undefined; active: boolean; permissions: string[] },
  ) {
    validatePermissionSlugs(input.permissions);
    return inTransaction(this.db, async (connection) => {
      const before = await roleSnapshot(connection, id);
      if (!before) throw notFound();
      await connection.execute(
        'UPDATE roles SET name = ?, description = ?, active = ? WHERE id = ?',
        [input.name, input.description ?? null, input.active ? 1 : 0, id],
      );
      await replaceRolePermissions(connection, id, input.permissions, actorId);
      await assertAdministratorRemains(connection);
      await audit(connection, actorId, 'role.updated', 'role', id, before, input);
      return { id };
    });
  }

  async replaceUserRoles(actorId: number, userId: number, roleIds: number[]) {
    return inTransaction(this.db, async (connection) => {
      const before = await userAuthorizationSnapshot(connection, userId);
      if (!before) throw notFound();
      await connection.execute('DELETE FROM user_roles WHERE user_id = ?', [userId]);
      for (const roleId of [...new Set(roleIds)]) {
        await connection.execute(
          `INSERT INTO user_roles (user_id, role_id, assigned_by)
           SELECT ?, id, ? FROM roles WHERE id = ? AND active = 1`,
          [userId, actorId, roleId],
        );
      }
      await assertAdministratorRemains(connection);
      const after = await userAuthorizationSnapshot(connection, userId);
      await audit(connection, actorId, 'user.roles.replaced', 'user', userId, before, after);
      return { id: userId };
    });
  }

  async replaceUserOverrides(actorId: number, userId: number, overrides: PermissionOverride[]) {
    validatePermissionSlugs(overrides.map(({ permission }) => permission));
    return inTransaction(this.db, async (connection) => {
      const before = await userAuthorizationSnapshot(connection, userId);
      if (!before) throw notFound();
      await connection.execute('DELETE FROM user_permissions WHERE user_id = ?', [userId]);
      for (const override of overrides) {
        await connection.execute(
          `INSERT INTO user_permissions (user_id, permission_id, effect, assigned_by)
           SELECT ?, id, ?, ? FROM permissions WHERE slug = ?`,
          [userId, override.effect, actorId, override.permission],
        );
      }
      await assertAdministratorRemains(connection);
      const after = await userAuthorizationSnapshot(connection, userId);
      await audit(connection, actorId, 'user.permissions.replaced', 'user', userId, before, after);
      return { id: userId };
    });
  }
}

function validatePermissionSlugs(slugs: string[]): void {
  if (slugs.some((slug) => !isAppPermission(slug))) {
    throw new AppError('VALIDATION_ERROR', 400, 'Permissão fora do catálogo da aplicação.');
  }
}

async function uniqueSlug(connection: PoolConnection, name: string): Promise<string> {
  const base = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 120) || 'papel';
  let slug = base;
  for (let suffix = 2; suffix < 100; suffix += 1) {
    const [rows] = await connection.execute<CountRow[]>('SELECT COUNT(1) AS total FROM roles WHERE slug = ?', [slug]);
    if ((rows[0]?.total ?? 0) === 0) return slug;
    slug = `${base}-${String(suffix)}`;
  }
  throw new AppError('CONFLICT', 409, 'Não foi possível gerar um identificador único para o papel.');
}

async function replaceRolePermissions(connection: PoolConnection, roleId: number, slugs: string[], actorId: number) {
  await connection.execute('DELETE FROM role_permissions WHERE role_id = ?', [roleId]);
  for (const slug of [...new Set(slugs)]) {
    await connection.execute(
      `INSERT INTO role_permissions (role_id, permission_id, assigned_by)
       SELECT ?, id, ? FROM permissions WHERE slug = ?`,
      [roleId, actorId, slug],
    );
  }
}

async function roleSnapshot(connection: PoolConnection, id: number) {
  const [rows] = await connection.execute<RowDataPacket[]>(
    `SELECT r.id, r.name, r.description, r.active,
      GROUP_CONCAT(p.slug ORDER BY p.slug SEPARATOR '||') AS permissions
     FROM roles r LEFT JOIN role_permissions rp ON rp.role_id = r.id
     LEFT JOIN permissions p ON p.id = rp.permission_id WHERE r.id = ? GROUP BY r.id`, [id],
  );
  return rows[0] ?? null;
}

async function userAuthorizationSnapshot(connection: PoolConnection, id: number) {
  const [users] = await connection.execute<IdRow[]>('SELECT id FROM auth_users WHERE id = ?', [id]);
  if (!users[0]) return null;
  const [roles] = await connection.execute<RoleIdRow[]>('SELECT role_id AS roleId FROM user_roles WHERE user_id = ? ORDER BY role_id', [id]);
  const [overrides] = await connection.execute<RowDataPacket[]>(
    `SELECT p.slug AS permission, up.effect FROM user_permissions up
     INNER JOIN permissions p ON p.id = up.permission_id WHERE up.user_id = ? ORDER BY p.slug`, [id],
  );
  return { roles: roles.map((row) => row.roleId), overrides };
}

async function assertAdministratorRemains(connection: PoolConnection) {
  for (const slug of ['acesso.usuarios.gerenciar', 'acesso.papeis.gerenciar']) {
    const [rows] = await connection.execute<CountRow[]>(
      `SELECT COUNT(DISTINCT u.id) AS total FROM auth_users u
       WHERE u.active = 1 AND (
         EXISTS (
           SELECT 1 FROM user_roles ur INNER JOIN roles r ON r.id = ur.role_id AND r.active = 1
           INNER JOIN role_permissions rp ON rp.role_id = r.id
           INNER JOIN permissions p ON p.id = rp.permission_id
           WHERE ur.user_id = u.id AND p.slug = ?
         ) OR EXISTS (
           SELECT 1 FROM user_permissions up INNER JOIN permissions p ON p.id = up.permission_id
           WHERE up.user_id = u.id AND p.slug = ? AND up.effect = 'ALLOW'
         )
       ) AND NOT EXISTS (
         SELECT 1 FROM user_permissions up INNER JOIN permissions p ON p.id = up.permission_id
         WHERE up.user_id = u.id AND p.slug = ? AND up.effect = 'DENY'
       )`, [slug, slug, slug],
    );
    if ((rows[0]?.total ?? 0) === 0) {
      throw new AppError('LAST_ACCESS_ADMIN', 409, 'A alteração deixaria o sistema sem administrador de acesso.');
    }
  }
}

async function audit(
  connection: PoolConnection, actorId: number, action: string, targetType: string,
  targetId: string | number, oldValue: unknown, newValue: unknown,
) {
  await connection.execute(
    `INSERT INTO authorization_audit
     (actor_user_id, action, target_type, target_id, old_value, new_value)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [actorId, action, targetType, String(targetId), oldValue === null ? null : JSON.stringify(oldValue),
      newValue === null ? null : JSON.stringify(newValue)],
  );
}
