/**
 * Dev-only choreography preview: plays a few truck and forklift jobs through the same
 * applyEvent() pipeline the live server uses, without touching the database.
 * Run from the console: __yard.preview()
 */
import {
  ALL_SLOTS,
  CONTAINER_TYPE_SIZE,
  DOCKS,
  ZONES,
  approachSlotToDrop,
  approachSlotToPick,
  approachTruckToPick,
  forkliftBuilder,
  forkliftRestPose,
  leaveSlot,
  leaveTruck,
  returnHome,
  truckArrival,
  truckDeparture,
  truckGateToDock,
  truckStallToDock,
  type Container,
  type Forklift,
  type LiveEvent,
  type Motion,
  type MotionBuilder,
  type SlotDef,
  type StatePatch,
} from '@yardline/shared';
import { useWorld } from '../store/world';
import { serverNow } from './clock';

const emit = (patch: StatePatch, motions: Motion[]) => {
  // same seq as the store: previews must not disturb live event ordering
  const e: LiveEvent = { seq: useWorld.getState().seq, serverNow: serverNow(), movement: null, patch, motions };
  useWorld.getState().applyEvent(e);
};
const at = (t: number, fn: () => void) => setTimeout(fn, Math.max(0, t - serverNow()));

function build(b: MotionBuilder, kind: Motion['entityKind'], id: string, startAt: number) {
  return b.build({ id: `preview-${id}-${startAt}`, entityKind: kind, entityId: id, startAt });
}

function freeSlot(zoneId: string, taken: Set<string>): SlotDef | null {
  const occupied = new Set(Object.values(useWorld.getState().containers).map((c) => c.slotId));
  for (const s of ALL_SLOTS) {
    if (s.zoneId !== zoneId || occupied.has(s.id) || taken.has(s.id)) continue;
    const below = ALL_SLOTS.find((o) => o.zoneId === zoneId && o.bay === s.bay && o.tier === s.tier - 1);
    if (s.tier === 1 || (below && occupied.has(below.id))) {
      taken.add(s.id);
      return s;
    }
  }
  return null;
}

/** Truck → slot with one forklift: approach, pick, carry, store, go home. */
function unloadJob(f: Forklift, index: number, c: Container, dockId: string, slot: SlotDef, t0: number) {
  const size = CONTAINER_TYPE_SIZE[c.type];
  const job = { kind: f.kind, dockId, size, palletIndex: 0 };
  const m1 = build(approachTruckToPick(forkliftBuilder(f.kind, forkliftRestPose(f.kind, index)), job), 'forklift', f.id, t0);
  const b2 = forkliftBuilder(f.kind, m1.end);
  leaveTruck(b2, job, true);
  approachSlotToDrop(b2, f.kind, slot, size);
  const m2 = build(b2, 'forklift', f.id, t0 + m1.durationMs);
  const b3 = forkliftBuilder(f.kind, m2.end);
  leaveSlot(b3, f.kind, slot, size, false);
  returnHome(b3, f.kind, index);
  const m3 = build(b3, 'forklift', f.id, m2.startAt + m2.durationMs);

  at(t0, () => emit({ forklifts: [{ ...f, status: 'TO_PICKUP', containerId: c.id }] }, [m1]));
  at(m2.startAt, () =>
    emit({ containers: [{ ...c, truckId: null, status: 'UNLOADING' }], forklifts: [{ ...f, status: 'CARRYING', containerId: c.id }] }, [m2]),
  );
  at(m3.startAt, () =>
    emit({ containers: [{ ...c, truckId: null, slotId: slot.id, status: 'STORED' }], forklifts: [{ ...f, status: 'RETURNING', containerId: null }] }, [m3]),
  );
  at(m3.startAt + m3.durationMs, () => emit({ forklifts: [{ ...f, status: 'IDLE', containerId: null }] }, []));
}

/** Slot → slot for a pallet forklift (exercises picking from and dropping into stacks). */
function restackJob(f: Forklift, index: number, c: Container, from: SlotDef, to: SlotDef, t0: number) {
  const size = CONTAINER_TYPE_SIZE[c.type];
  const m1 = build(approachSlotToPick(forkliftBuilder(f.kind, forkliftRestPose(f.kind, index)), f.kind, from, size), 'forklift', f.id, t0);
  const b2 = forkliftBuilder(f.kind, m1.end);
  leaveSlot(b2, f.kind, from, size, true);
  approachSlotToDrop(b2, f.kind, to, size);
  const m2 = build(b2, 'forklift', f.id, t0 + m1.durationMs);
  const b3 = forkliftBuilder(f.kind, m2.end);
  leaveSlot(b3, f.kind, to, size, false);
  returnHome(b3, f.kind, index);
  const m3 = build(b3, 'forklift', f.id, m2.startAt + m2.durationMs);

  at(t0, () => emit({ forklifts: [{ ...f, status: 'TO_PICKUP', containerId: c.id }] }, [m1]));
  at(m2.startAt, () =>
    emit({ containers: [{ ...c, slotId: null, status: 'LOADING' }], forklifts: [{ ...f, status: 'CARRYING', containerId: c.id }] }, [m2]),
  );
  at(m3.startAt, () =>
    emit({ containers: [{ ...c, slotId: to.id, status: 'STORED' }], forklifts: [{ ...f, status: 'RETURNING', containerId: null }] }, [m3]),
  );
  at(m3.startAt + m3.durationMs, () => emit({ forklifts: [{ ...f, status: 'IDLE', containerId: null }] }, []));
}

