import { formatDate, formatSla, idempotencyKey } from '@/utils/format';

describe('formatters', () => {
  it('formats SLA states without recalculating the backend deadline', () => {
    expect(formatSla({ state: 'overdue' })).toBe('Vencido');
    expect(formatSla({ state: 'done' })).toBe('Finalizado');
    expect(formatSla({ state: 'ok', remainingSeconds: 5400 })).toBe('1h 30m');
    expect(formatSla({ state: 'not_applicable' })).toBe('Sem SLA');
  });

  it('formats dates and missing values', () => {
    expect(formatDate(null)).toBe('Não informado');
    expect(formatDate('2026-07-30T14:20:00-03:00')).toContain('30/07/2026');
  });

  it('creates a stable key per logical attempt and different keys between attempts', () => {
    const first = idempotencyKey('create');
    const second = idempotencyKey('create');
    expect(first).toMatch(/^mobile-create-/);
    expect(second).not.toBe(first);
  });
});
