import path from 'node:path';
import { defineConfig } from 'prisma/config';

// SQLite file for local development. For Postgres: set DATABASE_URL=postgresql://…,
// change `provider` in schema.prisma to "postgresql" and swap the adapter in src/db.ts (see README).
const url = process.env.DATABASE_URL ?? `file:${path.join(import.meta.dirname, 'prisma', 'dev.db')}`;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: { url },
});
