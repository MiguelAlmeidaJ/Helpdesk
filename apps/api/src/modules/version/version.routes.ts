import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Env } from '../../config/env.js';
import { AppError } from '../../shared/errors/app-error.js';

const querySchema = z.object({
  platform: z.enum(['android', 'ios']),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
});

export function compareVersions(left: string, right: string): number {
  const leftParts = left.split('.').map(Number);
  const rightParts = right.split('.').map(Number);
  for (let index = 0; index < 3; index += 1) {
    const difference = (leftParts[index] ?? 0) - (rightParts[index] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

export function enforceSupportedAppVersion(
  headers: Record<string, string | string[] | undefined>,
  env: Pick<
    Env,
    | 'MOBILE_ANDROID_MINIMUM_VERSION'
    | 'MOBILE_IOS_MINIMUM_VERSION'
    | 'MOBILE_ANDROID_STORE_URL'
    | 'MOBILE_IOS_STORE_URL'
  >,
): void {
  const platform = headers['x-app-platform'];
  const version = headers['x-app-version'];

  if (platform === 'web') return;

  if (
    (platform !== 'android' && platform !== 'ios') ||
    typeof version !== 'string' ||
    !/^\d+\.\d+\.\d+$/.test(version)
  ) {
    throw new AppError('APP_UPDATE_REQUIRED', 426, 'Atualize o Helpdesk pela loja para continuar.');
  }

  const minimumVersion =
    platform === 'android' ? env.MOBILE_ANDROID_MINIMUM_VERSION : env.MOBILE_IOS_MINIMUM_VERSION;
  if (compareVersions(version, minimumVersion) >= 0) return;

  const storeUrl =
    platform === 'android' ? env.MOBILE_ANDROID_STORE_URL : env.MOBILE_IOS_STORE_URL || null;
  throw new AppError(
    'APP_UPDATE_REQUIRED',
    426,
    'Atualize o Helpdesk pela loja para continuar.',
    [],
    { currentVersion: version, minimumVersion, storeUrl },
  );
}

export function versionRoutes(app: FastifyInstance): void {
  app.get(
    '/version',
    {
      config: { rateLimit: { max: 30, timeWindow: '1 minute' } },
      schema: {
        tags: ['App'],
        summary: 'Verifica se a versao instalada do aplicativo ainda e aceita',
        querystring: {
          type: 'object',
          required: ['platform', 'version'],
          properties: {
            platform: { type: 'string', enum: ['android', 'ios'] },
            version: { type: 'string', pattern: '^\\d+\\.\\d+\\.\\d+$' },
          },
        },
        response: {
          200: {
            type: 'object',
            required: ['currentVersion', 'minimumVersion', 'updateRequired', 'storeUrl'],
            properties: {
              currentVersion: { type: 'string' },
              minimumVersion: { type: 'string' },
              updateRequired: { type: 'boolean' },
              storeUrl: { anyOf: [{ type: 'string', format: 'uri' }, { type: 'null' }] },
            },
          },
        },
      },
    },
    (request, reply) => {
      const input = querySchema.parse(request.query);
      const minimumVersion =
        input.platform === 'android'
          ? app.env.MOBILE_ANDROID_MINIMUM_VERSION
          : app.env.MOBILE_IOS_MINIMUM_VERSION;
      const storeUrl =
        input.platform === 'android'
          ? app.env.MOBILE_ANDROID_STORE_URL
          : app.env.MOBILE_IOS_STORE_URL || null;
      void reply.header('Cache-Control', 'no-store, max-age=0');
      return {
        currentVersion: input.version,
        minimumVersion,
        updateRequired: compareVersions(input.version, minimumVersion) < 0,
        storeUrl,
      };
    },
  );
}
