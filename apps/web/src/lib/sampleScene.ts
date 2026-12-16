/**
 * Phase-1 placeholder content so the static scene can be judged before the database exists.
 * Phase 2 replaces this with the real snapshot from the server.
 */
import {
  CARGO_DIMS,
  LANE_Z,
  ROAD_Z,
  ZONES,
  containerTints,
  dockedTruckPose,
  zoneSlots,
  type ContainerSize,
  type ForkliftKind,
  type TruckType,
} from '@yardline/shared';
import type { CargoItem } from '../scene/CargoInstances';

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export function sampleCargo(fill = 0.55): CargoItem[] {
  const r = rng(11);
  const out: CargoItem[] = [];
  for (const zone of ZONES) {
    const slots = zoneSlots(zone);
    const bays = new Map<number, typeof slots>();
    for (const s of slots) bays.set(s.bay, [...(bays.get(s.bay) ?? []), s]);
    for (const tiers of bays.values()) {
      if (r() > fill) continue;
      const height = 1 + Math.floor(r() * zone.tiers);
      for (const s of tiers.slice(0, height)) {
        out.push({
          id: s.id,
          size: zone.size,
          reefer: zone.reefer,
          x: s.position.x,
          y: s.position.y,
          z: s.position.z,
          color: zone.size === 'pallet' ? '#FFFFFF' : zone.reefer ? '#F3F3F0' : containerTints[Math.floor(r() * containerTints.length)],
        });
      }
    }
  }
  return out;
}

export interface SampleTruck {
  id: string;
  type: TruckType;
  x: number;
  z: number;
  heading: number;
  cargo: { size: ContainerSize; reefer?: boolean; color: string } | null;
}

const docked = (id: string, dock: string, type: TruckType, cargo: SampleTruck['cargo']): SampleTruck => {
  const p = dockedTruckPose(dock);
  return { id, type, x: p.x, z: p.z, heading: p.heading, cargo };
};

export const sampleTrucks: SampleTruck[] = [
  docked('T1', 'D1', 'CONTAINER_CHASSIS', { size: '40ft', color: containerTints[0] }),
  docked('T2', 'D3', 'CONTAINER_CHASSIS', { size: '20ft', color: containerTints[1] }),
  docked('T3', 'C1', 'CONTAINER_CHASSIS', { size: '20ft', reefer: true, color: '#F3F3F0' }),
  docked('T4', 'X2', 'BOX_TRUCK', null),
  { id: 'T5', type: 'CONTAINER_CHASSIS', x: 22, z: LANE_Z - 1.8, heading: -Math.PI / 2, cargo: { size: '40ft', color: containerTints[2] } },
  { id: 'T6', type: 'BOX_TRUCK', x: -40, z: ROAD_Z + 2.5, heading: Math.PI / 2, cargo: null },
];

export interface SampleForklift {
  id: string;
  kind: ForkliftKind;
  x: number;
  z: number;
  heading: number;
  lift: number;
  load: { size: ContainerSize; reefer?: boolean; color: string } | null;
}

const zoneA = zoneSlots(ZONES[0]);
const zoneX = zoneSlots(ZONES[3]);
export const sampleForklifts: SampleForklift[] = [
  { id: 'F1', kind: 'HEAVY', x: zoneA[3].aisle.x + 4, z: zoneA[3].aisle.z, heading: Math.PI, lift: 2.8, load: { size: '40ft', color: containerTints[1] } },
  { id: 'F2', kind: 'HEAVY', x: -52, z: -10, heading: -Math.PI / 2, lift: 0.3, load: null },
  { id: 'F3', kind: 'LIGHT', x: zoneX[40].aisle.x, z: zoneX[40].aisle.z, heading: 0, lift: 0.5, load: { size: 'pallet', color: '#FFFFFF' } },
  { id: 'F4', kind: 'LIGHT', x: 92.2, z: -8, heading: Math.PI, lift: 0.1, load: null },
  { id: 'F5', kind: 'LIGHT', x: 95.4, z: -8, heading: Math.PI, lift: 0.1, load: null },
];

export const CARGO = CARGO_DIMS;
