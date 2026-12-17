/**
 * Choreography: the paths trucks and forklifts take through the yard.
 * Built on MotionBuilder, used by the server simulator (to create motions) and by the client
 * (rest poses, dev previews). All traffic keeps left, as on Pakistani roads.
 *
 * Every path works for both rows: a row is described by its lane, its building front and the
 * direction from front to lane (see layout.ts), so the north row is the south row mirrored.
 */
import {
  ACCESS_X,
  CARGO_DIMS,
  DOCK_BY_ID,
  FENCE,
  FORKLIFT_HOMES,
  LOOP_X,
  PARKING_STALLS,
  ROAD_Z,
  ROWS,
  STALL_EXIT_Z,
  ZONE_BY_ID,
  dockRow,
  dockedTruckPose,
  dockedTruckZ,
  facingBuilding,
  facingLane,
  rowOf,
  zoneExtent,
  type ContainerSize,
  type RowDef,
  type SlotDef,
  type TruckKind,
  type Vec2,
} from './layout.ts';
import { MotionBuilder, PROFILES, type MotionPose } from './motion.ts';
import type { ForkliftKind, TruckStatus } from './types.ts';

const PI = Math.PI;
export const HEADING = { north: PI, south: 0, east: PI / 2, west: -PI / 2 } as const;

export interface Pose {
  x: number;
  z: number;
  heading: number;
}

export const ROAD_LANES = { eastbound: ROAD_Z - 2.5, westbound: ROAD_Z + 2.5 };
/** where trucks appear on / vanish from the public road */
export const ROAD_SPAWN_X = 230;
/** keep left: eastbound traffic on the north half of a lane, westbound on the south half */
export const laneSides = (row: RowDef) => ({ eastbound: row.laneZ - 2, westbound: row.laneZ + 2 });
/** @deprecated south lane only */
export const YARD_LANES = laneSides(ROWS.south);
export const GATE_IN_X = ACCESS_X + 1.8;
export const GATE_OUT_X = ACCESS_X - 1.8;
export const GATE_POSE: Pose = { x: GATE_IN_X, z: FENCE.minZ + 9, heading: HEADING.south };
/** loop road at the east end: southbound on its east half, northbound on its west half */
export const LOOP_LANES = { southbound: LOOP_X + 2, northbound: LOOP_X - 2 };

/** Truck geometry shared with the 3D model */
export const CHASSIS_DECK_Y = 1.29;
/** distance from the truck centre to the front of a container on the chassis */
export const CHASSIS_CARGO_FRONT = 3.85;
export const BOX_FLOOR_Y = 1.15;
export const VAN_FLOOR_Y = 0.85;

/** Forklift reach and lift heights (metres) */
export const SIDE_REACH_TRUCK = 3.0;
export const HEAVY_LIFT = { carry: 1.6, empty: 0.6, clear: 0.35 };
export const LIGHT_REACH = 1.6;
export const LIGHT_LIFT = { carry: 0.35, empty: 0.12, clear: 0.15 };
const ZONE_ACCESS: Record<ForkliftKind, number> = { HEAVY: 3.0, LIGHT: 1.8 };

export const toMotionPose = (p: Pose, lift = 0, shift = 0): MotionPose => ({ x: p.x, z: p.z, heading: p.heading, lift, shift });

// ---- rest poses ------------------------------------------------------------------------------

/** Trucks that are physically inside the fence (or at the gate) when not animating. */
export const VISIBLE_TRUCK_STATUSES: ReadonlySet<TruckStatus> = new Set(['AT_GATE', 'WAITING', 'DOCKING', 'UNLOADING', 'LOADING', 'DEPARTING']);

export function truckRestPose(t: { status: TruckStatus; dockId: string | null; stallId: string | null; type?: TruckKind }): Pose | null {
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
    case 'DEPARTING':
      return t.dockId ? dockedTruckPose(t.dockId, t.type) : null;
    default:
      return null;
  }
}

export function forkliftHomePose(index: number): Pose {
  const h = FORKLIFT_HOMES[index % FORKLIFT_HOMES.length];
  return { x: h.x, z: h.z, heading: h.heading };
}

