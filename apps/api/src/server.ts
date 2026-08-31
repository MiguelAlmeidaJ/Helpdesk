import { buildApp } from './app.js';

const app = await buildApp();
const shutdown = async (signal: string) => {
  app.log.info({ signal }, 'shutting down');
  await app.close();
  process.exit(0);
};
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

try {
  await app.listen({ host: app.env.HOST, port: app.env.PORT });
} catch (error) {
  app.log.fatal({ err: error }, 'server startup failed');
  process.exit(1);
}
