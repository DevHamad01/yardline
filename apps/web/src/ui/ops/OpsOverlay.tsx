import { useEffect } from 'react';
import { useUi, type OpsTab } from '../../store/ui';
import { CloseIcon } from '../Icons';
import { DockScheduleView } from './DockScheduleView';
import { KpiView } from './KpiView';

const TABS: { id: OpsTab; label: string }[] = [
  { id: 'schedule', label: 'Dock schedule' },
  { id: 'kpis', label: 'Performance' },
];

/** Large card over the scene for the operations views. Esc or the backdrop closes it. */
export function OpsOverlay() {
  const tab = useUi((s) => s.ops);
  const setOps = useUi((s) => s.setOps);

  useEffect(() => {
    if (!tab) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOps(null);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [tab, setOps]);

  if (!tab) return null;
  return (
    <div className="pointer-events-auto absolute inset-0 z-40 flex items-start justify-center bg-white/55 px-6 pt-[72px] pb-6 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && setOps(null)}>
      <div className="card flex max-h-full w-full max-w-[1180px] flex-col overflow-hidden" role="dialog" aria-label="Operations">
        <div className="flex items-center gap-4 border-b border-black/5 px-5 py-3">
          <div className="text-[15px] font-semibold text-ink">Operations</div>
          <nav className="flex gap-1 rounded-xl bg-neutral-100 p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setOps(t.id)}
                className={`rounded-lg px-3 py-1.5 text-[13px] font-medium ${tab === t.id ? 'bg-ink text-white shadow-sm' : 'text-neutral-600 hover:bg-white hover:text-ink'}`}
              >
                {t.label}
              </button>
            ))}
          </nav>
          <button onClick={() => setOps(null)} aria-label="Close" className="ml-auto grid h-8 w-8 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-ink">
            <CloseIcon />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{tab === 'schedule' ? <DockScheduleView /> : <KpiView />}</div>
      </div>
    </div>
  );
}
