import { useEffect } from 'react';
import { useSelection } from '../../store/selection';
import { DETAIL_VIEWS } from './registry';

/** Right-hand side panel showing the selected entity. Esc closes it. */
export function DetailPanel() {
  const selected = useSelection((s) => s.selected);
  const select = useSelection((s) => s.select);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && select(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [select]);
  if (!selected) return null;
  const View = DETAIL_VIEWS[selected.kind];
  return (
    <aside
      key={`${selected.kind}:${selected.id}`}
      className="card pointer-events-auto absolute top-[72px] right-5 bottom-5 z-20 flex w-[380px] animate-[panelIn_220ms_ease-out] flex-col overflow-hidden"
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2">
        <View id={selected.id} />
      </div>
    </aside>
  );
}
