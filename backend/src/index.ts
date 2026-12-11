import 'dotenv/config';
import { createApp } from './app.js';
import { disconnectDb, getPrismaClient } from './config/db.js';
import { assertRequiredRuntimeEnv } from './config/env.js';
import { PrismaEventRepository } from './modules/events/event.repository.js';

assertRequiredRuntimeEnv();

const port = Number(process.env.PORT ?? 4000);
const app = createApp();
const eventCleanupRepo = new PrismaEventRepository(getPrismaClient());

const CLEANUP_INTERVAL_MS = 60_000;
const cleanupTimer = setInterval(() => {
  void eventCleanupRepo.deleteExpiredWithoutConfirmedBookings(new Date()).catch(() => undefined);
}, CLEANUP_INTERVAL_MS);
cleanupTimer.unref();

const server = app.listen(port, () => {
  console.log(`Backend listening on http://localhost:${port}`);
});

function shutdown(signal: string): void {
  console.log(`Received ${signal}, shutting down gracefully...`);
  clearInterval(cleanupTimer);
  server.close(() => {
    void disconnectDb().finally(() => {
      process.exit(0);
    });
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
