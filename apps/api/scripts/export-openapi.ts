import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
import { buildApp } from '../src/app.js';
import { loadEnv } from '../src/config/env.js';

const localTestEnv = resolve(process.cwd(), '.env.test.local');
if (!process.env['DATABASE_NAME'] && existsSync(localTestEnv)) loadEnvFile(localTestEnv);

const output = resolve(process.cwd(), 'docs', 'openapi.json');
const document = JSON.parse(await readFile(output, 'utf8')) as Record<string, unknown>;
const app = await buildApp({ env: loadEnv(), swaggerMode: 'dynamic' });
try {
  await app.ready();
  const generated = app.swagger();
  const operationKeys = (paths: Record<string, unknown> | undefined): string[] =>
    Object.entries(paths ?? {}).flatMap(([path, item]) =>
      item && typeof item === 'object'
        ? Object.keys(item)
            .filter((method) => ['get', 'post', 'put', 'patch', 'delete'].includes(method))
            .map(
              (method) =>
                `${method.toUpperCase()} ${path.length > 1 ? path.replace(/\/$/, '') : path}`,
            )
        : [],
    );
  const documented = operationKeys(document['paths'] as Record<string, unknown> | undefined);
  const registered = operationKeys(generated.paths);
  if (
    documented.length !== 55 ||
    documented.length !== registered.length ||
    documented.some((operation) => !registered.includes(operation))
  ) {
    throw new Error(
      `OpenAPI divergente das rotas: documentadas=${String(documented.length)}, registradas=${String(registered.length)}.`,
    );
  }
  await mkdir(resolve(process.cwd(), 'docs'), { recursive: true });
  await writeFile(output, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  process.stdout.write(`${output} (${String(documented.length)} operações validadas)\n`);
} finally {
  await app.close();
}
