export const statuses = {
  0: { code: 0, key: 'scheduled', label: 'Agendado' },
  1: { code: 1, key: 'waiting', label: 'Aguardando execução' },
  2: { code: 2, key: 'in_progress', label: 'Em execução' },
  3: { code: 3, key: 'on_hold', label: 'Em espera' },
  4: { code: 4, key: 'finalized', label: 'Finalizado' },
  5: { code: 5, key: 'concluded', label: 'Concluído' },
} as const;
export type KnownStatus = keyof typeof statuses;

export function mapStatus(code: number): {
  code: number;
  key: string;
  label: string;
  mutable: boolean;
} {
  if (!Object.hasOwn(statuses, code)) {
    return { code, key: 'unknown', label: 'Status desconhecido', mutable: false };
  }
  return { ...statuses[code as KnownStatus], mutable: true };
}
