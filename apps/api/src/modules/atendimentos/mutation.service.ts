import { randomUUID } from 'node:crypto';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { inTransaction } from '../../database/transaction.js';
import { AppError, notFound } from '../../shared/errors/app-error.js';
import {
  claimIdempotency,
  completeIdempotency,
  requestHash,
} from '../../shared/security/idempotency.js';
import type { AuthContext } from '../../shared/security/authorization.js';
import { assertClientScope } from '../../shared/security/authorization.js';
import {
  registerRecurrence,
  type RecurrencePeriod,
} from '../../recurrence/recurrence-processor.js';
import { plainText } from '../../shared/security/sanitize.js';
import type { z } from 'zod';
import type { createSchema, patchSchema, versionSchema } from './atendimento.schemas.js';
import { AtendimentoRepository, type AtendimentoRow } from './atendimento.repository.js';
import {
  attendanceLevels,
  attendancePriorities,
  attendanceServiceModes,
  attendanceTypes,
  labelFor,
} from './metadata.js';
import { transition, type AtendimentoAction } from './state-machine.js';
import type { KnownStatus } from './status.js';
import { assertAllowed } from './atendimento.policy.js';

interface CountRow extends RowDataPacket {
  total: number;
}

interface NameRow extends RowDataPacket {
  name: string;
}

function formatLegacyDate(value: string | Date): string {
  const parts = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((candidate) => candidate.type === type)?.value ?? '';
  return `${part('day')}/${part('month')}/${part('year')} ${part('hour')}:${part('minute')}`;
}

interface Idempotency {
  key: string;
  method: string;
  path: string;
  body: unknown;
}

export class MutationService {
  private readonly repository: AtendimentoRepository;
  constructor(
    private readonly pool: Pool,
    private readonly authDb: Pool | null = null,
  ) {
    this.repository = new AtendimentoRepository(pool);
  }

  private async mutate<T>(
    auth: AuthContext,
    idem: Idempotency,
    operation: (connection: PoolConnection) => Promise<T>,
  ): Promise<T> {
    if (!/^[\x21-\x7E]{8,128}$/.test(idem.key)) {
      throw new AppError('VALIDATION_ERROR', 400, 'Idempotency-Key inválida.');
    }
    return inTransaction(this.pool, async (connection) => {
      await claimIdempotency(connection, {
        userId: auth.userId,
        key: idem.key,
        method: idem.method,
        path: idem.path,
        hash: requestHash(idem.body),
      });
      const response = await operation(connection);
      await completeIdempotency(connection, auth.userId, idem.key, 200, response);
      return response;
    });
  }

  private async checkedRow(
    connection: PoolConnection,
    auth: AuthContext,
    id: number,
    version: number,
  ) {
    const row = await this.repository.lock(connection, auth, id);
    if (!row) throw notFound();
    if (!Number.isInteger(row.statusCode) || row.statusCode < 0 || row.statusCode > 5) {
      throw new AppError(
        'INVALID_STATUS_TRANSITION',
        409,
        'Atendimento com status legado desconhecido não pode ser alterado.',
      );
    }
    if (row.version !== version) {
      throw new AppError(
        'VERSION_CONFLICT',
        409,
        'O atendimento foi alterado por outro usuário.',
        [],
        { currentVersion: row.version },
      );
    }
    return row;
  }

