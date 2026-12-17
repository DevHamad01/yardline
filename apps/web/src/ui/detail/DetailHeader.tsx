import type { ReactNode } from 'react';
import type { EntityKind } from '@yardline/shared';
import { useSelection } from '../../store/selection';
import { useUi, PANEL_OFFSET_PX } from '../../store/ui';
import { locate } from '../../lib/locate';
import { KIND_LABEL } from '../../lib/labels';
import { CloseIcon, EntityIcon, TargetIcon } from '../Icons';
import { t } from '../../lib/i18n';

export function DetailHeader({ kind, id, title, subtitle, pill }: { kind: EntityKind; id: string; title: ReactNode; subtitle?: ReactNode; pill?: ReactNode }) {
  const select = useSelection((s) => s.select);
  const focusOn = useUi((s) => s.focusOn);
  return (
    <header className="flex items-start gap-3 px-5 pt-5 pb-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-white">
        <EntityIcon kind={kind} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold tracking-wider text-neutral-400 uppercase">{t(KIND_LABEL[kind])}</div>
        <h2 className="truncate text-[17px] leading-tight font-bold tracking-tight">{title}</h2>
        {subtitle && <div className="mt-0.5 truncate text-[12px] text-neutral-500">{subtitle}</div>}
        {pill && <div className="mt-2">{pill}</div>}
      </div>
      <div className="flex shrink-0 gap-1">
        <button
          title={t('Focus camera')}
          onClick={() => {
            const p = locate({ kind, id });
            if (p) focusOn({ x: p.x, z: p.z }, { minZoom: 12, offsetPx: PANEL_OFFSET_PX });
          }}
          className="grid h-8 w-8 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-ink"
        >
          <TargetIcon />
        </button>
        <button title={t('Close')} onClick={() => select(null)} className="grid h-8 w-8 place-items-center rounded-lg text-neutral-500 hover:bg-neutral-100 hover:text-ink">
          <CloseIcon />
        </button>
      </div>
    </header>
  );
}
