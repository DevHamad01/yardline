import { useEffect, useMemo, useState } from 'react';
import type { EntityKind, Movement } from '@yardline/shared';
import { useUi } from '../store/ui';
import { useWorld } from '../store/world';
import { useSelection, type EntityRef } from '../store/selection';
import { truckDepartment } from '../lib/derive';
import { EntityIcon } from './Icons';
import { fmtRelative } from './format';
import { t } from '../lib/i18n';

const VERB: Record<string, string> = {
  TRUCK_SCHEDULED: 'Booked',
  TRUCK_APPROACHING: 'On approach',
  TRUCK_ARRIVED: 'At gate',
  TRUCK_WAITING: 'Waiting',
  TRUCK_DOCKING: 'To dock',
  TRUCK_DOCKED: 'Docked',
  TRUCK_LOADING: 'Loading',
  TRUCK_DEPARTED: 'Departed',
  CONTAINER_EXPECTED: 'Booked',
  CONTAINER_ARRIVED: 'Arrived',
  CONTAINER_UNLOADING: 'Unloading',
  CONTAINER_STORED: 'Stored',
  CONTAINER_LOADING: 'Picked',
  CONTAINER_LOADED: 'Loaded',
  CONTAINER_DISPATCHED: 'Dispatched',
  CONTAINER_DELIVERED: 'Delivered',
  FORKLIFT_ASSIGNED: 'Assigned',
  FORKLIFT_CHARGING: 'Charging',
  FORKLIFT_CHARGED: 'Charged',
  CONTAINER_MOVING: 'Moving',
  CONTAINER_MOVED: 'Moved',
  CUSTOMS_CALLED: 'Customs',
  CUSTOMS_INSPECTION: 'Inspection',
  CUSTOMS_CLEARED: 'Cleared',
  MOVE_REQUESTED: 'Move requested',
  TRUCK_ADDED: 'New truck',
};
const STRONG = new Set(['TRUCK_ARRIVED', 'CONTAINER_STORED', 'TRUCK_DEPARTED', 'CONTAINER_LOADED', 'CUSTOMS_CLEARED', 'TRUCK_ADDED']);

/** Where a feed row should take you when clicked. */
function targetOf(m: Movement, w: ReturnType<typeof useWorld.getState>): EntityRef | null {
  if (m.entityKind === 'container' && w.containers[m.entityId] && w.containers[m.entityId].status !== 'DELIVERED') return { kind: 'container', id: m.entityId };
  if (m.entityKind === 'forklift') return { kind: 'forklift', id: m.entityId };
  if (m.truckId && w.trucks[m.truckId]) return { kind: 'truck', id: m.truckId };
  return null;
}

/** Live list of what just happened in the yard; shown in the right panel when nothing is selected. */
export function ActivityFeed() {
  const movements = useWorld((s) => s.movements);
  const containers = useWorld((s) => s.containers);
  const shipments = useWorld((s) => s.shipments);
  const forklifts = useWorld((s) => s.forklifts);
  const trucks = useWorld((s) => s.trucks);
  const connection = useWorld((s) => s.connection);
  const replayAt = useWorld((s) => s.replayAt);
  const department = useUi((s) => s.department);
  const select = useSelection((s) => s.select);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);

  const rows = useMemo(() => {
    const deptOf = (m: Movement) => {
      if (m.containerId && containers[m.containerId]) return containers[m.containerId].departmentId;
      if (m.entityKind === 'forklift') return forklifts[m.entityId]?.departmentId ?? null;
      if (m.truckId) return truckDepartment({ containers, shipments, trucks }, m.truckId);
      return null;
    };
    return movements.filter((m) => department === 'all' || deptOf(m) === department).slice(0, 60);
  }, [movements, containers, shipments, forklifts, trucks, department]);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-black/5 pt-4 pr-14 pb-3 pl-5">
        <div>
          <div className="text-[11px] font-medium tracking-wide text-neutral-500 uppercase">{t('Live activity')}</div>
          <div className="mt-0.5 text-[15px] font-semibold text-ink">{t("What's happening in the yard")}</div>
        </div>
        {replayAt !== null ? (
          <span className="flex items-center gap-1.5 rounded-full bg-neutral-100 px-2 py-1 text-[11px] font-semibold text-neutral-600">
            <span className="h-1.5 w-1.5 rounded-full bg-neutral-400" />
            {t('Replay')}
          </span>
        ) : (
          <span className={`flex items-center gap-1.5 rounded-full px-2 py-1 text-[11px] font-semibold ${connection === 'live' ? 'bg-brand-pale text-brand-deep' : 'bg-neutral-100 text-neutral-500'}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${connection === 'live' ? 'animate-pulse bg-brand' : 'bg-neutral-400'}`} />
            {t(connection === 'live' ? 'Live' : connection === 'connecting' ? 'Connecting' : 'Offline')}
          </span>
        )}
      </div>
      <ol className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
        {rows.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-neutral-500">{t(department === 'all' ? 'No activity yet.' : 'Nothing has happened here in the last few minutes.')}</li>}
        {rows.map((m) => {
          const target = targetOf(m, useWorld.getState());
          return (
            <li key={m.id} className="animate-[feedIn_260ms_ease-out]">
              <button
                disabled={!target}
                onClick={() => target && select(target)}
                className="flex w-full gap-3 rounded-xl px-3 py-2.5 text-left enabled:hover:bg-neutral-50"
              >
                <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${STRONG.has(m.type) ? 'bg-brand text-white' : 'bg-neutral-100 text-charcoal'}`}>
                  <EntityIcon kind={m.entityKind as EntityKind} className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] leading-snug text-ink">{m.message}</span>
                  <span className="mt-0.5 block text-[11px] text-neutral-500">
                    {VERB[m.type] ? t(VERB[m.type]) : m.type.toLowerCase()} · {fmtRelative(m.at, replayAt ?? now)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
