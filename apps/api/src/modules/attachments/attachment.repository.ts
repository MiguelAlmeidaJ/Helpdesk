import { randomUUID } from 'node:crypto';
import type { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

export interface AttachmentRow extends RowDataPacket {
  id: number;
  source: 'document' | 'image';
  originalName: string;
  storedName: string | null;
  mimeType: string | null;
  size: number | null;
  createdAt: Date;
  blobContent: Buffer | null;
}

export class AttachmentRepository {
  constructor(private readonly pool: Pool) {}

  async list(atendimentoId: number): Promise<AttachmentRow[]> {
    const [rows] = await this.pool.execute<AttachmentRow[]>(
      `SELECT d.id, 'document' AS source, d.nome_arquivo AS originalName,
              d.caminho_arquivo AS storedName, d.tipo_arquivo AS mimeType,
              NULL AS size, d.data_upload AS createdAt, NULL AS blobContent
       FROM documentos d WHERE d.atd_id = ?
       UNION ALL
       SELECT i.id, 'image' AS source, CONCAT('Imagem #', i.id) AS originalName,
              NULL AS storedName, 'image/jpeg' AS mimeType,
              OCTET_LENGTH(i.img_atd) AS size, i.data_atualizacao AS createdAt,
              NULL AS blobContent
       FROM imagens i WHERE i.atd_id = ?
       ORDER BY createdAt DESC`,
      [atendimentoId, atendimentoId],
    );
    return rows;
  }

  async find(
    source: AttachmentRow['source'],
    atendimentoId: number,
    attachmentId: number,
  ): Promise<AttachmentRow | null> {
    const sql =
      source === 'document'
        ? `SELECT d.id, 'document' AS source, d.nome_arquivo AS originalName,
                  d.caminho_arquivo AS storedName, d.tipo_arquivo AS mimeType,
                  NULL AS size, d.data_upload AS createdAt, NULL AS blobContent
           FROM documentos d WHERE d.id = ? AND d.atd_id = ? LIMIT 1`
        : `SELECT i.id, 'image' AS source, CONCAT('Imagem #', i.id) AS originalName,
                  NULL AS storedName, 'image/jpeg' AS mimeType,
                  OCTET_LENGTH(i.img_atd) AS size, i.data_atualizacao AS createdAt,
                  i.img_atd AS blobContent
           FROM imagens i WHERE i.id = ? AND i.atd_id = ? LIMIT 1`;
    const [rows] = await this.pool.execute<AttachmentRow[]>(sql, [attachmentId, atendimentoId]);
    return rows[0] ?? null;
  }

  async insertDocument(
    connection: PoolConnection,
    input: {
      atendimentoId: number;
      userId: number;
      storedPath: string;
      originalName: string;
      mimeType: string;
    },
  ): Promise<number> {
    const [result] = await connection.execute<ResultSetHeader>(
      `INSERT INTO documentos
       (atd_id, user_id, caminho_arquivo, nome_arquivo, tipo_arquivo, data_upload)
       VALUES (?, ?, ?, ?, ?, NOW())`,
      [input.atendimentoId, input.userId, input.storedPath, input.originalName, input.mimeType],
    );
    return result.insertId;
  }

  async remove(
    connection: PoolConnection,
    source: AttachmentRow['source'],
    atendimentoId: number,
    attachmentId: number,
  ): Promise<void> {
    const sql =
      source === 'document'
        ? 'DELETE FROM documentos WHERE id = ? AND atd_id = ?'
        : 'DELETE FROM imagens WHERE id = ? AND atd_id = ?';
    await connection.execute(sql, [attachmentId, atendimentoId]);
  }

  async history(
    connection: PoolConnection,
    atendimentoId: number,
    userId: number,
    type: number,
    description: string,
  ): Promise<void> {
    await connection.execute(
      `INSERT INTO interatividade (inter_atd, inter_user, inter_tipo, inter_desc, inter_data)
       VALUES (?, ?, ?, ?, NOW())`,
      [atendimentoId, userId, type, description],
    );
  }

  async outbox(
    connection: PoolConnection,
    key: string,
    atendimentoId: number,
    eventType: string,
    userId: number,
  ): Promise<void> {
    await connection.execute(
      `INSERT INTO api_outbox_events
       (id, idempotency_key, aggregate_type, aggregate_id, event_type, payload)
       VALUES (?, ?, 'atendimento', ?, ?, ?)`,
      [
        randomUUID(),
        `${key}:${eventType}`,
        String(atendimentoId),
        eventType,
        JSON.stringify({ atendimentoId, userId }),
      ],
    );
  }
}
