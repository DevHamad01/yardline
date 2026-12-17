/**
 * Campus layout: the single source of truth for where everything sits.
 * Units are metres. +X = east, +Z = south, Y = up.
 *
 * Two rows of departments face each other across a central storage strip:
 *
 *   z = -172  public road (east–west), gate in the north fence at x = ACCESS_X
 *   z = -156…-130  NORTH row buildings, dock doors face south
 *   z = -110  north truck lane
 *   z = -102…-69   storage zones of the north row
 *   z = -65   median
 *   z = -61…-28    storage zones of the south row
 *   z =  -20  south truck lane
 *   z =   0…28  SOUTH row buildings, dock doors face north
 *
 * An access road runs down the west edge from the gate to both lanes, and a loop road joins
 * the lanes at the east end. The truck waiting area sits at the east end of the median.
 *
 * Adding a department = one DEPARTMENTS entry + its zones + docks (+ a building style).
 */

export type ContainerSize = '20ft' | '40ft' | 'pallet' | 'bulk';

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
  // one silo level; lots are not drawn as boxes
  bulk: { l: 8, h: 2.4, w: 8 },
};

// ---- rows ---------------------------------------------------------------------------------------

export type RowId = 'south' | 'north';

export interface RowDef {
  id: RowId;
  /** centre line of the truck lane that serves this row */
  laneZ: number;
  /** z of the building fronts (dock doors) */
  frontZ: number;
  /** direction from the building front towards the lane: -1 = north (south row), +1 = south (north row) */
  dir: 1 | -1;
}

export const ROWS: Record<RowId, RowDef> = {
  south: { id: 'south', laneZ: -20, frontZ: 0, dir: -1 },
  north: { id: 'north', laneZ: -110, frontZ: -130, dir: 1 },
};

export const MEDIAN_Z = -65;
export const LANE_WIDTH = 8;

/** Heading (rotation around Y) that faces the lane from the building front, and the reverse. */
export const facingLane = (row: RowDef) => (row.dir < 0 ? Math.PI : 0);
export const facingBuilding = (row: RowDef) => (row.dir < 0 ? 0 : Math.PI);

// ---- roads, fence, gate -------------------------------------------------------------------------

export const ROAD_Z = -172;
export const ROAD_WIDTH = 10;
export const FENCE = { minX: -112, maxX: 132, minZ: -162, maxZ: 36 };
/** access road from the gate down the west edge to both lanes */
export const ACCESS_X = -103;
export const GATE_WIDTH = 10;
/** loop road joining the two lanes at the east end */
export const LOOP_X = 124;

/** @deprecated single-lane layout; use ROWS.south */
export const LANE_Z = ROWS.south.laneZ;
/** @deprecated single-row layout; use ROWS.south */
export const BUILDING_FRONT_Z = ROWS.south.frontZ;

// ---- departments --------------------------------------------------------------------------------

export type BuildingStyle = 'sawtooth' | 'flat' | 'canopy' | 'customs' | 'depot' | 'hazmat' | 'pharma' | 'parcels' | 'silo';

export interface DepartmentDef {
  id: string;
  name: string;
  short: string;
  style: BuildingStyle;
  row: RowId;
  /** one line for the UI */
  blurb: string;
  /** building footprint (derived from row, x range and depth) */
  building: { minX: number; maxX: number; minZ: number; maxZ: number; height: number };
}

function dept(id: string, name: string, short: string, style: BuildingStyle, rowId: RowId, minX: number, maxX: number, depth: number, height: number, blurb: string): DepartmentDef {
  const row = ROWS[rowId];
  const minZ = row.dir < 0 ? row.frontZ : row.frontZ - depth;
  return { id, name, short, style, row: rowId, blurb, building: { minX, maxX, minZ, maxZ: minZ + depth, height } };
}

