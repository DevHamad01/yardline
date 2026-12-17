import { useMemo } from 'react';
import { ALL_SLOTS, CONTAINER_TYPE_SIZE, VISIBLE_TRUCK_STATUSES, ZONE_BY_ID } from '@yardline/shared';
import { useUi } from '../store/ui';
import { useWorld } from '../store/world';
import { truckDepartment } from './derive';

/** An arrival within this many minutes of its booked time counts as on time. */
const ON_TIME_MIN = 30;

export interface YardStats {
  stored: number;
  pallets: number;
  capacity: number;
  onSite: number;
  enRoute: number;
  docksBusy: number;
  docksTotal: number;
  onTimePct: number | null;
  arrivals: number;
}

/** Headline numbers for the selected department (or the whole campus). */
export function useStats(): YardStats {
  const department = useUi((s) => s.department);
  const containers = useWorld((s) => s.containers);
  const trucks = useWorld((s) => s.trucks);
  const shipments = useWorld((s) => s.shipments);
  const docks = useWorld((s) => s.docks);
  return useMemo(() => {
    const inDept = (d: string | null | undefined) => department === 'all' || d === department;
    const stored = Object.values(containers).filter((c) => c.slotId && inDept(c.departmentId));
    const capacity = ALL_SLOTS.filter((s) => inDept(ZONE_BY_ID.get(s.zoneId)?.departmentId)).length;
    const w = { containers, shipments, trucks };
    const deptTrucks = Object.values(trucks).filter((t) => department === 'all' || truckDepartment(w, t.id) === department);
    const dockList = Object.values(docks).filter((d) => inDept(d.departmentId));
    const arrived = Object.values(shipments).filter((s) => s.actualArrival && inDept(containers[s.containerId]?.departmentId));
    const onTime = arrived.filter((s) => new Date(s.actualArrival!).getTime() - new Date(s.plannedArrival).getTime() <= ON_TIME_MIN * 60_000);
    return {
      stored: stored.length,
      pallets: stored.filter((c) => CONTAINER_TYPE_SIZE[c.type] === 'pallet').length,
      capacity,
      onSite: deptTrucks.filter((t) => VISIBLE_TRUCK_STATUSES.has(t.status)).length,
      enRoute: deptTrucks.filter((t) => t.status === 'EN_ROUTE').length,
      docksBusy: dockList.filter((d) => d.truckId).length,
      docksTotal: dockList.length,
      onTimePct: arrived.length ? Math.round((onTime.length / arrived.length) * 100) : null,
      arrivals: arrived.length,
    };
  }, [department, containers, trucks, shipments, docks]);
}
