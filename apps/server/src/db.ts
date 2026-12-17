import path from 'node:path';
import { PrismaLibSql } from '@prisma/adapter-libsql';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from './generated/prisma/client.ts';

// SQLite (libSQL driver) by default; a postgres:// or postgresql:// URL uses Postgres instead.
// The generated client must match: schema.prisma's provider is "sqlite" for local development,
// and the Docker build switches it to "postgresql" (see README, "Switching to PostgreSQL").
export const DATABASE_URL = process.env.DATABASE_URL ?? `file:${path.join(import.meta.dirname, '..', 'prisma', 'dev.db')}`;
export const IS_POSTGRES = /^postgres(ql)?:\/\//.test(DATABASE_URL);

const adapter = IS_POSTGRES ? new PrismaPg({ connectionString: DATABASE_URL }) : new PrismaLibSql({ url: DATABASE_URL });

export const prisma = new PrismaClient({ adapter });
export type Db = typeof prisma;