export const DEPARTMENTS: DepartmentDef[] = [
  // south row (doors face north), west → east
  dept('dry', 'Dry Storage', 'DRY', 'sawtooth', 'south', -96, -32, 28, 9, '20ft and 40ft dry containers'),
  dept('cold', 'Cold Chain', 'COLD', 'flat', 'south', -20, 18, 26, 8, 'Refrigerated containers'),
  dept('xdock', 'Cross-Dock', 'XDK', 'canopy', 'south', 30, 84, 24, 7.5, 'Pallets in, pallets out, same day'),
  dept('grain', 'Bulk / Grain', 'GRN', 'silo', 'south', 90, 118, 28, 7, 'Wheat, rice and sugar in silos'),
  // north row (doors face south), west → east
  dept('bonded', 'Bonded / Customs', 'BND', 'customs', 'north', -96, -54, 26, 8.5, 'Imports held until customs clears them'),
  dept('empty', 'Empty Depot', 'EMP', 'depot', 'north', -44, -6, 20, 6, 'Empty containers waiting for reuse'),
  dept('hazmat', 'Hazmat', 'HAZ', 'hazmat', 'north', 4, 34, 22, 7, 'Chemicals, gas cylinders, batteries'),
  dept('pharma', 'Pharma', 'PHM', 'pharma', 'north', 44, 74, 24, 8, 'Medicines at 2–8 °C'),
  dept('parcels', 'Parcels', 'PCL', 'parcels', 'north', 84, 116, 22, 7, 'E-commerce parcels for city delivery'),
];

export const DEPARTMENT_BY_ID: Map<string, DepartmentDef> = new Map(DEPARTMENTS.map((d) => [d.id, d]));
export const rowOf = (departmentId: string): RowDef => ROWS[DEPARTMENT_BY_ID.get(departmentId)?.row ?? 'south'];

// ---- storage zones ------------------------------------------------------------------------------

export interface ZoneDef {
  id: string;
  name: string;
  departmentId: string;
  size: ContainerSize;
  reefer?: boolean;
  /** customs inspection bay */
  inspection?: boolean;
  /** north-west corner of the zone pad */
  origin: Vec2;
  columns: number;
  /** a block = row | aisle | row */
  blocks: number;
  tiers: number;
  /** bulk zones: silo centres (each silo holds `tiers` lots) */
  silos?: Vec2[];
}

/** north-row zones end here on their median side */
const NORTH_ZONE_Z = -102.5;

export const ZONES: ZoneDef[] = [
  // south row
  { id: 'A', name: 'Zone A · 40ft dry', departmentId: 'dry', size: '40ft', origin: { x: -96, z: -61 }, columns: 2, blocks: 3, tiers: 3 },
  { id: 'B', name: 'Zone B · 20ft dry', departmentId: 'dry', size: '20ft', origin: { x: -64, z: -61 }, columns: 4, blocks: 3, tiers: 3 },
  { id: 'R', name: 'Zone R · reefers', departmentId: 'cold', size: '20ft', reefer: true, origin: { x: -20, z: -61 }, columns: 5, blocks: 3, tiers: 2 },
  { id: 'X', name: 'Zone X · pallets', departmentId: 'xdock', size: 'pallet', origin: { x: 30, z: -61 }, columns: 24, blocks: 5, tiers: 2 },
  {
    id: 'G',
    name: 'Silos G · grain',
    departmentId: 'grain',
    size: 'bulk',
    origin: { x: 93, z: 6 },
    columns: 4,
    blocks: 1,
    tiers: 6,
    silos: [
      { x: 98, z: 11 },
      { x: 110, z: 11 },
      { x: 98, z: 22 },
      { x: 110, z: 22 },
    ],
  },
  // north row
  { id: 'K', name: 'Zone K · bonded', departmentId: 'bonded', size: '20ft', origin: { x: -96, z: NORTH_ZONE_Z }, columns: 4, blocks: 3, tiers: 3 },
  { id: 'I', name: 'Customs inspection', departmentId: 'bonded', size: '20ft', inspection: true, origin: { x: -63, z: NORTH_ZONE_Z }, columns: 2, blocks: 1, tiers: 1 },
  { id: 'E', name: 'Zone E · empties', departmentId: 'empty', size: '20ft', origin: { x: -44, z: NORTH_ZONE_Z }, columns: 5, blocks: 2, tiers: 5 },
  { id: 'H', name: 'Zone H · hazmat', departmentId: 'hazmat', size: 'pallet', origin: { x: 6, z: NORTH_ZONE_Z }, columns: 12, blocks: 3, tiers: 2 },
  { id: 'M', name: 'Zone M · pharma', departmentId: 'pharma', size: 'pallet', reefer: true, origin: { x: 46, z: NORTH_ZONE_Z }, columns: 12, blocks: 3, tiers: 2 },
  { id: 'P', name: 'Zone P · parcels', departmentId: 'parcels', size: 'pallet', origin: { x: 86, z: NORTH_ZONE_Z }, columns: 14, blocks: 3, tiers: 2 },
];

