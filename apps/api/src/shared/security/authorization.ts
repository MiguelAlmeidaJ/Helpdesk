import { AppError } from '../errors/app-error.js';
import type { AppPermission } from '../../modules/permissions/permission.service.js';

export interface AuthContext {
  userId: number;
  authUserId: number | null;
  sessionId: string;
  userType: number;
  clientIds: number[];
  permissions: Set<string>;
}

export function requirePermission(auth: AuthContext, permission: AppPermission): void {
  if (!auth.permissions.has(permission)) {
    throw new AppError('FORBIDDEN', 403, 'Você não tem permissão para executar esta ação.');
  }
}

export function assertClientScope(auth: AuthContext, clientId: number): void {
  if (auth.userType === 2 && !auth.clientIds.includes(clientId)) {
    throw new AppError('CLIENT_OUT_OF_SCOPE', 403, 'Cliente fora do escopo permitido.');
  }
}

export function sqlClientScope(
  auth: AuthContext,
  column: string,
): { sql: string; values: number[] } {
  if (auth.userType !== 2) return { sql: '1 = 1', values: [] };
  if (auth.clientIds.length === 0) return { sql: '1 = 0', values: [] };
  return {
    sql: `${column} IN (${auth.clientIds.map(() => '?').join(', ')})`,
    values: auth.clientIds,
  };
}
