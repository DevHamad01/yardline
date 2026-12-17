import { ZONES } from '@yardline/shared';
import { FILTER_STATUS_LABEL, filterActive, useFilterMatches } from '../lib/filter';
import { useUi, type CargoFilterStatus, type HeatmapMode } from '../store/ui';
import { HEAT_LEGEND, HEAT_STEPS } from '../lib/heat';
import { useWorld } from '../store/world';
import { t } from '../lib/i18n';
import { useSelection } from '../store/selection';

function Chip({ on, onClick, children, title }: { on: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button
      title={title}
      onClick={onClick}
      className={`h-7 rounded-lg px-2.5 text-[12px] font-medium transition-colors pointer-coarse:h-9 pointer-coarse:px-3 ${on ? 'bg-brand text-white' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 hover:text-ink'}`}
    >
      {children}
    </button>
  );
}

/** Highlight stored cargo by status or zone; everything else fades to grey in the scene. */
export function FilterBar() {
  const ready = useWorld((s) => s.status === 'ready');
  const filter = useUi((s) => s.filter);
  const toggleStatus = useUi((s) => s.toggleStatus);
  const toggleZone = useUi((s) => s.toggleZone);
  const clear = useUi((s) => s.clearFilter);
  const matches = useFilterMatches();
  const heatmap = useUi((s) => s.heatmap);
  const setHeatmap = useUi((s) => s.setHeatmap);
  const feedOpen = useUi((s) => s.feedOpen);
  const department = useUi((s) => s.department);
  const panel = useSelection((s) => !!s.selected) || feedOpen;
  // the zones of the department in view (all of them on the campus view, as short letters)
  const zones = ZONES.filter((z) => department === 'all' || z.departmentId === department);
  if (!ready) return null;
  return (
    <div className={`pointer-events-auto absolute top-[160px] left-3 z-10 flex flex-col items-start gap-2 md:left-5 lg:top-[212px] ${panel ? 'max-w-[calc(100vw-424px)] md:max-w-[calc(100vw-440px)]' : 'max-w-[calc(100vw-24px)]'}`}>
    <div className="card flex flex-wrap items-center gap-1.5 px-2 py-2">
      <span className="px-1.5 text-[11px] font-medium tracking-wide text-neutral-500 uppercase">{t('Highlight')}</span>
      {(Object.keys(FILTER_STATUS_LABEL) as CargoFilterStatus[]).map((s) => (
        <Chip key={s} on={filter.statuses.includes(s)} onClick={() => toggleStatus(s)}>
          {t(FILTER_STATUS_LABEL[s])}
        </Chip>
      ))}
      <span className="mx-1 h-4 w-px bg-black/10" />
      {zones.map((z) => (
        <Chip key={z.id} on={filter.zones.includes(z.id)} onClick={() => toggleZone(z.id)} title={`${t('Zone')} ${z.id} · ${t(z.name)}`}>
          {department === 'all' ? z.id : `${t('Zone')} ${z.id}`}
        </Chip>
      ))}
      {filterActive(filter) && (
        <>
          <span className="ml-1 rounded-md bg-ink px-2 py-1 text-[11px] font-semibold text-white tabular-nums">{t('{n} match', { n: matches?.size ?? 0 })}</span>
          <button onClick={clear} className="h-7 rounded-lg px-2 text-[12px] font-medium text-neutral-500 hover:text-ink">
            {t('Clear')}
          </button>
        </>
      )}
    </div>
    <div className="card flex flex-wrap items-center gap-1.5 px-2 py-2">
      <span className="px-1.5 text-[11px] font-medium tracking-wide text-neutral-500 uppercase">{t('Heatmap')}</span>
      {(['off', 'fill', 'dwell'] as HeatmapMode[]).map((m) => (
        <Chip key={m} on={heatmap === m && m !== 'off'} onClick={() => setHeatmap(heatmap === m ? 'off' : m)} title={t(m === 'fill' ? 'Colour bays by how full they are' : m === 'dwell' ? 'Colour bays by how long their oldest item has been stored' : 'Show the cargo itself')}>
          {t(m === 'off' ? 'Off' : m === 'fill' ? 'How full' : 'Time stored')}
        </Chip>
      ))}
      {heatmap !== 'off' && (
        <div className="ml-1 flex items-center gap-2 border-l border-black/10 pl-2.5" aria-label={t('Heatmap legend')}>
          {HEAT_LEGEND[heatmap].map((label, i) => (
            <span key={label} className="flex items-center gap-1 text-[11px] whitespace-nowrap text-neutral-600">
              <span className="h-3 w-3 rounded-[3px] ring-1 ring-black/5" style={{ background: HEAT_STEPS[i] }} />
              {t(label)}
            </span>
          ))}
        </div>
      )}
    </div>
    </div>
  );
}
