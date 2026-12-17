/**
 * The yard simulator: keeps trucks arriving, docking, unloading, loading and leaving, and
 * forklifts moving cargo between trucks and slots. Every step is written to the database first,
 * then pushed to clients as a LiveEvent carrying the changed rows and the vehicle's motion.
 *
 * Department specifics:
 * - Grain has no forklifts: tippers tip into the intake pit and lots go to the silos by conveyor;
 *   outbound lots run from the silo spout into the truck.
 * - Bonded containers arrive under customs hold. Customs clears them after a while, or first calls
 *   some in for inspection (a forklift moves them to the inspection bay). Only cleared cargo leaves.
 *
 * Steps run one at a time on a single queue, so the database is never written concurrently.
 * State lives in the database; only in-flight timers and the last motion per vehicle are in memory.
 */
import {
  CARGO_TYPES,
  CONTAINER_TYPE_SIZE,
  DOCK_BY_ID,
  PALLET_SPOTS,
  PARKING_STALLS,
  SLOT_BY_ID,
  approachSlotToDrop,
  approachSlotToPick,
  approachTruckToDrop,
  approachTruckToPick,
  countUnits,
  forkliftBuilder,
  forkliftRestPose,
  leaveSlot,
  leaveTruck,
  returnHome,
  tipperTip,
  truckArrival,
  truckDeparture,
  truckGateToDock,
  truckGateToStall,
  truckHold,
  truckStallToDock,
  type ContainerType,
  type ForkliftKind,
  type LiveEvent,
  type Motion,
  type MotionBuilder,
  type MotionPose,
  type TruckJob,
  type TruckKind,
  type TruckType,
} from '@yardline/shared';
import type { Server as IOServer } from 'socket.io';
import type { Db } from '../db.ts';
import { rng } from '../seed/data.ts';
import { toContainer, toDock, toDriver, toForklift, toMovement, toShipment, toTruck } from '../snapshot.ts';
import {
  bayKey,
  chooseSlot,
  freeDocks,
  freeSlots,
  freeStall,
  hasInboundCargo,
  isTopOfStack,
  newInboundContainer,
  occupiedSlots,
  pendingPickups,
  planTrip,
  truckDepartment,
} from './yard.ts';

const SEC = 1000;
const MIN = 60 * SEC;
const GATE_DWELL = 4 * SEC;
const ARRIVAL_SPACING = 14 * SEC;
const RECYCLE_AFTER = 20 * SEC;
const DELIVER_AFTER = 3 * MIN;
const MAX_ACTIVE_TRUCKS = 12;
const LOW_BATTERY = 0.2;
const ARRIVAL_LEAD = truckArrival().durationMs;
/** seconds a lot takes to run from the silo spout into a truck */
const SPOUT_MS = 6 * SEC;
/** customs: chance per 5-second check that a held container is dealt with, and of inspection */
const CUSTOMS_RATE = 0.05;
const INSPECTION_SHARE = 0.4;
const INSPECTION_MS = [50 * SEC, 110 * SEC] as const;

type Logger = { info: (obj: object, msg?: string) => void; error: (obj: object, msg?: string) => void };

interface MovementInput {
  entityKind: 'container' | 'truck' | 'dock' | 'slot' | 'forklift';
  entityId: string;
  type: string;
  from?: string | null;
  to?: string | null;
  message: string;
  containerId?: string | null;
  truckId?: string | null;
}

interface EmitInput {
  movement?: MovementInput | null;
  containers?: string[];
  trucks?: string[];
  forklifts?: string[];
  docks?: (string | null | undefined)[];
  shipments?: string[];
  drivers?: string[];
  motions?: Motion[];
}

interface Job {
  type: 'unload' | 'load' | 'move';
  containerId: string;
  containerType: ContainerType;
  /** truck jobs only */
  truckId: string | null;
  dockId: string | null;
  truckType: TruckKind | null;
  /** move jobs only: where it goes, and why */
  toSlotId?: string;
  reason?: 'inspection' | 'request';
  kind: ForkliftKind;
  departmentId: string;
}

/** A container someone wants moved to another slot (customs inspection, or a request from the UI). */
export interface MoveRequest {
  containerId: string;
  toSlotId: string;
  reason: 'inspection' | 'request';
}

export class Simulator {
  private queue: Promise<unknown> = Promise.resolve();
  private seq = 0;
  private ticks = 0;
  private readonly motions = new Map<string, Motion>();
  /** vehicles with a scheduled step pending (moving or working) */
  private readonly busy = new Set<string>();
  /** slotId → containerId on its way there */
  private readonly reserved = new Map<string, string>();
  /** forklift id → job in progress */
  private readonly working = new Map<string, Job>();
  /** trucks being worked by the grain conveyor */
  private readonly conveying = new Set<string>();
  /** containers waiting for a forklift to move them, by container id */
  private readonly moves = new Map<string, MoveRequest>();
  /** container id → when its customs inspection started */
  private readonly inspections = new Map<string, number>();
  /** truck id → number of containers it had when its unloading/loading phase started */
  private readonly jobTotals = new Map<string, number>();
  private readonly timers = new Set<ReturnType<typeof setTimeout>>();
  private interval: ReturnType<typeof setInterval> | null = null;
  private gateFreeAt = 0;
  private forkliftOrder: string[] = [];
  private readonly r = rng(Date.now() % 2_147_483_647);

  constructor(
    private readonly db: Db,
    private readonly io: IOServer,
    private readonly log: Logger,
  ) {}

  /** Latest motion per vehicle, for snapshots (a finished one still tells where the vehicle is). */
  motionList() {
    return [...this.motions.values()];
  }

  get lastSeq() {
    return this.seq;
  }

  async start() {
    await this.run(() => this.recover());
    this.interval = setInterval(() => void this.run(() => this.tick()), SEC);
    this.log.info({}, 'yard simulator running');
  }

  stop() {
    if (this.interval) clearInterval(this.interval);
    for (const t of this.timers) clearTimeout(t);
    this.timers.clear();
  }

  // ---- plumbing ------------------------------------------------------------------------------

  /** Run a step on the simulator's queue (also used by the API for user actions). */
  run<T>(fn: () => Promise<T>): Promise<T | undefined> {
    const p = this.queue.then(fn).catch((err: unknown) => {
      this.log.error({ err }, 'simulator step failed');
      return undefined;
    });
    this.queue = p;
    return p;
  }

  private later(ms: number, fn: () => Promise<void>) {
    const t = setTimeout(() => {
      this.timers.delete(t);
      void this.run(fn);
    }, Math.max(0, ms));
    this.timers.add(t);
  }

  private motion(b: MotionBuilder, kind: Motion['entityKind'], id: string): Motion {
    const m = b.build({ id: `${kind}-${id}-${Date.now()}`, entityKind: kind, entityId: id, startAt: Date.now() + 60 });
    this.motions.set(`${kind}:${id}`, m);
    return m;
  }

