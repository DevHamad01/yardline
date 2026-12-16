/**
 * Campus layout: the single source of truth for where everything sits.
 * Units are metres. +X = east, +Z = south, Y = up. The camera looks from the north-west.
 *
 *   z = -74  public road (east–west)
 *   z = -66  north fence, gate at x = ACCESS_X
 *   z ≈ -61…-30  outdoor storage zones (one or more per department)
 *   z = -20  internal truck lane (east–west)
 *   z =   0  building front: dock doors face north
 *   z = 0…28 buildings
 *
 * Adding a department = one DEPARTMENTS entry + its zones + docks.
 */

export type ContainerSize = '20ft' | '40ft' | 'pallet';

export interface Vec2 {
  x: number;
  z: number;
}
export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CargoDims {
  /** length along X */
  l: number;
  /** height */
  h: number;
  /** width along Z */
  w: number;
}

export const CARGO_DIMS: Record<ContainerSize, CargoDims> = {
  '20ft': { l: 6.06, h: 2.59, w: 2.44 },
  '40ft': { l: 12.19, h: 2.59, w: 2.44 },
  pallet: { l: 1.2, h: 1.45, w: 1.0 },
};

export type BuildingStyle = 'sawtooth' | 'flat' | 'canopy';

export interface DepartmentDef {
  id: string;
  name: string;
  short: string;
  style: BuildingStyle;
  /** building footprint */
  building: { minX: number; maxX: number; minZ: number; maxZ: number; height: number };
}

export interface ZoneDef {
  id: string;
  name: string;
  departmentId: string;
  size: ContainerSize;
  reefer?: boolean;
  /** north-west corner of the zone pad */
  origin: Vec2;
  columns: number;
  /** a block = row | aisle | row */
  blocks: number;
  tiers: number;
}

export interface DockDef {
  id: string;
  label: string;
  departmentId: string;
  x: number;
}

export interface SlotDef {
  id: string;
  zoneId: string;
  bay: number;
  tier: number;
  column: number;
  row: number;
  /** centre of the cargo in this slot */
  position: Vec3;
  /** forklift pick point: in the aisle, facing the slot */
  aisle: Vec2;
  /** heading (radians, around Y) a forklift faces when picking from the aisle */
  pickHeading: number;
}

export const ROAD_Z = -74;
export const ROAD_WIDTH = 10;
export const FENCE = { minX: -112, maxX: 108, minZ: -66, maxZ: 36 };
export const ACCESS_X = -103;
export const GATE_WIDTH = 10;
export const LANE_Z = -20;
export const LANE_WIDTH = 8;
export const BUILDING_FRONT_Z = 0;
export const TRUCK_LENGTH = 13.2;
/** z of a docked truck's centre (tail against the dock door) */
export const DOCKED_TRUCK_Z = BUILDING_FRONT_Z - 1.2 - TRUCK_LENGTH / 2;

export const DEPARTMENTS: DepartmentDef[] = [
  {
    id: 'dry',
    name: 'Dry Storage',
    short: 'DRY',
    style: 'sawtooth',
    building: { minX: -96, maxX: -32, minZ: 0, maxZ: 28, height: 9 },
  },
  {
    id: 'cold',
    name: 'Cold Chain',
    short: 'COLD',
    style: 'flat',
    building: { minX: -20, maxX: 18, minZ: 0, maxZ: 26, height: 8 },
  },
  {
    id: 'xdock',
    name: 'Cross-Dock',
    short: 'XDK',
    style: 'canopy',
    building: { minX: 30, maxX: 84, minZ: 0, maxZ: 24, height: 7.5 },
  },
];

export const ZONES: ZoneDef[] = [
  { id: 'A', name: 'Zone A · 40ft dry', departmentId: 'dry', size: '40ft', origin: { x: -96, z: -61 }, columns: 2, blocks: 3, tiers: 3 },
  { id: 'B', name: 'Zone B · 20ft dry', departmentId: 'dry', size: '20ft', origin: { x: -64, z: -61 }, columns: 4, blocks: 3, tiers: 3 },
  { id: 'R', name: 'Zone R · reefers', departmentId: 'cold', size: '20ft', reefer: true, origin: { x: -20, z: -61 }, columns: 5, blocks: 3, tiers: 2 },
  { id: 'X', name: 'Zone X · pallets', departmentId: 'xdock', size: 'pallet', origin: { x: 30, z: -61 }, columns: 24, blocks: 5, tiers: 2 },
];

export const DOCKS: DockDef[] = [
  { id: 'D1', label: 'D1', departmentId: 'dry', x: -86 },
  { id: 'D2', label: 'D2', departmentId: 'dry', x: -72 },
  { id: 'D3', label: 'D3', departmentId: 'dry', x: -58 },
  { id: 'D4', label: 'D4', departmentId: 'dry', x: -44 },
  { id: 'C1', label: 'C1', departmentId: 'cold', x: -10 },
  { id: 'C2', label: 'C2', departmentId: 'cold', x: 8 },
  { id: 'X1', label: 'X1', departmentId: 'xdock', x: 40 },
  { id: 'X2', label: 'X2', departmentId: 'xdock', x: 57 },
  { id: 'X3', label: 'X3', departmentId: 'xdock', x: 74 },
];

