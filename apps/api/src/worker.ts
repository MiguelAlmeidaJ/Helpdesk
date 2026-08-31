import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { loadEnv } from './config/env.js';
import { createPool } from './database/pool.js';
import { processOutboxBatch } from './outbox/outbox-processor.js';
import { processDueRecurrences } from './recurrence/recurrence-processor.js';
import { processDueScheduledAttendances } from './scheduling/scheduled-processor.js';

const env = loadEnv();
if (!env.OUTBOX_ENABLED && !env.RECURRENCE_ENABLED && !env.SCHEDULED_ACTIVATION_ENABLED) {
  process.stdout.write('Worker desabilitado.\n');
  process.exit(0);
}
const pool = createPool(env);
const workerId = randomUUID();
const smtp =
  env.SMTP_HOST && env.SMTP_FROM_EMAIL
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } } : {}),
      })
    : null;

let running = false;
const run = async () => {
  if (running) return;
  running = true;
  try {
    if (env.RECURRENCE_ENABLED) {
      const created = await processDueRecurrences(pool);
      if (created > 0) {
        process.stdout.write(`[${workerId}] recorrências criadas: ${String(created)}\n`);
      }
    }
    if (env.SCHEDULED_ACTIVATION_ENABLED) {
      const activated = await processDueScheduledAttendances(pool);
      if (activated > 0) {
        process.stdout.write(`[${workerId}] agendados ativados: ${String(activated)}\n`);
      }
    }
    if (env.OUTBOX_ENABLED) {
      await processOutboxBatch(
        pool,
        async (payload) => {
          if (!smtp) throw new Error('SMTP adapter is not configured');
          await smtp.sendMail({
            from: { name: env.SMTP_FROM_NAME, address: env.SMTP_FROM_EMAIL },
            to: payload.notification.to,
            subject: payload.notification.subject,
            text: payload.notification.text,
          });
        },
        (eventType, eventId) => {
          process.stderr.write(`[${workerId}] evento não enviado ${eventType} (${eventId})\n`);
        },
      );
    }
  } catch (error) {
    const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
    process.stderr.write(`[${workerId}] ${message}\n`);
  } finally {
    running = false;
  }
};

const timer = setInterval(() => void run(), env.WORKER_INTERVAL_MS);
const shutdown = async () => {
  clearInterval(timer);
  await pool.end();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
await run();