  private forkliftPose(id: string, kind: ForkliftKind): MotionPose {
    const m = this.motions.get(`forklift:${id}`);
    return m ? { ...m.end } : forkliftRestPose(kind, Math.max(0, this.forkliftOrder.indexOf(id)));
  }

  async emit(e: EmitInput) {
    const db = this.db;
    const [movement, containers, trucks, forklifts, docks, shipments, drivers] = await Promise.all([
      e.movement ? db.movement.create({ data: { ...e.movement, at: new Date() } }) : null,
      e.containers?.length ? db.container.findMany({ where: { id: { in: e.containers } } }) : [],
      e.trucks?.length ? db.truck.findMany({ where: { id: { in: e.trucks } } }) : [],
      e.forklifts?.length ? db.forklift.findMany({ where: { id: { in: e.forklifts } } }) : [],
      e.docks?.length
        ? db.dock.findMany({ where: { id: { in: e.docks.filter((d): d is string => !!d) } }, include: { truck: { select: { id: true } } } })
        : [],
      e.shipments?.length ? db.shipment.findMany({ where: { id: { in: e.shipments } } }) : [],
      e.drivers?.length ? db.driver.findMany({ where: { id: { in: e.drivers } } }) : [],
    ]);
    const ev: LiveEvent = {
      seq: ++this.seq,
      serverNow: Date.now(),
      movement: movement ? toMovement(movement) : null,
      patch: {
        containers: containers.map(toContainer),
        trucks: trucks.map(toTruck),
        forklifts: forklifts.map(toForklift),
        docks: docks.map(toDock),
        shipments: shipments.map(toShipment),
        ...(drivers.length ? { drivers: drivers.map(toDriver) } : {}),
      },
      motions: e.motions ?? [],
    };
    this.io.emit('yard:event', ev);
  }

  private async plateOf(truckId: string) {
    return (await this.db.truck.findUnique({ where: { id: truckId }, select: { plateNumber: true } }))?.plateNumber ?? truckId;
  }

  private async shipmentIds(containerIds: string[]) {
    if (!containerIds.length) return [];
    return (await this.db.shipment.findMany({ where: { containerId: { in: containerIds } }, select: { id: true } })).map((s) => s.id);
  }

  /** "MSKU 482910-3" for one unit, "3 pallets" for several */
  private describe(rows: { id: string; type: string }[]) {
    return rows.length === 1 ? rows[0].id : countUnits(rows[0]?.type ?? 'Pallet', rows.length);
  }

  // ---- recovery after a restart -------------------------------------------------------------

  /** Settle anything a previous run left half-done (in-memory timers are gone). */
  private async recover() {
    const forklifts = await this.db.forklift.findMany({ orderBy: { id: 'asc' } });
    this.forkliftOrder = forklifts.map((f) => f.id);
    const occupied = await occupiedSlots(this.db);
    for (const f of forklifts) {
      if (f.status === 'IDLE' || f.status === 'CHARGING') continue;
      if (f.containerId) {
        const c = await this.db.container.findUnique({ where: { id: f.containerId } });
        // a container left on the forks goes straight to a free slot
        if (c && !c.slotId && !c.truckId) {
          const slot = chooseSlot(c.type as ContainerType, occupied, new Set(), new Set(), this.r);
          if (slot) {
            await this.db.forklift.update({ where: { id: f.id }, data: { containerId: null } });
            await this.db.container.update({ where: { id: c.id }, data: { slotId: slot.id, status: 'STORED' } });
            occupied.set(slot.id, c.id);
          }
        }
      }
      await this.db.forklift.update({ where: { id: f.id }, data: { status: 'IDLE', containerId: null } });
    }
    // inspections in progress restart their clock
    for (const c of await this.db.container.findMany({ where: { customs: 'INSPECTION' }, select: { id: true } })) this.inspections.set(c.id, Date.now());
  }

  // ---- the heartbeat ---------------------------------------------------------------------------

  private async tick() {
    this.ticks++;
    const now = Date.now();
    const trucks = await this.db.truck.findMany({ orderBy: { updatedAt: 'asc' } });

    const takenDocks = new Set(trucks.map((t) => t.dockId).filter((d): d is string => !!d));
    const takenStalls = new Set(trucks.filter((t) => t.status === 'WAITING').map((t) => t.stallId).filter((s): s is string => !!s));
    const atGate = trucks.some((t) => t.status === 'AT_GATE' || (t.status === 'EN_ROUTE' && this.busy.has(t.id)));
    let arrivalStarted = false;
    let booked = false;
    const active = trucks.filter((t) => t.status !== 'GONE').length;

    for (const t of trucks) {
      if (this.busy.has(t.id)) continue;
      switch (t.status) {
        case 'EN_ROUTE':
          if (!arrivalStarted && !atGate && now >= this.gateFreeAt && (!t.eta || t.eta.getTime() - ARRIVAL_LEAD <= now)) {
            arrivalStarted = true;
            await this.startArrival(t.id);
          }
          break;
        case 'AT_GATE':
          await this.routeFromGate(t.id, takenDocks, takenStalls);
          break;
        case 'WAITING': {
          const dock = await this.dockFor(t.id, takenDocks);
          if (dock) {
            takenDocks.add(dock);
            await this.stallToDock(t.id, dock);
          }
          break;
        }
        case 'DOCKING':
          await this.docked(t.id);
          break;
        case 'UNLOADING':
        case 'LOADING':
          await this.checkTruckDone(t.id);
          break;
        case 'DEPARTING':
          await this.gone(t.id);
          break;
        case 'GONE':
          if (!booked && active < MAX_ACTIVE_TRUCKS && now - t.updatedAt.getTime() > RECYCLE_AFTER + (t.id.charCodeAt(t.id.length - 1) % 5) * 4 * SEC) {
            booked = true; // one booking per tick
            await this.bookTrip(t.id);
          }
          break;
      }
    }

    await this.assignJobs();
    if (this.ticks % 5 === 0) {
      await this.chargeAndDeliver();
      await this.customs();
    }
  }

  // ---- trucks ------------------------------------------------------------------------------------

  /** A free dock for this truck's department and purpose (grain receives and dispatches at different docks). */
  private async dockFor(truckId: string, takenDocks: Set<string>) {
    const dept = await truckDepartment(this.db, truckId);
    const purpose = (await hasInboundCargo(this.db, truckId)) ? 'in' : 'out';
    const docks = freeDocks(dept, takenDocks, purpose);
    return docks.length ? this.r.pick(docks).id : null;
  }

  private async startArrival(truckId: string) {
    const t = await this.db.truck.update({ where: { id: truckId }, data: { eta: new Date(Date.now() + ARRIVAL_LEAD) } });
    const m = this.motion(truckArrival(), 'truck', t.id);
    this.busy.add(t.id);
    this.gateFreeAt = Date.now() + ARRIVAL_SPACING;
    await this.emit({
      movement: { entityKind: 'truck', entityId: t.id, type: 'TRUCK_APPROACHING', from: t.origin, to: 'Gate', message: `${t.plateNumber} approaching the gate from ${t.origin}`, truckId: t.id },
      trucks: [t.id],
      motions: [m],
    });
    this.later(m.durationMs, () => this.arriveAtGate(t.id));
  }

