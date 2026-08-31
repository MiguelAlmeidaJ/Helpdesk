export const attendanceTypes = [
  { code: 0, key: 'not_informed', label: 'Não informado' },
  { code: 1, key: 'failure', label: 'Falha' },
  { code: 2, key: 'relationship', label: 'Relacionamento' },
  { code: 3, key: 'service_request', label: 'Requisição de Serviços' },
  { code: 4, key: 'information_request', label: 'Requisição de Informação' },
  { code: 5, key: 'monitoring_notification', label: 'Notificação de monitoramento' },
  { code: 6, key: 'improvement', label: 'Melhoria' },
  { code: 7, key: 'task', label: 'Tarefa' },
] as const;

export const attendanceLevels = [
  { code: 0, label: 'Não informado' },
  { code: 1, label: 'Nível 1' },
  { code: 2, label: 'Nível 2' },
  { code: 3, label: 'Nível 3' },
  { code: 4, label: 'Rotina' },
  { code: 5, label: 'Administrativo' },
  { code: 6, label: 'Tarefa' },
] as const;

export const attendancePriorities = [
  { code: 0, label: 'Não informado' },
  { code: 1, label: 'Baixa' },
  { code: 2, label: 'Média' },
  { code: 3, label: 'Alta' },
  { code: 4, label: 'Urgente' },
] as const;

export const attendanceServiceModes = [
  { code: 1, label: 'Remoto' },
  { code: 2, label: 'Presencial' },
  { code: 3, label: 'Remoto - Plantão' },
  { code: 4, label: 'Presencial - Plantão' },
] as const;

export const recurrenceIntervals = [
  { code: 1, label: 'Diário' },
  { code: 8, label: 'Dias úteis' },
  { code: 6, label: 'Semanal' },
  { code: 7, label: 'Mesmo dia e semana do mês' },
  { code: 2, label: 'Todo mês' },
  { code: 3, label: 'A cada 3 meses' },
  { code: 4, label: 'A cada 6 meses' },
  { code: 5, label: 'A cada 12 meses' },
] as const;

export function labelFor(values: readonly { code: number; label: string }[], code: number): string {
  return values.find((value) => value.code === code)?.label ?? 'Não informado';
}
