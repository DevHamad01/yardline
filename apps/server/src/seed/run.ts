import { prisma } from '../db.ts';
import { seedDatabase } from './seed.ts';

const n = process.argv[2] ? Number(process.argv[2]) : undefined;
const result = await seedDatabase(prisma, { containers: n });
console.log('Seeded:', result);
await prisma.$disconnect();
