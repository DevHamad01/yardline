import { useMemo } from 'react';
import { SLOT_BY_ID, type Container, type Shipment } from '@yardline/shared';
import { useUi, type CargoFilter, type CargoFilterStatus } from '../store/ui';
import { useWorld } from '../store/world';

export const FILTER_STATUS_LABEL: Record<CargoFilterStatus, string> = {
  STORED: 'Stored',
  LOADING: 'Being loaded',
  BOOKED_OUT: 'Booked for pickup',
  HELD: 'Customs hold',
};

export const isBookedOut = (s: Shipment | undefined) => !!s?.outboundTruckId && !s.actualDeparture;

export function matchesFilter(c: Container, f: CargoFilter, shipment: Shipment | undefined) {
  if (!c.slotId) return false;
  if (f.zones.length && !f.zones.includes(SLOT_BY_ID.get(c.slotId)?.zoneId ?? '')) return false;
  if (!f.statuses.length) return true;
  return f.statuses.some((s) =>
    s === 'BOOKED_OUT' ? isBookedOut(shipment) : s === 'HELD' ? c.customs === 'HELD' || c.customs === 'INSPECTION' : c.status === s,
  );
}

export const filterActive = (f: CargoFilter) => f.statuses.length > 0 || f.zones.length > 0;

/** Ids of stored cargo matching the current filter, or null when no filter is set. */
export function useFilterMatches(): Set<string> | null {
  const filter = useUi((s) => s.filter);
  const containers = useWorld((s) => s.containers);
  const shipments = useWorld((s) => s.shipmentByContainer);
  return useMemo(() => {
    if (!filterActive(filter)) return null;
    const out = new Set<string>();
    for (const c of Object.values(containers)) if (matchesFilter(c, filter, shipments[c.id])) out.add(c.id);
    return out;
  }, [filter, containers, shipments]);
}
