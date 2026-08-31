import { createHash } from 'node:crypto';
import type { PoolConnection, ResultSetHeader } from 'mysql2/promise';
import { AppError } from '../errors/app-error.js';

export function requestHash(body: unknown): string {
  return createHash('sha256').update(JSON.stringify(body)).digest('hex');
}

export async function claimIdempotency(
  connection: PoolConnection,
  input: {
    userId: number;
    key: string;
    method: string;
    path: string;
    hash: string;
  },
): Promise<void> {
  try {
    await connection.execute<ResultSetHeader>(
      `INSERT INTO api_idempotency_keys
       (user_id, idempotency_key, request_method, request_path, request_hash, locked_until, expires_at)
       VALUES (?, ?, ?, ?, ?, DATE_ADD(NOW(6), INTERVAL 2 MINUTE),
               DATE_ADD(NOW(6), INTERVAL 24 HOUR))`,
      [input.userId, input.key, input.method, input.path, input.hash],
    );
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
    if (code === 'ER_DUP_ENTRY') {
      throw new AppError('DUPLICATE_IDEMPOTENCY_KEY', 409, 'Esta operação já foi recebida.');
    }
    throw error;
  }
}

export async function completeIdempotency(
  connection: PoolConnection,
  userId: number,
  key: string,
  status: number,
  response: unknown,
): Promise<void> {
  await connection.execute(
    `UPDATE api_idempotency_keys
     SET response_status = ?, response_body = ?, locked_until = NULL
     WHERE user_id = ? AND idempotency_key = ?`,
    [status, JSON.stringify(response), userId, key],
  );
}
