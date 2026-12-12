import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { PrismaClient, Role } from '../src/generated/prisma/client.js';

const DEFAULT_ADMIN_EMAIL = 'admin@eventhub.local';
const DEFAULT_USER_EMAIL = 'user@eventhub.local';
const DEFAULT_DEMO_PASSCODE = 'DemoPass123!';

interface SeedEventDefinition {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  startsAt: Date;
  ticketPrice: number;
  availableSeats: number;
}

const SAMPLE_EVENTS: SeedEventDefinition[] = [
  {
    eventCode: 'JAZZ-2027',
    name: 'Midnight Blue Jazz Night',
    venue: 'Grand Symphony Hall',
    category: 'Concert',
    startsAt: new Date('2027-02-15T01:00:00.000Z'),
    ticketPrice: 59.5,
    availableSeats: 85,
  },
  {
    eventCode: 'TECH-2027',
    name: 'TypeScript & Distributed Systems Summit',
    venue: 'Metro Convention Center',
    category: 'Conference',
    startsAt: new Date('2027-03-10T14:30:00.000Z'),
    ticketPrice: 149.0,
    availableSeats: 220,
  },
  {
    eventCode: 'THEA-2027',
    name: 'Modern Hamlet Premiere',
    venue: 'Royal Playhouse',
    category: 'Theatre',
    startsAt: new Date('2027-02-23T19:00:00.000Z'),
    ticketPrice: 45.0,
    availableSeats: 60,
  },
];

async function upsertSeedUser(
  prisma: PrismaClient,
  email: string,
  name: string,
  role: Role,
  plainPassword: string,
): Promise<void> {
  const passwordHash = await bcrypt.hash(plainPassword, 10);
  await prisma.user.upsert({
    where: { email: email.trim().toLowerCase() },
    update: { name, role },
    create: {
      name,
      email: email.trim().toLowerCase(),
      passwordHash,
      role,
    },
  });
}

async function seedDatabase(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is required for database seeding');
  }

  const pool = new pg.Pool({ connectionString: databaseUrl });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    const adminEmail = process.env.SEED_ADMIN_EMAIL?.trim() || DEFAULT_ADMIN_EMAIL;
    const adminPass = process.env.SEED_ADMIN_PASSWORD?.trim() || DEFAULT_DEMO_PASSCODE;
    const userEmail = process.env.SEED_USER_EMAIL?.trim() || DEFAULT_USER_EMAIL;
    const userPass = process.env.SEED_USER_PASSWORD?.trim() || DEFAULT_DEMO_PASSCODE;

    await upsertSeedUser(prisma, adminEmail, 'EventHub Admin', Role.ADMIN, adminPass);
    await upsertSeedUser(prisma, userEmail, 'Demo Attendee', Role.USER, userPass);

    for (const item of SAMPLE_EVENTS) {
      await prisma.event.upsert({
        where: { eventCode: item.eventCode },
        update: {},
        create: item,
      });
    }

    console.info(`Seeded admin (${adminEmail}), user (${userEmail}), and ${SAMPLE_EVENTS.length} sample events.`);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

void seedDatabase().catch((error: unknown) => {
  console.error('Database seed failed:', error);
  process.exitCode = 1;
});

