import mysql, { type Pool } from 'mysql2/promise';
import type { Env } from '../config/env.js';

export function createPool(env: Env): Pool {
  return mysql.createPool({
    host: env.DATABASE_HOST,
    port: env.DATABASE_PORT,
    database: env.DATABASE_NAME,
    user: env.DATABASE_USER,
    password: env.DATABASE_PASSWORD,
    connectionLimit: env.DATABASE_CONNECTION_LIMIT,
    timezone: '-03:00',
    decimalNumbers: true,
    enableKeepAlive: true,
    namedPlaceholders: false,
  });
}

export function createAuthPool(env: Env): Pool {
  if (
    !env.AUTH_DATABASE_HOST ||
    !env.AUTH_DATABASE_PORT ||
    !env.AUTH_DATABASE_NAME ||
    !env.AUTH_DATABASE_USER
  ) {
    throw new Error('Conexão Auth V2 não configurada.');
  }
  return mysql.createPool({
    host: env.AUTH_DATABASE_HOST,
    port: env.AUTH_DATABASE_PORT,
    database: env.AUTH_DATABASE_NAME,
    user: env.AUTH_DATABASE_USER,
    password: env.AUTH_DATABASE_PASSWORD || env.DATABASE_PASSWORD,
    connectionLimit: env.AUTH_DATABASE_CONNECTION_LIMIT,
    timezone: '-03:00',
    decimalNumbers: true,
    enableKeepAlive: true,
    namedPlaceholders: false,
  });
}
