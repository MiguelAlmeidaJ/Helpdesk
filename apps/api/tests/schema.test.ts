import { describe, expect, it } from 'vitest';
import {
  createSchema,
  listSchema,
  patchSchema,
} from '../src/modules/atendimentos/atendimento.schemas.js';
import { dashboardQuerySchema } from '../src/modules/dashboard/dashboard.service.js';

const validCreate = {
  clientId: 10,
  requesterId: 20,
  locationId: 21,
  type: 3,
  categoryId: 30,
  subcategoryId: 40,
  itemId: 41,
  level: 1,
  priority: 1,
  serviceMode: 1,
  description: 'Fixture anonimizada',
};

describe('request schemas', () => {
  it('uses the real PHP list defaults', () => {
    expect(listSchema.parse({})).toMatchObject({
      page: 1,
      limit: 50,
      sort: 'sla',
      direction: 'asc',
    });
  });

  it('accepts only the writable attendance types exposed by the PHP form', () => {
    expect(createSchema.parse(validCreate).type).toBe(3);
    expect(() => createSchema.parse({ ...validCreate, type: 7 })).toThrow();
  });

  it('requires structured recurrence data for recurring records', () => {
    expect(() => createSchema.parse({ ...validCreate, recurrent: true })).toThrow();
    expect(
      createSchema.parse({
        ...validCreate,
        recurrent: true,
        recurrenceData: {
          name: 'Rotina mensal',
          nextAt: '2026-08-01T09:00:00-03:00',
          intervalCode: 2,
          mode: 'fixed',
          times: 3,
          week: null,
        },
      }).recurrent,
    ).toBe(true);
  });

  it('requires a real patch beyond the concurrency version', () => {
    expect(() => patchSchema.parse({ version: 1 })).toThrow();
    expect(patchSchema.parse({ version: 1, priority: 4 }).priority).toBe(4);
  });

  it('rejects ambiguous dashboard periods', () => {
    expect(() => dashboardQuerySchema.parse({ quick: 'month', startDate: '2026-07-01' })).toThrow();
  });
});
