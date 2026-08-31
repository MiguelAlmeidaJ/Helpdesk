import { describe, expect, it } from 'vitest';
import { calculateNextRecurrence } from '../src/recurrence/recurrence-processor.js';

const date = (value: string) => new Date(`${value}-03:00`);

describe('recurrence calculation', () => {
  it('supports all simple periods and business days', () => {
    const friday = date('2026-08-14T10:00:00');
    expect(calculateNextRecurrence(friday, 1)).toEqual(date('2026-08-15T10:00:00'));
    expect(calculateNextRecurrence(friday, 8)).toEqual(date('2026-08-17T10:00:00'));
    expect(calculateNextRecurrence(friday, 6)).toEqual(date('2026-08-21T10:00:00'));
    expect(calculateNextRecurrence(friday, 2)).toEqual(date('2026-09-14T10:00:00'));
    expect(calculateNextRecurrence(friday, 3)).toEqual(date('2026-11-14T10:00:00'));
    expect(calculateNextRecurrence(friday, 4)).toEqual(date('2027-02-14T10:00:00'));
    expect(calculateNextRecurrence(friday, 5)).toEqual(date('2027-08-14T10:00:00'));
  });

  it('preserves the configured weekday and week of month', () => {
    const secondTuesday = date('2026-08-11T09:30:00');
    expect(calculateNextRecurrence(secondTuesday, 7, 2)).toEqual(
      date('2026-09-08T09:30:00'),
    );
    expect(calculateNextRecurrence(secondTuesday, 7, 0)).toEqual(
      date('2026-09-29T09:30:00'),
    );
  });
});