  private async arriveAtGate(truckId: string) {
    const now = new Date();
    const t = await this.db.truck.update({ where: { id: truckId }, data: { status: 'AT_GATE', eta: now } });
    const cargo = await this.db.container.findMany({ where: { truckId, status: 'EXPECTED' } });
    await this.db.container.updateMany({ where: { truckId, status: 'EXPECTED' }, data: { status: 'ARRIVED' } });
    await this.db.shipment.updateMany({ where: { inboundTruckId: truckId, actualArrival: null }, data: { actualArrival: now } });
    const what = cargo.length ? `with ${this.describe(cargo)}` : 'to collect cargo';
    await this.emit({
      movement: { entityKind: 'truck', entityId: t.id, type: 'TRUCK_ARRIVED', from: 'Road', to: 'Gate', message: `${t.plateNumber} arrived at the gate ${what}`, truckId: t.id, containerId: cargo[0]?.id ?? null },
      trucks: [t.id],
      containers: cargo.map((c) => c.id),
      shipments: await this.shipmentIds(cargo.map((c) => c.id)),
    });
    for (const c of cargo)
      await this.emit({
        movement: { entityKind: 'container', entityId: c.id, type: 'CONTAINER_ARRIVED', from: 'Road', to: 'Gate', message: `${c.id} arrived on ${t.plateNumber}`, containerId: c.id, truckId: t.id },
      });
    this.later(GATE_DWELL, async () => {
      this.busy.delete(truckId);
    });
  }

  private async routeFromGate(truckId: string, takenDocks: Set<string>, takenStalls: Set<string>) {
    const t = await this.db.truck.findUniqueOrThrow({ where: { id: truckId } });
    const dockId = await this.dockFor(t.id, takenDocks);
    if (dockId) {
      const dock = DOCK_BY_ID.get(dockId)!;
      takenDocks.add(dockId);
      await this.db.truck.update({ where: { id: t.id }, data: { status: 'DOCKING', dockId, stallId: null } });
      const m = this.motion(truckGateToDock(dockId, t.type as TruckKind), 'truck', t.id);
      this.busy.add(t.id);
      await this.emit({
        movement: { entityKind: 'truck', entityId: t.id, type: 'TRUCK_DOCKING', from: 'Gate', to: dockId, message: `${t.plateNumber} heading to dock ${dock.label}`, truckId: t.id },
        trucks: [t.id],
        docks: [dockId],
        motions: [m],
      });
      this.later(m.durationMs, () => this.docked(t.id));
      return;
    }
    const stall = freeStall(takenStalls);
    if (!stall) return; // the waiting area is full: hold at the gate
    takenStalls.add(stall.id);
    await this.db.truck.update({ where: { id: t.id }, data: { status: 'WAITING', stallId: stall.id } });
    const m = this.motion(truckGateToStall(stall.id), 'truck', t.id);
    this.busy.add(t.id);
    await this.emit({
      movement: { entityKind: 'truck', entityId: t.id, type: 'TRUCK_WAITING', from: 'Gate', to: stall.id, message: `${t.plateNumber} waiting in ${stall.id} for a free dock`, truckId: t.id },
      trucks: [t.id],
      motions: [m],
    });
    this.later(m.durationMs, async () => {
      this.busy.delete(t.id);
    });
  }

  private async stallToDock(truckId: string, dockId: string) {
    const t = await this.db.truck.findUniqueOrThrow({ where: { id: truckId } });
    const stallId = t.stallId ?? PARKING_STALLS[0].id;
    await this.db.truck.update({ where: { id: t.id }, data: { status: 'DOCKING', dockId, stallId: null } });
    const m = this.motion(truckStallToDock(stallId, dockId, t.type as TruckKind), 'truck', t.id);
    this.busy.add(t.id);
    await this.emit({
      movement: { entityKind: 'truck', entityId: t.id, type: 'TRUCK_DOCKING', from: stallId, to: dockId, message: `${t.plateNumber} leaving ${stallId} for dock ${DOCK_BY_ID.get(dockId)?.label ?? dockId}`, truckId: t.id },
      trucks: [t.id],
      docks: [dockId],
      motions: [m],
    });
    this.later(m.durationMs, () => this.docked(t.id));
  }

  private async docked(truckId: string) {
    this.busy.delete(truckId);
    const t = await this.db.truck.findUniqueOrThrow({ where: { id: truckId } });
    if (t.status !== 'DOCKING' || !t.dockId) return;
    const cargo = await this.db.container.findMany({ where: { truckId, status: { in: ['EXPECTED', 'ARRIVED', 'UNLOADING'] } } });
    if (cargo.length) {
      await this.db.container.updateMany({ where: { id: { in: cargo.map((c) => c.id) } }, data: { status: 'UNLOADING' } });
      await this.db.truck.update({ where: { id: truckId }, data: { status: 'UNLOADING', progress: 0 } });
      this.jobTotals.set(truckId, cargo.length);
      await this.emit({
        movement: { entityKind: 'truck', entityId: t.id, type: 'TRUCK_DOCKED', from: 'Yard', to: t.dockId, message: `${t.plateNumber} docked at ${t.dockId}, unloading ${this.describe(cargo)}`, truckId: t.id, containerId: cargo[0].id },
        trucks: [t.id],
        containers: cargo.map((c) => c.id),
      });
      if (this.isConveyor(cargo[0].type)) await this.conveyorUnload(truckId);
      return;
    }
    await this.startLoadingOrLeave(truckId, 'docked');
  }

  private isConveyor(type: string) {
    return CARGO_TYPES[type as ContainerType]?.handler === 'CONVEYOR';
  }

  private async startLoadingOrLeave(truckId: string, why: 'docked' | 'unloaded') {
    const t = await this.db.truck.findUniqueOrThrow({ where: { id: truckId } });
    const pickups = await this.db.container.findMany({ where: { slotId: { not: null }, shipments: { some: { outboundTruckId: truckId, actualDeparture: null } } } });
    if (pickups.length) {
      await this.db.truck.update({ where: { id: truckId }, data: { status: 'LOADING', progress: 0 } });
      this.jobTotals.set(truckId, pickups.length);
      await this.emit({
        movement: {
          entityKind: 'truck',
          entityId: t.id,
          type: why === 'docked' ? 'TRUCK_DOCKED' : 'TRUCK_LOADING',
          from: why === 'docked' ? 'Yard' : null,
          to: t.dockId,
          message: `${t.plateNumber} ${why === 'docked' ? `docked at ${t.dockId}, ` : ''}loading ${this.describe(pickups)}`,
          truckId: t.id,
        },
        trucks: [t.id],
      });
      if (this.isConveyor(pickups[0].type)) await this.conveyorLoad(truckId);
      return;
    }
    await this.depart(truckId);
  }

