import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import { z } from 'zod';

interface EventRow extends RowDataPacket {
  id: string;
  event_type: string;
  payload: string;
}

export const notificationPayloadSchema = z.object({
  notification: z.object({
    channel: z.literal('email'),
    to: z.string().email(),
    subject: z.string().min(1).max(200),
    text: z.string().min(1).max(50_000),
  }),
});

export type NotificationPayload = z.infer<typeof notificationPayloadSchema>;

export async function processOutboxBatch(
  pool: Pool,
  deliver: (payload: NotificationPayload, eventType: string) => Promise<void>,
  onFailure: (eventType: string, eventId: string) => void = () => undefined,
): Promise<{ claimed: number; processed: number; failed: number }> {
  const [events] = await pool.execute<EventRow[]>(
    `SELECT id, event_type, payload FROM api_outbox_events
     WHERE processed_at IS NULL AND available_at <= NOW(6)
       AND (claimed_at IS NULL OR claimed_at < DATE_SUB(NOW(6), INTERVAL 5 MINUTE))
     ORDER BY created_at LIMIT 20`,
  );
  let claimed = 0;
  let processed = 0;
  let failed = 0;
  for (const event of events) {
    const [claim] = await pool.execute<ResultSetHeader>(
      `UPDATE api_outbox_events SET claimed_at = NOW(6), attempts = attempts + 1
       WHERE id = ? AND processed_at IS NULL AND available_at <= NOW(6)
         AND (claimed_at IS NULL OR claimed_at < DATE_SUB(NOW(6), INTERVAL 5 MINUTE))`,
      [event.id],
    );
    if (claim.affectedRows !== 1) continue;
    claimed += 1;
    try {
      const parsedPayload: unknown = JSON.parse(event.payload);
      const payload = notificationPayloadSchema.parse(parsedPayload);
      await deliver(payload, event.event_type);
      await pool.execute(
        `UPDATE api_outbox_events
         SET processed_at = NOW(6), claimed_at = NULL, last_error = NULL
         WHERE id = ?`,
        [event.id],
      );
      processed += 1;
    } catch (error) {
      const message = error instanceof Error ? error.message.slice(0, 900) : 'notification failed';
      onFailure(event.event_type, event.id);
      await pool.execute(
        `UPDATE api_outbox_events SET claimed_at = NULL, last_error = ?,
         available_at = DATE_ADD(NOW(6), INTERVAL 15 MINUTE)
         WHERE id = ?`,
        [message, event.id],
      );
      failed += 1;
    }
  }
  return { claimed, processed, failed };
}
