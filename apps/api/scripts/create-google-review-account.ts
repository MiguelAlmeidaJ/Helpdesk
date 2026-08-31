import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { loadEnv } from '../src/config/env.js';
import { createAuthPool, createPool } from '../src/database/pool.js';
import { seedAuthorization } from '../src/modules/access/seed.js';
import { AuthRepository } from '../src/modules/auth/auth.repository.js';
import { AuthV2Repository } from '../src/modules/auth/auth-v2.repository.js';

const login = 'apple.review';
const accountName = 'Apple App Review';
const roleSlugs = ['usuario-app', 'tecnico', 'qualidade'] as const;

interface LegacyUserRow extends RowDataPacket {
  user_id: number;
  user_nome: string | null;
}

interface RoleRow extends RowDataPacket {
  slug: string;
}

const env = loadEnv();
if (!env.AUTHZ_V2_ENABLED) throw new Error('RBAC V2 precisa estar ativo para criar a conta de revisão.');

const password = `N3!Review_${randomBytes(18).toString('base64url')}`;
const passwordHash = await bcrypt.hash(password, 12);
const legacyDb = createPool(env);
const authDb = createAuthPool(env);

let legacyUserId: number;
try {
  const legacyConnection = await legacyDb.getConnection();
  try {
    await legacyConnection.beginTransaction();
    const [existingRows] = await legacyConnection.execute<LegacyUserRow[]>(
      `SELECT user_id, user_nome FROM usuarios WHERE user_login = ? FOR UPDATE`,
      [login],
    );
    if (existingRows.length > 1) {
      throw new Error(`Existem ${String(existingRows.length)} contas com o login ${login}.`);
    }

    const existing = existingRows[0];
    if (existing && existing.user_nome !== accountName) {
      throw new Error(`O login ${login} já pertence a outra conta.`);
    }

    if (existing) {
      legacyUserId = existing.user_id;
      await legacyConnection.execute(
        `UPDATE usuarios SET
          user_sts = 1, user_nome = ?, user_mail = NULL, user_cel = NULL,
          user_funcao = 2, user_pass = ?, tipo_usuario = 1,
          user_modulo_01 = '0000000000', user_modulo_02 = '0000000000',
          user_modulo_03 = '0000000000', user_modulo_04 = '0000000000',
          user_modulo_05 = '0000000000', user_modulo_06 = '0000000000',
          user_modulo_07 = '0000000000', user_modulo_08 = '0000000000',
          user_modulo_09 = '0000000000'
         WHERE user_id = ?`,
        [accountName, passwordHash, legacyUserId],
      );
    } else {
      const [insertResult] = await legacyConnection.execute<ResultSetHeader>(
        `INSERT INTO usuarios
          (user_sts, user_nome, user_mail, user_cel, user_funcao, user_login,
           user_pass, tipo_usuario, user_modulo_01, user_modulo_02, user_modulo_03,
           user_modulo_04, user_modulo_05, user_modulo_06, user_modulo_07,
           user_modulo_08, user_modulo_09)
         VALUES
          (1, ?, NULL, NULL, 2, ?, ?, 1, '0000000000', '0000000000', '0000000000',
           '0000000000', '0000000000', '0000000000', '0000000000',
           '0000000000', '0000000000')`,
        [accountName, login, passwordHash],
      );
      legacyUserId = insertResult.insertId;
    }
    await legacyConnection.commit();
  } catch (error) {
    await legacyConnection.rollback();
    throw error;
  } finally {
    legacyConnection.release();
  }

  const legacyUser = await new AuthRepository(legacyDb).findById(legacyUserId);
  if (!legacyUser?.active) throw new Error('A conta legada não ficou ativa após a criação.');

  await seedAuthorization(authDb);
  const authUser = await new AuthV2Repository(authDb).materialize(legacyUser, true);
  const authConnection = await authDb.getConnection();
  try {
    await authConnection.beginTransaction();
    const [oldRoleRows] = await authConnection.execute<RoleRow[]>(
      `SELECT r.slug FROM user_roles ur INNER JOIN roles r ON r.id = ur.role_id
       WHERE ur.user_id = ? ORDER BY r.slug`,
      [authUser.id],
    );
    await authConnection.execute('DELETE FROM user_roles WHERE user_id = ?', [authUser.id]);
    await authConnection.execute('DELETE FROM user_permissions WHERE user_id = ?', [authUser.id]);
    for (const slug of roleSlugs) {
      await authConnection.execute(
        `INSERT INTO user_roles (user_id, role_id, assigned_by)
         SELECT ?, id, NULL FROM roles WHERE slug = ? AND active = 1`,
        [authUser.id, slug],
      );
    }
    await authConnection.execute(
      `UPDATE api_sessions SET revoked_at = NOW(6), revoke_reason = 'review_credentials_rotated'
       WHERE user_id = ? AND revoked_at IS NULL`,
      [authUser.id],
    );
    await authConnection.execute(
      `INSERT INTO authorization_audit
       (actor_user_id, action, target_type, target_id, old_value, new_value)
       VALUES (NULL, 'apple_review_account_configured', 'user', ?, ?, ?)`,
      [
        String(authUser.id),
        JSON.stringify({ roles: oldRoleRows.map(({ slug }) => slug) }),
        JSON.stringify({ roles: roleSlugs, legacyPermissions: 'disabled' }),
      ],
    );
    await authConnection.commit();
  } catch (error) {
    await authConnection.rollback();
    throw error;
  } finally {
    authConnection.release();
  }

  const apiBaseUrl = `http://127.0.0.1:${String(env.PORT)}`;
  const loginResponse = await fetch(`${apiBaseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-app-platform': 'web' },
    body: JSON.stringify({ identifier: login, password, deviceName: 'Apple review validation' }),
  });
  if (!loginResponse.ok) {
    throw new Error(`A API recusou o login de validação (${String(loginResponse.status)}).`);
  }
  const tokens = await loginResponse.json() as { accessToken: string };
  const meResponse = await fetch(`${apiBaseUrl}/api/v1/auth/me`, {
    headers: { authorization: `Bearer ${tokens.accessToken}`, 'x-app-platform': 'web' },
  });
  if (!meResponse.ok) {
    throw new Error(`A API recusou a sessão de validação (${String(meResponse.status)}).`);
  }
  const me = await meResponse.json() as {
    authorizationVersion: string;
    permissions: string[];
    features: { access: boolean; atendimentos: boolean };
  };
  if (
    me.authorizationVersion !== 'v2' ||
    !me.features.atendimentos ||
    me.features.access ||
    !me.permissions.includes('atendimentos.visualizar')
  ) {
    throw new Error('A conta não recebeu o conjunto seguro de permissões esperado.');
  }

  const logoutResponse = await fetch(`${apiBaseUrl}/api/v1/auth/logout`, {
    method: 'POST',
    headers: { authorization: `Bearer ${tokens.accessToken}`, 'x-app-platform': 'web' },
  });
  if (logoutResponse.status !== 204) {
    throw new Error(
      `Não foi possível encerrar a sessão de validação (${String(logoutResponse.status)}).`,
    );
  }

  process.stdout.write(JSON.stringify({
    login,
    password,
    name: accountName,
    legacyUserId,
    authorizationVersion: me.authorizationVersion,
    roles: roleSlugs,
    administrativeAccess: false,
    loginValidated: true,
  }, null, 2));
} finally {
  await Promise.all([legacyDb.end(), authDb.end()]);
}