// ---- docks --------------------------------------------------------------------------------------

/** door = dock door with shelter, bay = open truck bay, pit = grain intake pit, spout = silo loadout */
export type DockKind = 'door' | 'bay' | 'pit' | 'spout';

export interface DockDef {
  id: string;
  label: string;
  departmentId: string;
  x: number;
  kind: DockKind;
  /** docks that only receive ('in') or only dispatch ('out'); default both */
  purpose?: 'in' | 'out';
}

const door = (id: string, departmentId: string, x: number, kind: DockKind = 'door', purpose?: 'in' | 'out'): DockDef => ({ id, label: id, departmentId, x, kind, purpose });

export const DOCKS: DockDef[] = [
  door('D1', 'dry', -86),
  door('D2', 'dry', -72),
  door('D3', 'dry', -58),
  door('D4', 'dry', -44),
  door('C1', 'cold', -10),
  door('C2', 'cold', 8),
  door('X1', 'xdock', 40),
  door('X2', 'xdock', 57),
  door('X3', 'xdock', 74),
  door('G1', 'grain', 98, 'pit', 'in'),
  door('G2', 'grain', 111, 'spout', 'out'),
  door('B1', 'bonded', -88),
  door('B2', 'bonded', -76),
  door('B3', 'bonded', -64),
  door('E1', 'empty', -34, 'bay'),
  door('E2', 'empty', -18, 'bay'),
  door('H1', 'hazmat', 12),
  door('H2', 'hazmat', 26),
  door('M1', 'pharma', 52),
  door('M2', 'pharma', 66),
  door('V1', 'parcels', 91),
  door('V2', 'parcels', 101),
  door('V3', 'parcels', 111),
];

export const DOCK_BY_ID: Map<string, DockDef> = new Map(DOCKS.map((d) => [d.id, d]));
export const dockRow = (dockId: string): RowDef => rowOf(DOCK_BY_ID.get(dockId)?.departmentId ?? 'dry');

// ---- vehicles -----------------------------------------------------------------------------------

/** Overall length of each truck type (metres). */
export const TRUCK_LENGTHS = { CONTAINER_CHASSIS: 13.2, BOX_TRUCK: 13.2, VAN: 7.4, TIPPER: 10 } as const;
export type TruckKind = keyof typeof TRUCK_LENGTHS;
export const TRUCK_LENGTH = TRUCK_LENGTHS.CONTAINER_CHASSIS;
/** gap between a docked truck's tail and the dock door */
export const DOCK_GAP = 1.2;

/** z of a docked truck's centre (tail against the door), for a row and truck type */
export function dockedTruckZ(row: RowDef, type: TruckKind = 'CONTAINER_CHASSIS') {
  return row.frontZ + row.dir * (DOCK_GAP + TRUCK_LENGTHS[type] / 2);
}
/** @deprecated south row, full-length truck */
export const DOCKED_TRUCK_Z = dockedTruckZ(ROWS.south);

/** Where a truck stands when docked (centre of the vehicle), cab towards the lane. */
export function dockedTruckPose(dockId: string, type: TruckKind = 'CONTAINER_CHASSIS') {
  const dock = DOCK_BY_ID.get(dockId);
  const row = dockRow(dockId);
  return { x: dock?.x ?? 0, z: dockedTruckZ(row, type), heading: facingLane(row) };
}

