import { DEPARTMENT_BY_ID } from '@yardline/shared';
import { useWorld } from '../../store/world';
import { fmtKg, humanize } from '../format';
import { DetailHeader } from './DetailHeader';
import { Empty, EntityLink, History, KV, Pill, Progress, Section, type Tone } from './parts';
import { t as tr } from '../../lib/i18n';

const TONE: Record<string, Tone> = { IDLE: 'pending', TO_PICKUP: 'attention', CARRYING: 'active', RETURNING: 'ok', CHARGING: 'muted' };
const TASK: Record<string, string> = {
  IDLE: 'Standing by for the next move',
  TO_PICKUP: 'Driving to pick up',
  CARRYING: 'Carrying cargo',
  RETURNING: 'Returning to standby',
  CHARGING: 'Charging in the forklift bay',
};

export function ForkliftDetail({ id }: { id: string }) {
  const f = useWorld((s) => s.forklifts[id]);
  const container = useWorld((s) => (f?.containerId ? s.containers[f.containerId] : undefined));
  const movements = useWorld((s) => s.movements);
  if (!f) return <Empty>Unknown forklift.</Empty>;
  const history = movements.filter((m) => m.entityKind === 'forklift' && m.entityId === id);
  return (
    <>
      <DetailHeader
        kind="forklift"
        id={id}
        title={f.code}
        subtitle={`${tr(f.kind === 'HEAVY' ? 'Container handler' : 'Pallet forklift')} · ${tr(DEPARTMENT_BY_ID.get(f.departmentId)?.name ?? '')}`}
        pill={<Pill tone={TONE[f.status] ?? 'pending'}>{humanize(f.status)}</Pill>}
      />
      <Section title="Current task">
        <p className="mb-3 text-[13px] font-medium">{TASK[f.status] ? tr(TASK[f.status]) : humanize(f.status)}</p>
        {container ? (
          <div className="-mx-2.5">
            <EntityLink kind="container" id={container.id} title={container.id} subtitle={`${container.contents} · ${fmtKg(container.weightKg)}`} />
          </div>
        ) : (
          <Empty>No container assigned.</Empty>
        )}
      </Section>
      <Section title="Operator & vehicle">
        <KV
          rows={[
            ['Operator', f.operator],
            ['Type', tr(f.kind === 'HEAVY' ? 'Heavy (containers)' : 'Light (pallets)')],
            ['Department', tr(DEPARTMENT_BY_ID.get(f.departmentId)?.name ?? '—')],
          ]}
        />
        <div className="mt-3">
          <Progress value={f.battery} label="Battery" />
        </div>
      </Section>
      <Section title="Recent moves">
        <History items={history} limit={8} />
      </Section>
    </>
  );
}
