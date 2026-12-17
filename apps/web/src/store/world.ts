import { create } from 'zustand';
import type { Container, Department, Dock, Driver, Forklift, LiveEvent, Motion, Movement, Shipment, Snapshot, Truck, Zone } from '@yardline/shared';
import { api } from '../lib/api';
import { serverNow, syncClock } from '../lib/clock';

const MOVEMENT_CAP = 200;
/** a finished motion is kept this long before the vehicle falls back to its rest pose (covers event latency) */
const MOTION_GRACE_MS = 2500;
export const motionKey = (kind: Motion['entityKind'], id: string) => `${kind}:${id}`;

const byId = <T extends { id: string }>(rows: T[]) => Object.fromEntries(rows.map((r) => [r.id, r])) as Record<string, T>;

export interface WorldState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  error: string | null;
  departments: Department[];
  zones: Zone[];
  docks: Record<string, Dock>;
  containers: Record<string, Container>;
  trucks: Record<string, Truck>;
  drivers: Record<string, Driver>;
  forklifts: Record<string, Forklift>;
  shipments: Record<string, Shipment>;
  /** latest shipment per container */
  shipmentByContainer: Record<string, Shipment>;
  movements: Movement[];
  /** latest motion per vehicle, keyed by motionKey() */
  motions: Record<string, Motion>;
  /** sequence number of the last live event applied */
  seq: number;
  /** 'replay' while the replay slider shows a past moment; live events are not applied then */
  mode: 'live' | 'replay';
  /** the moment shown in replay mode, epoch ms */
  replayAt: number | null;
  /** live connection to the simulator */
  connection: 'connecting' | 'live' | 'offline';
  serverTime: string | null;
  load: () => Promise<void>;
  applySnapshot: (s: Snapshot) => void;
  applyEvent: (e: LiveEvent) => void;
}

function mergeRows<T extends { id: string }>(cur: Record<string, T>, rows: T[] | undefined) {
  if (!rows?.length) return cur;
  const next = { ...cur };
  for (const r of rows) next[r.id] = r;
  return next;
}

const expiry = new Map<string, ReturnType<typeof setTimeout>>();

/** Drop a truck motion once it is over, so trucks that left the site unmount. Forklifts keep theirs. */
function scheduleExpiry(m: Motion) {
  if (m.entityKind !== 'truck') return;
  const key = motionKey(m.entityKind, m.entityId);
  clearTimeout(expiry.get(key));
  const wait = m.startAt + m.durationMs + MOTION_GRACE_MS - serverNow();
  expiry.set(
    key,
    setTimeout(() => {
      expiry.delete(key);
      useWorld.setState((s) => {
        if (s.motions[key]?.id !== m.id) return s;
        const { [key]: _gone, ...rest } = s.motions;
        return { motions: rest };
      });
    }, Math.max(0, wait)),
  );
}

export const useWorld = create<WorldState>((set, get) => ({
  status: 'idle',
  error: null,
  departments: [],
  zones: [],
  docks: {},
  containers: {},
  trucks: {},
  drivers: {},
  forklifts: {},
  shipments: {},
  shipmentByContainer: {},
  movements: [],
  motions: {},
  seq: 0,
  mode: 'live',
  replayAt: null,
  connection: 'connecting',
  serverTime: null,
  load: async () => {
    if (get().status === 'loading') return;
    set({ status: 'loading', error: null });
    try {
      get().applySnapshot(await api.snapshot());
    } catch (e) {
      set({ status: 'error', error: e instanceof Error ? e.message : String(e) });
    }
  },
  applySnapshot: (s) => {
    syncClock(s.serverNow);
    const shipmentByContainer: Record<string, Shipment> = {};
    for (const sh of [...s.shipments].sort((a, b) => a.plannedArrival.localeCompare(b.plannedArrival))) shipmentByContainer[sh.containerId] = sh;
    set({
      status: 'ready',
      error: null,
      departments: s.departments,
      zones: s.zones,
      docks: byId(s.docks),
      containers: byId(s.containers),
      trucks: byId(s.trucks),
      drivers: byId(s.drivers),
      forklifts: byId(s.forklifts),
      shipments: byId(s.shipments),
      shipmentByContainer,
      movements: s.movements,
      motions: Object.fromEntries(s.motions.map((m) => [motionKey(m.entityKind, m.entityId), m])),
      seq: s.seq,
      serverTime: s.serverTime,
    });
    s.motions.forEach(scheduleExpiry);
  },
  applyEvent: (e) => {
    syncClock(e.serverNow);
    const s = get();
    const { patch } = e;
    let shipmentByContainer = s.shipmentByContainer;
    if (patch.shipments?.length) {
      shipmentByContainer = { ...shipmentByContainer };
      for (const sh of patch.shipments) {
        const cur = shipmentByContainer[sh.containerId];
        if (!cur || cur.id === sh.id || cur.plannedArrival <= sh.plannedArrival) shipmentByContainer[sh.containerId] = sh;
      }
    }
    let motions = s.motions;
    if (e.motions.length) {
      motions = { ...motions };
      for (const m of e.motions) motions[motionKey(m.entityKind, m.entityId)] = m;
    }
    set({
      containers: mergeRows(s.containers, patch.containers),
      trucks: mergeRows(s.trucks, patch.trucks),
      forklifts: mergeRows(s.forklifts, patch.forklifts),
      docks: mergeRows(s.docks, patch.docks),
      shipments: mergeRows(s.shipments, patch.shipments),
      drivers: mergeRows(s.drivers, patch.drivers),
      shipmentByContainer,
      motions,
      movements: e.movement ? [e.movement, ...s.movements].slice(0, MOVEMENT_CAP) : s.movements,
      seq: e.seq,
    });
    e.motions.forEach(scheduleExpiry);
  },
}));