export function forkliftRestPose(kind: ForkliftKind, index: number): MotionPose {
  return toMotionPose(forkliftHomePose(index), kind === 'HEAVY' ? HEAVY_LIFT.empty : LIGHT_LIFT.empty);
}

/** World z of the centre of a container riding on a truck docked at `dockId`. */
export function truckCargoZ(size: ContainerSize, dockId?: string) {
  const row = dockId ? dockRow(dockId) : ROWS.south;
  // the container sits towards the cab, which points at the lane
  return dockedTruckZ(row) + row.dir * (CHASSIS_CARGO_FRONT - CARGO_DIMS[size].l / 2);
}

/** Pallet positions per vehicle (box trucks hold 7 in a row, vans 3). */
export const PALLET_SPOTS: Record<TruckKind, number> = { CONTAINER_CHASSIS: 1, BOX_TRUCK: 7, VAN: 3, TIPPER: 1 };

/** World z of the n-th pallet position inside a docked box truck or van (rear first). */
export function truckPalletZ(index: number, dockId?: string, type: TruckKind = 'BOX_TRUCK') {
  const row = dockId ? dockRow(dockId) : ROWS.south;
  const first = type === 'VAN' ? 2.0 : 2.4;
  return row.frontZ + row.dir * (first + (index % PALLET_SPOTS[type]) * 1.3);
}

// ---- trucks ----------------------------------------------------------------------------------

function truckBuilder(from: Pose) {
  return new MotionBuilder(toMotionPose(from), PROFILES.truck);
}

/** Back into a dock from the lane: the truck is already on the lane, past the dock. */
function reverseIntoDock(b: MotionBuilder, dockId: string, type: TruckKind) {
  const pose = dockedTruckPose(dockId, type);
  b.wait(700).drive(
    [
      { x: pose.x, z: b.pose.z },
      { x: pose.x, z: pose.z },
    ],
    { reverse: true, radius: 7 },
  );
}

/** Public road (east) → through the gate → stop at the gate house. */
export function truckArrival() {
  const b = new MotionBuilder(toMotionPose({ x: ROAD_SPAWN_X, z: ROAD_LANES.westbound, heading: HEADING.west }), PROFILES.truckRoad);
  b.drive([{ x: GATE_IN_X + 26, z: ROAD_LANES.westbound }]);
  b.setProfile(PROFILES.truck).drive(
    [
      { x: GATE_IN_X, z: ROAD_LANES.westbound },
      { x: GATE_IN_X, z: GATE_POSE.z },
    ],
    { radius: 6 },
  );
  return b;
}

/** Gate → down the access road → east along the dock's lane, past the dock → reverse in. */
export function truckGateToDock(dockId: string, type: TruckKind = 'CONTAINER_CHASSIS') {
  const dock = DOCK_BY_ID.get(dockId)!;
  const lane = laneSides(dockRow(dockId));
  const b = truckBuilder(GATE_POSE);
  b.drive(
    [
      { x: GATE_IN_X, z: lane.eastbound },
      { x: dock.x + 13, z: lane.eastbound },
    ],
    { radius: 7 },
  );
  reverseIntoDock(b, dockId, type);
  return b;
}

/** Gate → south lane → into a waiting stall (stalls are entered from the south lane, heading north). */
export function truckGateToStall(stallId: string) {
  const stall = PARKING_STALLS.find((s) => s.id === stallId)!;
  const lane = laneSides(ROWS.south);
  const b = truckBuilder(GATE_POSE);
  b.drive(
    [
      { x: GATE_IN_X, z: lane.eastbound },
      { x: stall.x, z: lane.eastbound },
      { x: stall.x, z: stall.z },
    ],
    { radius: 7 },
  );
  return b;
}

/**
 * Stall → drive through to the exit road north of the stalls → east to the loop road →
 * down (south row) or up (north row) to the dock's lane → west past the dock → reverse in.
 */
