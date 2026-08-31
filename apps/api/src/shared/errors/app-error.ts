export type ErrorCode =
  | 'AUTH_INVALID_CREDENTIALS'
  | 'AUTH_SESSION_EXPIRED'
  | 'AUTH_REFRESH_REUSED'
  | 'APP_UPDATE_REQUIRED'
  | 'AUTHZ_V2_DISABLED'
  | 'FORBIDDEN'
  | 'CLIENT_OUT_OF_SCOPE'
  | 'RESOURCE_NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'INVALID_RELATIONSHIP'
  | 'INVALID_STATUS_TRANSITION'
  | 'VERSION_CONFLICT'
  | 'FILE_TYPE_NOT_ALLOWED'
  | 'FILE_TOO_LARGE'
  | 'DUPLICATE_IDEMPOTENCY_KEY'
  | 'DATABASE_UNAVAILABLE'
  | 'BUSINESS_WRITES_DISABLED'
  | 'ACTION_NOT_ALLOWED'
  | 'LAST_ACCESS_ADMIN'
  | 'CONFLICT'
  | 'RD_LOCKED'
  | 'FILE_NOT_FOUND'
  | 'NOTIFICATION_PENDING'
  | 'INTERNAL_ERROR';

export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    public readonly statusCode: number,
    message: string,
    public readonly details: unknown[] = [],
    public readonly metadata?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AppError';
  }
}

export const notFound = () => new AppError('RESOURCE_NOT_FOUND', 404, 'Recurso não encontrado.');
export const forbidden = () =>
  new AppError('FORBIDDEN', 403, 'Você não tem permissão para executar esta ação.');