/** Waiting area for trucks queued for a dock, at the east end of the median. Stalls face north. */
export const PARKING_STALLS = Array.from({ length: 6 }, (_, i) => ({
  id: `W${i + 1}`,
  x: 83 + i * 5.2,
  z: -40,
  heading: Math.PI,
}));
export const PARKING_AREA = { minX: 79.5, maxX: 112.5, minZ: -50, maxZ: -30 };
/** trucks leave the waiting area northwards, then east along this line to the loop road */
export const STALL_EXIT_Z = -57;

/**
 * Standby spots for forklifts: in the gaps between dock bays of their department, facing the lane.
 * Forklift N (sorted by id) owns FORKLIFT_HOMES[N].
 */
const home = (departmentId: string, x: number) => {
  const row = rowOf(departmentId);
  return { departmentId, x, z: row.frontZ + row.dir * 6, heading: facingLane(row) };
};
export const FORKLIFT_HOMES = [
  home('dry', -79),
  home('dry', -65),
  home('cold', -1),
  home('xdock', 48.5),
  home('xdock', 65.5),
  home('xdock', 81),
  home('bonded', -82),
  home('bonded', -70),
  home('empty', -26),
  home('hazmat', 19),
  home('pharma', 59),
  home('parcels', 96),
  home('parcels', 106),
];

// ---- slots --------------------------------------------------------------------------------------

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

const GAPS: Record<ContainerSize, { col: number; aisle: number; block: number }> = {
  '20ft': { col: 0.8, aisle: 5.5, block: 1.2 },
  '40ft': { col: 1.0, aisle: 5.5, block: 1.2 },
  pallet: { col: 0.4, aisle: 3.4, block: 1.0 },
  bulk: { col: 0, aisle: 0, block: 0 },
};

export function zoneExtent(zone: ZoneDef) {
  if (zone.silos) {
    const xs = zone.silos.map((s) => s.x);
    const zs = zone.silos.map((s) => s.z);
    const r = SILO_RADIUS;
    return { minX: Math.min(...xs) - r, maxX: Math.max(...xs) + r, minZ: Math.min(...zs) - r, maxZ: Math.max(...zs) + r, width: Math.max(...xs) - Math.min(...xs) + 2 * r, depth: Math.max(...zs) - Math.min(...zs) + 2 * r };
  }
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

export const SILO_RADIUS = 4.6;
export const SILO_HEIGHT = 17;

const pad2 = (n: number) => String(n).padStart(2, '0');

export function slotId(zoneId: string, bay: number, tier: number) {
  return `${zoneId}-${pad2(bay)}-${pad2(tier)}`;
}

/** Every slot of a zone, ordered by bay then tier. */
export function zoneSlots(zone: ZoneDef): SlotDef[] {
  if (zone.silos) {
    // a silo is a bay; its levels are tiers
    return zone.silos.flatMap((s, i) =>
      Array.from({ length: zone.tiers }, (_, k) => ({
        id: slotId(zone.id, i + 1, k + 1),
        zoneId: zone.id,
        bay: i + 1,
        tier: k + 1,
        column: i,
        row: 0,
        position: { x: s.x, y: 1.5 + ((k + 0.5) * (SILO_HEIGHT - 3)) / zone.tiers, z: s.z },
        aisle: { x: s.x, z: s.z },
        pickHeading: 0,
      })),
    );
  }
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

/** Point the camera should frame for a department (building + its zones). */
export function departmentFocus(departmentId: string): Vec3 {
  const dep = DEPARTMENT_BY_ID.get(departmentId);
  if (!dep) return { x: 0, y: 0, z: MEDIAN_Z };
  const row = ROWS[dep.row];
  const zones = ZONES.filter((z) => z.departmentId === departmentId && !z.silos).map(zoneExtent);
  const minX = Math.min(dep.building.minX, ...zones.map((z) => z.minX));
  const maxX = Math.max(dep.building.maxX, ...zones.map((z) => z.maxX));
  // just inside the dock face: the building sits mid-screen, clear of the stat cards
  return { x: (minX + maxX) / 2, y: 0, z: row.frontZ - row.dir * 6 };
}

/** Which side the camera should look from to see a row's dock fronts. */
export const rowView = (row: RowId): 'ne' | 'sw' => (row === 'north' ? 'sw' : 'ne');
