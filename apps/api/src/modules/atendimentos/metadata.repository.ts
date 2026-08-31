import type { Pool, RowDataPacket } from 'mysql2/promise';

export interface ConfigRow extends RowDataPacket {
  tempo_alerta: number;
  sla_n1: number;
  sla_n2: number;
  sla_n3: number;
  sla_n4: number;
  sla_n5: number;
  sla_n12: number;
}

export class MetadataRepository {
  constructor(private readonly pool: Pool) {}

  async configuration(): Promise<ConfigRow | null> {
    const [rows] = await this.pool.execute<ConfigRow[]>(
      `SELECT tempo_alerta, sla_n1, sla_n2, sla_n3, sla_n4, sla_n5, sla_n12
       FROM configuracao ORDER BY id LIMIT 1`,
    );
    return rows[0] ?? null;
  }
}
