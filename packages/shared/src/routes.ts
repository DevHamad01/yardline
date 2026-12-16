/**
 * Choreography: the paths trucks and forklifts take through the yard.
 * Built on MotionBuilder, used by the server simulator (to create motions) and by the client
 * (rest poses, dev previews). All traffic keeps left, as on Pakistani roads.
 */
import {
  ACCESS_X,
  CARGO_DIMS,
  DOCK_BY_ID,
  DOCKED_TRUCK_Z,
  FENCE,
  FORKLIFT_HOMES,
  LANE_Z,
  PARKING_STALLS,
  ROAD_Z,
  ZONE_BY_ID,
  dockedTruckPose,
  zoneExtent,
  type ContainerSize,
  type SlotDef,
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
export const ROAD_SPAWN_X = 210;
export const YARD_LANES = { eastbound: LANE_Z - 2, westbound: LANE_Z + 2 };
export const GATE_IN_X = ACCESS_X + 1.8;
export const GATE_OUT_X = ACCESS_X - 1.8;
export const GATE_POSE: Pose = { x: GATE_IN_X, z: FENCE.minZ + 9, heading: HEADING.south };
/** drive-through exit from the truck waiting area: north of the stalls, then down beside zone X */
export const PARKING_EXIT = { x: 70.3, z: -56 };

/** Truck geometry shared with the 3D model */
export const CHASSIS_DECK_Y = 1.29;
/** distance from the truck centre to the front of a container on the chassis */
export const CHASSIS_CARGO_FRONT = 3.85;
export const BOX_FLOOR_Y = 1.15;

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

export function truckRestPose(t: { status: TruckStatus; dockId: string | null; stallId: string | null }): Pose | null {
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
      return t.dockId ? dockedTruckPose(t.dockId) : null;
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

/** World z of the centre of a container riding on a docked truck. */
export function truckCargoZ(size: ContainerSize) {
  return DOCKED_TRUCK_Z - (CHASSIS_CARGO_FRONT - CARGO_DIMS[size].l / 2);
}

/** World z of the n-th pallet position inside a docked box truck (rear first). */
export function truckPalletZ(index: number) {
  return -2.4 - (index % 7) * 1.3;
}

// ---- trucks ----------------------------------------------------------------------------------

function truckBuilder(from: Pose) {
  return new MotionBuilder(toMotionPose(from), PROFILES.truck);
}

/** Back into a dock from the lane: the truck is already on the lane, past the dock. */
function reverseIntoDock(b: MotionBuilder, dockX: number) {
  b.wait(700).drive(
    [
      { x: dockX, z: b.pose.z },
      { x: dockX, z: DOCKED_TRUCK_Z },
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

export function truckGateToDock(dockId: string) {
  const dock = DOCK_BY_ID.get(dockId)!;
  const b = truckBuilder(GATE_POSE);
  b.drive(
    [
      { x: GATE_IN_X, z: YARD_LANES.eastbound },
      { x: dock.x + 13, z: YARD_LANES.eastbound },
    ],
    { radius: 7 },
  );
  reverseIntoDock(b, dock.x);
  return b;
}

export function truckGateToStall(stallId: string) {
  const stall = PARKING_STALLS.find((s) => s.id === stallId)!;
  const b = truckBuilder(GATE_POSE);
  b.drive(
    [
      { x: GATE_IN_X, z: YARD_LANES.eastbound },
      { x: stall.x, z: YARD_LANES.eastbound },
      { x: stall.x, z: stall.z },
    ],
    { radius: 7 },
  );
  return b;
}

export function truckStallToDock(stallId: string, dockId: string) {
  const stall = PARKING_STALLS.find((s) => s.id === stallId)!;
  const dock = DOCK_BY_ID.get(dockId)!;
  const b = truckBuilder({ x: stall.x, z: stall.z, heading: stall.heading });
  b.drive(
    [
      { x: stall.x, z: PARKING_EXIT.z },
      { x: PARKING_EXIT.x, z: PARKING_EXIT.z },
      { x: PARKING_EXIT.x, z: YARD_LANES.westbound },
      { x: dock.x - 13, z: YARD_LANES.westbound },
    ],
    { radius: 6 },
  );
  reverseIntoDock(b, dock.x);
  return b;
}

/** Dock → lane → out of the gate → public road (east). */
export function truckDeparture(dockId: string) {
  const b = truckBuilder(dockedTruckPose(dockId));
  b.drive(
    [
      { x: b.pose.x, z: YARD_LANES.westbound },
      { x: GATE_OUT_X, z: YARD_LANES.westbound },
      { x: GATE_OUT_X, z: ROAD_LANES.eastbound },
      { x: GATE_OUT_X + 26, z: ROAD_LANES.eastbound },
    ],
    { radius: 6 },
  );
  b.setProfile(PROFILES.truckRoad).drive([{ x: ROAD_SPAWN_X, z: ROAD_LANES.eastbound }]);
  return b;
}

// ---- forklifts -------------------------------------------------------------------------------
//
// HEAVY = side loader: carries a container lengthwise along its chassis and slides it sideways
// (the `shift` boom) onto a truck or into a stack; the load side is the vehicle's left-hand +X.
// LIGHT = counterbalance forklift: forks at the front, carries one pallet.
//
// Between jobs a forklift is either at home or on the yard lane; every leg starts from there.

export function forkliftBuilder(kind: ForkliftKind, from: MotionPose) {
  return new MotionBuilder(from, PROFILES[kind]);
}

const CORNER: Record<ForkliftKind, number> = { HEAVY: 3, LIGHT: 1.6 };

/** Get onto the yard lane, keeping the current north/south orientation (reverse if needed). */
function ensureLane(b: MotionBuilder) {
  if (Math.abs(b.pose.z - LANE_Z) < 0.3) return;
  const face = Math.cos(b.pose.heading) < 0 ? HEADING.north : HEADING.south;
  b.straight({ x: b.pose.x, z: LANE_Z }, face);
}

/** Lane → down a column towards the docks, arriving heading south. */
function laneToDockColumn(b: MotionBuilder, kind: ForkliftKind, x: number, z: number) {
  ensureLane(b);
  if (Math.abs(b.pose.x - x) < 1) b.straight({ x, z }, HEADING.south);
  else
    b.drive(
      [
        { x, z: LANE_Z },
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

/** Lane → zone access road → into the aisle, stopping level with the slot. */
function laneToAisle(b: MotionBuilder, kind: ForkliftKind, slot: SlotDef) {
  ensureLane(b);
  const { entryX } = aisleEnds(kind, slot);
  const pts: Vec2[] = [
    { x: entryX, z: LANE_Z },
    { x: entryX, z: slot.aisle.z },
    { x: slot.position.x, z: slot.aisle.z },
  ];
  if (Math.abs(b.pose.x - entryX) < 1) pts.shift();
  b.drive(pts, { radius: CORNER[kind] });
}

/** Carry on along the aisle to its far end, then back down to the lane. */
function aisleToLane(b: MotionBuilder, kind: ForkliftKind, slot: SlotDef) {
  const { exitX } = aisleEnds(kind, slot);
  b.drive(
    [
      { x: exitX, z: slot.aisle.z },
      { x: exitX, z: LANE_Z },
    ],
    { radius: CORNER[kind] },
  );
}

const lightPick = (slot: SlotDef): Vec2 => ({
  x: slot.position.x - Math.sin(slot.pickHeading) * LIGHT_REACH,
  z: slot.position.z - Math.cos(slot.pickHeading) * LIGHT_REACH,
});
const baseOf = (slot: SlotDef, size: ContainerSize) => slot.position.y - CARGO_DIMS[size].h / 2;

/** Where the forklift works a docked truck. */
function truckWorkPoint(kind: ForkliftKind, dockId: string, size: ContainerSize, palletIndex: number) {
  const dock = DOCK_BY_ID.get(dockId)!;
  if (kind === 'HEAVY') return { column: { x: dock.x - SIDE_REACH_TRUCK, z: truckCargoZ(size) }, pick: null };
  const z = truckPalletZ(palletIndex);
  return { column: { x: dock.x - 4.5, z }, pick: { x: dock.x - 0.65 - LIGHT_REACH, z } };
}

export interface TruckJob {
  kind: ForkliftKind;
  dockId: string;
  size: ContainerSize;
  /** pallet position inside a box truck */
  palletIndex: number;
}

/** From home/lane to a docked truck, ending engaged under the load (ready to lift it off). */
export function approachTruckToPick(b: MotionBuilder, j: TruckJob) {
  const w = truckWorkPoint(j.kind, j.dockId, j.size, j.palletIndex);
  laneToDockColumn(b, j.kind, w.column.x, w.column.z);
  if (j.kind === 'HEAVY') {
    b.lift(CHASSIS_DECK_Y).shift(SIDE_REACH_TRUCK);
  } else {
    b.turn(HEADING.east).lift(BOX_FLOOR_Y - 0.05).straight(w.pick!, HEADING.east).lift(BOX_FLOOR_Y);
  }
  return b;
}

/** Carrying a load from home/lane to a docked truck, ending with the load set down on it. */
export function approachTruckToDrop(b: MotionBuilder, j: TruckJob) {
  const w = truckWorkPoint(j.kind, j.dockId, j.size, j.palletIndex);
  laneToDockColumn(b, j.kind, w.column.x, w.column.z);
  if (j.kind === 'HEAVY') {
    b.lift(CHASSIS_DECK_Y + HEAVY_LIFT.clear).shift(SIDE_REACH_TRUCK).lift(CHASSIS_DECK_Y);
  } else {
    b.turn(HEADING.east).lift(BOX_FLOOR_Y + LIGHT_LIFT.clear).straight(w.pick!, HEADING.east).lift(BOX_FLOOR_Y);
  }
  return b;
}

/** Leave a docked truck back to the lane; `loaded` = carrying what was just picked up. */
export function leaveTruck(b: MotionBuilder, j: TruckJob, loaded: boolean) {
  const w = truckWorkPoint(j.kind, j.dockId, j.size, j.palletIndex);
  if (j.kind === 'HEAVY') {
    if (loaded) b.lift(CHASSIS_DECK_Y + HEAVY_LIFT.clear).shift(0).lift(HEAVY_LIFT.carry);
    else b.shift(0).lift(HEAVY_LIFT.empty);
  } else {
    if (loaded) b.lift(BOX_FLOOR_Y + LIGHT_LIFT.clear);
    b.straight(w.column, HEADING.east).lift(loaded ? LIGHT_LIFT.carry : LIGHT_LIFT.empty).turn(HEADING.north);
  }
  ensureLane(b);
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
  const home = forkliftHomePose(index);
  ensureLane(b);
  if (Math.abs(b.pose.x - home.x) > 1) b.drive([{ x: home.x, z: LANE_Z }], { radius: CORNER[kind] });
  b.straight(home, home.heading);
  b.lift(kind === 'HEAVY' ? HEAVY_LIFT.empty : LIGHT_LIFT.empty);
  return b;
}
