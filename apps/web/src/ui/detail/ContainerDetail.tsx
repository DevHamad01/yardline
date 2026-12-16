import { CONTAINER_STATUSES, SLOT_BY_ID, ZONE_BY_ID, DEPARTMENT_BY_ID, type ContainerStatus, type Movement } from '@yardline/shared';
import { api } from '../../lib/api';
import { useWorld } from '../../store/world';
import { fmtDateTime, fmtKg, fmtRelative, humanize } from '../format';
import { DetailHeader } from './DetailHeader';
import { Empty, EntityLink, History, KV, Loading, Pill, Route, Section, containerTone } from './parts';
import { useRemote } from './useRemote';

const STEP_EVENT: Record<string, ContainerStatus> = {
  CONTAINER_EXPECTED: 'EXPECTED',
  TRUCK_ARRIVED: 'ARRIVED',
  CONTAINER_ARRIVED: 'ARRIVED',
  CONTAINER_UNLOADING: 'UNLOADING',
  CONTAINER_STORED: 'STORED',
  CONTAINER_LOADING: 'LOADING',
  CONTAINER_LOADED: 'LOADING',
  CONTAINER_DISPATCHED: 'DISPATCHED',
  CONTAINER_DELIVERED: 'DELIVERED',
};

function StatusTimeline({ status, history }: { status: ContainerStatus; history: Movement[] }) {
  const current = CONTAINER_STATUSES.indexOf(status);
  const when = new Map<ContainerStatus, string>();
  for (const m of history) {
    const step = STEP_EVENT[m.type];
    if (step) when.set(step, m.at); // latest wins (a container can be stored again)
  }
  return (
    <ol className="space-y-0">
      {CONTAINER_STATUSES.map((s, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <li key={s} className="relative flex gap-3 pb-3 last:pb-0">
            {i < CONTAINER_STATUSES.length - 1 && (
              <span className={`absolute top-4 left-[7px] h-full w-0.5 ${i < current ? 'bg-ink' : 'bg-neutral-200'}`} />
            )}
            <span
              className={`relative z-10 mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full ${
                now ? 'bg-brand ring-4 ring-brand/20' : done ? 'bg-ink' : 'border-2 border-neutral-200 bg-white'
              }`}
            >
              {done && <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 text-white"><path d="M2 5.2l2 2 4-4.4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>}
            </span>
            <div className="flex min-w-0 flex-1 items-baseline justify-between gap-2">
              <span className={`text-[13px] ${now ? 'font-bold text-ink' : done ? 'font-medium text-ink' : 'text-neutral-400'}`}>{humanize(s)}</span>
              <span className="text-[11px] text-neutral-400">{when.get(s) && i <= current ? fmtDateTime(when.get(s)) : ''}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function ContainerDetail({ id }: { id: string }) {
  const live = useWorld((s) => s.containers[id]);
  const trucks = useWorld((s) => s.trucks);
  const { data, error } = useRemote(`container:${id}`, () => api.container(id), live);
  const c = data?.container ?? live;
  if (!c) return error ? <Empty>{error}</Empty> : <Loading />;
  const status = live?.status ?? c.status;
  const slotId = live ? live.slotId : c.slotId;
  const truckId = live ? live.truckId : c.truckId;
  const slot = slotId ? SLOT_BY_ID.get(slotId) : undefined;
  const zone = slot ? ZONE_BY_ID.get(slot.zoneId) : undefined;
  const truck = truckId ? trucks[truckId] : undefined;

  return (
    <>
      <DetailHeader
        kind="container"
        id={id}
        title={c.id}
        subtitle={`${c.type} · ${DEPARTMENT_BY_ID.get(c.departmentId)?.name ?? ''}`}
        pill={<Pill tone={containerTone[status]}>{humanize(status)}</Pill>}
      />
      <Section title="Current location">
        {slot && zone ? (
          <div className="flex items-center gap-3 rounded-xl bg-ink px-4 py-3 text-white">
            <div className="font-mono text-[20px] font-bold tracking-tight">{slot.id}</div>
            <div className="text-[11px] leading-tight text-white/60">
              {zone.name}
              <br />
              Bay {String(slot.bay).padStart(2, '0')} · Tier {slot.tier}
            </div>
          </div>
        ) : truck ? (
          <EntityLink kind="truck" id={truck.id} title={`On truck ${truck.plateNumber}`} subtitle={`${humanize(truck.status)}${truck.dockId ? ` at ${truck.dockId}` : ''}`} />
        ) : (
          <Empty>{status === 'DELIVERED' ? 'Delivered to its destination.' : status === 'DISPATCHED' ? 'Left the yard.' : 'Not in the yard yet.'}</Empty>
        )}
      </Section>
      <Section title="Route">
        <Route from={c.origin} to={c.destination} note="via hub" />
      </Section>
      <Section title="Cargo">
        <KV
          rows={[
            ['Contents', c.contents],
            ['Weight', fmtKg(c.weightKg)],
            ['Customer', c.customer],
            ['Type', c.type],
          ]}
        />
      </Section>
      <Section title="Status">
        {data ? <StatusTimeline status={status} history={data.history} /> : <Loading />}
      </Section>
      <Section title="Trucks">
        <div className="space-y-1">
          <div className="text-[11px] text-neutral-500">Brought in by</div>
          {data?.inboundTruck ? (
            <EntityLink
              kind="truck"
              id={data.inboundTruck.id}
              title={`${data.inboundTruck.plateNumber} · ${data.inboundTruck.company}`}
              subtitle={`${data.inboundTruck.driver.name} · arrived ${fmtRelative(data.shipment?.actualArrival ?? null)}`}
            />
          ) : (
            <Empty>Unknown carrier</Empty>
          )}
          <div className="pt-2 text-[11px] text-neutral-500">Leaving on</div>
          {data?.outboundTruck ? (
            <EntityLink
              kind="truck"
              id={data.outboundTruck.id}
              title={`${data.outboundTruck.plateNumber} · ${data.outboundTruck.company}`}
              subtitle={`${data.outboundTruck.driver.name} · ${humanize(data.outboundTruck.status)}`}
            />
          ) : (
            <Empty>Not assigned yet{data?.shipment?.plannedDeparture ? ` · planned ${fmtDateTime(data.shipment.plannedDeparture)}` : ''}</Empty>
          )}
        </div>
      </Section>
      <Section title="Movement history" aside={data?.shipment && <span className="font-mono text-[11px] text-neutral-400">{data.shipment.id}</span>}>
        {data ? <History items={data.history} limit={20} /> : <Loading />}
      </Section>
    </>
  );
}
