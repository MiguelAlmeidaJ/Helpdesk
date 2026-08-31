import type { Atendimento } from '@/api/queries';

export function formatDate(value?: string | null) {
  if (!value) return 'Não informado';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(
    new Date(value)
  );
}

export function formatSla(sla: Atendimento['sla']) {
  if (sla.state === 'done') return 'Finalizado';
  if (sla.state === 'overdue') return 'Vencido';
  if (sla.remainingSeconds === undefined) return 'Sem SLA';
  const minutes = Math.max(0, Math.floor(sla.remainingSeconds / 60));
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours}h ${minutes % 60}m` : `${minutes}m`;
}

export function idempotencyKey(action: string) {
  return `mobile-${action}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
