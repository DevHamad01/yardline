/**
 * Operator actions: requests the UI sends and the answers the server gives.
 * Every action goes through the simulator's queue, so it never races a forklift or a truck.
 */
import type { ContainerType, TruckType } from './types.ts';

export type ActionResult = { ok: true; message: string; id?: string } | { ok: false; error: string };

/** A free slot a stored container can be moved to. */
export interface MoveTarget {
  slotId: string;
  zoneId: string;
  zoneName: string;
}

export interface MoveOptions {
  containerId: string;
  /** why the container cannot move now; empty when it can */
  blocked: string | null;
  targets: MoveTarget[];
}

export interface PickupOption {
  id: string;
  type: ContainerType;
  contents: string;
  slotId: string;
  destination: string;
}

export interface BookableTruck {
  id: string;
  plateNumber: string;
  company: string;
  type: TruckType;
  driver: string;
}

/** What can be booked for one department right now. */
export interface DepartmentBooking {
  departmentId: string;
  truckType: TruckType;
  /** most units one vehicle carries */
  maxUnits: number;
  inboundTypes: ContainerType[];
  pickups: PickupOption[];
  trucks: BookableTruck[];
}

export interface BookingOptions {
  departments: DepartmentBooking[];
  origins: string[];
  destinations: string[];
  companies: string[];
}

export interface BookShipmentInput {
  departmentId: string;
  /** a truck that is off site; the server picks one when left out */
  truckId?: string;
  origin: string;
  destination?: string;
  inbound: ContainerType[];
  pickups: string[];
  /** minutes until the truck reaches the gate */
  etaMin?: number;
}

export interface AddTruckInput {
  company: string;
  type: TruckType;
  driverName: string;
  phone: string;
  plateNumber?: string;
  licenseId?: string;
}

/** Most units one vehicle carries per trip. */
export const TRUCK_CAPACITY: Record<TruckType, number> = { CONTAINER_CHASSIS: 1, BOX_TRUCK: 4, VAN: 3, TIPPER: 1 };
