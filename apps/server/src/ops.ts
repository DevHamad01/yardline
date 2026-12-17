/**
 * Operations views computed from the database and the movement log:
 * the yard as it was at a past moment (replay), the dock schedule, KPIs per hour and alerts.
 */
import {
  CARGO_TYPES,
  DEPARTMENT_BY_ID,
  DOCK_BY_ID,
  PARKING_STALLS,
  REPLAY_HOURS,
  SLOT_BY_ID,
  ZONE_BY_ID,
  slotId as makeSlotId,
  type AlertItem,
  type Container,
  type ContainerType,
  type CustomsStatus,
  type DockSchedule,
  type DockVisit,
  type KpiBucket,
  type Kpis,
  type Snapshot,
  type Truck,
  type TruckStatus,
} from '@yardline/shared';
import type { Db } from './db.ts';
import { getSnapshot, toMovement } from './snapshot.ts';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

type MovementRow = Awaited<ReturnType<Db['movement']['findMany']>>[number];

// ---------------------------------------------------------------------------------------------
// replay

/** A truck whose last event is older than this, and who never left, is treated as gone. */
const STALE_TRUCK = 3 * HOUR;

const TRUCK_STATE: Record<string, TruckStatus> = {
  TRUCK_SCHEDULED: 'EN_ROUTE',
  TRUCK_APPROACHING: 'EN_ROUTE',
  TRUCK_ARRIVED: 'AT_GATE',
  TRUCK_WAITING: 'WAITING',
  TRUCK_DOCKING: 'DOCKING',
  TRUCK_DOCKED: 'UNLOADING',
  TRUCK_LOADING: 'LOADING',
  TRUCK_DEPARTED: 'GONE',
};

/**
 * The yard as it was at `atMs`: every container and truck is put where its last event before
 * that moment left it. Vehicles stand at their rest poses (no motions); forklifts are parked.
 */