  /** Unloading/loading finished? Then move on. */
  private async checkTruckDone(truckId: string) {
    const t = await this.db.truck.findUniqueOrThrow({ where: { id: truckId } });
    const inFlight = [...this.working.values()].some((j) => j.truckId === truckId) || this.conveying.has(truckId);
    if (inFlight) return;
    if (t.status === 'UNLOADING') {
      const left = await this.db.container.findMany({ where: { truckId, status: { in: ['ARRIVED', 'UNLOADING', 'EXPECTED'] } } });
      if (!left.length) await this.startLoadingOrLeave(truckId, 'unloaded');
      // after a restart the conveyor has to pick up where it left off
      else if (this.isConveyor(left[0].type)) await this.conveyorUnload(truckId);
    } else if (t.status === 'LOADING') {
      const left = await this.db.container.findMany({ where: { slotId: { not: null }, shipments: { some: { outboundTruckId: truckId, actualDeparture: null } } } });
      if (!left.length) await this.depart(truckId);
      else if (this.isConveyor(left[0].type)) await this.conveyorLoad(truckId);
    }
  }

  private async updateProgress(truckId: string) {
    const t = await this.db.truck.findUniqueOrThrow({ where: { id: truckId } });
    const total = this.jobTotals.get(truckId);
    let left = 0;
    if (t.status === 'UNLOADING') left = await this.db.container.count({ where: { truckId, status: 'UNLOADING' } });
    // loading: everything booked for this truck that isn't on it yet (still stacked or on the forks)
    else
      left = await this.db.container.count({
        where: { shipments: { some: { outboundTruckId: truckId, actualDeparture: null } }, OR: [{ truckId: null }, { truckId: { not: truckId } }] },
      });
    const denom = Math.max(total ?? 0, left, 1);
    await this.db.truck.update({ where: { id: truckId }, data: { progress: Math.min(1, 1 - left / denom) } });
  }

  private async depart(truckId: string) {
    const t = await this.db.truck.findUniqueOrThrow({ where: { id: truckId } });
    if (!t.dockId) {
      await this.gone(truckId);
      return;
    }
    const now = new Date();
    const loaded = await this.db.container.findMany({ where: { truckId, status: 'LOADING' } });
    const ids = loaded.map((c) => c.id);
    await this.db.container.updateMany({ where: { id: { in: ids } }, data: { status: 'DISPATCHED' } });
    await this.db.shipment.updateMany({ where: { containerId: { in: ids }, outboundTruckId: truckId, actualDeparture: null }, data: { actualDeparture: now } });
    // anything it was meant to collect but didn't is released
    await this.db.container.updateMany({
      where: { status: 'LOADING', slotId: { not: null }, shipments: { some: { outboundTruckId: truckId, actualDeparture: null } } },
      data: { status: 'STORED' },
    });
    await this.db.shipment.updateMany({ where: { outboundTruckId: truckId, actualDeparture: null }, data: { outboundTruckId: null } });
    // a truck that came to collect heads for its cargo's destination
    const destination = t.destination === 'Yardline Hub' && loaded.length ? loaded[0].destination : t.destination;
    await this.db.truck.update({ where: { id: truckId }, data: { status: 'DEPARTING', progress: 1, destination } });
    t.destination = destination;
    this.jobTotals.delete(truckId);
    const m = this.motion(truckDeparture(t.dockId, t.type as TruckKind), 'truck', t.id);
    this.busy.add(t.id);
    await this.emit({
      movement: {
        entityKind: 'truck',
        entityId: t.id,
        type: 'TRUCK_DEPARTED',
        from: t.dockId,
        to: t.destination,
        message: ids.length ? `${t.plateNumber} left ${t.dockId} for ${t.destination} with ${this.describe(loaded)}` : `${t.plateNumber} left ${t.dockId} empty`,
        truckId: t.id,
        containerId: ids[0] ?? null,
      },
      trucks: [t.id],
      containers: ids,
      shipments: await this.shipmentIds(ids),
      motions: [m],
    });
    for (const c of loaded)
      await this.emit({
        movement: { entityKind: 'container', entityId: c.id, type: 'CONTAINER_DISPATCHED', from: t.dockId, to: t.destination, message: `${c.id} dispatched to ${t.destination} on ${t.plateNumber}`, containerId: c.id, truckId: t.id },
      });
    this.later(m.durationMs, () => this.gone(t.id));
  }

  private async gone(truckId: string) {
    this.busy.delete(truckId);
    const t = await this.db.truck.findUniqueOrThrow({ where: { id: truckId } });
    const dockId = t.dockId;
    const leftWith = await this.db.container.findMany({ where: { truckId, status: 'DISPATCHED' }, select: { id: true } });
    await this.db.container.updateMany({ where: { truckId, status: 'DISPATCHED' }, data: { truckId: null } });
    await this.db.truck.update({ where: { id: truckId }, data: { status: 'GONE', dockId: null, stallId: null, progress: 0, eta: null } });
    await this.emit({ trucks: [truckId], docks: [dockId], containers: leftWith.map((c) => c.id) });
  }

  /** A truck that left comes back on a new trip: deliver, collect or both. */
  private async bookTrip(truckId: string) {
    const t = await this.db.truck.findUniqueOrThrow({ where: { id: truckId } });
    const locked = await this.lockedBays();
    const plan = await planTrip(this.db, t.type as TruckType, this.r, locked, new Set(this.reserved.keys()));
    const eta = new Date(Date.now() + this.r.int(25, 80) * SEC);
    await this.createTrip(t.id, plan, eta);
  }

  /** Write a planned trip: inbound containers + shipments, pickups booked onto the truck. */
  async createTrip(truckId: string, plan: { departmentId: string; origin: string; destination: string; inbound: ContainerType[]; pickups: string[] }, eta: Date) {
    const t = await this.db.truck.findUniqueOrThrow({ where: { id: truckId } });
    const created: { id: string; type: string }[] = [];
    for (const type of plan.inbound) {
      const row = await newInboundContainer(this.db, type, plan.origin, t.id, this.r);
      await this.db.container.create({ data: row });
      await this.db.shipment.create({
        data: { id: await this.newShipmentId(), containerId: row.id, inboundTruckId: t.id, origin: row.origin, destination: row.destination, plannedArrival: eta },
      });
      created.push({ id: row.id, type });
    }
    const pickupShipments: string[] = [];
    const pickedRows: { id: string; type: string }[] = [];
    for (const id of plan.pickups) {
      const s = await this.db.shipment.findFirst({ where: { containerId: id }, orderBy: { plannedArrival: 'desc' }, include: { container: { select: { type: true } } } });
      if (!s) continue;
      await this.db.shipment.update({ where: { id: s.id }, data: { outboundTruckId: t.id, plannedDeparture: new Date(eta.getTime() + 25 * MIN) } });
      pickupShipments.push(s.id);
      pickedRows.push({ id, type: s.container.type });
    }
    await this.db.truck.update({
      where: { id: t.id },
      data: { status: 'EN_ROUTE', eta, origin: plan.origin, destination: plan.destination, progress: 0, departmentId: plan.departmentId },
    });
    const parts = [created.length ? `delivering ${this.describe(created)}` : '', pickedRows.length ? `collecting ${this.describe(pickedRows)}` : ''].filter(Boolean);
    await this.emit({
      movement: { entityKind: 'truck', entityId: t.id, type: 'TRUCK_SCHEDULED', from: plan.origin, to: 'Gate', message: `${t.plateNumber} booked from ${plan.origin}: ${parts.join(', ') || 'empty run'}`, truckId: t.id },
      trucks: [t.id],
      containers: [...created.map((c) => c.id), ...plan.pickups],
      shipments: [...(await this.shipmentIds(created.map((c) => c.id))), ...pickupShipments],
    });
    for (const c of created)
      await this.emit({ movement: { entityKind: 'container', entityId: c.id, type: 'CONTAINER_EXPECTED', from: plan.origin, to: 'Yardline Hub', message: `${c.id} booked from ${plan.origin} on ${t.plateNumber}`, containerId: c.id, truckId: t.id } });
  }

