import { describe, expect, it } from 'vitest';
import { resolveEffectivePermissions } from '../src/modules/access/access.service.js';
import { allowedActions, isAfterHours } from '../src/modules/atendimentos/atendimento.policy.js';
import type { AtendimentoRow } from '../src/modules/atendimentos/atendimento.repository.js';
import type { AuthContext } from '../src/shared/security/authorization.js';

function auth(userId: number, permissions: string[]): AuthContext {
  return {
    userId,
    authUserId: userId + 1000,
    sessionId: 'test',
    userType: 1,
    clientIds: [],
    permissions: new Set(permissions),
  };
}

function attendance(statusCode: number, technicianId: number | null): AtendimentoRow {
  return {
    statusCode,
    technicianId,
    requesterPhone: '5511999999999',
    technicianFeedbackLink: 'https://example.test/feedback',
  } as AtendimentoRow;
}

describe('Auth V2 permission precedence', () => {
  it('allows permissions inherited from one or multiple roles', () => {
    expect(resolveEffectivePermissions(['a', 'b'], [])).toEqual(new Set(['a', 'b']));
  });
  it('adds an individual ALLOW', () => {
    expect(resolveEffectivePermissions([], [{ permission: 'a', effect: 'ALLOW' }])).toEqual(new Set(['a']));
  });
  it('makes individual DENY prevail over roles and ALLOW', () => {
    const result = resolveEffectivePermissions(
      ['a', 'b'],
      [{ permission: 'a', effect: 'ALLOW' }, { permission: 'a', effect: 'DENY' }],
    );
    expect(result).toEqual(new Set(['b']));
  });
  it('denies absent permissions', () => {
    expect(resolveEffectivePermissions([], []).has('a')).toBe(false);
  });
});

describe('attendance V2 policy', () => {
  const businessHours = new Date('2026-08-13T15:00:00.000Z');
  it('only lets the responsible technician start an assigned waiting attendance', () => {
    const row = attendance(1, 10);
    expect(allowedActions(row, auth(10, ['atendimentos.iniciar']))).toContain('assume');
    expect(allowedActions(row, auth(11, ['atendimentos.iniciar']))).not.toContain('assume');
  });
  it('lets a technician take an unassigned waiting attendance', () => {
    expect(allowedActions(attendance(1, null), auth(11, ['atendimentos.iniciar']))).toContain('assume');
  });
  it('never offers hold while waiting for execution', () => {
    const actions = allowedActions(attendance(1, null), auth(11, [
      'atendimentos.iniciar',
      'atendimentos.direcionar',
      'atendimentos.recusar',
      'atendimentos.colocar_espera',
      'atendimentos.interagir',
      'atendimentos.editar',
    ]));
    expect(actions).toEqual(expect.arrayContaining(['assume', 'direct']));
    expect(actions).not.toContain('putOnHold');
  });
  it('lets any capable technician redistribute all operational and closed states', () => {
    for (const status of [1, 2, 3, 4, 5]) {
      expect(allowedActions(attendance(status, 10), auth(11, ['atendimentos.recusar']))).toContain('refuse');
    }
  });
  it('only concludes execution when the user is responsible', () => {
    expect(allowedActions(attendance(2, 10), auth(10, ['atendimentos.concluir']))).toContain('conclude');
    expect(allowedActions(attendance(2, 10), auth(11, ['atendimentos.concluir']))).not.toContain('conclude');
    expect(allowedActions(attendance(3, 10), auth(10, ['atendimentos.concluir']))).not.toContain('conclude');
  });
  it('only puts execution on hold and only the responsible technician resumes', () => {
    expect(allowedActions(attendance(2, 10), auth(20, ['atendimentos.colocar_espera']), businessHours)).toContain('putOnHold');
    expect(allowedActions(attendance(1, 10), auth(20, ['atendimentos.colocar_espera']), businessHours)).not.toContain('putOnHold');
    expect(allowedActions(attendance(3, 10), auth(10, ['atendimentos.retomar']))).toContain('resume');
    expect(allowedActions(attendance(3, 10), auth(11, ['atendimentos.retomar']))).not.toContain('resume');
  });
  it('lets every authorized user put execution on hold from 19:00 until 07:00 in São Paulo', () => {
    const ordinaryUser = auth(30, ['atendimentos.visualizar']);
    expect(isAfterHours(new Date('2026-08-13T21:59:59.000Z'))).toBe(false);
    expect(allowedActions(attendance(2, 10), ordinaryUser, new Date('2026-08-13T21:59:59.000Z'))).not.toContain('putOnHold');
    expect(isAfterHours(new Date('2026-08-13T22:00:00.000Z'))).toBe(true);
    expect(allowedActions(attendance(2, 10), ordinaryUser, new Date('2026-08-13T22:00:00.000Z'))).toContain('putOnHold');
    expect(allowedActions(attendance(2, 10), ordinaryUser, new Date('2026-08-14T09:59:59.000Z'))).toContain('putOnHold');
    expect(isAfterHours(new Date('2026-08-14T10:00:00.000Z'))).toBe(false);
    expect(allowedActions(attendance(2, 10), ordinaryUser, new Date('2026-08-14T10:00:00.000Z'))).not.toContain('putOnHold');
    expect(allowedActions(attendance(1, 10), ordinaryUser, new Date('2026-08-13T23:00:00.000Z'))).not.toContain('putOnHold');
  });
  it('only finalizes concluded attendances', () => {
    for (const status of [2, 3, 4]) {
      expect(allowedActions(attendance(status, 10), auth(20, ['atendimentos.finalizar']))).not.toContain('finalize');
    }
    expect(allowedActions(attendance(5, 10), auth(20, ['atendimentos.finalizar']))).toContain('finalize');
  });
  it('blocks interactions on hold and finalized but allows concluded', () => {
    const user = auth(20, ['atendimentos.interagir']);
    expect(allowedActions(attendance(3, 10), user)).not.toContain('interact');
    expect(allowedActions(attendance(4, 10), user)).not.toContain('interact');
    expect(allowedActions(attendance(5, 10), user)).toContain('interact');
  });
  it('blocks edits on concluded and finalized', () => {
    const user = auth(20, ['atendimentos.editar']);
    expect(allowedActions(attendance(3, 10), user)).toContain('edit');
    expect(allowedActions(attendance(5, 10), user)).not.toContain('edit');
    expect(allowedActions(attendance(4, 10), user)).not.toContain('edit');
  });
  it('restricts attachment mutations to execution and respects ownership capabilities', () => {
    const owner = auth(10, ['atendimentos.anexar', 'atendimentos.excluir_anexo']);
    expect(allowedActions(attendance(2, 10), owner)).toEqual(expect.arrayContaining(['attach', 'deleteAttachment']));
    expect(allowedActions(attendance(2, 11), owner)).not.toContain('attach');
    const quality = auth(20, ['atendimentos.anexar_terceiros', 'atendimentos.excluir_anexo_terceiros']);
    expect(allowedActions(attendance(2, 10), quality)).toEqual(expect.arrayContaining(['attach', 'deleteAttachment']));
    expect(allowedActions(attendance(3, 10), quality)).not.toContain('attach');
  });
});