export async function getReplaySnapshot(db: Db, atMs: number): Promise<Snapshot> {
  const at = new Date(atMs);
  const live = await getSnapshot(db, [], 0);
  // everything that touched a container or truck up to that moment (container history goes back a few weeks)
  const rows = await db.movement.findMany({ where: { at: { lte: at, gte: new Date(atMs - 40 * DAY) } }, orderBy: [{ at: 'asc' }, { id: 'asc' }] });

  const lastForContainer = new Map<string, MovementRow>();
  const customsOf = new Map<string, CustomsStatus>();
  const lastForTruck = new Map<string, MovementRow>();
  for (const m of rows) {
    if (m.containerId && m.entityKind === 'container') {
      if (m.type === 'CUSTOMS_CLEARED') customsOf.set(m.containerId, 'CLEARED');
      else if (m.type === 'CUSTOMS_INSPECTION') customsOf.set(m.containerId, 'INSPECTION');
      if (!m.type.startsWith('CUSTOMS_')) lastForContainer.set(m.containerId, m);
    }
    if (m.entityKind === 'truck' && TRUCK_STATE[m.type]) lastForTruck.set(m.entityId, m);
  }

  // trucks
  const trucks: Truck[] = [];
  const allTrucks = await db.truck.findMany();
  for (const row of allTrucks) {
    const base = live.trucks.find((t) => t.id === row.id)!;
    const m = lastForTruck.get(row.id);
    let status: TruckStatus = m ? TRUCK_STATE[m.type] : 'GONE';
    if (m && status !== 'GONE' && status !== 'EN_ROUTE' && atMs - m.at.getTime() > STALE_TRUCK) status = 'GONE';
    const dockId = status === 'DOCKING' || status === 'UNLOADING' || status === 'LOADING' ? (m?.to && DOCK_BY_ID.has(m.to) ? m.to : null) : null;
    const stallId = status === 'WAITING' ? (m?.to ?? null) : null;
    trucks.push({
      ...base,
      status: (status === 'DOCKING' || status === 'UNLOADING' || status === 'LOADING') && !dockId ? 'GONE' : status,
      dockId,
      stallId,
      eta: status === 'EN_ROUTE' ? base.eta : null,
      progress: status === 'LOADING' || status === 'UNLOADING' ? 0.5 : 0,
    });
  }
  // only one truck stands at the gate: the latest arrival; earlier ones queue in the waiting stalls
  const atGate = trucks.filter((t) => t.status === 'AT_GATE').sort((a, b) => lastForTruck.get(b.id)!.at.getTime() - lastForTruck.get(a.id)!.at.getTime());
  const freeStalls = PARKING_STALLS.map((s) => s.id).filter((id) => !trucks.some((t) => t.stallId === id));
  for (const t of atGate.slice(1)) {
    const stall = freeStalls.shift();
    if (stall) Object.assign(t, { status: 'WAITING', stallId: stall });
    else t.status = 'GONE';
  }
  const truckById = new Map(trucks.map((t) => [t.id, t]));

  // containers: the ones whose last event leaves them in a slot or on a truck still in the yard
  const containerRows = await db.container.findMany({ where: { id: { in: [...lastForContainer.keys()] } } });
  const containers: Container[] = [];
  for (const row of containerRows) {
    const m = lastForContainer.get(row.id)!;
    const type = row.type as ContainerType;
    const base: Container = {
      id: row.id,
      type,
      contents: row.contents,
      weightKg: row.weightKg,
      customer: row.customer,
      origin: row.origin,
      destination: row.destination,
      departmentId: row.departmentId,
      status: 'STORED',
      slotId: null,
      truckId: null,
      customs: CARGO_TYPES[type]?.departmentId === 'bonded' ? (customsOf.get(row.id) ?? 'HELD') : null,
    };
    const onTruck = (status: Container['status']) => {
      const t = m.truckId ? truckById.get(m.truckId) : undefined;
      if (t && t.status !== 'GONE' && t.status !== 'EN_ROUTE') containers.push({ ...base, status, truckId: t.id });
    };
    switch (m.type) {
      case 'CONTAINER_STORED':
      case 'CONTAINER_MOVED':
      case 'CUSTOMS_INSPECTION':
        if (m.to && SLOT_BY_ID.has(m.to)) containers.push({ ...base, status: 'STORED', slotId: m.to });
        break;
      case 'CONTAINER_MOVING':
      case 'CONTAINER_LOADING':
        if (m.from && SLOT_BY_ID.has(m.from)) containers.push({ ...base, status: m.type === 'CONTAINER_LOADING' ? 'LOADING' : 'STORED', slotId: m.from });
        break;
      case 'CONTAINER_ARRIVED':
        onTruck('ARRIVED');
        break;
      case 'CONTAINER_UNLOADING':
        onTruck('UNLOADING');
        break;
      case 'CONTAINER_LOADED':
        onTruck('LOADING');
        break;
      default:
        break; // expected, dispatched, delivered: not in the yard
    }
  }
  settleStacks(containers);

  const docks = live.docks.map((d) => ({ ...d, truckId: trucks.find((t) => t.dockId === d.id)?.id ?? null }));
  const movements = await db.movement.findMany({ where: { at: { lte: at } }, orderBy: [{ at: 'desc' }, { id: 'desc' }], take: 80 });
  return {
    ...live,
    docks,
    containers,
    trucks,
    forklifts: live.forklifts.map((f) => ({ ...f, status: 'IDLE', containerId: null })),
    movements: movements.map(toMovement),
    motions: [],
    seq: 0,
    serverTime: at.toISOString(),
  };
}

/**
 * History is reconstructed per container, so two containers can claim one slot, or one can sit
 * above an empty tier. Re-stack each bay bottom-up (oldest first) so nothing floats or overlaps.
 */
function settleStacks(containers: Container[]) {
  const bays = new Map<string, Container[]>();
  for (const c of containers) {
    if (!c.slotId) continue;
    const s = SLOT_BY_ID.get(c.slotId)!;
    const key = `${s.zoneId}|${s.bay}`;
    (bays.get(key) ?? bays.set(key, []).get(key)!).push(c);
  }
  for (const [key, list] of bays) {
    const [zoneId, bay] = key.split('|');
    const zone = ZONE_BY_ID.get(zoneId)!;
    list.sort((a, b) => SLOT_BY_ID.get(a.slotId!)!.tier - SLOT_BY_ID.get(b.slotId!)!.tier);
    list.forEach((c, i) => {
      c.slotId = i < zone.tiers ? makeSlotId(zoneId, Number(bay), i + 1) : null;
    });
  }
  for (let i = containers.length - 1; i >= 0; i--) if (!containers[i].slotId && !containers[i].truckId) containers.splice(i, 1);
}

// ---------------------------------------------------------------------------------------------
// dock schedule

