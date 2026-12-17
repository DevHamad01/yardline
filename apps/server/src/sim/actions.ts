/**
 * Operator actions from the UI: release a customs hold, move a container, book a shipment,
 * add a truck. Every action runs on the simulator's queue so it never races a forklift or a
 * truck, checks the yard as it is at that moment, and is logged and pushed like any other event.
 */
import {
  CARGO_TYPES,
  DEPARTMENTS,
  DEPARTMENT_BY_ID,
  SLOT_BY_ID,
  TRUCK_CAPACITY,
  ZONE_BY_ID,
  type ActionResult,
  type AddTruckInput,
  type BookShipmentInput,
  type BookingOptions,
  type ContainerType,
  type DepartmentBooking,
  type MoveOptions,
  type TruckType,
} from '@yardline/shared';
import type { Db } from '../db.ts';
import { CITIES_INBOUND, CITIES_OUTBOUND, COMPANIES, licenseId, plate, rng } from '../seed/data.ts';
import type { Simulator } from './simulator.ts';
import { bayKey, freeSlots, isTopOfStack, occupiedSlots, pendingPickups } from './yard.ts';

const MIN = 60_000;
const r = rng(Date.now() % 2_147_483_647);
const fail = (error: string): ActionResult => ({ ok: false, error });

const TRUCK_TYPES: TruckType[] = ['CONTAINER_CHASSIS', 'BOX_TRUCK', 'VAN', 'TIPPER'];
const typesOf = (departmentId: string) => (Object.keys(CARGO_TYPES) as ContainerType[]).filter((t) => CARGO_TYPES[t].departmentId === departmentId);
const truckTypeOf = (departmentId: string): TruckType => CARGO_TYPES[typesOf(departmentId)[0]].truck;
const GRAIN_ORIGINS = ['Okara, PK', 'Sahiwal, PK', 'Bahawalpur, PK', 'Sheikhupura, PK', 'Hafizabad, PK', 'Sargodha, PK'];

export class Actions {
  constructor(
    private readonly db: Db,
    private readonly sim: Simulator,
  ) {}

