import {
  CARGO_TYPES,
  DEPARTMENTS,
  DOCKS,
  REPLAY_HOURS,
  countUnits,
  PARKING_STALLS,
  ZONES,
  zoneSlots,
  type ContainerStatus,
  type ContainerType,
  type CustomsStatus,
  type TruckStatus,
  type TruckType,
} from '@yardline/shared';
import type { Db } from '../db.ts';
import type { Prisma } from '../generated/prisma/client.ts';
import {
  CITIES_INBOUND,
  CITIES_OUTBOUND,
  COMPANIES,
  CONTENTS,
  CUSTOMERS,
  DRIVERS,
  FLEET,
  FLEET_DRIVER_FIRST,
  FLEET_DRIVER_LAST,
  OPERATORS,
  OWNER_CODES,
  isoContainerNumber,
  licenseId,
  plate,
  rng,
  type Rng,
} from './data.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** Share of stored cargo per zone (the rest goes to zone X); capped at 80 % of a zone so the simulator always has room. */
const ZONE_WEIGHTS: Record<string, number> = { A: 0.07, B: 0.13, R: 0.08, K: 0.1, I: 0.02, E: 0.12, H: 0.07, M: 0.07, P: 0.08, G: 0.08 };

/** Cargo types stored in each zone (the inspection bay holds bonded containers). */
const ZONE_TYPES: Record<string, ContainerType[]> = (() => {
  const out: Record<string, ContainerType[]> = {};
  for (const [type, info] of Object.entries(CARGO_TYPES)) (out[info.zoneId] ??= []).push(type as ContainerType);
  out.I = ['20ft Bonded'];
  return out;
})();

const CONTENT_POOL: Record<string, readonly string[]> = {
  container: CONTENTS.dry,
  reefer: CONTENTS.reefer,
  pallet: CONTENTS.pallet,
  bonded: CONTENTS.bonded,
  empty: CONTENTS.empty,
  drums: CONTENTS.hazmat,
  pharma: CONTENTS.pharma,
  cage: CONTENTS.parcels,
  bulk: CONTENTS.bulk,
};

export function contentsFor(type: ContainerType, r: Rng) {
  return r.pick(CONTENT_POOL[CARGO_TYPES[type].look]);
}

export function weightFor(type: ContainerType, r: Rng) {
  switch (type) {
    case 'Pallet':
    case 'Pharma Pallet':
      return r.int(28, 110) * 10;
    case 'Hazmat Pallet':
      return r.int(60, 120) * 10;
    case 'Parcel Cage':
      return r.int(12, 45) * 10;
    case '20ft Empty':
      return r.int(2200, 2400);
    case 'Bulk Lot':
      return r.int(18, 30) * 1000;
    case '20ft Dry':
    case '20ft Bonded':
      return r.int(80, 240) * 100;
    case '20ft Reefer':
      return r.int(150, 260) * 100;
    default:
      return r.int(120, 280) * 100;
  }
}

const UNIT_PREFIX: Partial<Record<ContainerType, string>> = { Pallet: 'PLT', 'Hazmat Pallet': 'HZP', 'Pharma Pallet': 'PHP', 'Parcel Cage': 'CGE', 'Bulk Lot': 'LOT' };

export function newContainerId(type: ContainerType, r: Rng) {
  const prefix = UNIT_PREFIX[type];
  if (prefix) return `${prefix}-${String(r.int(100000, 999999))}`;
  return isoContainerNumber(r.pick(OWNER_CODES), r.int(100000, 999999));
}

export function departmentForType(type: ContainerType) {
  return CARGO_TYPES[type].departmentId;
}

/** Bonded cargo starts under customs hold; everything else has no customs state. */
export const initialCustoms = (type: ContainerType): CustomsStatus | null => (CARGO_TYPES[type].departmentId === 'bonded' ? 'HELD' : null);

