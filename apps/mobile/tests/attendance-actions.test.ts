import {
  actionConfig,
  buildActionBody,
  isFlowAction,
  validateAction,
  type FlowAction
} from '@/features/atendimentos/action-flow';

const future = new Date('2030-01-02T12:00:00.000Z');
const now = new Date('2030-01-01T12:00:00.000Z').getTime();

describe('attendance action flow', () => {
  it('defines every action and rejects unknown values', () => {
    expect(Object.keys(actionConfig)).toEqual([
      'assume',
      'direct',
      'refuse',
      'putOnHold',
      'resume',
      'conclude',
      'finalize',
      'interact'
    ]);
    expect(isFlowAction('interact')).toBe(true);
    expect(isFlowAction('delete')).toBe(false);
  });

  it.each<[FlowAction, Record<string, unknown>]>([
    ['assume', { version: 7 }],
    ['direct', { version: 7, technicianId: 42 }],
    ['refuse', { version: 7, reason: 'Motivo válido', technicianId: 42 }],
    [
      'putOnHold',
      {
        version: 7,
        reason: 'Aguardando retorno',
        cause: 'Cliente',
        resumeAt: future.toISOString()
      }
    ],
    ['resume', { version: 7 }],
    ['conclude', { version: 7, description: 'Atendimento concluído' }],
    ['finalize', { version: 7, description: 'Atendimento finalizado' }],
    ['interact', { text: 'Nova interação' }]
  ])('builds the %s request body', (action, expected) => {
    const textByAction: Partial<Record<FlowAction, string>> = {
      refuse: ' Motivo válido ',
      putOnHold: ' Aguardando retorno ',
      conclude: ' Atendimento concluído ',
      finalize: ' Atendimento finalizado ',
      interact: ' Nova interação '
    };
    expect(
      buildActionBody(action, {
        version: 7,
        text: textByAction[action] ?? '',
        technicianId: 42,
        cause: 'Cliente',
        resumeAt: future
      })
    ).toEqual(expected);
  });

  it('validates all required user input without blocking immediate actions', () => {
    expect(validateAction('assume', { text: '', resumeAt: future }, now)).toBeNull();
    expect(validateAction('resume', { text: '', resumeAt: future }, now)).toBeNull();
    expect(validateAction('direct', { text: '', resumeAt: future }, now)).toBe(
      'Selecione o técnico responsável.'
    );
    expect(validateAction('refuse', { text: 'x', resumeAt: future }, now)).toContain(
      'pelo menos 3'
    );
    expect(validateAction('conclude', { text: 'x', resumeAt: future }, now)).toContain(
      'pelo menos 3'
    );
    expect(validateAction('finalize', { text: 'x', resumeAt: future }, now)).toContain(
      'pelo menos 3'
    );
    expect(validateAction('interact', { text: ' ', resumeAt: future }, now)).toContain(
      'interação'
    );
    expect(
      validateAction('putOnHold', {
        text: 'Motivo válido',
        resumeAt: new Date(now - 1)
      }, now)
    ).toContain('futuro');
  });
});