/** Waiting area for trucks queued for a dock: stalls face north, cab towards the lane. */
export const PARKING_STALLS = Array.from({ length: 6 }, (_, i) => ({
  id: `P${i + 1}`,
  x: 76 + i * 5.2,
  z: -40,
  heading: Math.PI,
}));
export const PARKING_AREA = { minX: 72.5, maxX: 105, minZ: -50, maxZ: -30 };

/**
 * Standby spots for forklifts: in the gaps between dock bays of their department,
 * plus the charging bay at the east end. Forklift N (seed order) owns FORKLIFT_HOMES[N].
 */
export const FORKLIFT_HOMES = [
  { departmentId: 'dry', x: -79, z: -6, heading: Math.PI },
  { departmentId: 'dry', x: -65, z: -6, heading: Math.PI },
  { departmentId: 'cold', x: -1, z: -6, heading: Math.PI },
  { departmentId: 'xdock', x: 48.5, z: -5, heading: Math.PI },
  { departmentId: 'xdock', x: 65.5, z: -5, heading: Math.PI },
  { departmentId: 'xdock', x: 93.6, z: -8, heading: Math.PI },
];

/** Forklift parking / charging, east end of the campus */
export const FORKLIFT_BAY = { minX: 90, maxX: 104, minZ: -14, maxZ: -2 };

const GAPS: Record<ContainerSize, { col: number; aisle: number; block: number }> = {
  '20ft': { col: 0.8, aisle: 5.5, block: 1.2 },
  '40ft': { col: 1.0, aisle: 5.5, block: 1.2 },
  pallet: { col: 0.4, aisle: 3.4, block: 1.0 },
};

export function zoneExtent(zone: ZoneDef) {
  const d = CARGO_DIMS[zone.size];
  const g = GAPS[zone.size];
  const width = zone.columns * d.l + (zone.columns - 1) * g.col;
  const depth = zone.blocks * (2 * d.w + g.aisle) + (zone.blocks - 1) * g.block;
  return {
    minX: zone.origin.x,
    maxX: zone.origin.x + width,
    minZ: zone.origin.z,
    maxZ: zone.origin.z + depth,
    width,
    depth,
  };
}

const pad2 = (n: number) => String(n).padStart(2, '0');

export function slotId(zoneId: string, bay: number, tier: number) {
  return `${zoneId}-${pad2(bay)}-${pad2(tier)}`;
}

/** Every slot of a zone, ordered by bay then tier. */
export function zoneSlots(zone: ZoneDef): SlotDef[] {
  const d = CARGO_DIMS[zone.size];
  const g = GAPS[zone.size];
  const rows = zone.blocks * 2;
  const blockPitch = 2 * d.w + g.aisle + g.block;
  const out: SlotDef[] = [];
  for (let row = 0; row < rows; row++) {
    const block = Math.floor(row / 2);
    const side = row % 2; // 0 = north row (aisle to its south), 1 = south row
    const blockZ = zone.origin.z + block * blockPitch;
    const z = side === 0 ? blockZ + d.w / 2 : blockZ + d.w + g.aisle + d.w / 2;
    const aisleZ = blockZ + d.w + g.aisle / 2;
    for (let column = 0; column < zone.columns; column++) {
      const x = zone.origin.x + column * (d.l + g.col) + d.l / 2;
      const bay = row * zone.columns + column + 1;
      for (let tier = 1; tier <= zone.tiers; tier++) {
        out.push({
          id: slotId(zone.id, bay, tier),
          zoneId: zone.id,
          bay,
          tier,
          column,
          row,
          position: { x, y: (tier - 1) * d.h + d.h / 2, z },
          aisle: { x, z: aisleZ },
          // forklift faces north (-Z) to pick a north-row slot, south (+Z) for a south-row slot
          pickHeading: side === 0 ? Math.PI : 0,
        });
      }
    }
  }
  return out;
}

export const ALL_SLOTS: SlotDef[] = ZONES.flatMap(zoneSlots);
export const SLOT_BY_ID: Map<string, SlotDef> = new Map(ALL_SLOTS.map((s) => [s.id, s]));
export const ZONE_BY_ID: Map<string, ZoneDef> = new Map(ZONES.map((z) => [z.id, z]));
export const DOCK_BY_ID: Map<string, DockDef> = new Map(DOCKS.map((d) => [d.id, d]));
export const DEPARTMENT_BY_ID: Map<string, DepartmentDef> = new Map(DEPARTMENTS.map((d) => [d.id, d]));

/** Point the camera should frame for a department (building + its zones). */
export function departmentFocus(departmentId: string): Vec3 {
  const dep = DEPARTMENT_BY_ID.get(departmentId);
  if (!dep) return { x: 0, y: 0, z: -15 };
  const zones = ZONES.filter((z) => z.departmentId === departmentId).map(zoneExtent);
  const minX = Math.min(dep.building.minX, ...zones.map((z) => z.minX));
  const maxX = Math.max(dep.building.maxX, ...zones.map((z) => z.maxX));
  return { x: (minX + maxX) / 2, y: 0, z: -18 };
}

/** Where a truck stands when docked (centre of the vehicle), facing north (cab away from the door). */
export function dockedTruckPose(dockId: string) {
  const dock = DOCK_BY_ID.get(dockId);
  return { x: dock?.x ?? 0, z: DOCKED_TRUCK_Z, heading: Math.PI };
}