  /** Runs on the simulator queue; a crash inside comes back as an error, not a hang. */
  private async queued<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
    return (await this.sim.run(fn)) ?? fallback;
  }

  // ---- customs -------------------------------------------------------------------------------

  releaseHold(containerId: string) {
    return this.queued(async (): Promise<ActionResult> => {
      const c = await this.db.container.findUnique({ where: { id: containerId } });
      if (!c) return fail('Container not found');
      if (c.customs !== 'HELD' && c.customs !== 'INSPECTION') return fail('This container is not on a customs hold');
      await this.sim.clearCustoms(containerId, 'Released by operator');
      return { ok: true, message: `${containerId} released from customs` };
    }, fail('Could not release the hold'));
  }

  // ---- moves ---------------------------------------------------------------------------------

  /** Where a stored container may go, or why it cannot move right now. */
  private async moveOptions(containerId: string): Promise<MoveOptions> {
    const none = (blocked: string): MoveOptions => ({ containerId, blocked, targets: [] });
    const c = await this.db.container.findUnique({ where: { id: containerId } });
    if (!c) return none('Container not found');
    if (c.status !== 'STORED' || !c.slotId) return none('Only stored containers can be moved');
    const type = c.type as ContainerType;
    const info = CARGO_TYPES[type];
    if (!info || info.handler === 'CONVEYOR') return none('Silo lots are moved by conveyor, not by forklift');
    if (c.customs === 'INSPECTION') return none('Customs are inspecting it; release the hold first');
    if (this.sim.hasJob(c.id)) return none('A forklift is already working on it');
    if ((await pendingPickups(this.db)).some((p) => p.id === c.id)) return none('A truck is booked to collect it');
    const occupied = await occupiedSlots(this.db);
    if (!isTopOfStack(c.slotId, occupied)) return none('Other containers are stacked on top of it');
    const locked = await this.sim.workInProgress();
    const from = SLOT_BY_ID.get(c.slotId)!;
    if (locked.has(bayKey(from))) return none('There is work in progress in its bay');
    const zone = ZONE_BY_ID.get(info.zoneId)!;
    const targets = freeSlots(zone.id, occupied, this.sim.reservedSlots(), locked)
      .filter((s) => bayKey(s) !== bayKey(from))
      .map((s) => ({ slotId: s.id, zoneId: s.zoneId, zoneName: zone.name }));
    return { containerId, blocked: targets.length ? null : `${zone.name} has no free slot`, targets };
  }

  getMoveOptions(containerId: string) {
    return this.queued(() => this.moveOptions(containerId), { containerId, blocked: 'Try again in a moment', targets: [] });
  }

  moveContainer(containerId: string, toSlotId: string) {
    return this.queued(async (): Promise<ActionResult> => {
      const opts = await this.moveOptions(containerId);
      if (opts.blocked && !opts.targets.length) return fail(opts.blocked);
      if (!opts.targets.some((t) => t.slotId === toSlotId)) return fail(`${toSlotId} is not free for this container`);
      const c = await this.db.container.findUniqueOrThrow({ where: { id: containerId } });
      this.sim.requestMove({ containerId, toSlotId, reason: 'request' });
      await this.sim.emit({
        movement: { entityKind: 'container', entityId: containerId, type: 'MOVE_REQUESTED', from: c.slotId, to: toSlotId, message: `Move of ${containerId} from ${c.slotId} to ${toSlotId} requested`, containerId },
        containers: [containerId],
      });
      return { ok: true, message: `A forklift will move ${containerId} to ${toSlotId}` };
    }, fail('Could not request the move'));
  }

  // ---- bookings ------------------------------------------------------------------------------

  private async departmentBooking(departmentId: string): Promise<DepartmentBooking> {
    const truckType = truckTypeOf(departmentId);
    const [occupied, pending, locked] = await Promise.all([occupiedSlots(this.db), pendingPickups(this.db), this.sim.workInProgress()]);
    const pendingIds = new Set(pending.map((p) => p.id));
    const reserved = this.sim.reservedSlots();
    const stored = await this.db.container.findMany({ where: { status: 'STORED', slotId: { not: null }, departmentId }, orderBy: { id: 'asc' } });
    const pickups = stored
      .filter((c) => {
        if (pendingIds.has(c.id) || this.sim.hasJob(c.id)) return false;
        if (c.departmentId === 'bonded' && c.customs !== 'CLEARED') return false;
        const s = SLOT_BY_ID.get(c.slotId!)!;
        return !locked.has(bayKey(s)) && !reserved.has(s.id) && isTopOfStack(s.id, occupied);
      })
      .map((c) => ({ id: c.id, type: c.type as ContainerType, contents: c.contents, slotId: c.slotId!, destination: c.destination }));
    const trucks = await this.db.truck.findMany({ where: { status: 'GONE', type: truckType }, include: { driver: true }, orderBy: { id: 'asc' } });
    return {
      departmentId,
      truckType,
      maxUnits: TRUCK_CAPACITY[truckType],
      inboundTypes: typesOf(departmentId),
      pickups,
      trucks: trucks.map((t) => ({ id: t.id, plateNumber: t.plateNumber, company: t.company, type: t.type as TruckType, driver: t.driver.name })),
    };
  }

  getBookingOptions() {
    return this.queued(
      async (): Promise<BookingOptions> => ({
        departments: await Promise.all(DEPARTMENTS.map((d) => this.departmentBooking(d.id))),
        origins: [...CITIES_INBOUND, ...CITIES_OUTBOUND.filter((c) => !CITIES_INBOUND.includes(c)), ...GRAIN_ORIGINS],
        destinations: CITIES_OUTBOUND,
        companies: COMPANIES.map((c) => c.name),
      }),
      { departments: [], origins: [], destinations: [], companies: [] },
    );
  }

  bookShipment(input: BookShipmentInput) {
    return this.queued(async (): Promise<ActionResult> => {
      const dept = DEPARTMENT_BY_ID.get(input.departmentId);
      if (!dept) return fail('Unknown department');
      const opts = await this.departmentBooking(dept.id);
      const inbound = input.inbound ?? [];
      const pickups = [...new Set(input.pickups ?? [])];
      if (!inbound.length && !pickups.length) return fail('Add cargo to deliver or pick at least one unit to collect');
      if (inbound.some((t) => !opts.inboundTypes.includes(t))) return fail(`${dept.name} does not take that cargo`);
      if (inbound.length > opts.maxUnits || pickups.length > opts.maxUnits) return fail(`One vehicle carries at most ${opts.maxUnits}`);
      if (opts.truckType === 'TIPPER' && inbound.length && pickups.length) return fail('A tipper either delivers grain or collects it, not both on one trip');
      const allowed = new Map(opts.pickups.map((p) => [p.id, p]));
      const bad = pickups.find((id) => !allowed.has(id));
      if (bad) return fail(`${bad} cannot be collected right now`);
      // one pickup per bay: the loader works one stack at a time
      const bays = pickups.map((id) => bayKey(SLOT_BY_ID.get(allowed.get(id)!.slotId)!));
      if (new Set(bays).size !== bays.length) return fail('Pick units from different bays (only the top of each stack is free)');
      const origin = (input.origin ?? '').trim();
      if (!origin || origin.length > 60) return fail('Say where the truck is coming from');
      const truck = input.truckId ? opts.trucks.find((t) => t.id === input.truckId) : opts.trucks[0];
      if (!truck) return fail(input.truckId ? 'That truck is not free (it is on another trip)' : `No ${opts.truckType.replace('_', ' ').toLowerCase()} is free; add a truck first`);
      const destination = (input.destination ?? '').trim() || (pickups.length ? allowed.get(pickups[0])!.destination : 'Yardline Hub');
      const etaMin = Math.min(60, Math.max(0.5, Number(input.etaMin) || 1));
      await this.sim.createTrip(truck.id, { departmentId: dept.id, origin, destination, inbound, pickups }, new Date(Date.now() + etaMin * MIN));
      return { ok: true, id: truck.id, message: `${truck.plateNumber} booked for ${dept.name}, due at the gate in about ${etaMin <= 1 ? 'a minute' : `${Math.round(etaMin)} min`}` };
    }, fail('Could not book the shipment'));
  }

  // ---- fleet ---------------------------------------------------------------------------------

  addTruck(input: AddTruckInput) {
    return this.queued(async (): Promise<ActionResult> => {
      const company = (input.company ?? '').trim();
      const driverName = (input.driverName ?? '').trim();
      const phone = (input.phone ?? '').trim();
      if (!company || company.length > 60) return fail('Enter the company');
      if (!TRUCK_TYPES.includes(input.type)) return fail('Choose a truck type');
      if (!driverName || driverName.length > 60) return fail("Enter the driver's name");
      if (!/^\+?[0-9][0-9 ()-]{6,19}$/.test(phone)) return fail('Enter a phone number like +92 300 1234567');

      const prefix = COMPANIES.find((c) => c.name.toLowerCase() === company.toLowerCase())?.prefix ?? (company.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'YRL');
      let plateNumber = (input.plateNumber ?? '').trim().toUpperCase();
      if (plateNumber) {
        if (!/^[A-Z0-9][A-Z0-9 -]{2,14}$/.test(plateNumber)) return fail('Plate numbers use letters, digits and dashes');
        if (await this.db.truck.findUnique({ where: { plateNumber } })) return fail(`${plateNumber} is already in the fleet`);
      } else {
        do plateNumber = plate(r, prefix);
        while (await this.db.truck.findUnique({ where: { plateNumber } }));
      }
      let license = (input.licenseId ?? '').trim().toUpperCase();
      if (license) {
        if (license.length > 30) return fail('License ID is too long');
        if (await this.db.driver.findUnique({ where: { licenseId: license } })) return fail('A driver with that license is already registered');
      } else {
        do license = licenseId(r);
        while (await this.db.driver.findUnique({ where: { licenseId: license } }));
      }

      const next = async (table: 'truck' | 'driver', p: string) => {
        const ids = table === 'truck' ? await this.db.truck.findMany({ select: { id: true } }) : await this.db.driver.findMany({ select: { id: true } });
        const n = Math.max(0, ...ids.map((x) => Number(x.id.slice(p.length)) || 0)) + 1;
        return `${p}${String(n).padStart(2, '0')}`;
      };
      const driverId = await next('driver', 'DRV-');
      const truckId = await next('truck', 'TRK-');
      await this.db.driver.create({ data: { id: driverId, name: driverName, phone, licenseId: license } });
      await this.db.truck.create({
        data: { id: truckId, plateNumber, company, type: input.type, status: 'GONE', origin: 'Yardline Hub', destination: 'Yardline Hub', progress: 0, driverId },
      });
      await this.sim.emit({
        movement: { entityKind: 'truck', entityId: truckId, type: 'TRUCK_ADDED', message: `${plateNumber} (${company}) joined the fleet with driver ${driverName}`, truckId },
        trucks: [truckId],
        drivers: [driverId],
      });
      return { ok: true, id: truckId, message: `${plateNumber} added. It gets its first trip automatically, or you can book one now.` };
    }, fail('Could not add the truck'));
  }
}
