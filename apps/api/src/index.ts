import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app.js';
import { loadConfig } from './config.js';
import { createDatabase } from './db/client.js';
import { migrate } from './db/migrate.js';
import { isDatabaseEmpty, seedDemoData } from './seed/demo.js';

// Local development reads the repository's .env; containers get their environment from compose.
const envFile = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config = loadConfig();

function loggerOptions() {
  if (config.env !== 'development') return { level: config.logLevel };
  return {
    level: config.logLevel,
    transport: { target: 'pino-pretty', options: { translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } },
  };
}

const db = await createDatabase(config.database);
const applied = await migrate(db);
const { app, services } = await buildApp({ config, db, logger: loggerOptions() });

if (applied.length) app.log.info({ migrations: applied }, 'Applied database migrations');
app.log.info({ database: db.kind, publicUrl: config.publicUrl }, 'CredSeal API starting');

if (config.seedDemoData && (await isDatabaseEmpty(db))) {
  app.log.info('Empty database and SEED_DEMO_DATA=true: loading the demo data set');
  await seedDemoData(services, app.log);
}

await app.listen({ host: config.host, port: config.port });
app.log.info(`API docs at ${config.publicUrl}/docs`);

let closing = false;
async function shutdown(signal: string) {
  if (closing) return;
  closing = true;
  app.log.info({ signal }, 'Shutting down');
  await app.close();
  await db.close();
  process.exit(0);
}
process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
