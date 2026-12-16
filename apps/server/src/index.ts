import Fastify from 'fastify';
import cors from '@fastify/cors';
import { Server as IOServer } from 'socket.io';
import { prisma } from './db.ts';
import { seedDatabase } from './seed/seed.ts';
import { getContainerDetail, getSnapshot, getTruckDetail } from './snapshot.ts';
import { Simulator } from './sim/simulator.ts';

const PORT = Number(process.env.PORT ?? 4000);
let sim: Simulator | null = null;

const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info', transport: undefined } });
await app.register(cors, { origin: true });

// Seed on first run so `npm run dev` works on a fresh clone with no extra steps.
if ((await prisma.department.count()) === 0) {
  const result = await seedDatabase(prisma);
  app.log.info({ result }, 'empty database seeded');
}

app.get('/api/health', async () => ({ ok: true, time: new Date().toISOString() }));
app.get('/api/state', async () => getSnapshot(prisma, sim?.motionList() ?? [], sim?.lastSeq ?? 0));
app.get<{ Params: { id: string } }>('/api/containers/:id', async (req, reply) => {
  const detail = await getContainerDetail(prisma, decodeURIComponent(req.params.id));
  return detail ?? reply.code(404).send({ error: 'Container not found' });
});
app.get<{ Params: { id: string } }>('/api/trucks/:id', async (req, reply) => {
  const detail = await getTruckDetail(prisma, req.params.id);
  return detail ?? reply.code(404).send({ error: 'Truck not found' });
});

await app.listen({ port: PORT, host: '0.0.0.0' });

export const io = new IOServer(app.server, { cors: { origin: true } });
io.on('connection', (socket) => {
  app.log.info({ id: socket.id }, 'client connected');
});

// The simulator keeps the yard moving. SIM=0 turns it off (static data only).
if (process.env.SIM !== '0') {
  sim = new Simulator(prisma, io, app.log);
  await sim.start();
}

const shutdown = async () => {
  sim?.stop();
  io.close();
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
