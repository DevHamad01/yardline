import type { ContainerSize } from './layout.ts';
import type { Motion } from './motion.ts';

export const CONTAINER_STATUSES = [
  'EXPECTED',
  'ARRIVED',
  'UNLOADING',
  'STORED',
  'LOADING',
  'DISPATCHED',
  'DELIVERED',
] as const;
export type ContainerStatus = (typeof CONTAINER_STATUSES)[number];

export const TRUCK_STATUSES = [
  'EN_ROUTE', // on the public road, heading to us
  'AT_GATE',
  'WAITING', // in the yard, queued for a dock
  'DOCKING',
  'UNLOADING',
  'LOADING',
  'DEPARTING',
  'GONE', // left the site (kept for history)
] as const;
export type TruckStatus = (typeof TRUCK_STATUSES)[number];

export type TruckType = 'CONTAINER_CHASSIS' | 'BOX_TRUCK';
export type ForkliftKind = 'HEAVY' | 'LIGHT';
export type ForkliftStatus = 'IDLE' | 'TO_PICKUP' | 'CARRYING' | 'RETURNING' | 'CHARGING';

export type ContainerType =
  | '20ft Dry'
  | '40ft Dry'
  | '40ft High Cube'
  | '20ft Reefer'
  | 'Pallet';

export const CONTAINER_TYPE_SIZE: Record<ContainerType, ContainerSize> = {
  '20ft Dry': '20ft',
  '40ft Dry': '40ft',
  '40ft High Cube': '40ft',
  '20ft Reefer': '20ft',
  Pallet: 'pallet',
};

export interface Department {
  id: string;
  name: string;
}

export interface Zone {
  id: string;
  name: string;
  departmentId: string;
}

export interface Slot {
  id: string;
  zoneId: string;
  bay: number;
  tier: number;
  x: number;
  y: number;
  z: number;
  containerId: string | null;
}

export interface Dock {
  id: string;
  label: string;
  departmentId: string;
  truckId: string | null;
}

export interface Driver {
  id: string;
  name: string;
  phone: string;
  licenseId: string;
}

export interface Container {
  id: string; // e.g. MSKU 482910-3
  type: ContainerType;
  contents: string;
  weightKg: number;
  customer: string;
  origin: string;
  destination: string;
  status: ContainerStatus;
  slotId: string | null;
  /** the truck it is currently on, if any */
  truckId: string | null;
  departmentId: string;
}

export interface Truck {
  id: string;
  plateNumber: string;
  company: string;
  type: TruckType;
  status: TruckStatus;
  eta: string | null;
  dockId: string | null;
  stallId: string | null;
  driverId: string;
  origin: string;
  destination: string;
  /** 0..1 progress of the current job (unload or load) */
  progress: number;
}

export interface Forklift {
  id: string;
  code: string;
  kind: ForkliftKind;
  operator: string;
  status: ForkliftStatus;
  departmentId: string;
  containerId: string | null;
  battery: number;
}

export interface Shipment {
  id: string;
  containerId: string;
  inboundTruckId: string | null;
  outboundTruckId: string | null;
  origin: string;
  destination: string;
  plannedArrival: string;
  actualArrival: string | null;
  plannedDeparture: string | null;
  actualDeparture: string | null;
  deliveredAt: string | null;
}

export type EntityKind = 'container' | 'truck' | 'dock' | 'slot' | 'forklift';

export interface Movement {
  id: number;
  entityKind: EntityKind;
  entityId: string;
  type: string; // e.g. TRUCK_ARRIVED, CONTAINER_STORED
  from: string | null;
  to: string | null;
  message: string;
  containerId: string | null;
  truckId: string | null;
  at: string;
}

/** Full state of the yard. Slot positions come from the shared layout; occupancy from containers[].slotId. */
export interface Snapshot {
  departments: Department[];
  zones: Zone[];
  docks: Dock[];
  containers: Container[];
  trucks: Truck[];
  drivers: Driver[];
  forklifts: Forklift[];
  shipments: Shipment[];
  movements: Movement[];
  /** latest motion per vehicle (may already be finished: its end pose is where the vehicle is) */
  motions: Motion[];
  /** sequence number of the last live event included in this snapshot */
  seq: number;
  serverTime: string;
  /** server clock, epoch ms: motions are timed against it */
  serverNow: number;
}

/** Entities changed by one live event: full rows, replacing what the client holds. */
export interface StatePatch {
  containers?: Container[];
  trucks?: Truck[];
  forklifts?: Forklift[];
  docks?: Dock[];
  shipments?: Shipment[];
}

/** One step of the yard simulation, pushed to clients over the socket ("yard:event"). */
export interface LiveEvent {
  seq: number;
  serverNow: number;
  movement: Movement | null;
  patch: StatePatch;
  motions: Motion[];
}

export interface ContainerDetail {
  container: Container;
  shipment: Shipment | null;
  inboundTruck: (Truck & { driver: Driver }) | null;
  outboundTruck: (Truck & { driver: Driver }) | null;
  history: Movement[];
}

export interface TruckDetail {
  truck: Truck;
  driver: Driver;
  cargo: Container[];
  /** containers this truck is scheduled to collect */
  pickups: Container[];
  history: Movement[];
}
