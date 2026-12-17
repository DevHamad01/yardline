/**
 * Route geometry: every path a truck or forklift can be given must stay clear of the
 * buildings, stay inside the yard, move smoothly and end where the scene expects it.
 * Run with `npm test` from the repo root.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ACCESS_X,
  ALL_SLOTS,
  CARGO_TYPES,
  CARGO_DIMS,
  DEPARTMENTS,
  DOCKS,
  FENCE,
  GATE_WIDTH,
  PARKING_STALLS,
  ROAD_Z,
  ROAD_WIDTH,
  TRUCK_LENGTHS,
  ZONE_BY_ID,
  approachSlotToDrop,
  approachSlotToPick,
  dockRow,
  dockedTruckPose,
  forkliftBuilder,
  forkliftRestPose,
  leaveSlot,
  returnHome,
  sampleMotion,
  truckArrival,
  truckDeparture,
  truckGateToDock,
  truckGateToStall,
  truckStallToDock,
  type ForkliftKind,
  type Motion,
  type MotionBuilder,
  type TruckKind,
} from '../src/index.ts';

const STEP_MS = 100;

function build(b: MotionBuilder, kind: Motion['entityKind'] = 'truck'): Motion {
  return b.build({ id: 'test', entityKind: kind, entityId: 'test', startAt: 0 });
}

/** Poses every 100 ms from start to end, including the final pose. */
function samples(m: Motion) {
  const out = [];
  for (let t = 0; t < m.durationMs; t += STEP_MS) out.push(sampleMotion(m, t));
  out.push(sampleMotion(m, m.durationMs + 1));
  return out;
}

/** Truck types that serve each department, from the cargo catalogue. */
const truckTypesFor = (departmentId: string) =>
  [...new Set(Object.values(CARGO_TYPES).filter((c) => c.departmentId === departmentId).map((c) => c.truck as TruckKind))];

const inside = (x: number, z: number, b: { minX: number; maxX: number; minZ: number; maxZ: number }, margin = 0.05) =>
  x > b.minX + margin && x < b.maxX - margin && z > b.minZ + margin && z < b.maxZ - margin;

/** Nose, middle and tail of a truck at a pose. */
function truckPoints(p: { x: number; z: number; heading: number }, type: TruckKind) {
  const half = TRUCK_LENGTHS[type] / 2;
  const dx = Math.sin(p.heading);
  const dz = Math.cos(p.heading);
  return [-half, 0, half].map((d) => ({ x: p.x + dx * d, z: p.z + dz * d }));
}

/** Inside the fence, on the public road, or in the gate opening between them. */
function inYardOrOnRoad(x: number, z: number) {
  const road = z >= ROAD_Z - ROAD_WIDTH / 2 - 0.5 && z <= ROAD_Z + ROAD_WIDTH / 2 + 0.5;
  const gate = Math.abs(x - ACCESS_X) <= GATE_WIDTH / 2 + 0.5 && z >= ROAD_Z - ROAD_WIDTH / 2 && z <= FENCE.minZ + 1;
  const yard = x >= FENCE.minX && x <= FENCE.maxX && z >= FENCE.minZ && z <= FENCE.maxZ;
  return yard || road || gate;
}

function checkTruckRoute(label: string, m: Motion, type: TruckKind) {
  let prev: { x: number; z: number } | null = null;
  for (const p of samples(m)) {
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.heading), `${label}: pose is not a number`);
    for (const q of truckPoints(p, type)) {
      for (const dep of DEPARTMENTS) {
        assert.ok(!inside(q.x, q.z, dep.building), `${label}: truck passes through ${dep.name} at (${q.x.toFixed(1)}, ${q.z.toFixed(1)})`);
      }
    }
    assert.ok(inYardOrOnRoad(p.x, p.z), `${label}: truck leaves the yard at (${p.x.toFixed(1)}, ${p.z.toFixed(1)})`);
    if (prev) {
      const jump = Math.hypot(p.x - prev.x, p.z - prev.z);
      assert.ok(jump < 3, `${label}: truck jumps ${jump.toFixed(2)} m in ${STEP_MS} ms`);
    }
    prev = p;
  }
}

const near = (a: { x: number; z: number }, b: { x: number; z: number }, tol = 0.05) => Math.hypot(a.x - b.x, a.z - b.z) <= tol;

