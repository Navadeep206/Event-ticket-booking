import 'dotenv/config';
import { createApp } from './app.js';
import { disconnectDb } from './config/db.js';
import { assertRequiredRuntimeEnv } from './config/env.js';

assertRequiredRuntimeEnv();

const port = Number(process.env.PORT ?? 4000);
const app = createApp();

const server = app.listen(port, () => {
  console.log(`Backend listening on http://localhost:${port}`);
});

function shutdown(signal: string): void {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(() => {
    void disconnectDb().finally(() => {
      process.exit(0);
    });
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