  /** Next shipment number after the highest in use (SHP-240100, SHP-240101, ...). */
  private async newShipmentId() {
    const rows = await this.db.shipment.findMany({ select: { id: true } });
    const max = rows.reduce((m, r) => Math.max(m, Number(r.id.replace(/\D/g, '')) || 0), 240000);
    return `SHP-${max + 1}`;
  }

  // ---- grain: conveyor instead of forklifts ------------------------------------------------------

  /** Tip the load into the intake pit; the conveyor carries each lot up into a silo. */
  private async conveyorUnload(truckId: string) {
    if (this.conveying.has(truckId)) return;
    const t = await this.db.truck.findUniqueOrThrow({ where: { id: truckId } });
    const lots = await this.db.container.findMany({ where: { truckId, status: 'UNLOADING' } });
    if (!t.dockId || !lots.length) return;
    this.conveying.add(truckId);
    const m = this.motion(tipperTip(t.dockId), 'truck', t.id);
    await this.emit({
      movement: { entityKind: 'container', entityId: lots[0].id, type: 'CONTAINER_UNLOADING', from: t.plateNumber, to: t.dockId, message: `${t.plateNumber} tipping ${this.describe(lots)} into the intake pit at ${t.dockId}`, containerId: lots[0].id, truckId: t.id },
      trucks: [t.id],
      motions: [m],
    });
    this.later(m.durationMs, async () => {
      const occupied = await occupiedSlots(this.db);
      for (const lot of lots) {
        const slot = chooseSlot(lot.type as ContainerType, occupied, new Set(this.reserved.keys()), new Set(), this.r);
        if (!slot) continue; // silos full: the lot stays on the truck and the conveyor tries again
        occupied.set(slot.id, lot.id);
        await this.db.container.update({ where: { id: lot.id }, data: { slotId: slot.id, status: 'STORED', truckId: null } });
        await this.emit({
          movement: { entityKind: 'container', entityId: lot.id, type: 'CONTAINER_STORED', from: t.dockId, to: slot.id, message: `${lot.id} conveyed into silo ${slot.bay} (${slot.id})`, containerId: lot.id, truckId: t.id },
          containers: [lot.id],
        });
      }
      await this.updateProgress(truckId);
      await this.emit({ trucks: [truckId] });
      this.conveying.delete(truckId);
    });
  }

  /** Run each booked lot from the silo spout into the truck, one after another. */
  private async conveyorLoad(truckId: string) {
    if (this.conveying.has(truckId)) return;
    const t = await this.db.truck.findUniqueOrThrow({ where: { id: truckId } });
    const lots = await this.db.container.findMany({ where: { slotId: { not: null }, shipments: { some: { outboundTruckId: truckId, actualDeparture: null } } } });
    if (!t.dockId || !lots.length) return;
    this.conveying.add(truckId);
    const m = this.motion(truckHold(t.dockId, t.type as TruckKind, SPOUT_MS * lots.length), 'truck', t.id);
    await this.emit({ trucks: [t.id], motions: [m] });
    lots.forEach((lot, i) => {
      this.later(SPOUT_MS * i, async () => {
        const from = lot.slotId;
        await this.db.container.update({ where: { id: lot.id }, data: { slotId: null, status: 'LOADING' } });
        await this.emit({
          movement: { entityKind: 'container', entityId: lot.id, type: 'CONTAINER_LOADING', from, to: t.dockId, message: `${lot.id} running from the silo spout into ${t.plateNumber}`, containerId: lot.id, truckId: t.id },
          containers: [lot.id],
        });
      });
      this.later(SPOUT_MS * (i + 1), async () => {
        await this.db.container.update({ where: { id: lot.id }, data: { truckId } });
        await this.updateProgress(truckId);
        await this.emit({
          movement: { entityKind: 'container', entityId: lot.id, type: 'CONTAINER_LOADED', from: 'Silo', to: t.plateNumber, message: `${lot.id} loaded onto ${t.plateNumber} at ${t.dockId}`, containerId: lot.id, truckId: t.id },
          containers: [lot.id],
          trucks: [truckId],
        });
        if (i === lots.length - 1) this.conveying.delete(truckId);
      });
    });
  }

  // ---- forklift jobs ---------------------------------------------------------------------------

  /** Bays with work in progress: nothing may be stacked onto or picked from them meanwhile. */
  private async lockedBays() {
    const locked = new Set<string>();
    for (const slotId of this.reserved.keys()) locked.add(bayKey(SLOT_BY_ID.get(slotId)!));
    for (const c of await pendingPickups(this.db)) locked.add(bayKey(SLOT_BY_ID.get(c.slotId!)!));
    for (const j of this.working.values()) if (j.toSlotId) locked.add(bayKey(SLOT_BY_ID.get(j.toSlotId)!));
    for (const mv of this.moves.values()) locked.add(bayKey(SLOT_BY_ID.get(mv.toSlotId)!));
    return locked;
  }

  private async openJobs(): Promise<Job[]> {
    const jobs: Job[] = [];
    const assigned = new Set([...this.working.values()].map((j) => j.containerId));
    const trucks = await this.db.truck.findMany({ where: { status: { in: ['UNLOADING', 'LOADING'] }, dockId: { not: null } } });
    for (const t of trucks) {
      const dock = DOCK_BY_ID.get(t.dockId!)!;
      const containers =
        t.status === 'UNLOADING'
          ? await this.db.container.findMany({ where: { truckId: t.id, status: 'UNLOADING' } })
          : await this.db.container.findMany({ where: { slotId: { not: null }, shipments: { some: { outboundTruckId: t.id, actualDeparture: null } } } });
      for (const c of containers) {
        const handler = CARGO_TYPES[c.type as ContainerType]?.handler ?? 'HEAVY';
        if (assigned.has(c.id) || handler === 'CONVEYOR') continue;
        jobs.push({
          type: t.status === 'UNLOADING' ? 'unload' : 'load',
          containerId: c.id,
          containerType: c.type as ContainerType,
          truckId: t.id,
          dockId: dock.id,
          truckType: t.type as TruckKind,
          kind: handler,
          departmentId: dock.departmentId,
        });
      }
    }
    // moves wait until nothing is stacked on top of the container
    if (this.moves.size) {
      const occupied = await occupiedSlots(this.db);
      for (const mv of this.moves.values()) {
        if (assigned.has(mv.containerId)) continue;
        const c = await this.db.container.findUnique({ where: { id: mv.containerId } });
        if (!c?.slotId || !isTopOfStack(c.slotId, occupied)) continue;
        const handler = CARGO_TYPES[c.type as ContainerType]?.handler;
        if (!handler || handler === 'CONVEYOR') continue;
        jobs.push({ type: 'move', containerId: c.id, containerType: c.type as ContainerType, truckId: null, dockId: null, truckType: null, toSlotId: mv.toSlotId, reason: mv.reason, kind: handler, departmentId: c.departmentId });
      }
    }
    return jobs;
  }

