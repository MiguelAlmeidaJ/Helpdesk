import { describe, expect, it } from 'vitest';
import { assertClientScope, sqlClientScope } from '../src/shared/security/authorization.js';
import { mapStatus } from '../src/modules/atendimentos/status.js';
import { allowedActions, transition } from '../src/modules/atendimentos/state-machine.js';
import { calculateSla } from '../src/modules/atendimentos/sla.js';
import { currentQuarter, resolvePeriod } from '../src/modules/dashboard/dashboard.service.js';
import { plainText, safeLegacyHtml } from '../src/shared/security/sanitize.js';
import { mapInteractionType } from '../src/modules/interactions/interaction-types.js';
import { requestHash } from '../src/shared/security/idempotency.js';
import type { AuthContext } from '../src/shared/security/authorization.js';

describe('client scope', () => {
  const auth: AuthContext = {
    userId: 7,
    authUserId: null,
    sessionId: 's',
    userType: 2,
    clientIds: [10, 20],
    permissions: new Set(['atendimentos.visualizar']),
  };
  it('never treats empty external scope as global', () => {
    expect(sqlClientScope({ ...auth, clientIds: [] }, 'a.cliente').sql).toBe('1 = 0');
  });
  it('rejects a client outside scope', () => {
    expect(() => {
      assertClientScope(auth, 30);
    }).toThrowError('Cliente fora do escopo');
  });
});

describe('status machine', () => {
  it('maps known and anomalous legacy status', () => {
    expect(mapStatus(2).key).toBe('in_progress');
    expect(mapStatus(2287)).toMatchObject({ key: 'unknown', mutable: false });
  });
  it('allows only the documented transitions', () => {
    expect(transition(3, 'resume')).toBe(2);
    expect(() => transition(1, 'finalize')).toThrowError('Transição');
    expect(allowedActions(2, true)).toContain('conclude');
  });
});

describe('SLA', () => {
  it('adds closed holds', () => {
    const result = calculateSla({
      openedAt: new Date('2026-07-30T10:00:00.000Z'),
      slaMinutes: 120,
      closedHoldSeconds: 3600,
      status: 2,
      bellMinutes: 20,
      attentionMinutes: 40,
      warningMinutes: 60,
      criticalMinutes: 100,
      now: new Date('2026-07-30T12:00:00.000Z'),
    });
    expect(result.dueAt).toBe('2026-07-30T13:00:00.000Z');
    expect(result.remainingSeconds).toBe(3600);
  });
  it('uses the PHP bell thresholds without changing the due date', () => {
    const result = calculateSla({
      openedAt: new Date('2026-07-30T10:00:00.000Z'),
      slaMinutes: 60,
      closedHoldSeconds: 0,
      status: 2,
      bellMinutes: 60,
      attentionMinutes: 40,
      warningMinutes: 60,
      criticalMinutes: 100,
      now: new Date('2026-07-30T10:00:00.000Z'),
    });
    expect(result.dueAt).toBe('2026-07-30T11:00:00.000Z');
    expect(result.alertLevel).toBe('alert');
  });
  it('uses the same final progress warning band as the PHP renderer', () => {
    const result = calculateSla({
      openedAt: new Date('2026-07-30T10:00:00.000Z'),
      slaMinutes: 60,
      closedHoldSeconds: 0,
      status: 2,
      bellMinutes: 0,
      attentionMinutes: 40,
      warningMinutes: 60,
      criticalMinutes: 100,
      now: new Date('2026-07-30T10:28:00.000Z'),
    });
    expect(result.state).toBe('warning');
  });
});

describe('dashboard periods', () => {
  it('resolves month and quarter deterministically', () => {
    const now = new Date('2026-07-30T12:00:00.000Z');
    expect(resolvePeriod({ quick: 'month' }, now)).toEqual({
      start: '2026-07-01',
      end: '2026-07-31',
    });
    expect(currentQuarter(now)).toMatchObject({ year: 2026, quarter: 3 });
  });
  it('swaps an inverted explicit period like the PHP dashboard', () => {
    expect(resolvePeriod({ startDate: '2026-07-31', endDate: '2026-07-01' })).toEqual({
      start: '2026-07-01',
      end: '2026-07-31',
    });
  });
});

describe('safe values', () => {
  it('sanitizes arbitrary HTML', () => {
    expect(plainText('<script>x</script><b>ok</b>')).toBe('ok');
    expect(safeLegacyHtml('<img src=x onerror=x><strong>ok</strong>')).toBe('<strong>ok</strong>');
  });
  it('maps interactions and hashes idempotency input consistently', () => {
    expect(mapInteractionType(12)).toMatchObject({
      key: 'attachment_added',
      label: 'Anexo adicionado',
    });
    expect(requestHash({ a: 1 })).toBe(requestHash({ a: 1 }));
  });
});
