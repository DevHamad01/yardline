import type { Container, Truck } from '@yardline/shared';
import type { WorldState } from '../store/world';

/** Department a truck is working for: from its cargo, or from the containers it is due to collect. */
export function truckDepartment(w: Pick<WorldState, 'containers' | 'shipments'> & { trucks?: WorldState['trucks'] }, truckId: string): string | null {
  const own = w.trucks?.[truckId]?.departmentId;
  if (own) return own;
  for (const c of Object.values(w.containers)) if (c.truckId === truckId) return c.departmentId;
  for (const s of Object.values(w.shipments)) if (s.outboundTruckId === truckId && w.containers[s.containerId]) return w.containers[s.containerId].departmentId;
  return null;
}

export function containersOnTruck(w: Pick<WorldState, 'containers'>, truckId: string): Container[] {
  return Object.values(w.containers).filter((c) => c.truckId === truckId);
}

/** Trucks queued for a department: waiting in the yard first, then en route by ETA. */
export function queueFor(w: Pick<WorldState, 'containers' | 'shipments' | 'trucks'>, departmentId: string): Truck[] {
  const rank = (t: Truck) => (t.status === 'AT_GATE' ? 0 : t.status === 'WAITING' ? 1 : 2);
  return Object.values(w.trucks)
    .filter((t) => ['AT_GATE', 'WAITING', 'EN_ROUTE'].includes(t.status) && truckDepartment(w, t.id) === departmentId)
    .sort((a, b) => rank(a) - rank(b) || (a.eta ?? '').localeCompare(b.eta ?? ''));
}
