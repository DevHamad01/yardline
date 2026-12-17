import { useEffect } from 'react';
import { useUi, type OpsTab } from '../../store/ui';
import { CloseIcon } from '../Icons';
import { DockScheduleView } from './DockScheduleView';
import { KpiView } from './KpiView';
import { BookingForm } from '../actions/BookingForm';
import { FleetView } from '../actions/FleetView';
import { ReportsView } from '../actions/ReportsView';
import { useWorld } from '../../store/world';
import { t } from '../../lib/i18n';

const TABS: { id: OpsTab; label: string; live?: boolean }[] = [
  { id: 'schedule', label: 'Dock schedule' },
  { id: 'kpis', label: 'Performance' },
  { id: 'book', label: 'Book shipment', live: true },
  { id: 'fleet', label: 'Fleet' },
  { id: 'reports', label: 'Reports' },
];

const VIEWS: Record<OpsTab, () => React.ReactNode> = {
  schedule: () => <DockScheduleView />,
  kpis: () => <KpiView />,
  book: () => <BookingForm />,
  fleet: () => <FleetView />,
  reports: () => <ReportsView />,
};

/** Large card over the scene for the operations views. Esc or the backdrop closes it. */
export function OpsOverlay() {
  const tab = useUi((s) => s.ops);
  const setOps = useUi((s) => s.setOps);
  const replay = useWorld((s) => s.mode === 'replay');

  useEffect(() => {
    if (!tab) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOps(null);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [tab, setOps]);

  if (!tab) return null;
  return (
    <div className="pointer-events-auto absolute inset-0 z-40 flex items-start justify-center bg-white/55 px-6 pt-[72px] pb-6 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && setOps(null)}>
      <div className="card flex max-h-full w-full max-w-[1180px] flex-col overflow-hidden" role="dialog" aria-label={t('Operations')}>
        <div className="flex items-center gap-4 border-b border-black/5 px-5 py-3">
          <div className="hidden text-[15px] font-semibold text-ink sm:block">{t('Operations')}</div>
          <nav className="no-scrollbar flex min-w-0 gap-1 overflow-x-auto rounded-xl bg-neutral-100 p-1">
            {TABS.filter((x) => !(x.live && replay)).map((x) => (
              <button
                key={x.id}
                onClick={() => setOps(x.id)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-[13px] font-medium whitespace-nowrap ${tab === x.id ? 'bg-ink text-white shadow-sm' : 'text-neutral-600 hover:bg-white hover:text-ink'}`}
              >
                {t(x.label)}
              </button>
            ))}
          </nav>
          <button onClick={() => setOps(null)} aria-label={t('Close')} className="ml-auto shrink-0 grid h-8 w-8 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-ink">
            <CloseIcon />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">{VIEWS[tab]()}</div>
      </div>
    </div>
  );
}
