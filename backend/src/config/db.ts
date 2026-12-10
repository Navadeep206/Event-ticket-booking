import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { PrismaClient } from '../generated/prisma/client.js';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
  pool?: pg.Pool;
};

/**
 * Returns the PostgreSQL connection string from `DATABASE_URL` or throws
 * if it is not configured.
 */
export function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error('DATABASE_URL environment variable is required');
  }
  return url;
}

/**
 * Instantiates a new PrismaClient backed by `@prisma/adapter-pg`.
 * Uses an internal pool so `client.$disconnect()` closes connections cleanly.
 */
export function createPrismaClient(connectionString = getDatabaseUrl()): PrismaClient {
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

/**
 * Returns the shared PrismaClient singleton backed by a managed `pg.Pool`,
 * storing both on `globalThis` so development hot-reloads reuse connections
 * and `disconnectDb()` closes both cleanly.
 */
export function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    const pool = new pg.Pool({ connectionString: getDatabaseUrl() });
    const adapter = new PrismaPg(pool);
    globalForPrisma.pool = pool;
    globalForPrisma.prisma = new PrismaClient({ adapter });
  }
  return globalForPrisma.prisma;
}

/**
 * Returns the active shared `pg.Pool` if the singleton has been initialized.
 */
export function getPgPool(): pg.Pool | undefined {
  return globalForPrisma.pool;
}

/**
 * Lazily-safe PrismaClient singleton export. Resolves immediately when
 * `DATABASE_URL` is present, or defers initialization error until first access.
 */
export const prisma: PrismaClient = process.env.DATABASE_URL
  ? getPrismaClient()
  : new Proxy({} as PrismaClient, {
      get(_target, prop) {
        const client = getPrismaClient();
        const value = Reflect.get(client, prop, client);
        return typeof value === 'function' ? value.bind(client) : value;
      },
    });

/**
 * Disconnects the shared PrismaClient singleton and ends its underlying `pg.Pool`.
 */
export async function disconnectDb(): Promise<void> {
  const prismaClient = globalForPrisma.prisma;
  const pgPool = globalForPrisma.pool;
  globalForPrisma.prisma = undefined;
  globalForPrisma.pool = undefined;

  if (prismaClient) {
    await prismaClient.$disconnect();
  }
  if (pgPool) {
    await pgPool.end();
  }
}
