import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import mysql from 'mysql2/promise';
import { loadEnv } from '../config/env.js';

const env = loadEnv();
if (!env.AUTH_MIGRATIONS_ALLOW_APPLY) {
  throw new Error('Migration Auth V2 bloqueada. Defina AUTH_MIGRATIONS_ALLOW_APPLY=true explicitamente.');
}
if (!env.AUTH_DATABASE_HOST || !env.AUTH_DATABASE_PORT || !env.AUTH_DATABASE_NAME || !env.AUTH_DATABASE_USER) {
  throw new Error('Credenciais do banco Auth V2 não configuradas.');
}
if (!/^[A-Za-z0-9_]+$/.test(env.AUTH_DATABASE_NAME)) {
  throw new Error('AUTH_DATABASE_NAME inválido.');
}
if (env.NODE_ENV === 'production' && env.AUTH_DATABASE_NAME === env.DATABASE_NAME) {
  throw new Error('O banco Auth V2 deve ser separado do banco legado.');
}

const connection = await mysql.createConnection({
  host: env.AUTH_DATABASE_HOST,
  port: env.AUTH_DATABASE_PORT,
  user: env.AUTH_DATABASE_USER,
  password: env.AUTH_DATABASE_PASSWORD || env.DATABASE_PASSWORD,
  multipleStatements: false,
});
try {
  await connection.query(
    `CREATE DATABASE IF NOT EXISTS \`${env.AUTH_DATABASE_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
  );
  await connection.changeUser({ database: env.AUTH_DATABASE_NAME });
  const directory = resolve(process.cwd(), 'migrations', 'auth');
  for (const file of (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort()) {
    const sql = await readFile(resolve(directory, file), 'utf8');
    for (const statement of sql.split(';').map((value) => value.trim()).filter(Boolean)) {
      await connection.query(statement);
    }
    process.stdout.write(`Aplicada Auth V2: ${file}\n`);
  }
} finally {
  await connection.end();
}
