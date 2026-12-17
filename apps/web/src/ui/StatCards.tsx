import type { ReactNode } from 'react';
import { useStats } from '../lib/stats';
import { useWorld } from '../store/world';
import { t } from '../lib/i18n';

function Card({ label, value, unit, sub, meter }: { label: string; value: ReactNode; unit?: string; sub: ReactNode; meter?: number }) {
  return (
    <div className="card w-[124px] px-3 pt-2.5 pb-3 lg:w-[188px] lg:px-4 lg:pt-3 lg:pb-3.5">
      <div className="truncate text-[11px] font-medium tracking-wide text-neutral-500 uppercase" title={t(label)}>{t(label)}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="text-[20px] leading-none font-semibold tracking-tight text-ink tabular-nums lg:text-[26px]">{value}</span>
        {unit && <span className="truncate text-[11px] font-medium text-neutral-500 lg:text-[13px]">{unit}</span>}
      </div>
      {meter !== undefined && (
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-neutral-100">
          <div className="h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${Math.max(2, Math.min(100, meter * 100))}%` }} />
        </div>
      )}
      <div className="mt-2 hidden truncate text-[12px] text-neutral-500 lg:block">{sub}</div>
    </div>
  );
}

/** Headline numbers under the top bar; they follow the department switcher. */
export function StatCards() {
  const ready = useWorld((s) => s.status === 'ready');
  const s = useStats();
  if (!ready) return null;
  return (
    <div className="pointer-events-auto absolute top-[68px] left-3 z-10 flex gap-2 md:top-[72px] md:left-5 lg:gap-3">
      <Card
        label="In storage"
        value={s.stored}
        unit={t('items')}
        meter={s.stored / Math.max(1, s.capacity)}
        sub={t('{pct}% of {n} slots full', { pct: Math.round((s.stored / Math.max(1, s.capacity)) * 100), n: s.capacity })}
      />
      <Card
        label="Trucks on site"
        value={s.onSite}
        unit={t('/ {n} docks', { n: s.docksTotal })}
        meter={s.docksBusy / Math.max(1, s.docksTotal)}
        sub={t('{busy} docks busy · {road} en route', { busy: s.docksBusy, road: s.enRoute })}
      />
      <Card
        label="On-time arrivals"
        value={s.onTimePct ?? '—'}
        unit={s.onTimePct !== null ? '%' : undefined}
        meter={s.onTimePct !== null ? s.onTimePct / 100 : 0}
        sub={t('of {n} arrivals, ±30 min', { n: s.arrivals })}
      />
    </div>
  );
}
