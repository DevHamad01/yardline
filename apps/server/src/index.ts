import Fastify from 'fastify';
import cors from '@fastify/cors';
import { Server as IOServer } from 'socket.io';
import { prisma } from './db.ts';
import { seedDatabase } from './seed/seed.ts';
import { getContainerDetail, getSnapshot, getTruckDetail } from './snapshot.ts';
import { computeAlerts, getDockSchedule, getKpis, getReplaySnapshot } from './ops.ts';
import { REPLAY_HOURS, type AlertItem } from '@yardline/shared';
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

// operations views
app.get<{ Querystring: { at?: string } }>('/api/replay', async (req, reply) => {
  const at = Date.parse(req.query.at ?? '');
  const now = Date.now();
  if (!Number.isFinite(at) || at > now || at < now - REPLAY_HOURS * 3_600_000 - 60_000) return reply.code(400).send({ error: `at must be an ISO time within the last ${REPLAY_HOURS} hours` });
  return getReplaySnapshot(prisma, at);
});
app.get<{ Querystring: { from?: string; to?: string } }>('/api/schedule', async (req) => {
  const now = Date.now();
  const from = Date.parse(req.query.from ?? '') || now - 90 * 60_000;
  const to = Date.parse(req.query.to ?? '') || now + 30 * 60_000;
  return getDockSchedule(prisma, from, to);
});
app.get<{ Querystring: { hours?: string } }>('/api/kpis', async (req) => getKpis(prisma, Math.min(48, Math.max(2, Number(req.query.hours) || REPLAY_HOURS))));
let alerts: AlertItem[] = [];
app.get('/api/alerts', async () => alerts);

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

// alerts are recomputed every few seconds and pushed only when they change
let alertKey = '';
const refreshAlerts = async () => {
  try {
    const next = await computeAlerts(prisma);
    const key = JSON.stringify(next.map((a) => [a.id, a.title, a.detail]));
    alerts = next;
    if (key !== alertKey) {
      alertKey = key;
      io.emit('yard:alerts', alerts);
    }
  } catch (e) {
    app.log.warn({ err: e }, 'alert refresh failed');
  }
};
await refreshAlerts();
const alertTimer = setInterval(refreshAlerts, 5000);

const shutdown = async () => {
  clearInterval(alertTimer);
  sim?.stop();
  io.close();
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
