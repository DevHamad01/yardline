import { useMemo } from 'react';
import { DEPARTMENT_BY_ID, DOCK_BY_ID } from '@yardline/shared';
import { useWorld } from '../../store/world';
import { containersOnTruck, queueFor } from '../../lib/derive';
import { fmtRelative, fmtTime, humanize } from '../format';
import { DetailHeader } from './DetailHeader';
import { Empty, EntityLink, History, Pill, Progress, Section, Stat, truckTone } from './parts';
import { t as tr } from '../../lib/i18n';

export function DockDetail({ id }: { id: string }) {
  const dock = DOCK_BY_ID.get(id);
  const trucks = useWorld((s) => s.trucks);
  const containers = useWorld((s) => s.containers);
  const shipments = useWorld((s) => s.shipments);
  const movements = useWorld((s) => s.movements);
  const truck = Object.values(trucks).find((t) => t.dockId === id && t.status !== 'GONE');
  const queue = useMemo(() => (dock ? queueFor({ trucks, containers, shipments }, dock.departmentId) : []), [dock, trucks, containers, shipments]);
  const activity = useMemo(() => movements.filter((m) => m.from === id || m.to === id), [movements, id]);
  if (!dock) return <Empty>Unknown dock.</Empty>;
  const cargo = truck ? containersOnTruck({ containers }, truck.id) : [];

  return (
    <>
      <DetailHeader
        kind="dock"
        id={id}
        title={`${tr('Dock')} ${dock.label}`}
        subtitle={tr(DEPARTMENT_BY_ID.get(dock.departmentId)?.name ?? '')}
        pill={truck ? <Pill tone="active">Occupied</Pill> : <Pill tone="pending">Free</Pill>}
      />
      <Section title="At the dock">
        {truck ? (
          <div className="space-y-3">
            <div className="-mx-2.5">
              <EntityLink kind="truck" id={truck.id} title={`${truck.plateNumber} · ${truck.company}`} subtitle={tr('{n} item(s) on board', { n: cargo.length })} right={<Pill tone={truckTone[truck.status]}>{humanize(truck.status)}</Pill>} />
            </div>
            {(truck.status === 'LOADING' || truck.status === 'UNLOADING') && <Progress value={truck.progress} label={`${humanize(truck.status)}`} />}
          </div>
        ) : (
          <Empty>No truck at this dock. It will take the next truck in the queue.</Empty>
        )}
      </Section>
      <Section title="Scheduled next" aside={<span className="text-[11px] text-neutral-400">{tr('{dept} queue', { dept: tr(DEPARTMENT_BY_ID.get(dock.departmentId)?.name ?? '') })}</span>}>
        {queue.length ? (
          <div className="-mx-2.5 space-y-0.5">
            {queue.slice(0, 5).map((t) => (
              <EntityLink
                key={t.id}
                kind="truck"
                id={t.id}
                title={`${t.plateNumber} · ${t.company}`}
                subtitle={t.status === 'EN_ROUTE' ? `${tr('ETA')} ${fmtTime(t.eta)} (${fmtRelative(t.eta)})` : `${humanize(t.status)}${t.stallId ? ` · ${t.stallId}` : ''}`}
                right={<Pill tone={truckTone[t.status]}>{humanize(t.status)}</Pill>}
              />
            ))}
          </div>
        ) : (
          <Empty>Nothing scheduled for this department.</Empty>
        )}
      </Section>
      <Section title="Queue">
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Waiting in yard" value={queue.filter((t) => t.status !== 'EN_ROUTE').length} sub="trucks" />
          <Stat label="On the road" value={queue.filter((t) => t.status === 'EN_ROUTE').length} sub="trucks heading here" />
        </div>
      </Section>
      <Section title="Recent activity">
        <History items={activity} limit={8} />
      </Section>
    </>
  );
}
