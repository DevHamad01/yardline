import { useEffect } from 'react';
import { useSelection } from '../../store/selection';
import { DETAIL_VIEWS } from './registry';
import { ActivityFeed } from '../ActivityFeed';
import { useWorld } from '../../store/world';
import { useUi } from '../../store/ui';
import { t } from '../../lib/i18n';
import { CloseIcon } from '../Icons';

const PANEL = 'card pointer-events-auto absolute top-[68px] right-3 bottom-3 z-20 flex w-[min(380px,calc(100vw-24px))] flex-col overflow-hidden md:top-[72px] md:right-5 md:bottom-5';

/** Right-hand side panel: the selected entity's details, or the live activity feed. Esc closes details. */
export function DetailPanel() {
  const selected = useSelection((s) => s.selected);
  const ready = useWorld((s) => s.status === 'ready');
  const select = useSelection((s) => s.select);
  const feedOpen = useUi((s) => s.feedOpen);
  const setFeedOpen = useUi((s) => s.setFeedOpen);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && select(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [select]);
  if (!ready) return null;
  if (!selected && !feedOpen)
    return (
      <button
        onClick={() => setFeedOpen(true)}
        className="card pointer-events-auto absolute top-[72px] right-3 z-20 flex h-10 items-center gap-2 px-3.5 text-[13px] font-semibold text-ink hover:text-brand-deep md:right-5"
      >
        <span className="h-2 w-2 animate-pulse rounded-full bg-brand" />
        {t('Live activity')}
      </button>
    );
  if (!selected)
    return (
      <aside key="feed" className={`${PANEL} animate-[panelIn_220ms_ease-out]`}>
        <button onClick={() => setFeedOpen(false)} aria-label={t('Close')} title={t('Close')} className="absolute top-3.5 right-3 z-10 grid h-8 w-8 place-items-center rounded-lg text-neutral-400 hover:bg-neutral-100 hover:text-ink pointer-coarse:h-10 pointer-coarse:w-10">
          <CloseIcon />
        </button>
        <ActivityFeed />
      </aside>
    );
  const View = DETAIL_VIEWS[selected.kind];
  return (
    <aside
      key={`${selected.kind}:${selected.id}`}
      className={`${PANEL} animate-[panelIn_220ms_ease-out]`}
    >
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2">
        <View id={selected.id} />
      </div>
    </aside>
  );
}