/** Truck visits to every dock in [from, to], plus trucks still on their way. */
export async function getDockSchedule(db: Db, fromMs: number, toMs: number): Promise<DockSchedule> {
  const now = Date.now();
  const rows = await db.movement.findMany({
    where: { entityKind: 'truck', type: { in: ['TRUCK_DOCKING', 'TRUCK_DOCKED', 'TRUCK_LOADING', 'TRUCK_DEPARTED'] }, at: { gte: new Date(fromMs - 3 * HOUR), lte: new Date(Math.min(toMs, now)) } },
    orderBy: [{ at: 'asc' }, { id: 'asc' }],
  });
  const plates = new Map((await db.truck.findMany({ select: { id: true, plateNumber: true } })).map((t) => [t.id, t.plateNumber]));
  const open = new Map<string, DockVisit>(); // by truck
  const visits: DockVisit[] = [];
  for (const m of rows) {
    const truckId = m.entityId;
    if (m.type === 'TRUCK_DEPARTED') {
      const v = open.get(truckId);
      if (v) {
        v.to = m.at.toISOString();
        open.delete(truckId);
      }
      continue;
    }
    if (!m.to || !DOCK_BY_ID.has(m.to)) continue;
    const cur = open.get(truckId);
    if (cur && cur.dockId === m.to) {
      if (m.type === 'TRUCK_LOADING') cur.work = cur.work === 'unload' ? 'both' : 'load';
      continue;
    }
    if (cur) cur.to = m.at.toISOString(); // moved on without a departure event
    // the visit starts when the truck reaches the dock; a docking event is the closest we have
    const v: DockVisit = { dockId: m.to, truckId, plateNumber: plates.get(truckId) ?? truckId, from: m.at.toISOString(), to: null, work: m.type === 'TRUCK_LOADING' ? 'load' : 'unload' };
    if (m.type === 'TRUCK_DOCKED' && /loading/.test(m.message) && !/unloading/.test(m.message)) v.work = 'load';
    open.set(truckId, v);
    visits.push(v);
  }
  // a visit is only still open if the truck is really at that dock now
  const atDocks = new Map((await db.truck.findMany({ where: { dockId: { not: null } }, select: { id: true, dockId: true } })).map((t) => [t.id, t.dockId]));
  for (const [truckId, v] of open) if (atDocks.get(truckId) !== v.dockId) v.to = v.from;

  const enRoute = await db.truck.findMany({ where: { status: { in: ['EN_ROUTE', 'AT_GATE'] } } });
  return {
    from: new Date(fromMs).toISOString(),
    to: new Date(toMs).toISOString(),
    now: new Date(now).toISOString(),
    visits: visits.filter((v) => (v.to ? new Date(v.to).getTime() : now) >= fromMs && new Date(v.from).getTime() <= toMs && v.to !== v.from),
    expected: enRoute
      .filter((t) => t.eta)
      .map((t) => ({ truckId: t.id, plateNumber: t.plateNumber, departmentId: t.departmentId, eta: t.eta!.toISOString(), late: t.status === 'EN_ROUTE' && t.eta!.getTime() < now - LATE_AFTER }))
      .sort((a, b) => a.eta.localeCompare(b.eta)),
  };
}

// ---------------------------------------------------------------------------------------------
// KPIs per hour

