/** Where things stand in the yard for a given DB state. Animations interpolate between these poses. */
import {
  ACCESS_X,
  FENCE,
  FORKLIFT_HOMES,
  LANE_Z,
  PARKING_STALLS,
  containerTints,
  dockedTruckPose,
  type Container,
  type ContainerSize,
  type Forklift,
  type Truck,
  CONTAINER_TYPE_SIZE,
} from '@yardline/shared';

export interface Pose {
  x: number;
  z: number;
  heading: number;
}

/** Trucks that are physically inside the fence (or at the gate) right now. */
export const VISIBLE_TRUCK = new Set<Truck['status']>(['AT_GATE', 'WAITING', 'DOCKING', 'UNLOADING', 'LOADING', 'DEPARTING']);

export const GATE_POSE: Pose = { x: ACCESS_X + 1.8, z: FENCE.minZ + 9, heading: 0 };

export function truckPose(t: Truck): Pose | null {
  switch (t.status) {
    case 'AT_GATE':
      return GATE_POSE;
    case 'WAITING': {
      const stall = PARKING_STALLS.find((s) => s.id === t.stallId) ?? PARKING_STALLS[0];
      return { x: stall.x, z: stall.z, heading: stall.heading };
    }
    case 'DOCKING':
    case 'UNLOADING':
    case 'LOADING':
      return t.dockId ? dockedTruckPose(t.dockId) : null;
    case 'DEPARTING':
      return { x: ACCESS_X + 12, z: LANE_Z - 1.8, heading: -Math.PI / 2 };
    default:
      return null;
  }
}

export function forkliftHome(f: Forklift, index: number): Pose {
  const h = FORKLIFT_HOMES[index % FORKLIFT_HOMES.length];
  return { x: h.x, z: h.z, heading: h.heading };
}

export const sizeOf = (c: Container): ContainerSize => CONTAINER_TYPE_SIZE[c.type];
export const isReefer = (c: Container) => c.type === '20ft Reefer';

/** Stable per-container colour: dry boxes get one of the orange tints, reefers are white, pallets neutral. */
export function colorOf(c: Container) {
  if (c.type === 'Pallet') return '#FFFFFF';
  if (isReefer(c)) return '#F3F3F0';
  let h = 0;
  for (let i = 0; i < c.id.length; i++) h = (h * 31 + c.id.charCodeAt(i)) >>> 0;
  return containerTints[h % containerTints.length];
}
