/**
 * Reports: CSV exports for spreadsheets, and the numbers behind the printable shift report.
 */
import { DEPARTMENTS, ZONES, ZONE_BY_ID, zoneSlots, type AlertItem, type ShiftReport } from '@yardline/shared';
import type { Db } from './db.ts';
import { getKpis } from './ops.ts';

const HOUR = 3_600_000;

/** One CSV field: quoted when it holds a comma, quote or line break; formulas are defused. */
function field(v: unknown) {
  let s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // spreadsheet apps would run these as formulas
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function csv(header: string[], rows: unknown[][]) {
  // BOM so spreadsheet apps read it as UTF-8
  return '\uFEFF' + [header, ...rows].map((r) => r.map(field).join(',')).join('\r\n') + '\r\n';
}

export async function movementsCsv(db: Db, hours: number) {
  const rows = await db.movement.findMany({ where: { at: { gte: new Date(Date.now() - hours * HOUR) } }, orderBy: { at: 'asc' } });
  return csv(
    ['time_utc', 'event', 'entity_kind', 'entity_id', 'from', 'to', 'container_id', 'truck_id', 'message'],
    rows.map((m) => [m.at, m.type, m.entityKind, m.entityId, m.from, m.to, m.containerId, m.truckId, m.message]),
  );
}

export async function stockCsv(db: Db) {
  const rows = await db.container.findMany({ where: { status: { notIn: ['DELIVERED', 'DISPATCHED'] } }, orderBy: [{ departmentId: 'asc' }, { slotId: 'asc' }] });
  const dept = new Map(DEPARTMENTS.map((d) => [d.id, d.name]));
  return csv(
    ['id', 'department', 'zone', 'slot', 'type', 'contents', 'weight_kg', 'customer', 'origin', 'destination', 'status', 'customs', 'last_update_utc'],
    rows.map((c) => [
      c.id,
      dept.get(c.departmentId) ?? c.departmentId,
      c.slotId ? ZONE_BY_ID.get(c.slotId.split('-')[0])?.name ?? '' : '',
      c.slotId,
      c.type,
      c.contents,
      c.weightKg,
      c.customer,
      c.origin,
      c.destination,
      c.status,
      c.customs,
      c.updatedAt,
    ]),
  );
}

export async function shiftReport(db: Db, alerts: AlertItem[], hours: number): Promise<ShiftReport> {
  const since = new Date(Date.now() - hours * HOUR);
  const [kpis, containers, movements] = await Promise.all([
    getKpis(db, hours),
    db.container.findMany({ where: { status: { notIn: ['DELIVERED', 'DISPATCHED'] } }, select: { departmentId: true, slotId: true, status: true, customs: true, customer: true } }),
    db.movement.groupBy({ by: ['type'], where: { at: { gte: since } }, _count: { _all: true } }),
  ]);
  const count = (type: string) => movements.find((m) => m.type === type)?._count._all ?? 0;
  const departments = DEPARTMENTS.map((d) => {
    const mine = containers.filter((c) => c.departmentId === d.id);
    const zones = ZONES.filter((z) => z.departmentId === d.id && !z.inspection);
    const capacity = zones.reduce((s, z) => s + zoneSlots(z).length, 0);
    const stored = mine.filter((c) => c.slotId && zones.some((z) => c.slotId!.startsWith(`${z.id}-`))).length;
    return {
      id: d.id,
      name: d.name,
      stored,
      capacity,
      onHold: mine.filter((c) => c.customs === 'HELD' || c.customs === 'INSPECTION').length,
      inTransit: mine.filter((c) => !c.slotId).length,
    };
  });
  const customers = new Map<string, number>();
  for (const c of containers) if (c.slotId) customers.set(c.customer, (customers.get(c.customer) ?? 0) + 1);
  return {
    generatedAt: new Date().toISOString(),
    from: since.toISOString(),
    hours,
    kpis,
    events: {
      trucksArrived: count('TRUCK_ARRIVED'),
      trucksDeparted: count('TRUCK_DEPARTED'),
      unitsStored: count('CONTAINER_STORED'),
      unitsDispatched: count('CONTAINER_DISPATCHED'),
      customsCleared: count('CUSTOMS_CLEARED'),
      moves: count('CONTAINER_MOVED'),
    },
    departments,
    topCustomers: [...customers.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, units]) => ({ name, units })),
    alerts: alerts.map((a) => ({ title: a.title, detail: a.detail })),
  };
}