export async function seedDatabase(prisma: Db, opts: { containers?: number } = {}) {
  const total = opts.containers ?? Number(process.env.SEED_CONTAINERS ?? 180);
  const r = rng(20261217);
  const now = Date.now();
  /** a past event time: `t`, or a few minutes ago if `t` would be in the future */
  const notAfterNow = (t: number) => new Date(Math.min(t, now - r.int(3, 40) * MIN));
  const at = (offsetMs: number) => new Date(now + offsetMs);

  // wipe (children first)
  await prisma.movement.deleteMany();
  await prisma.shipment.deleteMany();
  await prisma.forklift.deleteMany();
  await prisma.container.deleteMany();
  await prisma.truck.deleteMany();
  await prisma.driver.deleteMany();
  await prisma.dock.deleteMany();
  await prisma.slot.deleteMany();
  await prisma.zone.deleteMany();
  await prisma.department.deleteMany();

  // ---- static structure -------------------------------------------------------------------
  await prisma.department.createMany({ data: DEPARTMENTS.map((d) => ({ id: d.id, name: d.name })) });
  await prisma.zone.createMany({
    data: ZONES.map((z) => ({ id: z.id, name: z.name, size: z.size, reefer: !!z.reefer, departmentId: z.departmentId })),
  });
  const slotsByZone = new Map(ZONES.map((z) => [z.id, zoneSlots(z)]));
  await prisma.slot.createMany({
    data: [...slotsByZone.values()].flat().map((s) => ({
      id: s.id,
      zoneId: s.zoneId,
      bay: s.bay,
      tier: s.tier,
      x: s.position.x,
      y: s.position.y,
      z: s.position.z,
    })),
  });
  await prisma.dock.createMany({ data: DOCKS.map((d) => ({ id: d.id, label: d.label, departmentId: d.departmentId })) });

  // ---- people & vehicles ------------------------------------------------------------------
  type TruckSeed = {
    id: string;
    company: string;
    type: TruckType;
    status: TruckStatus;
    departmentId?: string;
    dockId?: string;
    stallId?: string;
    progress?: number;
    etaMin?: number;
    origin: string;
    destination: string;
  };
  const truckSeeds: TruckSeed[] = [
    { id: 'TRK-01', company: 'Atlas Haulage', type: 'CONTAINER_CHASSIS', status: 'UNLOADING', departmentId: 'dry', dockId: 'D2', progress: 0, origin: 'Karachi, PK', destination: 'Yardline Hub' },
    { id: 'TRK-02', company: 'Polar Cold Chain', type: 'CONTAINER_CHASSIS', status: 'UNLOADING', departmentId: 'cold', dockId: 'C1', progress: 0, origin: 'Port Qasim, PK', destination: 'Yardline Hub' },
    { id: 'TRK-03', company: 'Swift Crossdock Lines', type: 'BOX_TRUCK', status: 'LOADING', departmentId: 'xdock', dockId: 'X2', progress: 0.5, origin: 'Yardline Hub', destination: 'Islamabad, PK' },
    { id: 'TRK-04', company: 'Northline Freight', type: 'CONTAINER_CHASSIS', status: 'WAITING', departmentId: 'dry', stallId: 'W1', origin: 'Gwadar, PK', destination: 'Yardline Hub' },
    { id: 'TRK-05', company: 'Meridian Cargo', type: 'CONTAINER_CHASSIS', status: 'EN_ROUTE', departmentId: 'dry', etaMin: 1, origin: 'Jebel Ali, AE', destination: 'Yardline Hub' },
    { id: 'TRK-06', company: 'Swift Crossdock Lines', type: 'BOX_TRUCK', status: 'EN_ROUTE', departmentId: 'xdock', etaMin: 4, origin: 'Lahore, PK', destination: 'Yardline Hub' },
    { id: 'TRK-07', company: 'Harbor Express Logistics', type: 'CONTAINER_CHASSIS', status: 'EN_ROUTE', departmentId: 'dry', etaMin: 2.5, origin: 'Faisalabad, PK', destination: 'Lahore, PK' },
    { id: 'TRK-08', company: 'Polar Cold Chain', type: 'CONTAINER_CHASSIS', status: 'GONE', origin: 'Yardline Hub', destination: 'Dubai, AE' },
    { id: 'TRK-09', company: 'Karakoram Logistics', type: 'CONTAINER_CHASSIS', status: 'UNLOADING', departmentId: 'bonded', dockId: 'B2', progress: 0, origin: 'Shanghai, CN', destination: 'Yardline Hub' },
    { id: 'TRK-10', company: 'Karakoram Logistics', type: 'CONTAINER_CHASSIS', status: 'EN_ROUTE', departmentId: 'bonded', etaMin: 1.8, origin: 'Ningbo, CN', destination: 'Yardline Hub' },
    { id: 'TRK-11', company: 'Meridian Cargo', type: 'CONTAINER_CHASSIS', status: 'UNLOADING', departmentId: 'empty', dockId: 'E1', progress: 0, origin: 'Karachi, PK', destination: 'Yardline Hub' },
    { id: 'TRK-12', company: 'SafeChem Transport', type: 'BOX_TRUCK', status: 'EN_ROUTE', departmentId: 'hazmat', etaMin: 3, origin: 'Port Qasim, PK', destination: 'Yardline Hub' },
    { id: 'TRK-13', company: 'MedLine Logistics', type: 'BOX_TRUCK', status: 'UNLOADING', departmentId: 'pharma', dockId: 'M1', progress: 0, origin: 'Karachi, PK', destination: 'Yardline Hub' },
    { id: 'TRK-14', company: 'CityDrop Couriers', type: 'VAN', status: 'LOADING', departmentId: 'parcels', dockId: 'V1', progress: 0.5, origin: 'Yardline Hub', destination: 'Rawalpindi, PK' },
    { id: 'TRK-15', company: 'CityDrop Couriers', type: 'VAN', status: 'EN_ROUTE', departmentId: 'parcels', etaMin: 2, origin: 'Lahore, PK', destination: 'Yardline Hub' },
    { id: 'TRK-16', company: 'CityDrop Couriers', type: 'VAN', status: 'GONE', origin: 'Yardline Hub', destination: 'Islamabad, PK' },
    { id: 'TRK-17', company: 'Punjab Grain Carriers', type: 'TIPPER', status: 'EN_ROUTE', departmentId: 'grain', etaMin: 1.4, origin: 'Okara, PK', destination: 'Yardline Hub' },
    { id: 'TRK-18', company: 'Punjab Grain Carriers', type: 'TIPPER', status: 'GONE', origin: 'Yardline Hub', destination: 'Multan, PK' },
  ];

  const drivers = DRIVERS.slice(0, truckSeeds.length).map((d, i) => ({ id: `DRV-${String(i + 1).padStart(2, '0')}`, name: d.name, phone: d.phone, licenseId: licenseId(r) }));
  await prisma.driver.createMany({ data: drivers });

  const company = (name: string) => COMPANIES.find((c) => c.name === name)!;
  const usedPlates = new Set<string>();
  await prisma.truck.createMany({
    data: truckSeeds.map((t, i) => {
      let p = plate(r, company(t.company).prefix);
      while (usedPlates.has(p)) p = plate(r, company(t.company).prefix);
      usedPlates.add(p);
      return {
        id: t.id,
        plateNumber: p,
        company: t.company,
        type: t.type,
        status: t.status,
        departmentId: t.departmentId ?? null,
        origin: t.origin,
        destination: t.destination,
        eta: t.etaMin !== undefined ? at(t.etaMin * MIN) : null,
        progress: t.progress ?? 0,
        dockId: t.dockId ?? null,
        stallId: t.stallId ?? null,
        driverId: drivers[i].id,
      };
    }),
  });
  if (!PARKING_STALLS.length) throw new Error('layout has no parking stalls');

  // the rest of the fleet: off site now, but they made the trips in the history below and the
  // simulator books them for new trips too
  const fleet = FLEET.flatMap(([companyName, type, depts, n]) => Array.from({ length: n }, () => ({ companyName, type, depts })));
  const fleetIds = fleet.map((_, i) => `TRK-${String(truckSeeds.length + i + 1).padStart(2, '0')}`);
  const fleetDrivers = fleet.map((_, i) => ({
    id: `DRV-${String(truckSeeds.length + i + 1).padStart(2, '0')}`,
    name: `${FLEET_DRIVER_FIRST[i % FLEET_DRIVER_FIRST.length]} ${FLEET_DRIVER_LAST[(i * 7 + 3) % FLEET_DRIVER_LAST.length]}`,
    phone: `+92 3${r.int(0, 4)}${r.int(0, 9)} ${r.int(100, 999)} ${r.int(1000, 9999)}`,
    licenseId: licenseId(r),
  }));
  await prisma.driver.createMany({ data: fleetDrivers });
  await prisma.truck.createMany({
    data: fleet.map((f, i) => {
      let p = plate(r, company(f.companyName).prefix);
      while (usedPlates.has(p)) p = plate(r, company(f.companyName).prefix);
      usedPlates.add(p);
      return {
        id: fleetIds[i],
        plateNumber: p,
        company: f.companyName,
        type: f.type,
        status: 'GONE',
        departmentId: null,
        origin: 'Yardline Hub',
        destination: r.pick(CITIES_OUTBOUND),
        eta: null,
        progress: 0,
        driverId: fleetDrivers[i].id,
      };
    }),
  });

  const forklifts: [string, 'HEAVY' | 'LIGHT', string, number, string?][] = [
    ['FL-01', 'HEAVY', 'dry', 0.86],
    ['FL-02', 'HEAVY', 'dry', 0.72],
    ['FL-03', 'HEAVY', 'cold', 0.91],
    ['FL-04', 'LIGHT', 'xdock', 0.64],
    ['FL-05', 'LIGHT', 'xdock', 0.8],
    ['FL-06', 'LIGHT', 'xdock', 0.31, 'CHARGING'],
    ['FL-07', 'HEAVY', 'bonded', 0.77],
    ['FL-08', 'HEAVY', 'bonded', 0.94],
    ['FL-09', 'HEAVY', 'empty', 0.69],
    ['FL-10', 'LIGHT', 'hazmat', 0.88],
    ['FL-11', 'LIGHT', 'pharma', 0.83],
    ['FL-12', 'LIGHT', 'parcels', 0.58],
    ['FL-13', 'LIGHT', 'parcels', 0.97],
  ];
  await prisma.forklift.createMany({
    data: forklifts.map(([id, kind, departmentId, battery, status], i) => ({ id, code: id, kind, operator: OPERATORS[i % OPERATORS.length], status: status ?? 'IDLE', battery, departmentId })),
  });

  // ---- containers -------------------------------------------------------------------------
  type Row = {
    id: string;
    type: ContainerType;
    contents: string;
    weightKg: number;
    customer: string;
    origin: string;
    destination: string;
    status: ContainerStatus;
    departmentId: string;
    slotId: string | null;
    truckId: string | null;
    customs: CustomsStatus | null;
  };
  const containers: Row[] = [];
  const shipments: Prisma.ShipmentCreateManyInput[] = [];
  const movements: {
    entityKind: string;
    entityId: string;
    type: string;
    from: string | null;
    to: string | null;
    message: string;
    containerId: string | null;
    truckId: string | null;
    at: Date;
  }[] = [];
  const plateOf = new Map<string, string>();
  for (const t of await prisma.truck.findMany()) plateOf.set(t.id, t.plateNumber);
  /** trucks that plausibly brought in each kind of vehicle load */
  const carriersFor = (type: ContainerType) => truckSeeds.filter((t) => t.type === CARGO_TYPES[type].truck).map((t) => t.id);
  const usedIds = new Set<string>();

  const make = (type: ContainerType, status: ContainerStatus, extra: Partial<Row> = {}): Row => {
    let id = newContainerId(type, r);
    while (usedIds.has(id)) id = newContainerId(type, r);
    usedIds.add(id);
    const row: Row = {
      id,
      type,
      contents: contentsFor(type, r),
      weightKg: weightFor(type, r),
      customer: r.pick(CUSTOMERS),
      origin: r.pick(CITIES_INBOUND),
      destination: r.pick(CITIES_OUTBOUND),
      status,
      departmentId: departmentForType(type),
      slotId: null,
      truckId: null,
      customs: initialCustoms(type),
      ...extra,
    };
    containers.push(row);
    return row;
  };
  let shp = 240100;
  const shipment = (c: Row, inboundTruckId: string | null, arrived: Date | null, planned: Date, outboundTruckId: string | null = null) => {
    shipments.push({
      id: `SHP-${shp++}`,
      containerId: c.id,
      inboundTruckId,
      outboundTruckId,
      origin: c.origin,
      destination: c.destination,
      plannedArrival: planned,
      actualArrival: arrived,
      plannedDeparture: arrived ? new Date(arrived.getTime() + r.int(2, 9) * DAY) : null,
      actualDeparture: null,
      deliveredAt: null,
    });
  };
  const log = (m: Omit<(typeof movements)[number], 'from' | 'to'> & { from?: string | null; to?: string | null }) =>
    movements.push({ from: null, to: null, ...m });

  // ---- dock history: the last REPLAY_HOURS of truck visits ---------------------------------
  // Fleet trucks come and go at every dock. Part of today's stored cargo arrived on these visits
  // (see below), and outbound visits take cargo that has since left. This is what the replay
  // slider, the dock schedule and the KPI charts show before the live simulator adds its own.
  type Visit = {
    dockId: string;
    departmentId: string;
    truckId: string;
    type: TruckType;
    arrive: number;
    docked: number;
    leave: number;
    work: 'unload' | 'load';
    units: number;
    cargo: string[];
    destination: string;
  };
  const visits: Visit[] = [];
  const fleetBusyUntil = new Map<string, number>();
  const historyStart = now - REPLAY_HOURS * HOUR - 40 * MIN;
  const historyEnd = now - 38 * MIN; // the trucks seeded at the docks right now arrived after this
  for (const d of DOCKS) {
    const type = Object.values(CARGO_TYPES).find((c) => c.departmentId === d.departmentId)!.truck;
    let t = historyStart + r.int(0, 50) * MIN;
    for (;;) {
      const dur = (type === 'VAN' ? r.int(9, 20) : type === 'TIPPER' ? r.int(14, 26) : r.int(18, 46)) * MIN;
      if (t + dur > historyEnd) break;
      const free = fleet.map((f, i) => ({ f, id: fleetIds[i] })).filter(({ f, id }) => f.type === type && f.depts.includes(d.departmentId) && (fleetBusyUntil.get(id) ?? 0) < t - 50 * MIN);
      if (!free.length) {
        t += 15 * MIN;
        continue;
      }
      const { id } = r.pick(free);
      const work = d.purpose === 'in' ? 'unload' : d.purpose === 'out' ? 'load' : r.next() < 0.45 ? 'unload' : 'load';
      const units = type === 'CONTAINER_CHASSIS' || type === 'TIPPER' ? 1 : type === 'VAN' ? r.int(2, 3) : r.int(2, 4);
      const arrive = t - r.int(3, 9) * MIN;
      visits.push({ dockId: d.id, departmentId: d.departmentId, truckId: id, type, arrive, docked: t, leave: t + dur, work, units, cargo: [], destination: r.pick(CITIES_OUTBOUND) });
      fleetBusyUntil.set(id, t + dur);
      t += dur + r.int(6, 70) * MIN;
    }
  }
  /** an inbound visit to this department that still has room, for a container stored on it */
  const inboundVisit = (departmentId: string) => {
    const open = visits.filter((v) => v.work === 'unload' && v.departmentId === departmentId && v.cargo.length < v.units);
    return open.length ? r.pick(open) : null;
  };

  // stored cargo, stacked bottom-up
  const remaining = { n: total };
  const order = [...ZONES].sort((a, b) => (a.id === 'X' ? 1 : b.id === 'X' ? -1 : 0)); // X last: it takes the remainder
  for (const zone of order) {
    const slots = slotsByZone.get(zone.id)!;
    const bays = [...new Set(slots.map((s) => s.bay))];
    const capacity = slots.length;
    const want = zone.id === 'X' ? remaining.n : Math.min(Math.round(total * (ZONE_WEIGHTS[zone.id] ?? 0)), Math.floor(capacity * 0.8));
    const heights = new Map<number, number>(bays.map((b) => [b, 0]));
    let placed = 0;
    while (placed < want && placed < capacity * 0.9) {
      const open = bays.filter((b) => heights.get(b)! < zone.tiers);
      if (!open.length) break;
      // prefer bays that already have something, so stacks look like a real yard (silos always fill bottom-up)
      const stacked = open.filter((b) => heights.get(b)! > 0);
      const bay = stacked.length && (zone.silos || r.next() < 0.45) ? r.pick(stacked) : r.pick(open);
      const tier = heights.get(bay)! + 1;
      heights.set(bay, tier);
      const slot = slots.find((s) => s.bay === bay && s.tier === tier)!;
      const type = r.pick(ZONE_TYPES[zone.id]);
      const customs: CustomsStatus | null = zone.inspection ? 'INSPECTION' : initialCustoms(type) ? (r.next() < 0.55 ? 'CLEARED' : 'HELD') : null;
      const c = make(type, 'STORED', { slotId: slot.id, customs });
      // about a third of the stock came in during the replay window, on a visit from the history
      const visit = r.next() < 0.35 ? inboundVisit(departmentForType(type)) : null;
      visit?.cargo.push(c.id);
      const carrier = visit?.truckId ?? r.pick(carriersFor(type));
      const arrived = visit ? new Date(visit.arrive) : at(-r.int(13, 20 * 24) * HOUR - r.int(0, 59) * MIN);
      const planned = new Date(arrived.getTime() - r.int(-90, 240) * MIN);
      shipment(c, carrier, arrived, planned);
      const pl = plateOf.get(carrier)!;
      log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_EXPECTED', message: `${c.id} booked from ${c.origin}`, containerId: c.id, truckId: carrier, at: new Date(planned.getTime() - r.int(1, 4) * DAY) });
      if (visit) {
        // the truck's own arrive/dock/depart events are logged with the visit
        log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_ARRIVED', from: 'Road', to: 'Gate', message: `${c.id} arrived on ${pl}`, containerId: c.id, truckId: carrier, at: arrived });
        const span = visit.leave - visit.docked;
        const k = visit.cargo.length; // 1-based position in the truck's load
        log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_UNLOADING', from: pl, to: visit.dockId, message: `Unloading ${c.id} from ${pl}`, containerId: c.id, truckId: carrier, at: new Date(visit.docked + (span * (k - 0.8)) / (visit.units + 1)) });
        log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_STORED', from: visit.dockId, to: slot.id, message: `${c.id} stored in ${slot.id}`, containerId: c.id, truckId: carrier, at: new Date(visit.docked + (span * (k - 0.2)) / (visit.units + 1)) });
      } else {
        log({ entityKind: 'truck', entityId: carrier, type: 'TRUCK_ARRIVED', from: 'Road', to: 'Gate', message: `${pl} arrived at the gate with ${c.id}`, containerId: c.id, truckId: carrier, at: arrived });
        log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_UNLOADING', from: pl, to: 'Dock', message: `Unloading ${c.id} from ${pl}`, containerId: c.id, truckId: carrier, at: new Date(arrived.getTime() + r.int(8, 30) * MIN) });
        log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_STORED', from: 'Dock', to: slot.id, message: `${c.id} stored in ${slot.id}`, containerId: c.id, truckId: carrier, at: new Date(arrived.getTime() + r.int(35, 70) * MIN) });
        log({ entityKind: 'truck', entityId: carrier, type: 'TRUCK_DEPARTED', from: 'Dock', to: 'Road', message: `${pl} left empty`, containerId: null, truckId: carrier, at: new Date(arrived.getTime() + r.int(75, 110) * MIN) });
      }
      if (customs === 'CLEARED')
        log({ entityKind: 'container', entityId: c.id, type: 'CUSTOMS_CLEARED', from: 'Customs', to: slot.id, message: `${c.id} cleared by customs`, containerId: c.id, truckId: null, at: notAfterNow(arrived.getTime() + r.int(4, 30) * HOUR) });
      if (customs === 'INSPECTION')
        log({ entityKind: 'container', entityId: c.id, type: 'CUSTOMS_INSPECTION', from: 'Zone K', to: slot.id, message: `${c.id} moved to customs inspection`, containerId: c.id, truckId: null, at: notAfterNow(arrived.getTime() + r.int(2, 6) * HOUR) });
      placed++;
    }
    remaining.n -= placed;
  }

  // cargo on trucks that are in the yard right now
  const onTruck = (truckId: string, type: ContainerType, status: ContainerStatus, minutesAgo: number) => {
    const t = truckSeeds.find((x) => x.id === truckId)!;
    const c = make(type, status, { truckId, origin: t.origin === 'Yardline Hub' ? r.pick(CITIES_INBOUND) : t.origin });
    const arrived = status === 'EXPECTED' ? null : at(-minutesAgo * MIN);
    shipment(c, truckId, arrived, at(-minutesAgo * MIN + r.int(-20, 20) * MIN));
    const pl = plateOf.get(truckId)!;
    log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_EXPECTED', message: `${c.id} booked from ${c.origin}`, containerId: c.id, truckId, at: at(-(minutesAgo + 2 * 24 * 60) * MIN) });
    if (arrived) log({ entityKind: 'truck', entityId: truckId, type: 'TRUCK_ARRIVED', from: 'Road', to: 'Gate', message: `${pl} arrived at the gate with ${c.id}`, containerId: c.id, truckId, at: arrived });
    if (status === 'UNLOADING') {
      log({ entityKind: 'truck', entityId: truckId, type: 'TRUCK_DOCKED', from: 'Gate', to: t.dockId!, message: `${pl} docked at ${t.dockId}`, containerId: c.id, truckId, at: at(-(minutesAgo - 6) * MIN) });
      log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_UNLOADING', from: pl, to: t.dockId!, message: `Unloading ${c.id} at ${t.dockId}`, containerId: c.id, truckId, at: at(-(minutesAgo - 9) * MIN) });
    }
    if (status === 'ARRIVED') log({ entityKind: 'truck', entityId: truckId, type: 'TRUCK_WAITING', from: 'Gate', to: t.stallId!, message: `${pl} waiting in ${t.stallId} for a free dock`, containerId: c.id, truckId, at: at(-(minutesAgo - 3) * MIN) });
    return c;
  };
  onTruck('TRK-01', '40ft High Cube', 'UNLOADING', 24);
  onTruck('TRK-02', '20ft Reefer', 'UNLOADING', 31);
  onTruck('TRK-04', '20ft Dry', 'ARRIVED', 12);
  onTruck('TRK-05', '40ft Dry', 'EXPECTED', 0);
  for (let i = 0; i < 4; i++) onTruck('TRK-06', 'Pallet', 'EXPECTED', 0);
  onTruck('TRK-09', '20ft Bonded', 'UNLOADING', 18);
  onTruck('TRK-10', '20ft Bonded', 'EXPECTED', 0);
  onTruck('TRK-11', '20ft Empty', 'UNLOADING', 9);
  for (let i = 0; i < 3; i++) onTruck('TRK-12', 'Hazmat Pallet', 'EXPECTED', 0);
  for (let i = 0; i < 3; i++) onTruck('TRK-13', 'Pharma Pallet', 'UNLOADING', 14);
  for (let i = 0; i < 3; i++) onTruck('TRK-15', 'Parcel Cage', 'EXPECTED', 0);
  onTruck('TRK-17', 'Bulk Lot', 'EXPECTED', 0);

  const topOfStack = (c: Row) => !containers.some((o) => o.slotId && c.slotId && o.slotId.slice(0, -2) === c.slotId.slice(0, -2) && o.slotId > c.slotId);

  /** an outbound truck loading stored units: `onBoard` already loaded, the rest still in their slots */
  const loading = (truckId: string, type: ContainerType, count: number, onBoard: number, destination: string) => {
    const t = truckSeeds.find((x) => x.id === truckId)!;
    const pl = plateOf.get(truckId)!;
    containers
      .filter((c) => c.type === type && c.status === 'STORED' && topOfStack(c))
      .slice(0, count)
      .forEach((c, i) => {
        const s = shipments.find((x) => x.containerId === c.id)!;
        s.outboundTruckId = truckId;
        s.destination = destination;
        c.destination = destination;
        if (i < onBoard) {
          log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_LOADING', from: c.slotId, to: t.dockId!, message: `Loading ${c.id} onto ${pl}`, containerId: c.id, truckId, at: at(-(14 - i * 3) * MIN) });
          c.status = 'LOADING';
          c.slotId = null;
          c.truckId = truckId;
        }
      });
    log({ entityKind: 'truck', entityId: truckId, type: 'TRUCK_DOCKED', from: 'Gate', to: t.dockId!, message: `${pl} docked at ${t.dockId} for outbound load`, containerId: null, truckId, at: at(-19 * MIN) });
  };
  // TRK-03 is loading pallets at X2 (3 on board, 3 still to pick); TRK-14 is loading parcel cages at V1
  loading('TRK-03', 'Pallet', 6, 3, 'Islamabad, PK');
  loading('TRK-14', 'Parcel Cage', 3, 1, 'Rawalpindi, PK');

  // TRK-07 comes to collect a 20ft from zone B
  const b20 = containers.find((c) => c.type === '20ft Dry' && c.status === 'STORED' && topOfStack(c));
  if (b20) {
    const s = shipments.find((x) => x.containerId === b20.id)!;
    s.outboundTruckId = 'TRK-07';
    s.plannedDeparture = at(40 * MIN);
  }

  // history: one dispatched (on TRK-08, gone) and one delivered
  const t8 = plateOf.get('TRK-08')!;
  for (const [status, hoursAgo] of [
    ['DISPATCHED', 2],
    ['DELIVERED', 30],
  ] as const) {
    const c = make('20ft Reefer', status, { truckId: status === 'DISPATCHED' ? 'TRK-08' : null, destination: 'Dubai, AE' });
    const arrived = at(-(hoursAgo + 72) * HOUR);
    shipment(c, 'TRK-02', arrived, arrived, 'TRK-08');
    const s = shipments[shipments.length - 1];
    s.actualDeparture = at(-hoursAgo * HOUR);
    if (status === 'DELIVERED') s.deliveredAt = at(-(hoursAgo - 20) * HOUR);
    log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_STORED', from: 'C1', to: 'R-01-01', message: `${c.id} stored in R-01-01`, containerId: c.id, truckId: 'TRK-02', at: arrived });
    log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_DISPATCHED', from: 'C2', to: 'Road', message: `${c.id} left on ${t8} to Dubai, AE`, containerId: c.id, truckId: 'TRK-08', at: at(-hoursAgo * HOUR) });
    if (status === 'DELIVERED')
      log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_DELIVERED', from: 'Road', to: 'Dubai, AE', message: `${c.id} delivered in Dubai, AE`, containerId: c.id, truckId: 'TRK-08', at: at(-(hoursAgo - 20) * HOUR) });
  }

  // outbound history: cargo that left on the visits above (most of it delivered by now)
  for (const v of visits.filter((x) => x.work === 'load')) {
    const types = (Object.entries(CARGO_TYPES) as [ContainerType, (typeof CARGO_TYPES)[ContainerType]][]).filter(([, info]) => info.departmentId === v.departmentId).map(([t]) => t);
    const pl = plateOf.get(v.truckId)!;
    const span = v.leave - v.docked;
    for (let k = 1; k <= v.units; k++) {
      const type = r.pick(types);
      const delivered = v.leave + r.int(2, 9) * HOUR;
      const status: ContainerStatus = delivered < now ? 'DELIVERED' : 'DISPATCHED';
      const c = make(type, status, { destination: v.destination, customs: initialCustoms(type) ? 'CLEARED' : null });
      v.cargo.push(c.id);
      const arrived = new Date(v.docked - r.int(2, 9) * DAY);
      shipment(c, r.pick(carriersFor(type)), arrived, new Date(arrived.getTime() - r.int(-60, 180) * MIN), v.truckId);
      const sh = shipments[shipments.length - 1];
      sh.plannedDeparture = new Date(v.docked - r.int(-20, 40) * MIN);
      sh.actualDeparture = new Date(v.leave);
      if (status === 'DELIVERED') sh.deliveredAt = new Date(delivered);
      const zone = CARGO_TYPES[type].zoneId;
      log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_STORED', from: 'Dock', to: `${zone} zone`, message: `${c.id} stored in zone ${zone}`, containerId: c.id, truckId: null, at: new Date(arrived.getTime() + 50 * MIN) });
      log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_LOADING', from: `${zone} zone`, to: v.dockId, message: `${c.id} picked for ${pl}`, containerId: c.id, truckId: v.truckId, at: new Date(v.docked + (span * (k - 0.8)) / (v.units + 1)) });
      log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_LOADED', from: v.dockId, to: pl, message: `${c.id} loaded onto ${pl} at ${v.dockId}`, containerId: c.id, truckId: v.truckId, at: new Date(v.docked + (span * (k - 0.2)) / (v.units + 1)) });
      log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_DISPATCHED', from: v.dockId, to: v.destination, message: `${c.id} dispatched to ${v.destination} on ${pl}`, containerId: c.id, truckId: v.truckId, at: new Date(v.leave) });
      if (status === 'DELIVERED')
        log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_DELIVERED', from: 'Road', to: v.destination, message: `${c.id} delivered in ${v.destination}`, containerId: c.id, truckId: v.truckId, at: new Date(delivered) });
    }
  }
  // the visits' own truck events
  for (const v of visits) {
    const pl = plateOf.get(v.truckId)!;
    const unitType = (Object.entries(CARGO_TYPES) as [ContainerType, (typeof CARGO_TYPES)[ContainerType]][]).find(([, info]) => info.departmentId === v.departmentId)![0];
    const what = v.cargo.length ? countUnits(unitType, v.cargo.length) : null;
    const doing = v.work === 'unload' ? `unloading ${what ?? countUnits(unitType, v.units)}` : `loading ${what}`;
    log({ entityKind: 'truck', entityId: v.truckId, type: 'TRUCK_ARRIVED', from: 'Road', to: 'Gate', message: `${pl} arrived at the gate`, containerId: null, truckId: v.truckId, at: new Date(v.arrive) });
    log({ entityKind: 'truck', entityId: v.truckId, type: v.work === 'load' ? 'TRUCK_LOADING' : 'TRUCK_DOCKED', from: 'Gate', to: v.dockId, message: `${pl} docked at ${v.dockId}, ${doing}`, containerId: v.cargo[0] ?? null, truckId: v.truckId, at: new Date(v.docked) });
    log({ entityKind: 'truck', entityId: v.truckId, type: 'TRUCK_DEPARTED', from: v.dockId, to: v.work === 'load' ? v.destination : 'Road', message: v.work === 'load' ? `${pl} left ${v.dockId} for ${v.destination} with ${what}` : `${pl} left ${v.dockId} empty`, containerId: null, truckId: v.truckId, at: new Date(v.leave) });
  }

  await prisma.container.createMany({ data: containers });
  await prisma.shipment.createMany({ data: shipments });
  movements.sort((a, b) => a.at.getTime() - b.at.getTime());
  await prisma.movement.createMany({ data: movements });

  return {
    containers: containers.length,
    stored: containers.filter((c) => c.status === 'STORED').length,
    trucks: truckSeeds.length + fleet.length,
    drivers: drivers.length + fleetDrivers.length,
    dockVisits: visits.length,
    movements: movements.length,
  };
}
