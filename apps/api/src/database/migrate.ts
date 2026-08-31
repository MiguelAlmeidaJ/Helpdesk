import { readFile, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadEnv } from '../config/env.js';
import { createPool } from './pool.js';

const env = loadEnv();
const testDatabaseName = process.env['TEST_DATABASE_NAME'];
if (
  env.NODE_ENV !== 'test' ||
  !env.MIGRATIONS_ALLOW_APPLY ||
  !testDatabaseName ||
  testDatabaseName.toLowerCase() === 'nivel3' ||
  env.DATABASE_NAME !== testDatabaseName
) {
  throw new Error(
    'Migrations bloqueadas. Exija NODE_ENV=test, TEST_DATABASE_NAME distinto de nivel3, DATABASE_NAME idêntico e MIGRATIONS_ALLOW_APPLY=true.',
  );
}

const pool = createPool(env);
try {
  const directory = resolve(process.cwd(), 'migrations');
  for (const file of (await readdir(directory)).filter((name) => name.endsWith('.sql')).sort()) {
    const sql = await readFile(resolve(directory, file), 'utf8');
    const statements = sql
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);
    for (const statement of statements) await pool.query(statement);
    process.stdout.write(`Aplicada: ${file}\n`);
  }
} finally {
  await pool.end();
}
