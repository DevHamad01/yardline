/**
 * Yard bookkeeping for the simulator: which slots are free, what a truck is here for,
 * and booking new trips for trucks that have left.
 */
import {
  ALL_SLOTS,
  CARGO_TYPES,
  DOCKS,
  PARKING_STALLS,
  SLOT_BY_ID,
  ZONE_BY_ID,
  type ContainerType,
  type SlotDef,
  type TruckType,
} from '@yardline/shared';
import type { Db } from '../db.ts';
import { CITIES_INBOUND, CITIES_OUTBOUND, CUSTOMERS, type Rng } from '../seed/data.ts';
import { contentsFor, initialCustoms, newContainerId, weightFor } from '../seed/seed.ts';

export const bayKey = (slot: SlotDef) => `${slot.zoneId}-${slot.bay}`;

/** Zone that stores a given container type. */
export function zoneFor(type: ContainerType) {
  return ZONE_BY_ID.get(CARGO_TYPES[type].zoneId)!;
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

/** Free, supported slots in a zone (tier 1, or directly on top of an occupied slot), avoiding locked bays. */
export function freeSlots(zoneId: string, occupied: Map<string, string>, reserved: Set<string>, locked: Set<string>) {
  const candidates: SlotDef[] = [];
  for (const s of ALL_SLOTS) {
    if (s.zoneId !== zoneId || occupied.has(s.id) || reserved.has(s.id) || locked.has(bayKey(s))) continue;
    if (s.tier > 1) {
      const below = SLOT_BY_ID.get(s.id.slice(0, -2) + String(s.tier - 1).padStart(2, '0'));
      if (!below || !occupied.has(below.id)) continue;
    }
    candidates.push(s);
  }
  return candidates;
}

/**
 * A free, supported slot for `type`, avoiding bays with work in progress (`locked`).
 * Prefers stacking onto existing piles, like a real yard.
 */
export function chooseSlot(type: ContainerType, occupied: Map<string, string>, reserved: Set<string>, locked: Set<string>, r: Rng, zoneId = zoneFor(type).id): SlotDef | null {
  const candidates = freeSlots(zoneId, occupied, reserved, locked);
  if (!candidates.length) return null;
  const stacked = candidates.filter((s) => s.tier > 1);
  return stacked.length && r.next() < 0.5 ? r.pick(stacked) : r.pick(candidates);
}

/** A container is on top of its stack when nothing sits in the tier above. */
export function isTopOfStack(slotId: string, occupied: Map<string, string>) {
  const s = SLOT_BY_ID.get(slotId);
  if (!s) return false;
  const above = SLOT_BY_ID.get(s.id.slice(0, -2) + String(s.tier + 1).padStart(2, '0'));
  return !above || !occupied.has(above.id);
}

export function zoneFill(zoneId: string, occupied: Map<string, string>) {
  const slots = ALL_SLOTS.filter((s) => s.zoneId === zoneId);
  return slots.filter((s) => occupied.has(s.id)).length / slots.length;
}

export const freeStall = (taken: Set<string>) => PARKING_STALLS.find((s) => !taken.has(s.id)) ?? null;

/** Free docks of a department; `purpose` keeps receiving and dispatching docks apart (grain). */
export function freeDocks(departmentId: string, taken: Set<string>, purpose?: 'in' | 'out') {
  return DOCKS.filter((d) => d.departmentId === departmentId && !taken.has(d.id) && (!d.purpose || !purpose || d.purpose === purpose));
}

/** Department a truck is working for: set at booking, else from its cargo or what it collects. */
export async function truckDepartment(db: Db, truckId: string) {
  const t = await db.truck.findUnique({ where: { id: truckId }, select: { departmentId: true, type: true } });
  if (t?.departmentId) return t.departmentId;
  const cargo = await db.container.findFirst({ where: { truckId, status: { not: 'DISPATCHED' } } });
  if (cargo) return cargo.departmentId;
  const pickup = await db.container.findFirst({ where: { shipments: { some: { outboundTruckId: truckId, actualDeparture: null } } } });
  return pickup?.departmentId ?? 'dry';
}

/** Is the truck here to drop cargo off (true) or only to collect (false)? */
export async function hasInboundCargo(db: Db, truckId: string) {
  return (await db.container.count({ where: { truckId, status: { in: ['EXPECTED', 'ARRIVED', 'UNLOADING'] } } })) > 0;
}

/** Which departments each vehicle type serves, with how often. */
const DEPARTMENTS_BY_TRUCK: Record<TruckType, [string, number][]> = {
  CONTAINER_CHASSIS: [
    ['dry', 0.38],
    ['cold', 0.18],
    ['bonded', 0.26],
    ['empty', 0.18],
  ],
  BOX_TRUCK: [
    ['xdock', 0.5],
    ['hazmat', 0.25],
    ['pharma', 0.25],
  ],
  VAN: [['parcels', 1]],
  TIPPER: [['grain', 1]],
};

function pickWeighted(r: Rng, options: [string, number][]) {
  let x = r.next() * options.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of options) if ((x -= w) <= 0) return v;
  return options[options.length - 1][0];
}

