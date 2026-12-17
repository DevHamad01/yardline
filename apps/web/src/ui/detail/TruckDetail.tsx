import { DEPARTMENT_BY_ID } from '@yardline/shared';
import { api } from '../../lib/api';
import { useWorld } from '../../store/world';
import { fmtKg, fmtRelative, fmtTime, humanize } from '../format';
import { DetailHeader } from './DetailHeader';
import { Empty, EntityLink, History, KV, Loading, Pill, Progress, Route, Section, Stat, containerTone, truckTone } from './parts';
import { useRemote } from './useRemote';
import { useUi } from '../../store/ui';
import { t as tr } from '../../lib/i18n';

const TYPE_LABEL = { CONTAINER_CHASSIS: 'Container chassis', BOX_TRUCK: 'Box truck', VAN: 'Delivery van', TIPPER: 'Grain tipper' } as const;

export function TruckDetail({ id }: { id: string }) {
  const live = useWorld((s) => s.trucks[id]);
  const replay = useWorld((s) => s.mode === 'replay');
  const openBooking = useUi((s) => s.openBooking);
  const { data, error } = useRemote(`truck:${id}`, () => api.truck(id), live);
  const t = live ?? data?.truck;
  if (!t) return error ? <Empty>{error}</Empty> : <Loading />;
  const driver = data?.driver;
  const where = t.dockId ? `${tr('Dock')} ${t.dockId}` : t.stallId ? `${tr('Waiting stall')} ${t.stallId}` : tr(t.status === 'EN_ROUTE' ? 'On the road' : t.status === 'GONE' ? 'Left the yard' : 'Yard');
  const job = t.status === 'LOADING' ? 'Loading' : t.status === 'UNLOADING' ? 'Unloading' : null;

  return (
    <>
      <DetailHeader kind="truck" id={id} title={t.plateNumber} subtitle={`${t.company} · ${tr(TYPE_LABEL[t.type])}`} pill={<Pill tone={truckTone[t.status]}>{humanize(t.status)}</Pill>} />
      {t.status === 'GONE' && !replay && (
        <Section title={tr('Actions')}>
          <button className="btn btn-primary" onClick={() => openBooking({ truckId: t.id, departmentId: t.departmentId ?? undefined })}>
            {tr('Book a trip')}
          </button>
        </Section>
      )}
      <Section title="Now">
        <div className="grid grid-cols-2 gap-2">
          <Stat label="Location" value={where} />
          <Stat label={t.status === 'EN_ROUTE' ? 'ETA' : 'Truck ID'} value={t.status === 'EN_ROUTE' ? fmtTime(t.eta) : t.id} sub={t.status === 'EN_ROUTE' ? fmtRelative(t.eta) : undefined} />
        </div>
        {job && (
          <div className="mt-3">
            <Progress value={t.progress} label={tr(`${job} progress`)} />
          </div>
        )}
      </Section>
      <Section title="Driver">
        {driver ? (
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-ink text-[13px] font-bold text-white">
              {driver.name
                .split(' ')
                .map((p) => p[0])
                .join('')
                .slice(0, 2)}
            </span>
            <div className="min-w-0 flex-1 text-[13px]">
              <div className="font-semibold">{driver.name}</div>
              <a href={`tel:${driver.phone.replace(/\s/g, '')}`} className="text-neutral-500 hover:text-brand">
                {driver.phone}
              </a>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-neutral-400">{tr('License')}</div>
              <div className="font-mono text-[12px] font-medium">{driver.licenseId}</div>
            </div>
          </div>
        ) : (
          <Loading />
        )}
      </Section>
      <Section title="Route">
        <Route from={t.origin} to={t.destination} note={t.eta && t.status === 'EN_ROUTE' ? `${tr('ETA')} ${fmtTime(t.eta)}` : undefined} />
      </Section>
      <Section title="Cargo on board" aside={data && <span className="text-[11px] text-neutral-400">{tr('{n} item(s)', { n: data.cargo.length })}</span>}>
        {!data ? (
          <Loading />
        ) : data.cargo.length ? (
          <div className="-mx-2.5 space-y-0.5">
            {data.cargo.map((c) => (
              <EntityLink key={c.id} kind="container" id={c.id} title={c.id} subtitle={`${c.contents} · ${fmtKg(c.weightKg)}`} right={<Pill tone={containerTone[c.status]}>{humanize(c.status)}</Pill>} />
            ))}
          </div>
        ) : (
          <Empty>Empty: arriving to collect cargo.</Empty>
        )}
      </Section>
      {data && data.pickups.length > 0 && (
        <Section title="To collect">
          <div className="-mx-2.5 space-y-0.5">
            {data.pickups.map((c) => (
              <EntityLink key={c.id} kind="container" id={c.id} title={c.id} subtitle={`${c.slotId ?? ''} · ${c.contents}`} />
            ))}
          </div>
        </Section>
      )}
      <Section title="Details">
        <KV rows={[['Plate', t.plateNumber], ['Company', t.company], ['Type', tr(TYPE_LABEL[t.type])], ['Department', tr(DEPARTMENT_BY_ID.get(t.departmentId ?? '')?.name ?? '—')], ['Assigned dock', t.dockId ?? '—']]} />
      </Section>
      <Section title="Activity">{data ? <History items={data.history} /> : <Loading />}</Section>
    </>
  );
}
