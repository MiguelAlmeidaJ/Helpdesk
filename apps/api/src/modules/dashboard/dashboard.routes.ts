import type { FastifyInstance } from 'fastify';
import { requirePermission } from '../../shared/security/authorization.js';
import { DashboardRepository, type Area } from './dashboard.repository.js';
import { currentQuarter, dashboardQuerySchema, resolvePeriod } from './dashboard.service.js';

export function dashboardRoutes(app: FastifyInstance): void {
  const repository = new DashboardRepository(app.db);
  app.get('/', { preHandler: app.authenticate }, async (request) => {
    requirePermission(request.auth, 'relatorios.visualizar');
    const period = resolvePeriod(dashboardQuerySchema.parse(request.query));
    const quarter = currentQuarter();
    const areas: Area[] = ['ti', 'devops', 'marketing', 'qa'];
    const monthlyEntries = await Promise.all(
      areas.map(
        async (area) => [area, await repository.monthly(area, period.start, period.end)] as const,
      ),
    );
    const quarterlyEntries = await Promise.all(
      areas.map(
        async (area) =>
          [area, await repository.quarterly(area, quarter.start, quarter.end)] as const,
      ),
    );
    return {
      period,
      monthly: Object.fromEntries(monthlyEntries),
      quarterly: {
        period: {
          year: quarter.year,
          quarter: quarter.quarter,
          label: quarter.label,
          start: quarter.start,
          end: quarter.end,
        },
        ...Object.fromEntries(quarterlyEntries),
      },
    };
  });
}