  /** Jobs a truck can take at once: one container per chassis, two forklifts at a box truck. */
  private truckHasRoom(job: Job) {
    if (!job.truckId) return true;
    const n = [...this.working.values()].filter((j) => j.truckId === job.truckId).length;
    return n < (job.kind === 'LIGHT' ? 2 : 1);
  }

  private async assignJobs() {
    const jobs = await this.openJobs();
    if (!jobs.length) return;
    const idle = await this.db.forklift.findMany({ where: { status: 'IDLE' }, orderBy: { battery: 'desc' } });
    for (const f of idle) {
      if (this.busy.has(f.id)) continue;
      const job = jobs.find((j) => j.kind === f.kind && j.departmentId === f.departmentId && this.truckHasRoom(j));
      if (!job) continue;
      if (await this.startJob(f.id, job)) jobs.splice(jobs.indexOf(job), 1);
    }
  }

  private async nextJobFor(forkliftId: string) {
    const f = await this.db.forklift.findUniqueOrThrow({ where: { id: forkliftId } });
    if (f.battery < LOW_BATTERY) return null;
    return (await this.openJobs()).find((j) => j.kind === f.kind && j.departmentId === f.departmentId && this.truckHasRoom(j)) ?? null;
  }

  private palletIndex(job: Job) {
    const others = [...this.working.values()].filter((j) => j.truckId === job.truckId).length;
    const spots = PALLET_SPOTS[job.truckType ?? 'BOX_TRUCK'];
    return spots >= 7 ? others * 3 + 1 : others % spots;
  }

  private async startJob(forkliftId: string, job: Job): Promise<boolean> {
    const f = await this.db.forklift.findUniqueOrThrow({ where: { id: forkliftId } });
    const kind = f.kind as ForkliftKind;
    const size = CONTAINER_TYPE_SIZE[job.containerType];

    if (job.type === 'move') return this.startMove(f.id, kind, job);

    const tj: TruckJob = { kind, dockId: job.dockId!, size, palletIndex: this.palletIndex(job), truckType: job.truckType ?? undefined };
    const plate = await this.plateOf(job.truckId!);

    if (job.type === 'unload') {
      const occupied = await occupiedSlots(this.db);
      const slot = chooseSlot(job.containerType, occupied, new Set(this.reserved.keys()), await this.lockedBays(), this.r);
      if (!slot) return false; // zone full: try again later
      this.reserved.set(slot.id, job.containerId);
      this.working.set(f.id, job);
      this.busy.add(f.id);
      const b = forkliftBuilder(kind, this.forkliftPose(f.id, kind));
      approachTruckToPick(b, tj);
      const m1 = this.motion(b, 'forklift', f.id);
      await this.db.forklift.update({ where: { id: f.id }, data: { status: 'TO_PICKUP', containerId: job.containerId } });
      await this.emit({
        movement: { entityKind: 'forklift', entityId: f.id, type: 'FORKLIFT_ASSIGNED', from: f.code, to: job.dockId, message: `${f.code} sent to ${job.dockId} to unload ${job.containerId} from ${plate}`, containerId: job.containerId, truckId: job.truckId },
        forklifts: [f.id],
        motions: [m1],
      });
      this.later(m1.durationMs, () => this.unloadPicked(f.id, job, tj, slot.id, m1));
      return true;
    }

    const c = await this.db.container.findUniqueOrThrow({ where: { id: job.containerId } });
    const slot = SLOT_BY_ID.get(c.slotId!);
    if (!slot) return false;
    this.working.set(f.id, job);
    this.busy.add(f.id);
    const b = forkliftBuilder(kind, this.forkliftPose(f.id, kind));
    approachSlotToPick(b, kind, slot, size);
    const m1 = this.motion(b, 'forklift', f.id);
    await this.db.forklift.update({ where: { id: f.id }, data: { status: 'TO_PICKUP', containerId: c.id } });
    await this.db.container.update({ where: { id: c.id }, data: { status: 'LOADING' } });
    await this.emit({
      movement: { entityKind: 'forklift', entityId: f.id, type: 'FORKLIFT_ASSIGNED', from: f.code, to: slot.id, message: `${f.code} sent to ${slot.id} to load ${c.id} onto ${plate}`, containerId: c.id, truckId: job.truckId },
      forklifts: [f.id],
      containers: [c.id],
      motions: [m1],
    });
    this.later(m1.durationMs, () => this.loadPicked(f.id, job, tj, slot.id, m1));
    return true;
  }

  private async unloadPicked(forkliftId: string, job: Job, tj: TruckJob, slotId: string, prev: Motion) {
    const f = await this.db.forklift.findUniqueOrThrow({ where: { id: forkliftId } });
    const kind = f.kind as ForkliftKind;
    const size = CONTAINER_TYPE_SIZE[job.containerType];
    const slot = SLOT_BY_ID.get(slotId)!;
    await this.db.container.update({ where: { id: job.containerId }, data: { truckId: null } });
    await this.db.forklift.update({ where: { id: f.id }, data: { status: 'CARRYING' } });
    await this.updateProgress(job.truckId!);
    const b = forkliftBuilder(kind, prev.end);
    leaveTruck(b, tj, true);
    approachSlotToDrop(b, kind, slot, size);
    const m2 = this.motion(b, 'forklift', f.id);
    const plate = await this.plateOf(job.truckId!);
    await this.emit({
      movement: { entityKind: 'container', entityId: job.containerId, type: 'CONTAINER_UNLOADING', from: plate, to: f.code, message: `${f.code} lifted ${job.containerId} off ${plate} at ${job.dockId}`, containerId: job.containerId, truckId: job.truckId },
      containers: [job.containerId],
      forklifts: [f.id],
      trucks: [job.truckId!],
      motions: [m2],
    });
    this.later(m2.durationMs, () => this.unloadStored(f.id, job, slotId, m2));
  }

