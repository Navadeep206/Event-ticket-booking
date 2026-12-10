import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client.js';

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

/**
 * Returns the PostgreSQL connection string from `DATABASE_URL` or throws
 * if it is not configured.
 */
export function getDatabaseUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL environment variable is required');
  }
  return url;
}

/**
 * Instantiates a new PrismaClient backed by the `@prisma/adapter-pg` driver adapter.
 */
export function createPrismaClient(connectionString = getDatabaseUrl()): PrismaClient {
  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

/**
 * Returns the shared PrismaClient singleton, storing it on `globalThis`
 * so development hot-reloads reuse the same connection pool.
 */
export function getPrismaClient(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = createPrismaClient();
  }
  return globalForPrisma.prisma;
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
 * Disconnects the shared PrismaClient singleton and clears the global reference.
 */
export async function disconnectDb(): Promise<void> {
  if (globalForPrisma.prisma) {
    await globalForPrisma.prisma.$disconnect();
    globalForPrisma.prisma = undefined;
  }
}

