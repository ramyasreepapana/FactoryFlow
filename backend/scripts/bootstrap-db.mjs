import EmbeddedPostgres from 'embedded-postgres';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../..');
const backendDir = path.resolve(__dirname, '..');
const dataDir = path.resolve(rootDir, '.pgdata');
const migrationsDir = path.resolve(backendDir, 'prisma/migrations');

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: 'factoryflow',
  password: 'factoryflow_dev_pwd',
  port: 5432,
  persistent: true,
});

async function run() {
  try {
    await pg.initialise();
  } catch (err) {
    const msg = String(err?.message || err);
    if (!msg.includes('already exists') && !msg.includes('not empty')) {
      console.log('Postgres init note:', msg);
    }
  }
  await pg.start();
  try {
    await pg.createDatabase('factoryflow');
  } catch {
    // Exists
  }

  const hasMigrations =
    fs.existsSync(migrationsDir) &&
    fs.readdirSync(migrationsDir).some((f) => fs.statSync(path.join(migrationsDir, f)).isDirectory());

  if (!hasMigrations) {
    console.log('Creating initial Prisma migration...');
    execSync('npx prisma migrate dev --name init --skip-seed', {
      cwd: backendDir,
      stdio: 'inherit',
    });
  } else {
    execSync('npx prisma migrate deploy', {
      cwd: backendDir,
      stdio: 'inherit',
    });
  }

  execSync('node prisma/seed.js', {
    cwd: backendDir,
    stdio: 'inherit',
  });

  await pg.stop();
  console.log('Database bootstrap and seed completed.');
}

run().catch(async (err) => {
  console.error('Bootstrap failed:', err);
  try {
    await pg.stop();
  } catch {
    // ignore
  }
  process.exit(1);
});
