import { useUi } from '../store/ui';
import { t } from '../lib/i18n';

const Btn = ({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) => (
  <button
    aria-label={label}
    title={label}
    onClick={onClick}
    className="grid h-9 w-9 place-items-center rounded-xl pointer-coarse:h-11 pointer-coarse:w-11 text-neutral-700 transition-colors hover:bg-brand-pale hover:text-brand-deep"
  >
    {children}
  </button>
);

export function ViewControls() {
  const zoomBy = useUi((s) => s.zoomBy);
  const resetView = useUi((s) => s.resetView);
  const view = useUi((s) => s.view);
  const toggleView = useUi((s) => s.toggleView);
  const dusk = useUi((s) => s.dusk);
  const toggleDusk = useUi((s) => s.toggleDusk);
  return (
    <div className="card absolute bottom-3 left-3 z-10 flex flex-col p-1 md:bottom-6 md:left-5">
      <Btn label={t('Zoom in')} onClick={() => zoomBy(1.4)}>
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 4v12M4 10h12" /></svg>
      </Btn>
      <Btn label={t('Zoom out')} onClick={() => zoomBy(1 / 1.4)}>
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 10h12" /></svg>
      </Btn>
      <div className="mx-2 my-1 h-px bg-neutral-200" />
      <Btn label={t(view === 'ne' ? 'Turn to see the north row' : 'Turn to see the south row')} onClick={toggleView}>
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M4 8.5a6.5 6.5 0 0 1 11.6-2.4M16 11.5a6.5 6.5 0 0 1-11.6 2.4" />
          <path d="M15.8 2.8v3.5h-3.5M4.2 17.2v-3.5h3.5" />
        </svg>
      </Btn>
      <Btn label={t(dusk ? 'Daylight' : 'Dusk: lamps and windows lit')} onClick={toggleDusk}>
        {dusk ? (
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <circle cx="10" cy="10" r="3.2" />
            <path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" />
          </svg>
        ) : (
          <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
            <path d="M15.5 12.4A6.2 6.2 0 0 1 7.6 4.5a6.2 6.2 0 1 0 7.9 7.9z" />
          </svg>
        )}
      </Btn>
      <Btn label={t('Reset view')} onClick={resetView}>
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3.5 10a6.5 6.5 0 1 0 2-4.7M3.5 3.5v3.5H7" /></svg>
      </Btn>
    </div>
  );
}
