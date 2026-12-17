import type {
  Container,
  ContainerDetail,
  Driver,
  Forklift,
  Motion,
  Movement,
  Shipment,
  Snapshot,
  Truck,
  TruckDetail,
} from '@yardline/shared';
import type { Db } from './db.ts';

// ---- row → DTO mappers (Dates to ISO strings, string columns to shared unions) ----------------
type Row<T> = { [K in keyof T]: unknown };
const iso = (d: Date | null) => (d ? d.toISOString() : null);

export const toContainer = (c: Row<Container> & Record<string, unknown>): Container => ({
  id: c.id as string,
  type: c.type as Container['type'],
  contents: c.contents as string,
  weightKg: c.weightKg as number,
  customer: c.customer as string,
  origin: c.origin as string,
  destination: c.destination as string,
  status: c.status as Container['status'],
  slotId: (c.slotId as string | null) ?? null,
  truckId: (c.truckId as string | null) ?? null,
  departmentId: c.departmentId as string,
  customs: (c.customs as Container['customs']) ?? null,
});

export const toTruck = (t: Record<string, unknown>): Truck => ({
  id: t.id as string,
  plateNumber: t.plateNumber as string,
  company: t.company as string,
  type: t.type as Truck['type'],
  status: t.status as Truck['status'],
  eta: iso(t.eta as Date | null),
  dockId: (t.dockId as string | null) ?? null,
  stallId: (t.stallId as string | null) ?? null,
  driverId: t.driverId as string,
  departmentId: (t.departmentId as string | null) ?? null,
  origin: t.origin as string,
  destination: t.destination as string,
  progress: t.progress as number,
});

export const toDriver = (d: Record<string, unknown>): Driver => ({
  id: d.id as string,
  name: d.name as string,
  phone: d.phone as string,
  licenseId: d.licenseId as string,
});

export const toForklift = (f: Record<string, unknown>): Forklift => ({
  id: f.id as string,
  code: f.code as string,
  kind: f.kind as Forklift['kind'],
  operator: f.operator as string,
  status: f.status as Forklift['status'],
  departmentId: f.departmentId as string,
  containerId: (f.containerId as string | null) ?? null,
  battery: f.battery as number,
});

export const toShipment = (s: Record<string, unknown>): Shipment => ({
  id: s.id as string,
  containerId: s.containerId as string,
  inboundTruckId: (s.inboundTruckId as string | null) ?? null,
  outboundTruckId: (s.outboundTruckId as string | null) ?? null,
  origin: s.origin as string,
  destination: s.destination as string,
  plannedArrival: (s.plannedArrival as Date).toISOString(),
  actualArrival: iso(s.actualArrival as Date | null),
  plannedDeparture: iso(s.plannedDeparture as Date | null),
  actualDeparture: iso(s.actualDeparture as Date | null),
  deliveredAt: iso(s.deliveredAt as Date | null),
});

export const toDock = (d: { id: string; label: string; departmentId: string; truck: { id: string } | null }) => ({
  id: d.id,
  label: d.label,
  departmentId: d.departmentId,
  truckId: d.truck?.id ?? null,
});

export const toMovement = (m: Record<string, unknown>): Movement => ({
  id: m.id as number,
  entityKind: m.entityKind as Movement['entityKind'],
  entityId: m.entityId as string,
  type: m.type as string,
  from: (m.from as string | null) ?? null,
  to: (m.to as string | null) ?? null,
  message: m.message as string,
  containerId: (m.containerId as string | null) ?? null,
  truckId: (m.truckId as string | null) ?? null,
  at: (m.at as Date).toISOString(),
});

/** Everything the client needs to render the yard as it is right now. */
export async function getSnapshot(prisma: Db, motions: Motion[] = [], seq = 0): Promise<Snapshot> {
  const [departments, zones, docks, containers, trucks, drivers, forklifts, shipments, movements] = await Promise.all([
    prisma.department.findMany(),
    prisma.zone.findMany(),
    prisma.dock.findMany({ include: { truck: { select: { id: true } } } }),
    // delivered cargo is history only; everything else is (or will be) physically around
    prisma.container.findMany({ where: { status: { not: 'DELIVERED' } } }),
    prisma.truck.findMany(),
    prisma.driver.findMany(),
    prisma.forklift.findMany(),
    prisma.shipment.findMany(),
    prisma.movement.findMany({ orderBy: { at: 'desc' }, take: 80 }),
  ]);
  return {
    departments: departments.map((d) => ({ id: d.id, name: d.name })),
    zones: zones.map((z) => ({ id: z.id, name: z.name, departmentId: z.departmentId })),
    docks: docks.map(toDock),
    containers: containers.map(toContainer),
    trucks: trucks.map(toTruck),
    drivers: drivers.map(toDriver),
    forklifts: forklifts.map(toForklift),
    shipments: shipments.map(toShipment),
    movements: movements.map(toMovement),
    motions,
    seq,
    serverTime: new Date().toISOString(),
    serverNow: Date.now(),
  };
}

export async function getContainerDetail(prisma: Db, id: string): Promise<ContainerDetail | null> {
  const c = await prisma.container.findUnique({ where: { id } });
  if (!c) return null;
  const shipment = await prisma.shipment.findFirst({
    where: { containerId: id },
    orderBy: { plannedArrival: 'desc' },
    include: { inboundTruck: { include: { driver: true } }, outboundTruck: { include: { driver: true } } },
  });
  const history = await prisma.movement.findMany({ where: { containerId: id }, orderBy: { at: 'asc' } });
  const withDriver = (t: (Record<string, unknown> & { driver: Record<string, unknown> }) | null | undefined) =>
    t ? { ...toTruck(t), driver: toDriver(t.driver) } : null;
  return {
    container: toContainer(c),
    shipment: shipment ? toShipment(shipment) : null,
    inboundTruck: withDriver(shipment?.inboundTruck),
    outboundTruck: withDriver(shipment?.outboundTruck),
    history: history.map(toMovement),
  };
}

export async function getTruckDetail(prisma: Db, id: string): Promise<TruckDetail | null> {
  const t = await prisma.truck.findUnique({ where: { id }, include: { driver: true, cargo: true } });
  if (!t) return null;
  const pickups = await prisma.container.findMany({
    where: { shipments: { some: { outboundTruckId: id } }, status: { in: ['STORED', 'LOADING'] }, truckId: null },
  });
  const history = await prisma.movement.findMany({ where: { truckId: id }, orderBy: { at: 'desc' }, take: 40 });
  return {
    truck: toTruck(t),
    driver: toDriver(t.driver),
    cargo: t.cargo.map(toContainer),
    pickups: pickups.map(toContainer),
    history: history.map(toMovement),
  };
}