export function truckStallToDock(stallId: string, dockId: string, type: TruckKind = 'CONTAINER_CHASSIS') {
  const stall = PARKING_STALLS.find((s) => s.id === stallId)!;
  const dock = DOCK_BY_ID.get(dockId)!;
  const row = dockRow(dockId);
  const lane = laneSides(row);
  const loopX = row.id === 'south' ? LOOP_LANES.southbound : LOOP_LANES.northbound;
  const b = truckBuilder({ x: stall.x, z: stall.z, heading: stall.heading });
  b.drive(
    [
      { x: stall.x, z: STALL_EXIT_Z },
      { x: loopX, z: STALL_EXIT_Z },
      { x: loopX, z: lane.westbound },
      { x: dock.x - 13, z: lane.westbound },
    ],
    { radius: 6 },
  );
  reverseIntoDock(b, dockId, type);
  return b;
}

/** Dock → lane → west to the access road → north out of the gate → public road (east). */
export function truckDeparture(dockId: string, type: TruckKind = 'CONTAINER_CHASSIS') {
  const lane = laneSides(dockRow(dockId));
  const b = truckBuilder(dockedTruckPose(dockId, type));
  b.drive(
    [
      { x: b.pose.x, z: lane.westbound },
      { x: GATE_OUT_X, z: lane.westbound },
      { x: GATE_OUT_X, z: ROAD_LANES.eastbound },
      { x: GATE_OUT_X + 26, z: ROAD_LANES.eastbound },
    ],
    { radius: 6 },
  );
  b.setProfile(PROFILES.truckRoad).drive([{ x: ROAD_SPAWN_X, z: ROAD_LANES.eastbound }]);
  return b;
}

/** Tipper at the intake pit: raise the body, let the grain run out, lower it. Uses `lift` 0..1. */
export function tipperTip(dockId: string) {
  // the body rises slowly (lift 0 → 1 over ~4 s), stays up while the load runs out, then settles
  const b = new MotionBuilder(toMotionPose(dockedTruckPose(dockId, 'TIPPER')), { ...PROFILES.truck, liftSpeed: 0.25 });
  b.wait(600).lift(1).wait(4200).lift(0);
  return b;
}

/** Truck standing at a dock for `ms` (e.g. under the silo spout). */
export function truckHold(dockId: string, type: TruckKind, ms: number) {
  const b = new MotionBuilder(toMotionPose(dockedTruckPose(dockId, type)), PROFILES.truck);
  b.wait(ms);
  return b;
}

// ---- forklifts -------------------------------------------------------------------------------
//
// HEAVY = side loader: carries a container lengthwise along its chassis and slides it sideways
// (the `shift` boom) onto a truck or into a stack; the load side is the vehicle's left-hand +X.
// LIGHT = counterbalance forklift: forks at the front, carries one pallet.
//
// Between jobs a forklift is either at home or on its row's lane; every leg starts from there.

export function forkliftBuilder(kind: ForkliftKind, from: MotionPose) {
  return new MotionBuilder(from, PROFILES[kind]);
}

const CORNER: Record<ForkliftKind, number> = { HEAVY: 3, LIGHT: 1.6 };

/** Get onto the lane, keeping the current north/south orientation (reverse if needed). */
function ensureLane(b: MotionBuilder, row: RowDef) {
  if (Math.abs(b.pose.z - row.laneZ) < 0.3) return;
  const face = Math.cos(b.pose.heading) < 0 ? HEADING.north : HEADING.south;
  b.straight({ x: b.pose.x, z: row.laneZ }, face);
}

/** Lane → along a column towards the docks, arriving facing the building. */
function laneToDockColumn(b: MotionBuilder, kind: ForkliftKind, row: RowDef, x: number, z: number) {
  ensureLane(b, row);
  if (Math.abs(b.pose.x - x) < 1) b.straight({ x, z }, facingBuilding(row));
  else
    b.drive(
      [
        { x, z: row.laneZ },
        { x, z },
      ],
      { radius: CORNER[kind] },
    );
}

