import { AppError } from '../../shared/errors/app-error.js';
import type { AuthContext } from '../../shared/security/authorization.js';
import type { AtendimentoRow } from './atendimento.repository.js';

export type AtendimentoUiAction =
  | 'assume' | 'direct' | 'refuse' | 'putOnHold' | 'resume' | 'conclude' | 'finalize'
  | 'interact' | 'feedback' | 'edit' | 'attach' | 'deleteAttachment';

const businessTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Sao_Paulo',
  hour: '2-digit',
  hourCycle: 'h23',
});

export function isAfterHours(date: Date): boolean {
  const hour = Number(businessTime.formatToParts(date).find(({ type }) => type === 'hour')?.value);
  return hour >= 19 || hour < 7;
}

function has(auth: AuthContext, permission: string, legacyPermission?: string): boolean {
  if (auth.authUserId !== null) return auth.permissions.has(permission);
  return auth.permissions.has(legacyPermission ?? permission);
}

export function allowedActions(
  row: AtendimentoRow,
  auth: AuthContext,
  now = new Date(),
): AtendimentoUiAction[] {
  if (!Number.isInteger(row.statusCode) || row.statusCode < 0 || row.statusCode > 5) return [];
  if (auth.authUserId === null) return legacyAllowedActions(row, auth, now);
  const status = row.statusCode;
  const owner = row.technicianId === auth.userId;
  const unassigned = row.technicianId === null;
  const actions: AtendimentoUiAction[] = [];
  if (status === 1 && (unassigned || owner) && has(auth, 'atendimentos.iniciar')) actions.push('assume');
  if (status === 1 && (unassigned || owner) && has(auth, 'atendimentos.direcionar')) actions.push('direct');
  if (status >= 1 && has(auth, 'atendimentos.recusar')) actions.push('refuse');
  if (status === 2 && (has(auth, 'atendimentos.colocar_espera') || isAfterHours(now))) {
    actions.push('putOnHold');
  }
  if (status === 3 && owner && has(auth, 'atendimentos.retomar')) actions.push('resume');
  if (status === 2 && owner && has(auth, 'atendimentos.concluir')) actions.push('conclude');
  if (status === 5 && has(auth, 'atendimentos.finalizar')) actions.push('finalize');
  if ([0, 1, 2, 5].includes(status) && has(auth, 'atendimentos.interagir')) actions.push('interact');
  if ([0, 1, 2, 3].includes(status) && has(auth, 'atendimentos.editar')) actions.push('edit');
  if (
    status === 2 &&
    ((owner && has(auth, 'atendimentos.anexar')) || has(auth, 'atendimentos.anexar_terceiros'))
  ) actions.push('attach');
  if (
    status === 2 &&
    ((owner && has(auth, 'atendimentos.excluir_anexo')) ||
      has(auth, 'atendimentos.excluir_anexo_terceiros'))
  ) actions.push('deleteAttachment');
  if (
    status === 5 && has(auth, 'atendimentos.interagir') && row.requesterPhone &&
    row.technicianFeedbackLink
  ) actions.push('feedback');
  return actions;
}

export function assertAllowed(
  row: AtendimentoRow,
  auth: AuthContext,
  action: AtendimentoUiAction,
  now = new Date(),
): void {
  if (!allowedActions(row, auth, now).includes(action)) {
    throw new AppError(
      'ACTION_NOT_ALLOWED',
      403,
      'Esta ação não é permitida para o usuário ou para o estado atual do atendimento.',
    );
  }
}

function legacyAllowedActions(
  row: AtendimentoRow,
  auth: AuthContext,
  now: Date,
): AtendimentoUiAction[] {
  const status = row.statusCode;
  const owner = row.technicianId === auth.userId;
  const unassigned = row.technicianId === null;
  const manager = auth.permissions.has('atendimentos.editar_terceiros');
  const execute = auth.permissions.has('atendimentos.executar');
  const actions: AtendimentoUiAction[] = [];
  if (status === 1 && execute && (unassigned || owner || manager)) actions.push('assume');
  if ([1, 2].includes(status) && (owner || manager) && execute) actions.push('direct');
  if ([1, 2].includes(status) && (owner || manager) &&
      (manager || auth.permissions.has('atendimentos.recusar'))) actions.push('refuse');
  if (status === 2 && (
    ((owner || manager) && auth.permissions.has('atendimentos.colocar_espera')) ||
    isAfterHours(now)
  )) actions.push('putOnHold');
  if (status === 3 && (owner || manager) && execute) actions.push('resume');
  if (status === 2 && (owner || manager) && execute) actions.push('conclude');
  if ([2, 3, 5].includes(status) && (owner || manager) && execute) actions.push('finalize');
  if (execute) actions.push('interact');
  if (auth.permissions.has('atendimentos.editar')) actions.push('edit');
  if ((owner && execute) || manager) actions.push('attach', 'deleteAttachment');
  if ([2, 3, 5].includes(status) && (owner || manager) && execute &&
      row.requesterPhone && row.technicianFeedbackLink) actions.push('feedback');
  return actions;
}