test('trucks arrive from the public road and stop at the gate', () => {
  checkTruckRoute('arrival', build(truckArrival()), 'CONTAINER_CHASSIS');
});

for (const dock of DOCKS) {
  for (const type of truckTypesFor(dock.departmentId)) {
    test(`${type} to dock ${dock.id} and away again stays clear of buildings`, () => {
      const inbound = build(truckGateToDock(dock.id, type));
      checkTruckRoute(`gate → ${dock.id}`, inbound, type);
      assert.ok(near(inbound.end, dockedTruckPose(dock.id, type)), `gate → ${dock.id}: does not end at the dock`);

      const away = build(truckDeparture(dock.id, type));
      checkTruckRoute(`${dock.id} → road`, away, type);
      assert.ok(near(away.start, dockedTruckPose(dock.id, type)), `${dock.id} → road: does not start at the dock`);

      for (const stall of PARKING_STALLS) {
        const fromStall = build(truckStallToDock(stall.id, dock.id, type));
        checkTruckRoute(`${stall.id} → ${dock.id}`, fromStall, type);
        assert.ok(near(fromStall.end, dockedTruckPose(dock.id, type)), `${stall.id} → ${dock.id}: does not end at the dock`);
      }
    });
  }
}

test('trucks can wait in every stall', () => {
  for (const stall of PARKING_STALLS) {
    const m = build(truckGateToStall(stall.id));
    checkTruckRoute(`gate → ${stall.id}`, m, 'CONTAINER_CHASSIS');
    assert.ok(near(m.end, stall), `gate → ${stall.id}: does not end in the stall`);
  }
});

test('trucks docked side by side do not overlap', () => {
  const TRUCK_WIDTH = 2.6;
  for (const a of DOCKS) {
    for (const b of DOCKS) {
      if (a.id >= b.id || dockRow(a.id) !== dockRow(b.id)) continue;
      assert.ok(Math.abs(a.x - b.x) > TRUCK_WIDTH + 1, `docks ${a.id} and ${b.id} are too close for two trucks`);
    }
  }
});

test('no two storage slots share a position', () => {
  const seen = new Map<string, string>();
  for (const s of ALL_SLOTS) {
    const key = `${s.position.x.toFixed(2)},${s.position.y.toFixed(2)},${s.position.z.toFixed(2)}`;
    assert.ok(!seen.has(key), `slots ${seen.get(key)} and ${s.id} are in the same place`);
    seen.set(key, s.id);
  }
});

/** Which forklift kind handles a zone (the conveyor-fed silos have none). */
function handlerFor(zoneId: string): ForkliftKind | null {
  const cargo = Object.values(CARGO_TYPES).find((c) => c.zoneId === zoneId);
  return cargo && (cargo.handler === 'HEAVY' || cargo.handler === 'LIGHT') ? cargo.handler : null;
}

test('a forklift can reach, pick from and leave every storage slot', () => {
  let checked = 0;
  for (const slot of ALL_SLOTS) {
    const kind = handlerFor(slot.zoneId);
    if (!kind) continue;
    const size = ZONE_BY_ID.get(slot.zoneId)!.size;
    const b = forkliftBuilder(kind, forkliftRestPose(kind, 0));
    approachSlotToDrop(b, kind, slot, size);
    leaveSlot(b, kind, slot, size, false);
    approachSlotToPick(b, kind, slot, size);
    leaveSlot(b, kind, slot, size, true);
    returnHome(b, kind, 0);
    const m = build(b, 'forklift');
    let prev: { x: number; z: number } | null = null;
    for (const p of samples(m)) {
      assert.ok([p.x, p.z, p.heading, p.lift, p.shift].every(Number.isFinite), `${slot.id}: forklift pose is not a number`);
      assert.ok(p.lift >= -0.01 && p.lift <= slot.position.y + CARGO_DIMS[size].h + 2, `${slot.id}: forks at ${p.lift.toFixed(2)} m`);
      if (prev) assert.ok(Math.hypot(p.x - prev.x, p.z - prev.z) < 1.5, `${slot.id}: forklift jumps`);
      prev = p;
    }
    assert.ok(near(m.end, forkliftRestPose(kind, 0), 0.1), `${slot.id}: forklift does not get home`);
    checked++;
  }
  assert.ok(checked > 100, `only ${checked} slots checked`);
});
