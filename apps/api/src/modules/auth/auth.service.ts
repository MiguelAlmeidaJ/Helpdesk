import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Pool } from 'mysql2/promise';
import { inTransaction } from '../../database/transaction.js';
import { AppError } from '../../shared/errors/app-error.js';
import { AuthV2Repository } from './auth-v2.repository.js';
import { AuthRepository, type User } from './auth.repository.js';

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function durationMs(value: string): number {
  const match = /^(\d+)(s|m|h|d)$/.exec(value);
  if (!match) throw new Error(`Duração inválida: ${value}`);
  const count = Number(match[1]);
  const factors = { s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return count * factors[match[2] as keyof typeof factors];
}

export function verifyPhpPassword(password: string, storedHash: string): Promise<boolean> {
  const normalized = storedHash.startsWith('$2y$') ? `$2b$${storedHash.slice(4)}` : storedHash;
  if (!/^\$2[aby]\$/.test(normalized)) return Promise.resolve(false);
  return bcrypt.compare(password, normalized);
}

function tokenFor(id: string): { raw: string; hash: string } {
  const secret = randomBytes(32).toString('base64url');
  return { raw: `${id}.${secret}`, hash: hash(`${id}.${secret}`) };
}

function splitToken(raw: string): { id: string; hash: string } | null {
  const separator = raw.indexOf('.');
  if (separator < 1) return null;
  return { id: raw.slice(0, separator), hash: hash(raw) };
}

function tokensMatch(suppliedHash: string, expectedHash: string): boolean {
  const supplied = Buffer.from(suppliedHash);
  const expected = Buffer.from(expectedHash);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export class AuthService {
  private readonly legacy: AuthRepository;
  private readonly v2: AuthV2Repository | null;

  constructor(
    private readonly legacyPool: Pool,
    private readonly authPoolValue: Pool | null,
    private readonly refreshExpiresIn: string,
    private readonly v2Enabled: boolean,
  ) {
    this.legacy = new AuthRepository(legacyPool);
    this.v2 = authPoolValue ? new AuthV2Repository(authPoolValue) : null;
    if (v2Enabled && !this.v2) throw new Error('AUTHZ_V2_ENABLED requer conexão Auth V2.');
  }

  private requireV2(): AuthV2Repository {
    if (!this.v2) throw new Error('Auth V2 não configurado.');
    return this.v2;
  }

  async authenticate(identifier: string, password: string): Promise<User> {
    if (!this.v2Enabled) {
      const user = await this.legacy.findByIdentifier(identifier);
      const valid = user ? await verifyPhpPassword(password, user.passwordHash) : false;
      if (!user || !user.active || !valid) throw invalidCredentials();
      return user;
    }

    const v2 = this.requireV2();
    const current = await v2.findByIdentifier(identifier);
    if (current) {
      const legacy = await this.legacy.findById(current.legacyUserId);
      if (!legacy) throw invalidCredentials();
      if (!legacy.active) throw invalidCredentials();
      if (current.passwordHash !== legacy.passwordHash) {
        if (!(await verifyPhpPassword(password, legacy.passwordHash))) throw invalidCredentials();
        await v2.materialize(legacy, true);
        return legacy;
      }
      await v2.materialize(legacy);
      if (await verifyPhpPassword(password, current.passwordHash)) return legacy;
      throw invalidCredentials();
    }

    const legacy = await this.legacy.findByIdentifier(identifier);
    const valid = legacy ? await verifyPhpPassword(password, legacy.passwordHash) : false;
    if (!legacy || !legacy.active || !valid) throw invalidCredentials();
    await v2.materialize(legacy, true);
    return legacy;
  }

  async context(legacyUserId: number, sessionId: string) {
    if (!this.v2Enabled) {
      const [user, sessionActive, permissions] = await Promise.all([
        this.legacy.findById(legacyUserId),
        this.legacy.sessionIsActive(sessionId, legacyUserId),
        this.legacy.permissions(legacyUserId),
      ]);
      if (!user?.active || !sessionActive) throw expiredSession();
      const clientIds = user.type === 2 ? await this.legacy.clientIds(user.id) : [];
      return {
        user,
        auth: {
          userId: legacyUserId,
          authUserId: null,
          sessionId,
          userType: user.type,
          clientIds,
          permissions,
        },
      };
    }

    const v2 = this.requireV2();
    const authUser = await v2.findByLegacyId(legacyUserId);
    if (!authUser?.active) throw expiredSession();
    const [sessionActive, permissions] = await Promise.all([
      v2.sessionIsActive(sessionId, authUser.id),
      v2.permissions(authUser.id),
    ]);
    if (!sessionActive) throw expiredSession();
    const clientIds = authUser.type === 2 ? await this.legacy.clientIds(legacyUserId) : [];
    const user: User = {
      id: legacyUserId,
      name: authUser.name,
      login: authUser.login,
      email: authUser.email,
      passwordHash: authUser.passwordHash,
      type: authUser.type,
      functionCode: authUser.functionCode,
      active: authUser.active,
    };
    return {
      user,
      auth: {
        userId: legacyUserId,
        authUserId: authUser.id,
        sessionId,
        userType: authUser.type,
        clientIds,
        permissions,
      },
    };
  }

  async createSession(
    userId: number,
    metadata: { deviceName?: string; userAgent?: string; ip?: string },
    familyId = randomUUID(),
  ): Promise<{ sessionId: string; refreshToken: string }> {
    const id = randomUUID();
    const token = tokenFor(id);
    const session = {
      id,
      familyId,
      tokenHash: token.hash,
      expiresAt: new Date(Date.now() + durationMs(this.refreshExpiresIn)),
      ...metadata,
    };
    if (this.v2Enabled) {
      const v2 = this.requireV2();
      const authUser = await v2.findByLegacyId(userId);
      if (!authUser) throw expiredSession();
      await inTransaction(this.authPool(), (connection) =>
        v2.insertSession(connection, { ...session, userId: authUser.id }),
      );
    } else {
      await inTransaction(this.legacyPool, (connection) =>
        this.legacy.insertSession(connection, { ...session, userId }),
      );
    }
    return { sessionId: id, refreshToken: token.raw };
  }

  async rotate(
    rawToken: string,
    metadata: { userAgent?: string; ip?: string },
  ): Promise<{ userId: number; sessionId: string; refreshToken: string }> {
    const parsed = splitToken(rawToken);
    if (!parsed) throw expiredSession();
    return this.v2Enabled
      ? this.rotateV2(parsed, metadata)
      : this.rotateLegacy(parsed, metadata);
  }

  private async rotateLegacy(
    parsed: { id: string; hash: string },
    metadata: { userAgent?: string; ip?: string },
  ) {
    const outcome = await inTransaction(this.legacyPool, async (connection) => {
      const session = await this.legacy.lockSession(connection, parsed.id);
      if (!session) throw expiredSession();
      if (!tokensMatch(parsed.hash, session.refresh_token_hash) || session.revoked_at) {
        await this.legacy.revokeFamily(connection, session.family_id);
        return { reused: true as const };
      }
      if (session.expires_at.getTime() <= Date.now()) throw expiredSession();
      const id = randomUUID();
      const token = tokenFor(id);
      await this.legacy.rotateSession(connection, session.id, {
        id, familyId: session.family_id, userId: session.user_id, tokenHash: token.hash,
        expiresAt: new Date(Date.now() + durationMs(this.refreshExpiresIn)),
        ...(session.device_name ? { deviceName: session.device_name } : {}), ...metadata,
      });
      return { reused: false as const, userId: session.user_id, sessionId: id, refreshToken: token.raw };
    });
    if (outcome.reused) throw reusedToken();
    return outcome;
  }

  private async rotateV2(
    parsed: { id: string; hash: string },
    metadata: { userAgent?: string; ip?: string },
  ) {
    const v2 = this.requireV2();
    const outcome = await inTransaction(this.authPool(), async (connection) => {
      const session = await v2.lockSession(connection, parsed.id);
      if (!session) throw expiredSession();
      if (!tokensMatch(parsed.hash, session.refresh_token_hash) || session.revoked_at) {
        await v2.revokeFamily(connection, session.family_id);
        return { reused: true as const };
      }
      if (session.expires_at.getTime() <= Date.now()) throw expiredSession();
      const id = randomUUID();
      const token = tokenFor(id);
      await v2.rotateSession(connection, session.id, {
        id, familyId: session.family_id, userId: session.user_id, tokenHash: token.hash,
        expiresAt: new Date(Date.now() + durationMs(this.refreshExpiresIn)),
        ...(session.device_name ? { deviceName: session.device_name } : {}), ...metadata,
      });
      return { reused: false as const, userId: session.legacy_user_id, sessionId: id, refreshToken: token.raw };
    });
    if (outcome.reused) throw reusedToken();
    return outcome;
  }

  async revoke(sessionId: string, legacyUserId: number): Promise<void> {
    if (!this.v2Enabled) return this.legacy.revokeSession(sessionId, legacyUserId);
    const v2 = this.requireV2();
    const user = await v2.findByLegacyId(legacyUserId);
    if (user) await v2.revokeSession(sessionId, user.id);
  }

  async revokeAll(legacyUserId: number): Promise<void> {
    if (!this.v2Enabled) return this.legacy.revokeAll(legacyUserId);
    const v2 = this.requireV2();
    const user = await v2.findByLegacyId(legacyUserId);
    if (user) await v2.revokeAll(user.id);
  }

  private authPool(): Pool {
    if (this.authPoolValue) return this.authPoolValue;
    throw new Error('Pool Auth V2 indisponível.');
  }
}

function invalidCredentials() {
  return new AppError('AUTH_INVALID_CREDENTIALS', 401, 'Identificador ou senha inválidos.');
}
function expiredSession() {
  return new AppError('AUTH_SESSION_EXPIRED', 401, 'Sessão expirada.');
}
function reusedToken() {
  return new AppError('AUTH_REFRESH_REUSED', 401, 'Refresh token reutilizado.');
}
