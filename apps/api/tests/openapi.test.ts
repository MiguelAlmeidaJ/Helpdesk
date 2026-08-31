import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

type JsonObject = Record<string, unknown>;

function resolvePointer(document: JsonObject, pointer: string): unknown {
  return pointer
    .replace(/^#\//, '')
    .split('/')
    .reduce<unknown>((node, key) => {
      if (!node || typeof node !== 'object') return undefined;
      return (node as JsonObject)[key];
    }, document);
}

describe('static OpenAPI contract', () => {
  it('is valid JSON with only resolvable local component references', async () => {
    const raw = await readFile(resolve(process.cwd(), 'docs', 'openapi.json'), 'utf8');
    const document = JSON.parse(raw) as JsonObject;
    expect(document['openapi']).toBe('3.0.3');
    const references = [...raw.matchAll(/"\$ref"\s*:\s*"(#[^"]+)"/g)].flatMap((match) =>
      match[1] === undefined ? [] : [match[1]],
    );
    expect(references.length).toBeGreaterThan(0);
    for (const reference of references) {
      expect(resolvePointer(document, reference), reference).toBeDefined();
    }
  });

  it('documents the real route surface and source-qualified attachment IDs', async () => {
    const document = JSON.parse(
      await readFile(resolve(process.cwd(), 'docs', 'openapi.json'), 'utf8'),
    ) as {
      paths: Record<string, JsonObject>;
      components: { parameters: { AttachmentId: JsonObject } };
    };
    const operationCount = Object.values(document.paths).reduce(
      (total, path) =>
        total +
        Object.keys(path).filter((key) => ['get', 'post', 'patch', 'delete', 'put'].includes(key))
          .length,
      0,
    );
    expect(operationCount).toBe(55);
    expect(document.paths['/api/v1/app/version']).toBeDefined();
    expect(document.paths['/api/v1/access/users/{id}/permissions']).toBeDefined();
    expect(document.paths['/api/v1/rd']).toBeDefined();
    expect(JSON.stringify(document.components.parameters.AttachmentId)).toContain('document|image');
  });

  it('documents authentication, errors, multipart, idempotency and response actions', async () => {
    const raw = await readFile(resolve(process.cwd(), 'docs', 'openapi.json'), 'utf8');
    expect(raw).toContain('"bearerAuth"');
    expect(raw).toContain('"Error"');
    expect(raw).toContain('"multipart/form-data"');
    expect(raw).toContain('"Idempotency-Key"');
    expect(raw).toContain('"allowedActions"');
    expect(raw).toContain('"version"');
  });
});
