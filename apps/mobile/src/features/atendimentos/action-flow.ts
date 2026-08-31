export const actionConfig = {
  assume: { label: 'Assumir', endpoint: 'assumir', field: null, icon: 'person-add-outline' },
  direct: {
    label: 'Direcionar',
    endpoint: 'direcionar',
    field: 'technicianId',
    icon: 'navigate-outline'
  },
  refuse: {
    label: 'Recusar',
    endpoint: 'recusar',
    field: 'reason',
    icon: 'close-circle-outline'
  },
  putOnHold: {
    label: 'Colocar em espera',
    endpoint: 'esperas',
    field: 'reason',
    icon: 'pause-circle-outline'
  },
  resume: { label: 'Retomar', endpoint: 'retomar', field: null, icon: 'play-circle-outline' },
  conclude: {
    label: 'Concluir',
    endpoint: 'concluir',
    field: 'description',
    icon: 'checkmark-circle-outline'
  },
  finalize: {
    label: 'Finalizar',
    endpoint: 'finalizar',
    field: 'description',
    icon: 'flag-outline'
  },
  interact: {
    label: 'Nova interação',
    endpoint: 'interacoes',
    field: 'text',
    icon: 'chatbubble-ellipses-outline'
  }
} as const;

export type FlowAction = keyof typeof actionConfig;
export type HoldCause = (typeof holdCauses)[number]['value'];

export const holdCauses = [
  { value: 'Terceiro', label: 'Terceiro' },
  { value: 'Nivel3', label: 'Nível 3' },
  { value: 'Cliente', label: 'Cliente' },
  { value: 'Aguardando compra', label: 'Aguardando compra' },
  { value: 'Orçamento', label: 'Orçamento' },
  { value: 'Melhoria', label: 'Melhoria' }
] as const;

export function isFlowAction(value: string): value is FlowAction {
  return Object.prototype.hasOwnProperty.call(actionConfig, value);
}

export function validateAction(
  action: FlowAction,
  input: { text: string; technicianId?: number | null; resumeAt: Date },
  now = Date.now()
): string | null {
  const text = input.text.trim();
  if (action === 'direct' && !input.technicianId) return 'Selecione o técnico responsável.';
  if (['refuse', 'putOnHold', 'conclude', 'finalize'].includes(action) && text.length < 3)
    return 'Informe uma descrição com pelo menos 3 caracteres.';
  if (action === 'interact' && !text) return 'Escreva a interação antes de confirmar.';
  if (action === 'putOnHold' && input.resumeAt.getTime() <= now)
    return 'A previsão de retorno precisa estar no futuro.';
  return null;
}

export function buildActionBody(
  action: FlowAction,
  input: {
    version: number;
    text: string;
    technicianId?: number | null;
    cause: HoldCause;
    resumeAt: Date;
  }
): Record<string, unknown> {
  const text = input.text.trim();
  if (action === 'interact') return { text };
  if (action === 'refuse')
    return {
      version: input.version,
      reason: text,
      technicianId: input.technicianId ?? null
    };
  if (action === 'direct')
    return { version: input.version, technicianId: input.technicianId };
  if (action === 'putOnHold')
    return {
      version: input.version,
      reason: text,
      cause: input.cause,
      resumeAt: input.resumeAt.toISOString()
    };
  const field = actionConfig[action].field;
  return field ? { version: input.version, [field]: text } : { version: input.version };
}
