/** Operations views: alerts, the dock schedule, KPIs over time and replay. */
import type { EntityKind } from './types.ts';

export type AlertKind = 'TRUCK_LATE' | 'LONG_WAIT' | 'DOCK_OVERSTAY' | 'LOW_BATTERY' | 'CARGO_DWELL' | 'CUSTOMS_HOLD';
export type AlertSeverity = 'warning' | 'info';

export interface AlertItem {
  /** stable id: kind + entity, so the UI can tell new alerts from old ones */
  id: string;
  kind: AlertKind;
  severity: AlertSeverity;
  title: string;
  detail: string;
  /** what to fly to when the alert is clicked; a grouped alert lists several */
  entity: { kind: EntityKind; id: string } | null;
  items?: { kind: EntityKind; id: string; label: string }[];
  departmentId: string | null;
  since: string | null;
}

/** One truck's stay at one dock. `to` is null while it is still there. */
export interface DockVisit {
  dockId: string;
  truckId: string;
  plateNumber: string;
  from: string;
  to: string | null;
  /** what it did there */
  work: 'unload' | 'load' | 'both';
}

/** A truck on its way that has no dock yet; docks are assigned at the gate. */
export interface DockExpected {
  truckId: string;
  plateNumber: string;
  departmentId: string | null;
  eta: string;
  late: boolean;
}

export interface DockSchedule {
  from: string;
  to: string;
  now: string;
  visits: DockVisit[];
  expected: DockExpected[];
}

export interface KpiBucket {
  /** start of the hour, ISO */
  at: string;
  trucksIn: number;
  trucksOut: number;
  unitsIn: number;
  unitsOut: number;
  /** share of dock time in use, 0–1 */
  dockUse: number;
  /** average gate-to-departure time of the trucks that left in this hour, minutes; null if none */
  turnaroundMin: number | null;
}

export interface Kpis {
  hours: number;
  buckets: KpiBucket[];
  totals: { trucks: number; unitsIn: number; unitsOut: number; turnaroundMin: number | null; dockUse: number };
}

/** How far back the replay slider reaches. */
export const REPLAY_HOURS = 12;

/** Numbers for the printable shift report. */
export interface ShiftReport {
  generatedAt: string;
  from: string;
  hours: number;
  kpis: Kpis;
  events: { trucksArrived: number; trucksDeparted: number; unitsStored: number; unitsDispatched: number; customsCleared: number; moves: number };
  departments: { id: string; name: string; stored: number; capacity: number; onHold: number; inTransit: number }[];
  topCustomers: { name: string; units: number }[];
  alerts: { title: string; detail: string }[];
}