export async function getKpis(db: Db, hours = REPLAY_HOURS): Promise<Kpis> {
  const now = Date.now();
  const end = Math.ceil(now / HOUR) * HOUR;
  const start = end - hours * HOUR;
  const rows = await db.movement.findMany({
    where: { at: { gte: new Date(start - 4 * HOUR) }, type: { in: ['TRUCK_ARRIVED', 'TRUCK_DEPARTED', 'CONTAINER_STORED', 'CONTAINER_DISPATCHED'] } },
    orderBy: [{ at: 'asc' }, { id: 'asc' }],
  });
  const schedule = await getDockSchedule(db, start, now);
  const buckets: KpiBucket[] = Array.from({ length: hours }, (_, i) => ({
    at: new Date(start + i * HOUR).toISOString(),
    trucksIn: 0,
    trucksOut: 0,
    unitsIn: 0,
    unitsOut: 0,
    dockUse: 0,
    turnaroundMin: null,
  }));
  const bucketOf = (t: number) => (t >= start && t < end ? Math.floor((t - start) / HOUR) : -1);
  const arrivedAt = new Map<string, number>();
  const turn: number[][] = buckets.map(() => []);
  for (const m of rows) {
    const t = m.at.getTime();
    const b = bucketOf(t);
    if (m.type === 'TRUCK_ARRIVED') {
      arrivedAt.set(m.entityId, t);
      if (b >= 0 && m.entityKind === 'truck') buckets[b].trucksIn++;
    } else if (m.type === 'TRUCK_DEPARTED' && m.entityKind === 'truck') {
      if (b >= 0) buckets[b].trucksOut++;
      const a = arrivedAt.get(m.entityId);
      if (b >= 0 && a !== undefined && t - a < 4 * HOUR) turn[b].push((t - a) / MIN);
      arrivedAt.delete(m.entityId);
    } else if (m.type === 'CONTAINER_STORED' && b >= 0) buckets[b].unitsIn++;
    else if (m.type === 'CONTAINER_DISPATCHED' && b >= 0) buckets[b].unitsOut++;
  }
  // dock use: minutes docked in each hour over all docks
  const dockCount = DOCK_BY_ID.size;
  for (const v of schedule.visits) {
    const a = new Date(v.from).getTime();
    const z = v.to ? new Date(v.to).getTime() : now;
    buckets.forEach((bk, i) => {
      const h0 = start + i * HOUR;
      const h1 = Math.min(h0 + HOUR, now);
      if (h1 <= h0) return;
      const overlap = Math.max(0, Math.min(z, h1) - Math.max(a, h0));
      bk.dockUse += overlap / ((h1 - h0) * dockCount);
    });
  }
  buckets.forEach((bk, i) => {
    bk.dockUse = Math.min(1, bk.dockUse);
    bk.turnaroundMin = turn[i].length ? turn[i].reduce((s, x) => s + x, 0) / turn[i].length : null;
  });
  const allTurn = turn.flat();
  const used = buckets.filter((b) => new Date(b.at).getTime() < now);
  return {
    hours,
    buckets,
    totals: {
      trucks: buckets.reduce((s, b) => s + b.trucksIn, 0),
      unitsIn: buckets.reduce((s, b) => s + b.unitsIn, 0),
      unitsOut: buckets.reduce((s, b) => s + b.unitsOut, 0),
      turnaroundMin: allTurn.length ? allTurn.reduce((s, x) => s + x, 0) / allTurn.length : null,
      dockUse: used.length ? used.reduce((s, b) => s + b.dockUse, 0) / used.length : 0,
    },
  };
}

// ---------------------------------------------------------------------------------------------
// alerts

/** The simulator runs a whole truck visit in a few minutes, so the thresholds are in sim time. */
export const LATE_AFTER = 1.5 * MIN;
const LONG_WAIT = 3 * MIN;
const DOCK_OVERSTAY = 8 * MIN;
const LOW_BATTERY = 0.3;
const DWELL_DAYS = 14;
const HOLD_HOURS = 48;

