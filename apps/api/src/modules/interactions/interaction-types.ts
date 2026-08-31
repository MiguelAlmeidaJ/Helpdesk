const interactionTypes = {
  1: { key: 'opening', label: 'Abertura' },
  2: { key: 'start', label: 'Início' },
  3: { key: 'refusal', label: 'Recusa' },
  4: { key: 'routing', label: 'Direcionamento' },
  5: { key: 'hold', label: 'Espera' },
  6: { key: 'resume', label: 'Retomada' },
  7: { key: 'interaction', label: 'Interação' },
  8: { key: 'finalization', label: 'Finalização' },
  9: { key: 'edit', label: 'Edição' },
  10: { key: 'conclusion', label: 'Conclusão' },
  11: { key: 'attachment_deleted', label: 'Anexo excluído' },
  12: { key: 'attachment_added', label: 'Anexo adicionado' },
} as const;

export function mapInteractionType(code: number): { key: string; label: string } {
  return Object.hasOwn(interactionTypes, code)
    ? interactionTypes[code as keyof typeof interactionTypes]
    : { key: 'unknown', label: 'Evento' };
}
