import { z } from 'zod';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data inválida.');

export const rdIdSchema = z.object({ id: z.coerce.number().int().positive() });

export const rdAttachmentSchema = rdIdSchema.extend({
  attachmentIndex: z.coerce.number().int().min(0),
});

export const rdListSchema = z.object({
  start: date.optional(),
  end: date.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const rdClientListSchema = z.object({
  q: z.string().trim().max(100).default(''),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const rdInputSchema = z.object({
  amount: z.coerce.number().positive().max(99_999_999.99),
  categoryId: z.coerce.number().int().positive(),
  clientId: z.coerce.number().int().positive(),
  pixTypeId: z.coerce.number().int().positive(),
  pix: z.string().trim().min(1).max(255),
  remarks: z.string().trim().max(5000).default(''),
});

export type RdInput = z.infer<typeof rdInputSchema>;