const typesOf = (departmentId: string) => (Object.keys(CARGO_TYPES) as ContainerType[]).filter((t) => CARGO_TYPES[t].departmentId === departmentId);

/** Farming districts grain comes from. */
const GRAIN_ORIGINS = ['Okara, PK', 'Sahiwal, PK', 'Bahawalpur, PK', 'Sheikhupura, PK', 'Hafizabad, PK', 'Sargodha, PK'];

/** How many units one vehicle carries per trip. */
const LOAD_SIZE: Record<TruckType, [number, number]> = { CONTAINER_CHASSIS: [1, 1], BOX_TRUCK: [2, 4], VAN: [2, 3], TIPPER: [1, 1] };

export interface TripPlan {
  departmentId: string;
  origin: string;
  destination: string;
  inbound: ContainerType[];
  pickups: string[];
}

/**
 * Plan the next trip for a truck: deliver, collect or both, steered by how full the
 * relevant zones are so the yard never fills up or empties out.
 */
export async function planTrip(db: Db, type: TruckType, r: Rng, locked: Set<string>, reserved: Set<string>): Promise<TripPlan> {
  const occupied = await occupiedSlots(db);
  const pending = new Set((await pendingPickups(db)).map((c) => c.id));
  const department = pickWeighted(r, DEPARTMENTS_BY_TRUCK[type]);
  const choices = typesOf(department);
  // bonded cargo is weighted towards one 20ft type; dry gets more 20ft than 40ft, like a real yard
  const weighted = department === 'dry' ? ['20ft Dry', '20ft Dry', '40ft Dry', '40ft High Cube'] as ContainerType[] : choices;
  const zones = [...new Set(choices.map((t) => CARGO_TYPES[t].zoneId))];
  const fill = Math.max(...zones.map((z) => zoneFill(z, occupied)));

  const stored = await db.container.findMany({ where: { status: 'STORED', slotId: { not: null }, departmentId: department } });
  const usedBays = new Set<string>();
  const pickupPool = stored.filter((c) => {
    if (pending.has(c.id)) return false;
    if (c.departmentId === 'bonded' && c.customs !== 'CLEARED') return false; // only cleared cargo may leave
    const s = SLOT_BY_ID.get(c.slotId!)!;
    if (locked.has(bayKey(s)) || reserved.has(c.slotId!) || !isTopOfStack(c.slotId!, occupied)) return false;
    if (usedBays.has(bayKey(s))) return false;
    usedBays.add(bayKey(s));
    return true;
  });

  const count = r.int(...LOAD_SIZE[type]);
  let mode: 'in' | 'out' | 'both';
  if (pickupPool.length < count || fill < 0.15) mode = 'in';
  else if (fill > 0.7) mode = 'out';
  // tippers either deliver or collect: intake and loadout are different docks
  else mode = r.pick(type === 'TIPPER' ? (['in', 'out'] as const) : (['in', 'in', 'out', 'both'] as const));

  const inbound = mode === 'out' ? [] : Array.from({ length: count }, () => r.pick(weighted));
  const pickups = mode === 'in' ? [] : [...pickupPool].sort(() => r.next() - 0.5).slice(0, count);
  const origin = r.pick(type === 'TIPPER' ? GRAIN_ORIGINS : type === 'BOX_TRUCK' || type === 'VAN' ? CITIES_OUTBOUND : CITIES_INBOUND);
  const destination = pickups.length ? pickups[0].destination : 'Yardline Hub';
  return { departmentId: department, origin: inbound.length ? origin : r.pick(CITIES_OUTBOUND), destination, inbound, pickups: pickups.map((c) => c.id) };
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
    departmentId: CARGO_TYPES[type].departmentId,
    truckId,
    customs: initialCustoms(type),
  };
}
