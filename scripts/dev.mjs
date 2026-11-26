import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

console.log('Starting FactoryFlow Development Environment...');

// 1. Start Embedded PostgreSQL
const pg = spawn('node', ['backend/scripts/start-embedded-pg.mjs'], {
  cwd: rootDir,
  stdio: 'inherit',
  shell: true,
});

// Wait 2 seconds for Postgres to bind, then start backend and frontend
setTimeout(() => {
  console.log('Starting Backend API & Frontend Development Servers...');

  const backend = spawn('npm', ['--workspace=backend', 'run', 'dev'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: true,
  });

  const frontend = spawn('npm', ['--workspace=frontend', 'run', 'dev'], {
    cwd: rootDir,
    stdio: 'inherit',
    shell: true,
  });

  const cleanup = () => {
    pg.kill();
    backend.kill();
    frontend.kill();
    process.exit(0);
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}, 2500);