function aisleEnds(kind: ForkliftKind, slot: SlotDef) {
  const ext = zoneExtent(ZONE_BY_ID.get(slot.zoneId)!);
  const acc = ZONE_ACCESS[kind];
  // north-row slots are worked heading east (the side loader's load side then faces north)
  const northRow = slot.pickHeading === HEADING.north;
  return northRow ? { entryX: ext.minX - acc, exitX: ext.maxX + acc } : { entryX: ext.maxX + acc, exitX: ext.minX - acc };
}

const slotRow = (slot: SlotDef) => rowOf(ZONE_BY_ID.get(slot.zoneId)!.departmentId);

/** Lane → zone access road → into the aisle, stopping level with the slot. */
function laneToAisle(b: MotionBuilder, kind: ForkliftKind, slot: SlotDef) {
  const row = slotRow(slot);
  ensureLane(b, row);
  const { entryX } = aisleEnds(kind, slot);
  const pts: Vec2[] = [
    { x: entryX, z: row.laneZ },
    { x: entryX, z: slot.aisle.z },
    { x: slot.position.x, z: slot.aisle.z },
  ];
  if (Math.abs(b.pose.x - entryX) < 1) pts.shift();
  b.drive(pts, { radius: CORNER[kind] });
}

/** Carry on along the aisle to its far end, then back to the lane. */
function aisleToLane(b: MotionBuilder, kind: ForkliftKind, slot: SlotDef) {
  const row = slotRow(slot);
  const { exitX } = aisleEnds(kind, slot);
  b.drive(
    [
      { x: exitX, z: slot.aisle.z },
      { x: exitX, z: row.laneZ },
    ],
    { radius: CORNER[kind] },
  );
}

const lightPick = (slot: SlotDef): Vec2 => ({
  x: slot.position.x - Math.sin(slot.pickHeading) * LIGHT_REACH,
  z: slot.position.z - Math.cos(slot.pickHeading) * LIGHT_REACH,
});
const baseOf = (slot: SlotDef, size: ContainerSize) => slot.position.y - CARGO_DIMS[size].h / 2;

export interface TruckJob {
  kind: ForkliftKind;
  dockId: string;
  size: ContainerSize;
  /** pallet position inside a box truck or van */
  palletIndex: number;
  /** vehicle at the dock (pallet positions and floor height differ for vans) */
  truckType?: TruckKind;
}

/** Where the forklift works a docked truck. */
function truckWorkPoint(j: TruckJob) {
  const dock = DOCK_BY_ID.get(j.dockId)!;
  const row = dockRow(j.dockId);
  // a side loader stands beside the chassis with its load side towards it
  if (j.kind === 'HEAVY') return { column: { x: dock.x + row.dir * SIDE_REACH_TRUCK, z: truckCargoZ(j.size, j.dockId) }, pick: null };
  const z = truckPalletZ(j.palletIndex, j.dockId, j.truckType ?? 'BOX_TRUCK');
  return { column: { x: dock.x - 4.5, z }, pick: { x: dock.x - 0.65 - LIGHT_REACH, z } };
}

const floorOf = (j: TruckJob) => (j.truckType === 'VAN' ? VAN_FLOOR_Y : BOX_FLOOR_Y);

/** From home/lane to a docked truck, ending engaged under the load (ready to lift it off). */
export function approachTruckToPick(b: MotionBuilder, j: TruckJob) {
  const w = truckWorkPoint(j);
  const row = dockRow(j.dockId);
  laneToDockColumn(b, j.kind, row, w.column.x, w.column.z);
  if (j.kind === 'HEAVY') {
    b.lift(CHASSIS_DECK_Y).shift(SIDE_REACH_TRUCK);
  } else {
    const floor = floorOf(j);
    b.turn(HEADING.east).lift(floor - 0.05).straight(w.pick!, HEADING.east).lift(floor);
  }
  return b;
}

