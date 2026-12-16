import { create } from 'zustand';
import type { Container, Department, Dock, Driver, Forklift, Movement, Shipment, Snapshot, Truck, Zone } from '@yardline/shared';
import { api } from '../lib/api';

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
  serverTime: string | null;
  load: () => Promise<void>;
  applySnapshot: (s: Snapshot) => void;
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
      serverTime: s.serverTime,
    });
  },
}));
