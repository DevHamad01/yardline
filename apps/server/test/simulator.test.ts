/**
 * Runs the real simulator for a minute on a throw-away SQLite database and checks, every
 * few seconds, that the yard stays physically possible: one container per slot, no container
 * floating above an empty slot, one truck per dock, and forklifts that never jump.
 * Run with `npm test` from the repo root (about 75 seconds).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SLOT_BY_ID, type LiveEvent, type Motion } from '@yardline/shared';

const RUN_MS = Number(process.env.SIM_TEST_MS ?? 60_000);
const CHECK_EVERY_MS = 3_000;
const ON_DOCK = new Set(['DOCKING', 'UNLOADING', 'LOADING', 'DEPARTING']);

// Windows keeps the database file open until the process exits, so each run clears the last one's
for (const old of readdirSync(os.tmpdir()).filter((n) => n.startsWith('yardline-sim-'))) {
  try {
    rmSync(path.join(os.tmpdir(), old), { recursive: true, force: true });
  } catch {
    // still in use by another run
  }
}
const dir = mkdtempSync(path.join(os.tmpdir(), 'yardline-sim-'));
process.env.DATABASE_URL = `file:${path.join(dir, 'sim.db')}`;
const serverDir = path.join(import.meta.dirname, '..');

test('the simulator keeps the yard consistent', { timeout: RUN_MS + 120_000 }, async (t) => {
  execSync('npx prisma db push', { cwd: serverDir, env: process.env, stdio: 'pipe' });

  // imported after DATABASE_URL is set, so they use the scratch database
  const { prisma } = await import('../src/db.ts');
  const { seedDatabase } = await import('../src/seed/seed.ts');
  const { Simulator } = await import('../src/sim/simulator.ts');
  t.after(async () => {
    await prisma.$disconnect();
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {
      // Windows can hold the database file a little longer; it is in the temp folder anyway
    }
  });

  await seedDatabase(prisma, { containers: 200 });

  const events: LiveEvent[] = [];
  const failures: unknown[] = [];
  const io = { emit: (name: string, ev: LiveEvent) => name === 'yard:event' && events.push(ev) };
  const log = { info: () => {}, error: (obj: object) => failures.push(obj) };
  // the simulator only calls io.emit, so a stub stands in for the Socket.IO server
  const sim = new Simulator(prisma, io as never, log);

  const problems: string[] = [];
  async function checkYard(when: string) {
    const [stored, trucks] = await Promise.all([
      prisma.container.findMany({ where: { slotId: { not: null } }, select: { id: true, slotId: true } }),
      prisma.truck.findMany({ select: { id: true, status: true, dockId: true } }),
    ]);
    const bySlot = new Map<string, string>();
    for (const c of stored) {
      if (bySlot.has(c.slotId!)) problems.push(`${when}: ${c.id} and ${bySlot.get(c.slotId!)} share slot ${c.slotId}`);
      bySlot.set(c.slotId!, c.id);
    }
    for (const c of stored) {
      const slot = SLOT_BY_ID.get(c.slotId!);
      if (!slot) {
        problems.push(`${when}: ${c.id} is in unknown slot ${c.slotId}`);
        continue;
      }
      if (slot.tier > 1) {
        const below = c.slotId!.slice(0, -2) + String(slot.tier - 1).padStart(2, '0');
        if (!bySlot.has(below)) problems.push(`${when}: ${c.id} floats in ${c.slotId} above an empty ${below}`);
      }
    }
    const byDock = new Map<string, string>();
    for (const tr of trucks) {
      if (tr.dockId) {
        if (byDock.has(tr.dockId)) problems.push(`${when}: ${tr.id} and ${byDock.get(tr.dockId)} share dock ${tr.dockId}`);
        byDock.set(tr.dockId, tr.id);
      }
      if (ON_DOCK.has(tr.status) && !tr.dockId) problems.push(`${when}: ${tr.id} is ${tr.status} without a dock`);
      if (tr.status === 'GONE' && tr.dockId) problems.push(`${when}: ${tr.id} has left but still holds ${tr.dockId}`);
    }
  }

  await checkYard('after seeding');
  await sim.start();
  const started = Date.now();
  while (Date.now() - started < RUN_MS) {
    await new Promise((r) => setTimeout(r, CHECK_EVERY_MS));
    // check between simulator steps, never halfway through one
    await sim.run(() => checkYard(`after ${Math.round((Date.now() - started) / 1000)} s`));
  }
  sim.stop();
  await sim.run(async () => {});

  assert.deepEqual(failures, [], 'a simulator step failed');
  assert.deepEqual(problems, []);

  const movements = events.filter((e) => e.movement).length;
  assert.ok(movements >= 5, `only ${movements} movements in ${RUN_MS / 1000} s: the yard is not moving`);

  // a forklift's next job starts where its last one ended
  const last = new Map<string, Motion>();
  for (const m of events.flatMap((e) => e.motions)) {
    if (m.entityKind !== 'forklift') continue;
    const prev = last.get(m.entityId);
    if (prev) {
      const gap = Math.hypot(m.start.x - prev.end.x, m.start.z - prev.end.z);
      assert.ok(gap < 0.5, `${m.entityId} jumps ${gap.toFixed(2)} m between jobs`);
    }
    last.set(m.entityId, m);
  }
  assert.ok(last.size > 0, 'no forklift moved');
});
