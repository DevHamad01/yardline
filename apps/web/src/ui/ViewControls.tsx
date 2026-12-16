import { useUi } from '../store/ui';

const Btn = ({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) => (
  <button
    aria-label={label}
    title={label}
    onClick={onClick}
    className="grid h-9 w-9 place-items-center rounded-xl text-neutral-700 transition-colors hover:bg-brand-pale hover:text-brand-deep"
  >
    {children}
  </button>
);

export function ViewControls() {
  const zoomBy = useUi((s) => s.zoomBy);
  const resetView = useUi((s) => s.resetView);
  return (
    <div className="card absolute bottom-6 left-5 z-10 flex flex-col p-1">
      <Btn label="Zoom in" onClick={() => zoomBy(1.4)}>
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10 4v12M4 10h12" /></svg>
      </Btn>
      <Btn label="Zoom out" onClick={() => zoomBy(1 / 1.4)}>
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 10h12" /></svg>
      </Btn>
      <div className="mx-2 my-1 h-px bg-neutral-200" />
      <Btn label="Reset view" onClick={resetView}>
        <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M3.5 10a6.5 6.5 0 1 0 2-4.7M3.5 3.5v3.5H7" /></svg>
      </Btn>
    </div>
  );
}
