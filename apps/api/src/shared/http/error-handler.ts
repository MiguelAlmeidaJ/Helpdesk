import type { FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { AppError } from '../errors/app-error.js';

export function registerErrorHandler(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    const fastifyValidation =
      typeof error === 'object' &&
      error !== null &&
      'validation' in error &&
      Array.isArray((error as { validation?: unknown }).validation)
        ? (error as { validation: unknown[] }).validation
        : null;
    if (error instanceof ZodError || fastifyValidation) {
      const details = error instanceof ZodError ? error.issues : fastifyValidation;
      return reply.status(400).send({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Dados inválidos.',
          details,
          requestId: request.id,
        },
      });
    }
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'FST_REQ_FILE_TOO_LARGE'
    ) {
      return reply.status(413).send({
        error: {
          code: 'FILE_TOO_LARGE',
          message: 'Arquivo excede o tamanho permitido.',
          details: [],
          requestId: request.id,
        },
      });
    }
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({
        error: {
          code: error.code,
          message: error.message,
          details: error.details,
          requestId: request.id,
          ...error.metadata,
        },
      });
    }
    request.log.error({ err: error }, 'unhandled request error');
    return reply.status(500).send({
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Ocorreu um erro interno.',
        details: [],
        requestId: request.id,
      },
    });
  });
}
