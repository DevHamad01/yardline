/**
 * Yard bookkeeping for the simulator: which slots are free, what a truck is here for,
 * and booking new trips for trucks that have left.
 */
import {
  ALL_SLOTS,
  CONTAINER_TYPE_SIZE,
  DOCKS,
  PARKING_STALLS,
  SLOT_BY_ID,
  ZONES,
  type ContainerType,
  type SlotDef,
} from '@yardline/shared';
import type { Db } from '../db.ts';
import { CITIES_INBOUND, CITIES_OUTBOUND, CUSTOMERS, type Rng } from '../seed/data.ts';
import { contentsFor, departmentForType, newContainerId, weightFor } from '../seed/seed.ts';

export const bayKey = (slot: SlotDef) => `${slot.zoneId}-${slot.bay}`;

/** Zone that stores a given container type. */
export function zoneFor(type: ContainerType) {
  const size = CONTAINER_TYPE_SIZE[type];
  const reefer = type === '20ft Reefer';
  return ZONES.find((z) => z.size === size && !!z.reefer === reefer)!;
}

export async function occupiedSlots(db: Db) {
  const rows = await db.container.findMany({ where: { slotId: { not: null } }, select: { id: true, slotId: true } });
  return new Map(rows.map((r) => [r.slotId!, r.id]));
}

/** Containers that active trucks are coming to collect and that are still in their slots. */
export async function pendingPickups(db: Db) {
  return db.container.findMany({
    where: {
      slotId: { not: null },
      shipments: { some: { outboundTruck: { status: { not: 'GONE' } }, actualDeparture: null } },
    },
  });
}

/**
 * A free, supported slot for `type` (tier 1, or directly on top of an occupied slot), avoiding
 * bays with work in progress (`locked`). Prefers stacking onto existing piles, like a real yard.
 */
export function chooseSlot(type: ContainerType, occupied: Map<string, string>, reserved: Set<string>, locked: Set<string>, r: Rng): SlotDef | null {
  const zone = zoneFor(type);
  const candidates: SlotDef[] = [];
  for (const s of ALL_SLOTS) {
    if (s.zoneId !== zone.id || occupied.has(s.id) || reserved.has(s.id) || locked.has(bayKey(s))) continue;
    if (s.tier > 1) {
      const below = ALL_SLOTS.find((o) => o.zoneId === s.zoneId && o.bay === s.bay && o.tier === s.tier - 1)!;
      if (!occupied.has(below.id)) continue;
    }
    candidates.push(s);
  }
  if (!candidates.length) return null;
  const stacked = candidates.filter((s) => s.tier > 1);
  return stacked.length && r.next() < 0.5 ? r.pick(stacked) : r.pick(candidates);
}

/** A container is on top of its stack when nothing sits in the tier above. */
export function isTopOfStack(slotId: string, occupied: Map<string, string>) {
  const s = SLOT_BY_ID.get(slotId);
  if (!s) return false;
  const above = ALL_SLOTS.find((o) => o.zoneId === s.zoneId && o.bay === s.bay && o.tier === s.tier + 1);
  return !above || !occupied.has(above.id);
}

export function zoneFill(zoneId: string, occupied: Map<string, string>) {
  const slots = ALL_SLOTS.filter((s) => s.zoneId === zoneId);
  return slots.filter((s) => occupied.has(s.id)).length / slots.length;
}

export const freeStall = (taken: Set<string>) => PARKING_STALLS.find((s) => !taken.has(s.id)) ?? null;

export function freeDocks(departmentId: string, taken: Set<string>) {
  return DOCKS.filter((d) => d.departmentId === departmentId && !taken.has(d.id));
}

/** Department a truck is working for: from its cargo, else from what it is collecting. */
export async function truckDepartment(db: Db, truckId: string, type: string) {
  if (type === 'BOX_TRUCK') return 'xdock';
  const cargo = await db.container.findFirst({ where: { truckId, status: { not: 'DISPATCHED' } } });
  if (cargo) return cargo.departmentId;
  const pickup = await db.container.findFirst({ where: { shipments: { some: { outboundTruckId: truckId, actualDeparture: null } } } });
  return pickup?.departmentId ?? 'dry';
}

export interface TripPlan {
  origin: string;
  destination: string;
  inbound: ContainerType[];
  pickups: string[];
}

/**
 * Plan the next trip for a truck: deliver, collect or both, steered by how full the
 * relevant zones are so the yard never fills up or empties out.
 */
export async function planTrip(db: Db, type: 'CONTAINER_CHASSIS' | 'BOX_TRUCK', r: Rng, locked: Set<string>, reserved: Set<string>): Promise<TripPlan> {
  const occupied = await occupiedSlots(db);
  const pending = new Set((await pendingPickups(db)).map((c) => c.id));
  const department = type === 'BOX_TRUCK' ? 'xdock' : r.next() < 0.7 ? 'dry' : 'cold';
  const choices: ContainerType[] =
    department === 'xdock' ? ['Pallet'] : department === 'cold' ? ['20ft Reefer'] : ['20ft Dry', '20ft Dry', '40ft Dry', '40ft High Cube'];
  const zones = [...new Set(choices.map((t) => zoneFor(t).id))];
  const fill = Math.max(...zones.map((z) => zoneFill(z, occupied)));

  const stored = await db.container.findMany({ where: { status: 'STORED', slotId: { not: null }, departmentId: department } });
  const usedBays = new Set<string>();
  const pickupPool = stored.filter((c) => {
    if (pending.has(c.id)) return false;
    const s = SLOT_BY_ID.get(c.slotId!)!;
    if (locked.has(bayKey(s)) || reserved.has(c.slotId!) || !isTopOfStack(c.slotId!, occupied)) return false;
    if (usedBays.has(bayKey(s))) return false;
    usedBays.add(bayKey(s));
    return true;
  });

  const count = type === 'BOX_TRUCK' ? r.int(2, 4) : 1;
  let mode: 'in' | 'out' | 'both';
  if (pickupPool.length < count || fill < 0.15) mode = 'in';
  else if (fill > 0.7) mode = 'out';
  else mode = r.pick(['in', 'in', 'out', 'both'] as const);

  const inbound = mode === 'out' ? [] : Array.from({ length: count }, () => r.pick(choices));
  const pickups = mode === 'in' ? [] : [...pickupPool].sort(() => r.next() - 0.5).slice(0, count);
  const origin = r.pick(type === 'BOX_TRUCK' ? CITIES_OUTBOUND : CITIES_INBOUND);
  const destination = pickups.length ? pickups[0].destination : 'Yardline Hub';
  return { origin: inbound.length ? origin : r.pick(CITIES_OUTBOUND), destination, inbound, pickups: pickups.map((c) => c.id) };
}

/** Container rows for an inbound delivery. */
export async function newInboundContainer(db: Db, type: ContainerType, origin: string, truckId: string, r: Rng) {
  let id = newContainerId(type, r);
  while (await db.container.findUnique({ where: { id }, select: { id: true } })) id = newContainerId(type, r);
  return {
    id,
    type,
    contents: contentsFor(type, r),
    weightKg: weightFor(type, r),
    customer: r.pick(CUSTOMERS),
    origin,
    destination: r.pick(CITIES_OUTBOUND),
    status: 'EXPECTED',
    departmentId: departmentForType(type),
    truckId,
  };
}
