import { useEffect } from 'react';
import { useSelection } from '../../store/selection';
import { DETAIL_VIEWS } from './registry';
import { ActivityFeed } from '../ActivityFeed';
import { useWorld } from '../../store/world';

/** Right-hand side panel: the selected entity's details, or the live activity feed. Esc closes details. */
export function DetailPanel() {
  const selected = useSelection((s) => s.selected);
  const ready = useWorld((s) => s.status === 'ready');
  const select = useSelection((s) => s.select);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && select(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [select]);
  if (!ready) return null;
  if (!selected)
    return (
      <aside key="feed" className="card pointer-events-auto absolute top-[72px] right-5 bottom-5 z-20 flex w-[380px] animate-[panelIn_220ms_ease-out] flex-col overflow-hidden">
        <ActivityFeed />
      </aside>
    );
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
