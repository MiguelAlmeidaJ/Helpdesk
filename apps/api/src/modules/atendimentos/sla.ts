export interface SlaInput {
  openedAt: Date;
  slaMinutes: number;
  closedHoldSeconds: number;
  status: number;
  bellMinutes: number;
  attentionMinutes: number;
  warningMinutes: number;
  criticalMinutes: number;
  now?: Date;
}

export function calculateSla(input: SlaInput) {
  const dueAt = new Date(
    input.openedAt.getTime() + input.slaMinutes * 60_000 + input.closedHoldSeconds * 1_000,
  );
  const remainingSeconds = Math.trunc(
    (dueAt.getTime() - (input.now ?? new Date()).getTime()) / 1_000,
  );
  const remainingMinutes = Math.floor(remainingSeconds / 60);
  const progressWidth = Math.max(0, Math.min(100, 110 - (remainingMinutes / 180) * 100));
  const state =
    input.status <= 0
      ? 'not_applicable'
      : input.status === 4
        ? 'done'
        : remainingSeconds < 0
          ? 'overdue'
          : progressWidth > 92
            ? 'warning'
            : 'ok';
  const alertLevel =
    input.status < 1 || input.status >= 3
      ? 'normal'
      : input.bellMinutes >= input.criticalMinutes
        ? 'critical'
        : input.bellMinutes >= input.warningMinutes
          ? 'alert'
          : input.bellMinutes >= input.attentionMinutes
            ? 'attention'
            : 'normal';
  return { dueAt: dueAt.toISOString(), remainingSeconds, state, paused: false, alertLevel };
}
