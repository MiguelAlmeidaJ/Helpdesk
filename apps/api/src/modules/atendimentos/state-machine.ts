import { AppError } from '../../shared/errors/app-error.js';
import type { KnownStatus } from './status.js';

export type AtendimentoAction =
  'activate' | 'assume' | 'direct' | 'refuse' | 'putOnHold' | 'resume' | 'conclude' | 'finalize';

const v2Transitions: Record<AtendimentoAction, ReadonlyMap<KnownStatus, KnownStatus>> = {
  activate: new Map([[0, 1]]),
  assume: new Map([[1, 2]]),
  direct: new Map([[1, 1]]),
  refuse: new Map([[1, 1], [2, 1], [3, 1], [4, 1], [5, 1]]),
  putOnHold: new Map([[2, 3]]),
  resume: new Map([[3, 2]]),
  conclude: new Map([[2, 5]]),
  finalize: new Map([[5, 4]]),
};

const legacyTransitions: Record<AtendimentoAction, ReadonlyMap<KnownStatus, KnownStatus>> = {
  ...v2Transitions,
  direct: new Map([[1, 1], [2, 1]]),
  refuse: new Map([[1, 1], [2, 1]]),
  putOnHold: new Map([[1, 3], [2, 3]]),
  finalize: new Map([[2, 4], [3, 4], [5, 4]]),
};

export function transition(
  current: KnownStatus,
  action: AtendimentoAction,
  legacy = false,
): KnownStatus {
  const next = (legacy ? legacyTransitions : v2Transitions)[action].get(current);
  if (next === undefined) {
    throw new AppError('INVALID_STATUS_TRANSITION', 409, 'Transição de status não permitida.');
  }
  return next;
}

export function allowedActions(status: KnownStatus, canExecute: boolean): string[] {
  if (!canExecute) return [];
  return (Object.keys(v2Transitions) as AtendimentoAction[])
    .filter((action) => action !== 'activate' && v2Transitions[action].has(status));
}
