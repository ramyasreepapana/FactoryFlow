import { app } from './app.js';
import { env } from './config/env.js';

const server = app.listen(env.port, () => {
  console.log(`FactoryFlow API Server running in ${env.nodeEnv} mode on port ${env.port}`);
});

const gracefulShutdown = () => {
  console.log('Shutting down API server gracefully...');
  server.close(() => {
    console.log('Server closed.');
    process.exit(0);
  });
};

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);