  async stateAction(
    auth: AuthContext,
    id: number,
    action: AtendimentoAction,
    input: z.infer<typeof versionSchema> & {
      reason?: string;
      technicianId?: number | null;
      description?: string;
      cause?: string;
      resumeAt?: string | null;
    },
    idem: Idempotency,
  ) {
    return this.mutate(auth, idem, async (connection) => {
      const row = await this.checkedRow(connection, auth, id, input.version);
      const next = transition(row.statusCode as KnownStatus, action, auth.authUserId === null);
      if (action !== 'activate') assertAllowed(row, auth, action);
      const historyTypes: Record<AtendimentoAction, number> = {
        activate: 2,
        assume: 2,
        direct: 4,
        refuse: 3,
        putOnHold: 5,
        resume: 6,
        conclude: 10,
        finalize: 8,
      };
      let technicianName = '';
      if ((action === 'direct' || action === 'refuse') && input.technicianId) {
        technicianName = await this.eligibleTechnician(
          connection,
          input.technicianId,
          auth.authUserId !== null,
        );
      }
      const technician =
        action === 'assume'
          ? auth.userId
          : action === 'direct'
            ? input.technicianId
            : action === 'refuse'
              ? (input.technicianId ?? null)
              : undefined;
      const changed = await this.repository.updateStatus(
        connection,
        id,
        row.statusCode,
        next,
        technician,
      );
      if (!changed) {
        throw new AppError(
          'VERSION_CONFLICT',
          409,
          'O atendimento foi alterado por outro usuário.',
        );
      }
      if (action === 'putOnHold') {
        const resumeAt = input.resumeAt;
        if (!resumeAt) {
          throw new AppError('VALIDATION_ERROR', 400, 'Previsão de retorno obrigatória.');
        }
        const [open] = await connection.execute<CountRow[]>(
          'SELECT COUNT(1) AS total FROM espera WHERE espera_atd = ? AND espera_end IS NULL',
          [id],
        );
        if ((open[0]?.total ?? 0) > 0) {
          throw new AppError('INVALID_STATUS_TRANSITION', 409, 'Já existe uma espera aberta.');
        }
        await connection.execute(
          `INSERT INTO espera
           (espera_atd, id_melhorias, espera_desc, espera_causa, espera_start, espera_prev, espera_user)
           VALUES (?, 0, ?, ?, NOW(), ?, ?)`,
          [id, plainText(input.reason ?? ''), plainText(input.cause ?? ''), resumeAt, auth.userId],
        );
      } else if (action === 'resume') {
        await connection.execute(
          `UPDATE espera SET espera_end = NOW()
           WHERE espera_atd = ? AND espera_end IS NULL ORDER BY espera_id DESC LIMIT 1`,
          [id],
        );
      }
      if (action === 'refuse' && row.statusCode === 3) {
        await connection.execute(
          `UPDATE espera SET espera_end = NOW()
           WHERE espera_atd = ? AND espera_end IS NULL ORDER BY espera_id DESC LIMIT 1`,
          [id],
        );
      }
      if (action === 'refuse' && (row.statusCode === 4 || row.statusCode === 5)) {
        await connection.execute(
          `UPDATE concluido SET concluido_end = NOW()
           WHERE concluido_atd = ? AND concluido_end IS NULL
           ORDER BY concluido_id DESC LIMIT 1`,
          [id],
        );
        await connection.execute(
          'UPDATE atendimentos SET fechamento = NULL, desc_fechamento = NULL WHERE id = ?',
          [id],
        );
      }
      if (action === 'conclude') {
        await connection.execute(
          `INSERT INTO concluido
           (concluido_atd, concluido_user, concluido_start, concluido_prev, concluido_desc)
           VALUES (?, ?, NOW(), NULL, ?)`,
          [id, auth.userId, plainText(input.description ?? input.reason ?? 'Concluído')],
        );
      }
      if (action === 'finalize') {
        const description = plainText(input.description ?? '');
        if (!description) {
          throw new AppError('VALIDATION_ERROR', 400, 'Descrição de fechamento obrigatória.');
        }
        await connection.execute(
          `UPDATE atendimentos SET desc_fechamento = ?, fechamento = NOW()
           WHERE id = ?`,
          [description, id],
        );
        await connection.execute(
          `UPDATE concluido SET concluido_end = NOW()
           WHERE concluido_atd = ? AND concluido_end IS NULL
           ORDER BY concluido_id DESC LIMIT 1`,
          [id],
        );
      }
      const safeDescription = plainText(input.description ?? input.reason ?? '');
      let description: string;
      switch (action) {
        case 'activate':
          description = 'Registrou solicitação de Atendimento.';
          break;
        case 'assume':
          description = 'Iniciou o atendimento.';
          break;
        case 'direct':
          description = `Direcionou o atendimento para ${technicianName}.`;
          break;
        case 'refuse':
          description = technicianName
            ? `Direcionou o atendimento para ${technicianName}: <br> ${plainText(input.reason ?? '')}`
            : `Recusou o atendimento: <br> ${plainText(input.reason ?? '')}`;
          break;
        case 'putOnHold':
          description =
            `Colocou o atendimento Em Espera. <br> Previsão de retorno: ${formatLegacyDate(input.resumeAt ?? '')}` +
            ` <br>  Causa: ${plainText(input.cause ?? '')} <br> Descrição: ${plainText(input.reason ?? '')}`;
          break;
        case 'resume':
          description = 'Retomou o atendimento.';
          break;
        case 'conclude':
          description = `Colocou o atendimento como concluido. <br> Descrição: ${safeDescription}`;
          break;
        case 'finalize':
          description = `Finalizou o atendimento. <br> Descrição: ${safeDescription}`;
          break;
      }
      const historyType = action === 'refuse' && technicianName ? 4 : historyTypes[action];
      await this.repository.history(connection, id, auth.userId, historyType, description);
      await this.repository.outbox(connection, {
        id: randomUUID(),
        key: `${idem.key}:${action}`,
        aggregateId: id,
        type: `atendimento.${action}`,
        payload: JSON.stringify({ atendimentoId: id, action, userId: auth.userId }),
      });
      return { id, previousStatus: row.statusCode, status: next };
    });
  }