  private async unloadStored(forkliftId: string, job: Job, slotId: string, prev: Motion) {
    const f = await this.db.forklift.findUniqueOrThrow({ where: { id: forkliftId } });
    const kind = f.kind as ForkliftKind;
    const size = CONTAINER_TYPE_SIZE[job.containerType];
    await this.db.forklift.update({ where: { id: f.id }, data: { status: 'RETURNING', containerId: null, battery: Math.max(0, f.battery - this.r.int(2, 5) / 100) } });
    const c = await this.db.container.update({ where: { id: job.containerId }, data: { slotId, status: 'STORED' } });
    this.reserved.delete(slotId);
    this.working.delete(f.id);
    const b = forkliftBuilder(kind, prev.end);
    leaveSlot(b, kind, SLOT_BY_ID.get(slotId)!, size, false);
    const m3 = this.motion(b, 'forklift', f.id);
    const held = c.customs === 'HELD' ? ' under customs hold' : '';
    await this.emit({
      movement: { entityKind: 'container', entityId: job.containerId, type: 'CONTAINER_STORED', from: job.dockId, to: slotId, message: `${job.containerId} stored in ${slotId} by ${f.code}${held}`, containerId: job.containerId, truckId: job.truckId },
      containers: [job.containerId],
      forklifts: [f.id],
      motions: [m3],
    });
    this.later(m3.durationMs, () => this.afterJob(f.id));
  }

  private async loadPicked(forkliftId: string, job: Job, tj: TruckJob, slotId: string, prev: Motion) {
    const f = await this.db.forklift.findUniqueOrThrow({ where: { id: forkliftId } });
    const kind = f.kind as ForkliftKind;
    const size = CONTAINER_TYPE_SIZE[job.containerType];
    await this.db.container.update({ where: { id: job.containerId }, data: { slotId: null } });
    await this.db.forklift.update({ where: { id: f.id }, data: { status: 'CARRYING' } });
    await this.updateProgress(job.truckId!);
    const b = forkliftBuilder(kind, prev.end);
    leaveSlot(b, kind, SLOT_BY_ID.get(slotId)!, size, true);
    approachTruckToDrop(b, tj);
    const m2 = this.motion(b, 'forklift', f.id);
    await this.emit({
      movement: { entityKind: 'container', entityId: job.containerId, type: 'CONTAINER_LOADING', from: slotId, to: f.code, message: `${f.code} picked ${job.containerId} from ${slotId}`, containerId: job.containerId, truckId: job.truckId },
      containers: [job.containerId],
      forklifts: [f.id],
      trucks: [job.truckId!],
      motions: [m2],
    });
    this.later(m2.durationMs, () => this.loadDone(f.id, job, tj, m2));
  }

  private async loadDone(forkliftId: string, job: Job, tj: TruckJob, prev: Motion) {
    const f = await this.db.forklift.findUniqueOrThrow({ where: { id: forkliftId } });
    const kind = f.kind as ForkliftKind;
    await this.db.forklift.update({ where: { id: f.id }, data: { status: 'RETURNING', containerId: null, battery: Math.max(0, f.battery - this.r.int(2, 5) / 100) } });
    await this.db.container.update({ where: { id: job.containerId }, data: { truckId: job.truckId } });
    this.working.delete(f.id);
    await this.updateProgress(job.truckId!);
    const b = forkliftBuilder(kind, prev.end);
    leaveTruck(b, tj, false);
    const m3 = this.motion(b, 'forklift', f.id);
    const plate = await this.plateOf(job.truckId!);
    await this.emit({
      movement: { entityKind: 'container', entityId: job.containerId, type: 'CONTAINER_LOADED', from: f.code, to: plate, message: `${job.containerId} loaded onto ${plate} at ${job.dockId}`, containerId: job.containerId, truckId: job.truckId },
      containers: [job.containerId],
      forklifts: [f.id],
      trucks: [job.truckId!],
      motions: [m3],
    });
    this.later(m3.durationMs, () => this.afterJob(f.id));
  }

  // ---- slot-to-slot moves (customs inspection, user requests) -----------------------------------

  /** For operator actions: bays with work in progress, and whether a container already has a job. */
  workInProgress() {
    return this.lockedBays();
  }

  hasJob(containerId: string) {
    return this.moves.has(containerId) || [...this.working.values()].some((j) => j.containerId === containerId);
  }

  reservedSlots() {
    return new Set(this.reserved.keys());
  }

  /** Queue a move; the department's forklift picks it up when free. */
  requestMove(req: MoveRequest) {
    this.moves.set(req.containerId, req);
  }

  private async startMove(forkliftId: string, kind: ForkliftKind, job: Job): Promise<boolean> {
    const f = await this.db.forklift.findUniqueOrThrow({ where: { id: forkliftId } });
    const c = await this.db.container.findUnique({ where: { id: job.containerId } });
    const from = c?.slotId ? SLOT_BY_ID.get(c.slotId) : undefined;
    if (!c || !from || !job.toSlotId) {
      this.moves.delete(job.containerId);
      return false;
    }
    this.moves.delete(job.containerId);
    this.reserved.set(job.toSlotId, c.id);
    this.working.set(f.id, job);
    this.busy.add(f.id);
    const size = CONTAINER_TYPE_SIZE[job.containerType];
    const b = forkliftBuilder(kind, this.forkliftPose(f.id, kind));
    approachSlotToPick(b, kind, from, size);
    const m1 = this.motion(b, 'forklift', f.id);
    await this.db.forklift.update({ where: { id: f.id }, data: { status: 'TO_PICKUP', containerId: c.id } });
    const why = job.reason === 'inspection' ? 'for customs inspection' : 'as requested';
    await this.emit({
      movement: { entityKind: 'forklift', entityId: f.id, type: 'FORKLIFT_ASSIGNED', from: from.id, to: job.toSlotId, message: `${f.code} sent to move ${c.id} from ${from.id} to ${job.toSlotId} ${why}`, containerId: c.id },
      forklifts: [f.id],
      motions: [m1],
    });
    this.later(m1.durationMs, () => this.movePicked(f.id, job, from.id, m1));
    return true;
  }

  private async movePicked(forkliftId: string, job: Job, fromId: string, prev: Motion) {
    const f = await this.db.forklift.findUniqueOrThrow({ where: { id: forkliftId } });
    const kind = f.kind as ForkliftKind;
    const size = CONTAINER_TYPE_SIZE[job.containerType];
    await this.db.container.update({ where: { id: job.containerId }, data: { slotId: null } });
    await this.db.forklift.update({ where: { id: f.id }, data: { status: 'CARRYING' } });
    const b = forkliftBuilder(kind, prev.end);
    leaveSlot(b, kind, SLOT_BY_ID.get(fromId)!, size, true);
    approachSlotToDrop(b, kind, SLOT_BY_ID.get(job.toSlotId!)!, size);
    const m2 = this.motion(b, 'forklift', f.id);
    await this.emit({
      movement: { entityKind: 'container', entityId: job.containerId, type: 'CONTAINER_MOVING', from: fromId, to: job.toSlotId, message: `${f.code} lifted ${job.containerId} out of ${fromId}`, containerId: job.containerId },
      containers: [job.containerId],
      forklifts: [f.id],
      motions: [m2],
    });
    this.later(m2.durationMs, () => this.moveDone(f.id, job, fromId, m2));
  }

