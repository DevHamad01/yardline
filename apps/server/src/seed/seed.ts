import {
  DEPARTMENTS,
  DOCKS,
  PARKING_STALLS,
  ZONES,
  zoneSlots,
  type ContainerStatus,
  type ContainerType,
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

/** Share of stored cargo per zone; capped at 80 % of a zone so the simulator always has free slots. */
const ZONE_WEIGHTS: Record<string, number> = { A: 0.15, B: 0.3, R: 0.2, X: 0.35 };

const ZONE_TYPES: Record<string, ContainerType[]> = {
  A: ['40ft Dry', '40ft High Cube'],
  B: ['20ft Dry'],
  R: ['20ft Reefer'],
  X: ['Pallet'],
};

export function contentsFor(type: ContainerType, r: Rng) {
  if (type === 'Pallet') return r.pick(CONTENTS.pallet);
  if (type === '20ft Reefer') return r.pick(CONTENTS.reefer);
  return r.pick(CONTENTS.dry);
}

export function weightFor(type: ContainerType, r: Rng) {
  switch (type) {
    case 'Pallet':
      return r.int(28, 110) * 10;
    case '20ft Dry':
      return r.int(80, 240) * 100;
    case '20ft Reefer':
      return r.int(150, 260) * 100;
    default:
      return r.int(120, 280) * 100;
  }
}

let serial = 0;
export function newContainerId(type: ContainerType, r: Rng) {
  serial++;
  if (type === 'Pallet') return `PLT-${String(r.int(100000, 999999))}`;
  return isoContainerNumber(r.pick(OWNER_CODES), r.int(100000, 999999));
}

export function departmentForType(type: ContainerType) {
  return type === 'Pallet' ? 'xdock' : type === '20ft Reefer' ? 'cold' : 'dry';
}

export async function seedDatabase(prisma: Db, opts: { containers?: number } = {}) {
  const total = opts.containers ?? Number(process.env.SEED_CONTAINERS ?? 60);
  const r = rng(20261216);
  const now = Date.now();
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
  const drivers = DRIVERS.slice(0, 8).map((d, i) => ({ id: `DRV-${String(i + 1).padStart(2, '0')}`, name: d.name, phone: d.phone, licenseId: licenseId(r) }));
  await prisma.driver.createMany({ data: drivers });

  const company = (name: string) => COMPANIES.find((c) => c.name === name)!;
  type TruckSeed = {
    id: string;
    company: string;
    type: TruckType;
    status: TruckStatus;
    dockId?: string;
    stallId?: string;
    progress?: number;
    etaMin?: number;
    origin: string;
    destination: string;
  };
  const truckSeeds: TruckSeed[] = [
    { id: 'TRK-01', company: 'Atlas Haulage', type: 'CONTAINER_CHASSIS', status: 'UNLOADING', dockId: 'D2', progress: 0.35, origin: 'Karachi, PK', destination: 'Yardline Hub' },
    { id: 'TRK-02', company: 'Polar Cold Chain', type: 'CONTAINER_CHASSIS', status: 'UNLOADING', dockId: 'C1', progress: 0.6, origin: 'Port Qasim, PK', destination: 'Yardline Hub' },
    { id: 'TRK-03', company: 'Swift Crossdock Lines', type: 'BOX_TRUCK', status: 'LOADING', dockId: 'X2', progress: 0.5, origin: 'Yardline Hub', destination: 'Islamabad, PK' },
    { id: 'TRK-04', company: 'Northline Freight', type: 'CONTAINER_CHASSIS', status: 'WAITING', stallId: 'P1', origin: 'Gwadar, PK', destination: 'Yardline Hub' },
    { id: 'TRK-05', company: 'Meridian Cargo', type: 'CONTAINER_CHASSIS', status: 'EN_ROUTE', etaMin: 6, origin: 'Jebel Ali, AE', destination: 'Yardline Hub' },
    { id: 'TRK-06', company: 'Swift Crossdock Lines', type: 'BOX_TRUCK', status: 'EN_ROUTE', etaMin: 14, origin: 'Lahore, PK', destination: 'Yardline Hub' },
    { id: 'TRK-07', company: 'Harbor Express Logistics', type: 'CONTAINER_CHASSIS', status: 'EN_ROUTE', etaMin: 9, origin: 'Faisalabad, PK', destination: 'Yardline Hub' },
    { id: 'TRK-08', company: 'Polar Cold Chain', type: 'CONTAINER_CHASSIS', status: 'GONE', origin: 'Yardline Hub', destination: 'Dubai, AE' },
  ];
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

  await prisma.forklift.createMany({
    data: [
      { id: 'FL-01', code: 'FL-01', kind: 'HEAVY', operator: OPERATORS[0], status: 'IDLE', battery: 0.86, departmentId: 'dry' },
      { id: 'FL-02', code: 'FL-02', kind: 'HEAVY', operator: OPERATORS[1], status: 'IDLE', battery: 0.72, departmentId: 'dry' },
      { id: 'FL-03', code: 'FL-03', kind: 'HEAVY', operator: OPERATORS[2], status: 'IDLE', battery: 0.91, departmentId: 'cold' },
      { id: 'FL-04', code: 'FL-04', kind: 'LIGHT', operator: OPERATORS[3], status: 'IDLE', battery: 0.64, departmentId: 'xdock' },
      { id: 'FL-05', code: 'FL-05', kind: 'LIGHT', operator: OPERATORS[4], status: 'IDLE', battery: 0.8, departmentId: 'xdock' },
      { id: 'FL-06', code: 'FL-06', kind: 'LIGHT', operator: OPERATORS[5], status: 'CHARGING', battery: 0.31, departmentId: 'xdock' },
    ],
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
  const historicCarriers = ['TRK-01', 'TRK-02', 'TRK-04', 'TRK-05', 'TRK-07', 'TRK-08'];

  const make = (type: ContainerType, status: ContainerStatus, extra: Partial<Row> = {}): Row => {
    const row: Row = {
      id: newContainerId(type, r),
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

  // stored cargo, stacked bottom-up
  const remaining = { n: total };
  for (const zone of ZONES) {
    const slots = slotsByZone.get(zone.id)!;
    const bays = [...new Set(slots.map((s) => s.bay))];
    const capacity = slots.length;
    const want = zone.id === 'X' ? remaining.n : Math.min(Math.round(total * ZONE_WEIGHTS[zone.id]), Math.floor(capacity * 0.8));
    const heights = new Map<number, number>(bays.map((b) => [b, 0]));
    let placed = 0;
    while (placed < want && placed < capacity * 0.9) {
      const open = bays.filter((b) => heights.get(b)! < zone.tiers);
      // prefer bays that already have something, so stacks look like a real yard
      const stacked = open.filter((b) => heights.get(b)! > 0);
      const bay = stacked.length && r.next() < 0.45 ? r.pick(stacked) : r.pick(open);
      const tier = heights.get(bay)! + 1;
      heights.set(bay, tier);
      const slot = slots.find((s) => s.bay === bay && s.tier === tier)!;
      const c = make(r.pick(ZONE_TYPES[zone.id]), 'STORED', { slotId: slot.id });
      const carrier = r.pick(historicCarriers);
      const arrived = at(-r.int(2, 20 * 24) * HOUR - r.int(0, 59) * MIN);
      const planned = new Date(arrived.getTime() - r.int(-90, 240) * MIN);
      shipment(c, carrier, arrived, planned);
      const pl = plateOf.get(carrier)!;
      log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_EXPECTED', message: `${c.id} booked from ${c.origin}`, containerId: c.id, truckId: carrier, at: new Date(planned.getTime() - r.int(1, 4) * DAY) });
      log({ entityKind: 'truck', entityId: carrier, type: 'TRUCK_ARRIVED', from: 'Road', to: 'Gate', message: `${pl} arrived at the gate with ${c.id}`, containerId: c.id, truckId: carrier, at: arrived });
      log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_UNLOADING', from: pl, to: 'Dock', message: `Unloading ${c.id} from ${pl}`, containerId: c.id, truckId: carrier, at: new Date(arrived.getTime() + r.int(8, 30) * MIN) });
      log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_STORED', from: 'Dock', to: slot.id, message: `${c.id} stored in ${slot.id}`, containerId: c.id, truckId: carrier, at: new Date(arrived.getTime() + r.int(35, 70) * MIN) });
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

  // outbound: TRK-03 is loading pallets at X2 (3 on board, 3 still to pick); TRK-07 comes to collect a 20ft from zone B
  const storedPallets = containers.filter((c) => c.type === 'Pallet' && c.status === 'STORED');
  const topOfStack = (c: Row) => !containers.some((o) => o.slotId && c.slotId && o.slotId.slice(0, -2) === c.slotId.slice(0, -2) && o.slotId > c.slotId);
  const t3 = plateOf.get('TRK-03')!;
  storedPallets.filter(topOfStack).slice(0, 6).forEach((c, i) => {
    const s = shipments.find((x) => x.containerId === c.id)!;
    s.outboundTruckId = 'TRK-03';
    s.destination = 'Islamabad, PK';
    c.destination = 'Islamabad, PK';
    if (i < 3) {
      log({ entityKind: 'container', entityId: c.id, type: 'CONTAINER_LOADING', from: c.slotId, to: 'X2', message: `Loading ${c.id} onto ${t3}`, containerId: c.id, truckId: 'TRK-03', at: at(-(14 - i * 3) * MIN) });
      c.status = 'LOADING';
      c.slotId = null;
      c.truckId = 'TRK-03';
    }
  });
  log({ entityKind: 'truck', entityId: 'TRK-03', type: 'TRUCK_DOCKED', from: 'Gate', to: 'X2', message: `${t3} docked at X2 for outbound load`, containerId: null, truckId: 'TRK-03', at: at(-19 * MIN) });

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

  await prisma.container.createMany({ data: containers });
  await prisma.shipment.createMany({ data: shipments });
  movements.sort((a, b) => a.at.getTime() - b.at.getTime());
  await prisma.movement.createMany({ data: movements });

  return { containers: containers.length, stored: containers.filter((c) => c.status === 'STORED').length, trucks: truckSeeds.length, drivers: drivers.length, movements: movements.length };
}
