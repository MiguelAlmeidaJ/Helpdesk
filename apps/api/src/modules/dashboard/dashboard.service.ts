import { z } from 'zod';

export const dashboardQuerySchema = z
  .object({
    startDate: z.string().date().optional(),
    endDate: z.string().date().optional(),
    quick: z.enum(['today', 'week', 'month', 'quarter']).optional(),
  })
  .refine(
    (value) =>
      !(
        value.quick !== undefined &&
        (value.startDate !== undefined || value.endDate !== undefined)
      ),
    {
      message: 'quick não pode ser combinado com datas explícitas',
    },
  )
  .refine(
    (value) =>
      !(
        (value.startDate !== undefined && value.endDate === undefined) ||
        (value.startDate === undefined && value.endDate !== undefined)
      ),
    { message: 'startDate e endDate devem ser informadas juntas' },
  );

function dateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function saoPauloDate(now: Date): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return new Date(Date.UTC(value('year'), value('month') - 1, value('day')));
}

function startOfWeek(date: Date): Date {
  const result = new Date(date);
  const weekday = result.getUTCDay() || 7;
  result.setUTCDate(result.getUTCDate() - weekday + 1);
  return result;
}

export function resolvePeriod(
  input: z.infer<typeof dashboardQuerySchema>,
  now = new Date(),
): { start: string; end: string } {
  if (input.startDate && input.endDate) {
    return input.startDate <= input.endDate
      ? { start: input.startDate, end: input.endDate }
      : { start: input.endDate, end: input.startDate };
  }
  const quick = input.quick ?? 'month';
  const start = saoPauloDate(now);
  const end = new Date(start);
  if (quick === 'week') {
    start.setTime(startOfWeek(start).getTime());
    end.setUTCDate(start.getUTCDate() + 6);
  } else if (quick === 'month') {
    start.setUTCDate(1);
    end.setUTCMonth(start.getUTCMonth() + 1, 0);
  } else if (quick === 'quarter') {
    start.setUTCMonth(Math.floor(start.getUTCMonth() / 3) * 3, 1);
    end.setUTCMonth(start.getUTCMonth() + 3, 0);
  }
  return { start: dateOnly(start), end: dateOnly(end) };
}

export function currentQuarter(now = new Date()): {
  year: number;
  quarter: number;
  label: string;
  start: string;
  end: string;
} {
  const local = saoPauloDate(now);
  const year = local.getUTCFullYear();
  const quarter = Math.floor(local.getUTCMonth() / 3) + 1;
  const start = new Date(Date.UTC(year, (quarter - 1) * 3, 1));
  const end = new Date(Date.UTC(year, quarter * 3, 0));
  return {
    year,
    quarter,
    label: `${String(quarter)}º trimestre de ${String(year)}`,
    start: dateOnly(start),
    end: dateOnly(end),
  };
}
