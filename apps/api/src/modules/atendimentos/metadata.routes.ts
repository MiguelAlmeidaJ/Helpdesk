import type { FastifyInstance } from 'fastify';
import { requirePermission } from '../../shared/security/authorization.js';
import {
  attendanceLevels,
  attendancePriorities,
  attendanceServiceModes,
  attendanceTypes,
  recurrenceIntervals,
} from './metadata.js';
import { MetadataRepository } from './metadata.repository.js';
import { statuses } from './status.js';

export function metadataRoutes(app: FastifyInstance): void {
  const repository = new MetadataRepository(app.db);
  app.get('/metadados', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'atendimentos.visualizar');
    const config = await repository.configuration();
    return {
      statuses: Object.values(statuses),
      types: attendanceTypes,
      levels: attendanceLevels,
      priorities: attendancePriorities,
      serviceModes: attendanceServiceModes,
      recurrenceIntervals,
      interactionTypes: [
        { code: 1, key: 'opening' },
        { code: 2, key: 'start' },
        { code: 3, key: 'refusal' },
        { code: 4, key: 'routing' },
        { code: 5, key: 'hold' },
        { code: 6, key: 'resume' },
        { code: 7, key: 'interaction' },
        { code: 8, key: 'finalization' },
        { code: 9, key: 'edit' },
        { code: 10, key: 'conclusion' },
        { code: 11, key: 'attachment_deleted' },
        { code: 12, key: 'attachment_added' },
      ],
      sla: config
        ? {
            unit: 'minutes',
            levelMinutes: {
              1: config.sla_n1,
              2: config.sla_n2,
              3: config.sla_n3,
              4: config.sla_n4,
              5: config.sla_n5,
              6: config.sla_n12,
            },
            bellThresholdMinutes: {
              attention: config.sla_n1,
              alert: config.sla_n2,
              critical: config.sla_n3,
            },
            configuredAlertMinutes: config.tempo_alerta,
          }
        : null,
    };
  });
}
