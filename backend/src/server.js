// Starts the backend: `npm run dev` (restarts on changes) or `npm start`.
// It is never started by the mobile app.

import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { configProblems, loadEnvFile, readConfig } from './config/env.js';
import { createLogger } from './utils/logger.js';

loadEnvFile(fileURLToPath(new URL('../.env', import.meta.url)));

let config;
try {
  config = readConfig();
} catch (err) {
  console.error(`Configuration error: ${err.message}`);
  process.exit(1);
}

const logger = createLogger({ level: config.logLevel, secrets: [config.groq.apiKey] });
const problems = configProblems(config);
if (problems.length) {
  logger.warn('config_incomplete', {
    problems,
    effect: 'POST /api/chat answers 503 until this is fixed. See backend/.env.example.',
  });
}

const app = createApp({ config, logger });
const server = app.listen(config.port, config.host, () => {
  const addresses = [];
  if (config.host === '0.0.0.0' || config.host === '::') {
    for (const list of Object.values(os.networkInterfaces())) {
      for (const a of list ?? []) if (a.family === 'IPv4' && !a.internal) addresses.push(`http://${a.address}:${config.port}`);
    }
  }
  logger.info('server_started', {
    listening: `http://${config.host}:${config.port}`,
    thisComputer: `http://localhost:${config.port}`,
    sameWifiDevices: addresses,
    allowedOrigins: config.allowedOrigins.length,
    chatConfigured: problems.length === 0,
  });
});

// Slow or stuck clients cannot hold connections open.
server.requestTimeout = 40_000;
server.headersTimeout = 15_000;
server.keepAliveTimeout = 5_000;

function shutdown(signal) {
  logger.info('server_stopping', { signal });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
