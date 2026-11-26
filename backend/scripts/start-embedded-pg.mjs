import EmbeddedPostgres from 'embedded-postgres';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../../.pgdata');

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'factoryflow',
  password: 'factoryflow_dev_pwd',
  port: 5432,
  persistent: true,
});

async function main() {
  try {
    await pg.initialise();
  } catch (err) {
    if (!String(err?.message || err).includes('already exists') && !String(err?.message || err).includes('not empty')) {
      console.log('Init check:', err.message);
    }
  }
  await pg.start();
  try {
    await pg.createDatabase('factoryflow');
  } catch {
    // Database already exists
  }
  console.log('Embedded PostgreSQL running on postgresql://factoryflow:factoryflow_dev_pwd@localhost:5432/factoryflow');

  const shutdown = async () => {
    console.log('\nStopping Embedded PostgreSQL...');
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('Failed to start Embedded PostgreSQL:', err);
  process.exit(1);
});
