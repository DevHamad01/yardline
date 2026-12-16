// Quick DB summary: `npx tsx scripts/inspect.ts`
import { prisma } from '../src/db.ts';
const byStatus = await prisma.container.groupBy({ by: ['status'], _count: true });
console.log('status:', byStatus.map((s) => `${s.status}=${s._count}`).join(' '));
const occupied = await prisma.slot.groupBy({ by: ['zoneId'], where: { container: { isNot: null } }, _count: true });
console.log('occupied slots:', occupied.map((s) => `${s.zoneId}=${s._count}`).join(' '));
for (const c of await prisma.container.findMany({ take: 5 })) console.log(' ', c.id, '|', c.type, '|', c.contents, '|', c.origin, '->', c.destination, '|', c.slotId);
for (const t of await prisma.truck.findMany({ include: { driver: true, cargo: true } }))
  console.log(' ', t.id, t.plateNumber, t.status, t.dockId ?? t.stallId ?? '-', t.driver.name, `cargo=${t.cargo.length}`);
await prisma.$disconnect();
