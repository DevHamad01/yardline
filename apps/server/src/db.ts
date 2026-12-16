import path from 'node:path';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import { PrismaClient } from './generated/prisma/client.ts';

// SQLite (libSQL driver) by default. For Postgres use `@prisma/adapter-pg`:
//   import { PrismaPg } from '@prisma/adapter-pg';
//   const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
export const DATABASE_URL = process.env.DATABASE_URL ?? `file:${path.join(import.meta.dirname, '..', 'prisma', 'dev.db')}`;

export const prisma = new PrismaClient({ adapter: new PrismaLibSql({ url: DATABASE_URL }) });
export type Db = typeof prisma;
