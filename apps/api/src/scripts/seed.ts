import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadConfig } from '../config.js';
import { createDatabase } from '../db/client.js';
import { migrate } from '../db/migrate.js';
import { isDatabaseEmpty, seedDemoData } from '../seed/demo.js';
import { createServices } from '../services/index.js';

const envFile = fileURLToPath(new URL('../../../../.env', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config = loadConfig();
const db = await createDatabase(config.database);
await migrate(db);
if (!(await isDatabaseEmpty(db))) {
  console.log('The database already holds data: demo data was not loaded.');
} else {
  const log = {
    info: (obj: unknown, msg?: string) => console.log(msg ?? '', JSON.stringify(obj, null, 2)),
    warn: console.warn,
    error: console.error,
  };
  await seedDemoData(createServices({ config, db, log }), log);
}
await db.close();