  private async moveDone(forkliftId: string, job: Job, fromId: string, prev: Motion) {
    const f = await this.db.forklift.findUniqueOrThrow({ where: { id: forkliftId } });
    const kind = f.kind as ForkliftKind;
    const size = CONTAINER_TYPE_SIZE[job.containerType];
    const to = job.toSlotId!;
    const inspection = job.reason === 'inspection';
    await this.db.forklift.update({ where: { id: f.id }, data: { status: 'RETURNING', containerId: null, battery: Math.max(0, f.battery - this.r.int(1, 3) / 100) } });
    await this.db.container.update({ where: { id: job.containerId }, data: { slotId: to, status: 'STORED', ...(inspection ? { customs: 'INSPECTION' } : {}) } });
    if (inspection) this.inspections.set(job.containerId, Date.now());
    this.reserved.delete(to);
    this.working.delete(f.id);
    const b = forkliftBuilder(kind, prev.end);
    leaveSlot(b, kind, SLOT_BY_ID.get(to)!, size, false);
    const m3 = this.motion(b, 'forklift', f.id);
    await this.emit({
      movement: inspection
        ? { entityKind: 'container', entityId: job.containerId, type: 'CUSTOMS_INSPECTION', from: fromId, to, message: `${job.containerId} in the customs inspection bay (${to})`, containerId: job.containerId }
        : { entityKind: 'container', entityId: job.containerId, type: 'CONTAINER_MOVED', from: fromId, to, message: `${job.containerId} moved from ${fromId} to ${to} by ${f.code}`, containerId: job.containerId },
      containers: [job.containerId],
      forklifts: [f.id],
      motions: [m3],
    });
    this.later(m3.durationMs, () => this.afterJob(f.id));
  }

  /** Straight on to the next job if there is one, otherwise back home (and charge if low). */
  private async afterJob(forkliftId: string) {
    const next = await this.nextJobFor(forkliftId);
    this.busy.delete(forkliftId);
    if (next && (await this.startJob(forkliftId, next))) return;
    const f = await this.db.forklift.findUniqueOrThrow({ where: { id: forkliftId } });
    const kind = f.kind as ForkliftKind;
    const b = forkliftBuilder(kind, this.forkliftPose(f.id, kind));
    returnHome(b, kind, Math.max(0, this.forkliftOrder.indexOf(f.id)));
    const m = this.motion(b, 'forklift', f.id);
    this.busy.add(f.id);
    await this.emit({ forklifts: [f.id], motions: [m] });
    this.later(m.durationMs, async () => {
      this.busy.delete(f.id);
      const cur = await this.db.forklift.findUniqueOrThrow({ where: { id: f.id } });
      const charging = cur.battery < LOW_BATTERY;
      await this.db.forklift.update({ where: { id: f.id }, data: { status: charging ? 'CHARGING' : 'IDLE' } });
      await this.emit({
        movement: charging
          ? { entityKind: 'forklift', entityId: f.id, type: 'FORKLIFT_CHARGING', from: null, to: null, message: `${f.code} parked to charge (${Math.round(cur.battery * 100)}%)` }
          : null,
        forklifts: [f.id],
      });
    });
  }

  // ---- customs ---------------------------------------------------------------------------------

  /** Held containers get cleared or called in for inspection; inspections finish after a while. */
  private async customs() {
    const now = Date.now();
    for (const [id, since] of this.inspections) {
      if (now - since < INSPECTION_MS[0] + (id.charCodeAt(id.length - 1) % 7) * ((INSPECTION_MS[1] - INSPECTION_MS[0]) / 7)) continue;
      this.inspections.delete(id);
      await this.clearCustoms(id, 'Inspection passed');
    }
    const held = await this.db.container.findMany({ where: { customs: 'HELD', status: 'STORED', slotId: { not: null } } });
    if (!held.length) return;
    const occupied = await occupiedSlots(this.db);
    const locked = await this.lockedBays();
    for (const c of held) {
      if (this.moves.has(c.id) || this.r.next() > CUSTOMS_RATE) continue;
      const bay = this.r.next() < INSPECTION_SHARE ? freeSlots('I', occupied, new Set(this.reserved.keys()), locked)[0] : undefined;
      if (bay && isTopOfStack(c.slotId!, occupied)) {
        this.requestMove({ containerId: c.id, toSlotId: bay.id, reason: 'inspection' });
        locked.add(bayKey(bay));
        await this.emit({
          movement: { entityKind: 'container', entityId: c.id, type: 'CUSTOMS_CALLED', from: c.slotId, to: bay.id, message: `Customs called ${c.id} in for inspection`, containerId: c.id },
        });
      } else await this.clearCustoms(c.id, 'Documents accepted');
    }
  }

  /** Mark a bonded container as cleared (also used by the "Release hold" action). */
  async clearCustoms(containerId: string, why = 'Released') {
    const c = await this.db.container.findUnique({ where: { id: containerId } });
    if (!c || c.customs === 'CLEARED' || c.customs === null) return false;
    await this.db.container.update({ where: { id: containerId }, data: { customs: 'CLEARED' } });
    this.inspections.delete(containerId);
    if (this.moves.get(containerId)?.reason === 'inspection') this.moves.delete(containerId);
    await this.emit({
      movement: { entityKind: 'container', entityId: containerId, type: 'CUSTOMS_CLEARED', from: 'Customs', to: c.slotId, message: `${containerId} cleared by customs (${why.toLowerCase()})`, containerId },
      containers: [containerId],
    });
    return true;
  }

  // ---- slow housekeeping (every 5 s) --------------------------------------------------------------

  private async chargeAndDeliver() {
    const charging = await this.db.forklift.findMany({ where: { status: 'CHARGING' } });
    for (const f of charging) {
      const battery = Math.min(1, f.battery + 0.03);
      const done = battery >= 0.95;
      await this.db.forklift.update({ where: { id: f.id }, data: { battery, status: done ? 'IDLE' : 'CHARGING' } });
      await this.emit({
        movement: done ? { entityKind: 'forklift', entityId: f.id, type: 'FORKLIFT_CHARGED', message: `${f.code} charged and back on duty` } : null,
        forklifts: [f.id],
      });
    }
    const due = await this.db.shipment.findMany({
      where: { actualDeparture: { lt: new Date(Date.now() - DELIVER_AFTER) }, deliveredAt: null, container: { status: 'DISPATCHED' } },
      include: { container: true },
      take: 3,
    });
    for (const s of due) {
      await this.db.shipment.update({ where: { id: s.id }, data: { deliveredAt: new Date() } });
      await this.db.container.update({ where: { id: s.containerId }, data: { status: 'DELIVERED', truckId: null } });
      await this.emit({
        movement: { entityKind: 'container', entityId: s.containerId, type: 'CONTAINER_DELIVERED', from: 'Road', to: s.destination, message: `${s.containerId} delivered in ${s.destination}`, containerId: s.containerId, truckId: s.outboundTruckId },
        containers: [s.containerId],
        shipments: [s.id],
      });
    }
  }
}