  async create(auth: AuthContext, input: z.infer<typeof createSchema>, idem: Idempotency) {
    assertClientScope(auth, input.clientId);
    return this.mutate(auth, idem, async (connection) => {
      await this.validateRelationships(connection, input);
      const openedAt = new Date(input.scheduledFor ?? input.openedAt ?? Date.now());
      const status = openedAt.getTime() > Date.now() ? 0 : 1;
      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO atendimentos
         (cliente, pessoa, local, tipo, categoria, subcategoria, item, nivel, prioridade,
          forma, desc_abertura, tecnico, abertura, status, reincidente, recorrente,
          data_recorrencia, vezes_reabrir, vezes, semana)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.clientId,
          input.requesterId,
          input.locationId,
          input.type,
          input.categoryId,
          input.subcategoryId,
          input.itemId,
          input.level,
          input.priority,
          input.serviceMode,
          plainText(input.description),
          input.technicianId ?? 0,
          openedAt,
          status,
          await this.isRecurrentCase(
            connection,
            input.clientId,
            input.categoryId,
            input.subcategoryId,
          ),
          input.recurrent ? 2 : 1,
          input.recurrenceData?.nextAt ?? openedAt,
          input.recurrenceData?.intervalCode ?? 0,
          input.recurrenceData?.times ?? 1,
          input.recurrenceData?.week ?? 0,
        ],
      );
      const id = result.insertId;
      if (input.recurrent && input.recurrenceData) {
        await registerRecurrence(connection, {
          modelId: id,
          name: input.recurrenceData.name,
          clientId: input.clientId,
          period: input.recurrenceData.intervalCode as RecurrencePeriod,
          nextAt: input.recurrenceData.nextAt,
          mode: input.recurrenceData.mode,
          ...(input.recurrenceData.times ? { times: input.recurrenceData.times } : {}),
          userId: auth.userId,
        });
      }
      const openingDescription =
        status === 0
          ? `Registrou o Agendamento do Atendimento para ${formatLegacyDate(openedAt)}.`
          : 'Registrou solicitação de Atendimento.';
      await this.repository.history(connection, id, auth.userId, 1, openingDescription);
      if (input.technicianId) {
        const [technician] = await connection.execute<NameRow[]>(
          'SELECT user_nome AS name FROM usuarios WHERE user_id = ? LIMIT 1',
          [input.technicianId],
        );
        if (input.technicianId !== auth.userId && technician[0]) {
          await this.repository.history(
            connection,
            id,
            auth.userId,
            4,
            `Direcionou o atendimento para ${technician[0].name}.`,
          );
        }
      }
      await this.repository.outbox(connection, {
        id: randomUUID(),
        key: `${idem.key}:created`,
        aggregateId: id,
        type: 'atendimento.created',
        payload: JSON.stringify({ atendimentoId: id, userId: auth.userId }),
      });
      return { id, status, recurrent: input.recurrent };
    });
  }

  async patch(
    auth: AuthContext,
    id: number,
    input: z.infer<typeof patchSchema>,
    idem: Idempotency,
  ) {
    return this.mutate(auth, idem, async (connection) => {
      const row = await this.checkedRow(connection, auth, id, input.version);
      assertAllowed(row, auth, 'edit');
      await this.validatePatchRelationships(connection, row, input);
      const columns = {
        requesterId: 'pessoa',
        type: 'tipo',
        categoryId: 'categoria',
        subcategoryId: 'subcategoria',
        itemId: 'item',
        level: 'nivel',
        priority: 'prioridade',
        serviceMode: 'forma',
        description: 'desc_abertura',
      } as const;
      const changes: {
        key: string;
        column: (typeof columns)[keyof typeof columns];
        value: string | number | null;
      }[] = [];
      for (const [key, column] of Object.entries(columns)) {
        const value = input[key as keyof typeof columns];
        if (value === undefined) continue;
        changes.push({
          key,
          column,
          value:
            key === 'description'
              ? plainText(String(value))
              : key === 'itemId' && value === null
                ? 0
                : value,
        });
      }
      if (!changes.length) throw new AppError('VALIDATION_ERROR', 400, 'Nenhuma alteração.');
      const descriptions = await Promise.all(
        changes.map(async (change) => {
          const next = change.value;
          if (change.key === 'requesterId') {
            const nextName = await this.lookupName(
              connection,
              'pessoas',
              'pessoa_id',
              'pessoa_nom',
              Number(next),
            );
            return `Editou o Solicitante: <s>De: ${row.requesterName ?? 'Não informado'}</s> para ${nextName}.`;
          }
          if (change.key === 'type') {
            return `Editou o Tipo: <s>De: ${labelFor(attendanceTypes, row.type)}</s> para ${labelFor(attendanceTypes, Number(next))}.`;
          }
          if (change.key === 'level') {
            return `Editou o Nível: <s>De: ${labelFor(attendanceLevels, row.level)}</s> para ${labelFor(attendanceLevels, Number(next))}.`;
          }
          if (change.key === 'priority') {
            return `Editou a Prioridade: <s>De: ${labelFor(attendancePriorities, row.priority ?? 0)}</s> para ${labelFor(attendancePriorities, Number(next))}.`;
          }
          if (change.key === 'categoryId') {
            const nextName = await this.lookupName(
              connection,
              'categorias',
              'cat_id',
              'cat_nome',
              Number(next),
            );
            return `Editou a Categoria: <s>De: ${row.categoryName ?? ''}</s> para ${nextName}.`;
          }
          if (change.key === 'subcategoryId') {
            const nextName = await this.lookupName(
              connection,
              'subcategorias',
              'scat_id',
              'scat_nome',
              Number(next),
            );
            return `Editou a SubCategoria: <s>De: ${row.subcategoryName ?? ''}</s> para ${nextName}.`;
          }
          if (change.key === 'itemId') {
            const nextName = Number(next)
              ? await this.lookupName(connection, 'itens', 'itens_id', 'itens_nome', Number(next))
              : '';
            return `Editou o Item: <s>De: ${row.itemName ?? ''}</s> para ${nextName}.`;
          }
          if (change.key === 'serviceMode') {
            return `Editou a forma de atendimento: <s>De: ${labelFor(attendanceServiceModes, row.serviceMode)}</s> para ${labelFor(attendanceServiceModes, Number(next))}.`;
          }
          return `Editou a Descrição de Abertura: <s>De: ${row.summary}</s> para: ${String(next)}.`;
        }),
      );
      await connection.execute(
        `UPDATE atendimentos SET ${changes.map((change) => `${change.column} = ?`).join(', ')}
         WHERE id = ?`,
        [...changes.map((change) => change.value), id],
      );
      for (const [index, change] of changes.entries()) {
        await this.repository.history(
          connection,
          id,
          auth.userId,
          9,
          descriptions[index] ?? `Campo ${change.key} alterado`,
        );
      }
      return {
        id,
        previousVersion: row.version,
        changedFields: changes.map((change) => change.key),
      };
    });
  }

  async interact(auth: AuthContext, id: number, text: string, idem: Idempotency) {
    return this.mutate(auth, idem, async (connection) => {
      const row = await this.repository.lock(connection, auth, id);
      if (!row) throw notFound();
      if (!Number.isInteger(row.statusCode) || row.statusCode < 0 || row.statusCode > 5) {
        throw new AppError(
          'INVALID_STATUS_TRANSITION',
          409,
          'Atendimento com status legado desconhecido não pode ser alterado.',
        );
      }
      assertAllowed(row, auth, 'interact');
      const description = plainText(text);
      const interactionId = await this.repository.history(
        connection,
        id,
        auth.userId,
        7,
        description,
      );
      return { id: interactionId, atendimentoId: id, type: 7, description };
    });
  }

  private async validateRelationships(
    connection: PoolConnection,
    input: z.infer<typeof createSchema>,
  ): Promise<void> {
    const checks: [string, number[]][] = [
      ['SELECT COUNT(1) AS total FROM clientes WHERE clt_id = ? AND clt_sts = 1', [input.clientId]],
      [
        'SELECT COUNT(1) AS total FROM pessoas WHERE pessoa_id = ? AND pessoa_clt = ? AND pessoa_sts = 1',
        [input.requesterId, input.clientId],
      ],
      [
        'SELECT COUNT(1) AS total FROM categorias WHERE cat_id = ? AND cat_sts = 1 AND cat_setor = 1',
        [input.categoryId],
      ],
      [
        'SELECT COUNT(1) AS total FROM subcategorias WHERE scat_id = ? AND scat_cat = ? AND scat_sts = 1',
        [input.subcategoryId, input.categoryId],
      ],
    ];
    checks.push([
      'SELECT COUNT(1) AS total FROM locais WHERE local_id = ? AND local_clt = ? AND local_sts = 1',
      [input.locationId, input.clientId],
    ]);
    checks.push([
      'SELECT COUNT(1) AS total FROM itens WHERE itens_id = ? AND itens_scat = ? AND itens_sts = 1',
      [input.itemId, input.subcategoryId],
    ]);
    if (input.technicianId) {
      checks.push([
        'SELECT COUNT(1) AS total FROM usuarios WHERE user_id = ? AND user_sts = 1',
        [input.technicianId],
      ]);
    }
    for (const [sql, values] of checks) {
      const [rows] = await connection.execute<CountRow[]>(sql, values);
      if ((rows[0]?.total ?? 0) !== 1) {
        throw new AppError('INVALID_RELATIONSHIP', 422, 'Relacionamento informado é inválido.');
      }
    }
    if (input.technicianId) {
      await this.eligibleTechnician(connection, input.technicianId, Boolean(this.authDb));
    }
  }

  private async eligibleTechnician(
    connection: PoolConnection,
    technicianId: number,
    requireV2Capability: boolean,
  ): Promise<string> {
    const [eligible] = await connection.execute<NameRow[]>(
      `SELECT user_nome AS name FROM usuarios WHERE user_id = ? AND user_sts = 1
       ${requireV2Capability ? '' : 'AND user_funcao IN (1,2,3,4,5,6,7,9,10,11,12,13,14)'} LIMIT 1`,
      [technicianId],
    );
    if (!eligible[0]) throw new AppError('INVALID_RELATIONSHIP', 422, 'Técnico não elegível.');
    if (requireV2Capability) {
      if (!this.authDb) throw new AppError('AUTHZ_V2_DISABLED', 503, 'Banco Auth V2 indisponível.');
      const [capability] = await this.authDb.execute<CountRow[]>(
        `SELECT COUNT(1) AS total FROM auth_users u
         WHERE u.legacy_user_id = ? AND u.active = 1 AND (
           EXISTS (
             SELECT 1 FROM user_roles ur INNER JOIN roles r ON r.id = ur.role_id AND r.active = 1
             INNER JOIN role_permissions rp ON rp.role_id = r.id
             INNER JOIN permissions p ON p.id = rp.permission_id
             WHERE ur.user_id = u.id AND p.slug = 'atendimentos.iniciar'
           ) OR EXISTS (
             SELECT 1 FROM user_permissions up INNER JOIN permissions p ON p.id = up.permission_id
             WHERE up.user_id = u.id AND p.slug = 'atendimentos.iniciar' AND up.effect = 'ALLOW'
           )
         ) AND NOT EXISTS (
           SELECT 1 FROM user_permissions up INNER JOIN permissions p ON p.id = up.permission_id
           WHERE up.user_id = u.id AND p.slug = 'atendimentos.iniciar' AND up.effect = 'DENY'
         )`,
        [technicianId],
      );
      if ((capability[0]?.total ?? 0) !== 1) {
        throw new AppError(
          'INVALID_RELATIONSHIP',
          422,
          'Usuário não possui capacidade técnica para receber o atendimento.',
        );
      }
    }
    return eligible[0].name;
  }

  private async lookupName(
    connection: PoolConnection,
    table: 'pessoas' | 'categorias' | 'subcategorias' | 'itens',
    idColumn: 'pessoa_id' | 'cat_id' | 'scat_id' | 'itens_id',
    nameColumn: 'pessoa_nom' | 'cat_nome' | 'scat_nome' | 'itens_nome',
    id: number,
  ): Promise<string> {
    const [rows] = await connection.execute<NameRow[]>(
      `SELECT ${nameColumn} AS name FROM ${table} WHERE ${idColumn} = ? LIMIT 1`,
      [id],
    );
    return rows[0]?.name ?? '';
  }

  private async isRecurrentCase(
    connection: PoolConnection,
    clientId: number,
    categoryId: number,
    subcategoryId: number,
  ): Promise<number> {
    const [rows] = await connection.execute<CountRow[]>(
      `SELECT COUNT(1) AS total FROM atendimentos
       WHERE cliente = ? AND categoria = ? AND subcategoria = ?
         AND abertura > DATE(DATE_SUB(NOW(), INTERVAL 30 DAY))`,
      [clientId, categoryId, subcategoryId],
    );
    return (rows[0]?.total ?? 0) > 0 ? 1 : 0;
  }

  private async validatePatchRelationships(
    connection: PoolConnection,
    row: AtendimentoRow,
    input: z.infer<typeof patchSchema>,
  ): Promise<void> {
    const requesterId = input.requesterId ?? row.requesterId;
    const categoryId = input.categoryId ?? row.categoryId;
    const subcategoryId = input.subcategoryId ?? row.subcategoryId;
    const itemId = input.itemId === undefined ? row.itemId : input.itemId;
    const checks: [string, number[]][] = [];
    if (requesterId) {
      checks.push([
        `SELECT COUNT(1) AS total FROM pessoas
         WHERE pessoa_id = ? AND pessoa_clt = ? AND pessoa_sts = 1`,
        [requesterId, row.clientId],
      ]);
    }
    if (categoryId) {
      checks.push([
        `SELECT COUNT(1) AS total FROM categorias
         WHERE cat_id = ? AND cat_sts = 1 AND cat_setor = 1`,
        [categoryId],
      ]);
    }
    if (subcategoryId && categoryId) {
      checks.push([
        `SELECT COUNT(1) AS total FROM subcategorias
         WHERE scat_id = ? AND scat_cat = ? AND scat_sts = 1`,
        [subcategoryId, categoryId],
      ]);
    }
    if (itemId && subcategoryId) {
      checks.push([
        `SELECT COUNT(1) AS total FROM itens
         WHERE itens_id = ? AND itens_scat = ? AND itens_sts = 1`,
        [itemId, subcategoryId],
      ]);
    }
    for (const [sql, values] of checks) {
      const [rows] = await connection.execute<CountRow[]>(sql, values);
      if ((rows[0]?.total ?? 0) !== 1) {
        throw new AppError('INVALID_RELATIONSHIP', 422, 'Relacionamento informado é inválido.');
      }
    }
  }
}