/** Carrying a load from home/lane to a docked truck, ending with the load set down on it. */
export function approachTruckToDrop(b: MotionBuilder, j: TruckJob) {
  const w = truckWorkPoint(j);
  const row = dockRow(j.dockId);
  laneToDockColumn(b, j.kind, row, w.column.x, w.column.z);
  if (j.kind === 'HEAVY') {
    b.lift(CHASSIS_DECK_Y + HEAVY_LIFT.clear).shift(SIDE_REACH_TRUCK).lift(CHASSIS_DECK_Y);
  } else {
    const floor = floorOf(j);
    b.turn(HEADING.east).lift(floor + LIGHT_LIFT.clear).straight(w.pick!, HEADING.east).lift(floor);
  }
  return b;
}

/** Leave a docked truck back to the lane; `loaded` = carrying what was just picked up. */
export function leaveTruck(b: MotionBuilder, j: TruckJob, loaded: boolean) {
  const w = truckWorkPoint(j);
  const row = dockRow(j.dockId);
  if (j.kind === 'HEAVY') {
    if (loaded) b.lift(CHASSIS_DECK_Y + HEAVY_LIFT.clear).shift(0).lift(HEAVY_LIFT.carry);
    else b.shift(0).lift(HEAVY_LIFT.empty);
  } else {
    if (loaded) b.lift(floorOf(j) + LIGHT_LIFT.clear);
    b.straight(w.column, HEADING.east).lift(loaded ? LIGHT_LIFT.carry : LIGHT_LIFT.empty).turn(facingLane(row));
  }
  ensureLane(b, row);
  return b;
}

/** From home/lane into the aisle, ending engaged with the load in `slot` (ready to lift it out). */
export function approachSlotToPick(b: MotionBuilder, kind: ForkliftKind, slot: SlotDef, size: ContainerSize) {
  laneToAisle(b, kind, slot);
  const base = baseOf(slot, size);
  if (kind === 'HEAVY') {
    b.lift(base).shift(Math.abs(slot.aisle.z - slot.position.z));
  } else {
    b.turn(slot.pickHeading).lift(Math.max(0, base - 0.05)).straight(lightPick(slot), slot.pickHeading).lift(base);
  }
  return b;
}

/** Carrying a load into the aisle, ending with it set down in `slot`. */
export function approachSlotToDrop(b: MotionBuilder, kind: ForkliftKind, slot: SlotDef, size: ContainerSize) {
  laneToAisle(b, kind, slot);
  const base = baseOf(slot, size);
  if (kind === 'HEAVY') {
    b.lift(Math.max(HEAVY_LIFT.carry, base + HEAVY_LIFT.clear))
      .shift(Math.abs(slot.aisle.z - slot.position.z))
      .lift(base);
  } else {
    b.turn(slot.pickHeading).lift(base + LIGHT_LIFT.clear).straight(lightPick(slot), slot.pickHeading).lift(base);
  }
  return b;
}

/** Leave a slot back to the lane; `loaded` = carrying what was just picked up. */
export function leaveSlot(b: MotionBuilder, kind: ForkliftKind, slot: SlotDef, size: ContainerSize, loaded: boolean) {
  const base = baseOf(slot, size);
  if (kind === 'HEAVY') {
    if (loaded) b.lift(base + HEAVY_LIFT.clear).shift(0).lift(HEAVY_LIFT.carry);
    else b.shift(0).lift(HEAVY_LIFT.empty);
  } else {
    if (loaded) b.lift(base + LIGHT_LIFT.clear);
    b.straight(slot.aisle, slot.pickHeading).lift(loaded ? LIGHT_LIFT.carry : LIGHT_LIFT.empty);
  }
  aisleToLane(b, kind, slot);
  return b;
}

/** From the lane back to the home spot, reversing in so it faces the lane. */
export function returnHome(b: MotionBuilder, kind: ForkliftKind, index: number) {
  const h = FORKLIFT_HOMES[index % FORKLIFT_HOMES.length];
  const row = rowOf(h.departmentId);
  const home = forkliftHomePose(index);
  ensureLane(b, row);
  if (Math.abs(b.pose.x - home.x) > 1) b.drive([{ x: home.x, z: row.laneZ }], { radius: CORNER[kind] });
  b.straight(home, home.heading);
  b.lift(kind === 'HEAVY' ? HEAVY_LIFT.empty : LIGHT_LIFT.empty);
  return b;
}
