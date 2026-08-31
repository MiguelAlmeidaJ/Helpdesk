import { z } from 'zod';

const technician = z
  .union([z.coerce.number().int().positive(), z.enum(['me', 'unassigned'])])
  .optional();
const writableType = z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(6)]);

export const listSchema = z.object({
  id: z.coerce.number().int().positive().optional(),
  q: z.string().trim().min(1).max(200).optional(),
  status: z.coerce.number().int().min(0).max(5).optional(),
  clientId: z.coerce.number().int().positive().optional(),
  requesterId: z.coerce.number().int().positive().optional(),
  technicianId: technician,
  type: z.coerce.number().int().min(0).max(7).optional(),
  openedFrom: z.string().date().optional(),
  openedTo: z.string().date().optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  sort: z
    .enum([
      'id',
      'client',
      'openedAt',
      'level',
      'priority',
      'serviceMode',
      'technician',
      'status',
      'sla',
    ])
    .default('sla'),
  direction: z.enum(['asc', 'desc']).default('asc'),
});

export const idSchema = z.object({ id: z.coerce.number().int().positive() });
export const versionSchema = z.object({ version: z.number().int().nonnegative() });
export const directionSchema = versionSchema.extend({
  technicianId: z.number().int().positive(),
  reason: z.string().trim().min(3).max(2000).optional(),
});
export const reasonSchema = versionSchema.extend({
  reason: z.string().trim().min(3).max(2000),
  technicianId: z.number().int().positive().nullable().optional(),
});
export const holdSchema = reasonSchema.extend({
  cause: z.enum(['Terceiro', 'Nivel3', 'Cliente', 'Aguardando compra', 'Orçamento', 'Melhoria']),
  resumeAt: z.string().datetime({ offset: true }),
});
export const closeSchema = versionSchema.extend({
  description: z.string().trim().min(3).max(20_000),
});
export const interactionSchema = z.object({
  text: z.string().trim().min(1).max(20_000),
});

export const createSchema = z
  .object({
    clientId: z.number().int().positive(),
    requesterId: z.number().int().positive(),
    locationId: z.number().int().positive(),
    type: writableType,
    categoryId: z.number().int().positive(),
    subcategoryId: z.number().int().positive(),
    itemId: z.number().int().positive(),
    level: z.number().int().min(0).max(6),
    priority: z.number().int().min(0).max(4),
    serviceMode: z.number().int().min(1).max(4),
    description: z.string().trim().min(1).max(20_000),
    technicianId: z.number().int().positive().nullable().optional(),
    openedAt: z.string().datetime({ offset: true }).optional(),
    scheduledFor: z.string().datetime({ offset: true }).optional(),
    recurrent: z.boolean().default(false),
    recurrenceData: z
      .object({
        name: z.string().trim().min(1).max(180),
        nextAt: z.string().datetime({ offset: true }),
        intervalCode: z.number().int().min(1).max(8),
        mode: z.enum(['fixed', 'continuous']).default('fixed'),
        times: z.number().int().min(1).max(31).optional(),
        week: z.number().int().min(0).max(5).nullable().optional(),
      })
      .optional(),
  })
  .superRefine((input, context) => {
    if (input.recurrent && !input.recurrenceData) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['recurrenceData'],
        message: 'Dados de recorrência são obrigatórios quando recurrent=true',
      });
    }
    if (
      input.recurrenceData &&
      input.recurrenceData.mode !== 'continuous' &&
      !input.recurrenceData.times
    ) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['recurrenceData', 'times'],
        message: 'Quantidade é obrigatória para recorrência fixa',
      });
    }
  });

export const patchSchema = z
  .object({
    version: z.number().int().nonnegative(),
    requesterId: z.number().int().positive().optional(),
    type: writableType.optional(),
    categoryId: z.number().int().positive().optional(),
    subcategoryId: z.number().int().positive().optional(),
    itemId: z.number().int().positive().nullable().optional(),
    level: z.number().int().min(0).max(6).optional(),
    priority: z.number().int().min(0).max(4).optional(),
    serviceMode: z.number().int().min(1).max(4).optional(),
    description: z.string().trim().min(1).max(20_000).optional(),
  })
  .refine(
    (input) => Object.keys(input).some((key) => key !== 'version'),
    'Nenhuma alteração informada',
  );
