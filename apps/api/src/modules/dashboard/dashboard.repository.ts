import type { Pool, RowDataPacket } from 'mysql2/promise';

interface RankingRow extends RowDataPacket {
  name: string;
  score: number;
  attendances?: number;
  tasks?: number;
}

export type Area = 'ti' | 'devops' | 'marketing' | 'qa';
export interface RankingItem {
  name: string;
  score: number;
  attendances?: number;
  tasks?: number;
}

function boundaries(start: string, end: string): [string, string] {
  return [`${start} 00:00:00`, `${end} 23:59:59`];
}

function mapRows(rows: RankingRow[]): RankingItem[] {
  return rows.map((row) => ({
    name: row.name,
    score: row.score,
    ...(row.attendances === undefined ? {} : { attendances: row.attendances }),
    ...(row.tasks === undefined ? {} : { tasks: row.tasks }),
  }));
}

export class DashboardRepository {
  constructor(private readonly pool: Pool) {}

  async monthly(area: Area, start: string, end: string): Promise<RankingItem[]> {
    const [from, to] = boundaries(start, end);
    if (area === 'ti') {
      const [rows] = await this.pool.execute<RankingRow[]>(
        `SELECT u.user_nome AS name, COUNT(a.id) AS score
         FROM atendimentos a
         INNER JOIN usuarios u ON a.tecnico = u.user_id
         WHERE u.user_funcao IN (1, 2, 4, 5, 6)
           AND u.user_sts = 1 AND a.status IN (4, 5)
           AND a.abertura BETWEEN ? AND ?
         GROUP BY u.user_id, u.user_nome
         ORDER BY score DESC`,
        [from, to],
      );
      return mapRows(rows);
    }
    if (area === 'devops') {
      const [rows] = await this.pool.execute<RankingRow[]>(
        `SELECT combined.name,
                SUM(combined.kind = 'attendance') AS attendances,
                SUM(combined.kind = 'task') AS tasks,
                COUNT(*) AS score
         FROM (
           SELECT u.user_nome AS name, 'attendance' AS kind
           FROM atendimentos a
           INNER JOIN usuarios u ON a.tecnico = u.user_id
           WHERE u.user_funcao BETWEEN 9 AND 14
             AND u.user_sts = 1 AND a.status IN (4, 5)
             AND a.abertura BETWEEN ? AND ?
           UNION ALL
           SELECT u.user_nome AS name, 'task' AS kind
           FROM tarefas t
           INNER JOIN usuarios u ON t.tecnico = u.user_id
           WHERE u.user_funcao BETWEEN 9 AND 14
             AND u.user_sts = 1 AND t.status IN (4, 5)
             AND t.fechamento BETWEEN ? AND ?
         ) combined
         GROUP BY combined.name
         ORDER BY score DESC`,
        [from, to, from, to],
      );
      return mapRows(rows);
    }
    if (area === 'marketing') {
      const [rows] = await this.pool.execute<RankingRow[]>(
        `SELECT u.user_nome AS name, COUNT(t.id) AS score
         FROM tarefas_terc_andar t
         INNER JOIN usuarios u ON t.tecnico = u.user_id
         WHERE u.user_sts = 1 AND t.status = 4
           AND t.fechamento BETWEEN ? AND ?
         GROUP BY u.user_id, u.user_nome
         ORDER BY score DESC`,
        [from, to],
      );
      return mapRows(rows);
    }
    const [rows] = await this.pool.execute<RankingRow[]>(
      `SELECT CASE
                WHEN u.user_funcao IN (3, 7) THEN u.user_nome
                ELSE 'Outros Colaboradores'
              END AS name,
              COUNT(*) AS score
       FROM (
         SELECT inter_user, inter_data FROM interatividade WHERE inter_tipo = 1
         UNION ALL
         SELECT inter_user, inter_data FROM inter_tarefa WHERE inter_tipo = 1
       ) interactions
       INNER JOIN usuarios u ON u.user_id = interactions.inter_user
       WHERE u.user_sts > 0 AND interactions.inter_data BETWEEN ? AND ?
       GROUP BY CASE
                  WHEN u.user_funcao IN (3, 7) THEN u.user_nome
                  ELSE 'Outros Colaboradores'
                END
       ORDER BY score DESC`,
      [from, to],
    );
    return mapRows(rows);
  }

  async quarterly(area: Area, start: string, end: string): Promise<RankingItem[]> {
    const [from, to] = boundaries(start, end);
    if (area === 'ti') {
      const [rows] = await this.pool.execute<RankingRow[]>(
        `SELECT u.user_nome AS name, COUNT(a.id) AS score
         FROM atendimentos a
         INNER JOIN usuarios u ON a.tecnico = u.user_id
         WHERE u.user_funcao IN (1, 2, 3, 4, 5, 6)
           AND u.user_sts = 1 AND a.status IN (4, 5)
           AND a.abertura BETWEEN ? AND ?
         GROUP BY u.user_id, u.user_nome
         ORDER BY score DESC LIMIT 3`,
        [from, to],
      );
      return mapRows(rows);
    }
    if (area === 'devops') {
      const monthly = await this.monthly(area, start, end);
      return monthly.slice(0, 3);
    }
    if (area === 'marketing') {
      const monthly = await this.monthly(area, start, end);
      return monthly.slice(0, 3);
    }
    const [rows] = await this.pool.execute<RankingRow[]>(
      `SELECT CASE
                WHEN u.user_funcao = 7 THEN u.user_nome
                ELSE 'Outros Colaboradores'
              END AS name,
              COUNT(*) AS score
       FROM (
         SELECT inter_user, inter_data FROM interatividade WHERE inter_tipo = 1
         UNION ALL
         SELECT inter_user, inter_data FROM inter_tarefa WHERE inter_tipo = 1
       ) interactions
       INNER JOIN usuarios u ON u.user_id = interactions.inter_user
       WHERE u.user_sts = 1 AND interactions.inter_data BETWEEN ? AND ?
       GROUP BY u.user_id, u.user_nome
       ORDER BY score DESC LIMIT 3`,
      [from, to],
    );
    return mapRows(rows);
  }
}