export async function computeAlerts(db: Db): Promise<AlertItem[]> {
  const now = Date.now();
  const out: AlertItem[] = [];
  const trucks = await db.truck.findMany({ where: { status: { not: 'GONE' } } });
  const since = new Map<string, Date>();
  if (trucks.length) {
    const last = await db.movement.findMany({
      where: { entityKind: 'truck', entityId: { in: trucks.map((t) => t.id) }, type: { in: ['TRUCK_WAITING', 'TRUCK_DOCKED', 'TRUCK_LOADING', 'TRUCK_DOCKING'] }, at: { gte: new Date(now - 6 * HOUR) } },
      orderBy: { at: 'asc' },
    });
    for (const m of last) {
      if (m.type === 'TRUCK_WAITING') since.set(`wait:${m.entityId}`, m.at);
      else if (m.type === 'TRUCK_DOCKED' || (m.type === 'TRUCK_LOADING' && !since.has(`dock:${m.entityId}:${m.to}`))) since.set(`dock:${m.entityId}:${m.to}`, m.at);
    }
  }
  const mins = (ms: number) => Math.max(1, Math.round(ms / MIN));
  for (const t of trucks) {
    if (t.status === 'EN_ROUTE' && t.eta && t.eta.getTime() < now - LATE_AFTER)
      out.push({
        id: `TRUCK_LATE:${t.id}`,
        kind: 'TRUCK_LATE',
        severity: 'warning',
        title: `${t.plateNumber} is late`,
        detail: `Due at the gate ${mins(now - t.eta.getTime())} min ago, from ${t.origin}`,
        entity: { kind: 'truck', id: t.id },
        departmentId: t.departmentId,
        since: t.eta.toISOString(),
      });
    const waited = since.get(`wait:${t.id}`);
    if (t.status === 'WAITING' && waited && now - waited.getTime() > LONG_WAIT)
      out.push({
        id: `LONG_WAIT:${t.id}`,
        kind: 'LONG_WAIT',
        severity: 'warning',
        title: `${t.plateNumber} waiting for a dock`,
        detail: `In stall ${t.stallId} for ${mins(now - waited.getTime())} min: every ${DEPARTMENT_BY_ID.get(t.departmentId ?? '')?.name ?? ''} dock is busy`,
        entity: { kind: 'truck', id: t.id },
        departmentId: t.departmentId,
        since: waited.toISOString(),
      });
    const docked = t.dockId ? since.get(`dock:${t.id}:${t.dockId}`) : undefined;
    if ((t.status === 'UNLOADING' || t.status === 'LOADING') && docked && now - docked.getTime() > DOCK_OVERSTAY)
      out.push({
        id: `DOCK_OVERSTAY:${t.id}`,
        kind: 'DOCK_OVERSTAY',
        severity: 'warning',
        title: `Dock ${t.dockId} busy for ${mins(now - docked.getTime())} min`,
        detail: `${t.plateNumber} is still ${t.status === 'LOADING' ? 'loading' : 'unloading'} (${Math.round(t.progress * 100)}% done)`,
        entity: { kind: 'truck', id: t.id },
        departmentId: t.departmentId,
        since: docked.toISOString(),
      });
  }

  for (const f of await db.forklift.findMany()) {
    if (f.battery >= LOW_BATTERY) continue;
    const charging = f.status === 'CHARGING';
    out.push({
      id: `LOW_BATTERY:${f.id}`,
      kind: 'LOW_BATTERY',
      severity: charging ? 'info' : 'warning',
      title: `${f.code} battery ${Math.round(f.battery * 100)}%`,
      detail: charging ? `Charging · ${f.operator}` : `Should go to the charger soon · ${f.operator}`,
      entity: { kind: 'forklift', id: f.id },
      departmentId: f.departmentId,
      since: null,
    });
  }

  // cargo that has been sitting a long time, and bonded cargo held a long time (grouped)
  const stored = await db.container.findMany({ where: { status: 'STORED' }, include: { shipments: { orderBy: { plannedArrival: 'desc' }, take: 1 } } });
  const arrivedOf = (c: (typeof stored)[number]) => c.shipments[0]?.actualArrival?.getTime() ?? null;
  const old = stored
    .filter((c) => (arrivedOf(c) ?? now) < now - DWELL_DAYS * DAY)
    .sort((a, b) => arrivedOf(a)! - arrivedOf(b)!);
  if (old.length)
    out.push({
      id: 'CARGO_DWELL',
      kind: 'CARGO_DWELL',
      severity: 'info',
      title: `${old.length} item${old.length === 1 ? '' : 's'} stored over ${DWELL_DAYS} days`,
      detail: `Oldest: ${old[0].id}, in for ${Math.floor((now - arrivedOf(old[0])!) / DAY)} days`,
      entity: { kind: 'container', id: old[0].id },
      items: old.slice(0, 8).map((c) => ({ kind: 'container' as const, id: c.id, label: `${c.slotId} · ${Math.floor((now - arrivedOf(c)!) / DAY)} days` })),
      departmentId: null,
      since: null,
    });
  const held = stored
    .filter((c) => c.customs === 'HELD' && (arrivedOf(c) ?? now) < now - HOLD_HOURS * HOUR)
    .sort((a, b) => arrivedOf(a)! - arrivedOf(b)!);
  if (held.length)
    out.push({
      id: 'CUSTOMS_HOLD',
      kind: 'CUSTOMS_HOLD',
      severity: 'info',
      title: `${held.length} bonded container${held.length === 1 ? '' : 's'} held over ${HOLD_HOURS} h`,
      detail: `Waiting for customs clearance in zone K`,
      entity: { kind: 'container', id: held[0].id },
      items: held.slice(0, 8).map((c) => ({ kind: 'container' as const, id: c.id, label: `${c.slotId} · held ${Math.floor((now - arrivedOf(c)!) / DAY)} days` })),
      departmentId: 'bonded',
      since: null,
    });

  const rank = { warning: 0, info: 1 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity] || (a.since ?? '').localeCompare(b.since ?? ''));
}