export function runPreview() {
  const w = useWorld.getState();
  const t0 = serverNow() + 200;
  const trucks = Object.values(w.trucks);
  const forklifts = Object.values(w.forklifts).sort((a, b) => a.id.localeCompare(b.id));
  const busyDocks = new Set(trucks.map((t) => t.dockId).filter(Boolean));
  const freeDocks = DOCKS.filter((d) => !busyDocks.has(d.id)).map((d) => d.id);
  const log: string[] = [];

  // an inbound truck: road → gate → a free dock
  const inbound = trucks.find((t) => t.status === 'EN_ROUTE');
  const dockA = freeDocks.shift();
  if (inbound && dockA) {
    const m1 = build(truckArrival(), 'truck', inbound.id, t0);
    const m2 = build(truckGateToDock(dockA), 'truck', inbound.id, t0 + m1.durationMs + 3000);
    emit({}, [m1]);
    at(m1.startAt + m1.durationMs, () => emit({ trucks: [{ ...inbound, status: 'AT_GATE' }] }, []));
    at(m2.startAt, () => emit({ trucks: [{ ...inbound, status: 'DOCKING', dockId: dockA }] }, [m2]));
    log.push(`${inbound.id}: road → gate → ${dockA}`);
  }
  // a waiting truck: stall → dock
  const waiting = trucks.find((t) => t.status === 'WAITING' && t.stallId);
  const dockB = freeDocks.pop();
  if (waiting && dockB) {
    const m = build(truckStallToDock(waiting.stallId!, dockB), 'truck', waiting.id, t0 + 1500);
    at(m.startAt, () => emit({ trucks: [{ ...waiting, status: 'DOCKING', dockId: dockB, stallId: null }] }, [m]));
    log.push(`${waiting.id}: ${waiting.stallId} → ${dockB}`);
  }
  // a docked truck leaves
  const leaving = trucks.find((t) => t.status === 'LOADING' && t.dockId);
  if (leaving?.dockId) {
    const m = build(truckDeparture(leaving.dockId), 'truck', leaving.id, t0 + 800);
    emit({ trucks: [{ ...leaving, status: 'DEPARTING' }] }, [m]);
    at(m.startAt + m.durationMs, () => emit({ trucks: [{ ...leaving, status: 'GONE', dockId: null }] }, []));
    log.push(`${leaving.id}: ${leaving.dockId} → road`);
  }

  // forklifts unload the containers of docked trucks
  const taken = new Set<string>();
  for (const t of trucks.filter((t) => t.status === 'UNLOADING' && t.dockId)) {
    const c = Object.values(w.containers).find((c) => c.truckId === t.id);
    const dock = DOCKS.find((d) => d.id === t.dockId)!;
    const fi = forklifts.findIndex((f) => f.kind === 'HEAVY' && f.departmentId === dock.departmentId && f.status === 'IDLE');
    if (!c || fi < 0) continue;
    const zone = ZONES.find((z) => z.size === CONTAINER_TYPE_SIZE[c.type] && !!z.reefer === (c.type === '20ft Reefer'));
    const slot = zone && freeSlot(zone.id, taken);
    if (!slot) continue;
    unloadJob(forklifts[fi], fi, c, dock.id, slot, t0 + 500);
    forklifts[fi] = { ...forklifts[fi], status: 'TO_PICKUP' };
    log.push(`${forklifts[fi].id}: ${c.id} ${t.id}@${dock.id} → ${slot.id}`);
  }
  // a pallet forklift moves a pallet from the top of a stack to a free slot
  const li = forklifts.findIndex((f) => f.kind === 'LIGHT' && f.status === 'IDLE');
  const pallet = Object.values(w.containers).find((c) => {
    if (c.type !== 'Pallet' || !c.slotId) return false;
    const s = ALL_SLOTS.find((x) => x.id === c.slotId)!;
    return !Object.values(w.containers).some((o) => o.slotId && ALL_SLOTS.find((x) => x.id === o.slotId)?.bay === s.bay && o.slotId.startsWith('X') && o.slotId > c.slotId!);
  });
  if (li >= 0 && pallet) {
    const from = ALL_SLOTS.find((s) => s.id === pallet.slotId)!;
    const to = freeSlot('X', taken);
    if (to) {
      restackJob(forklifts[li], li, pallet, from, to, t0 + 300);
      log.push(`${forklifts[li].id}: ${pallet.id} ${from.id} → ${to.id}`);
    }
  }
  return log;
}
