import type { ReactNode } from 'react';
import { useStats } from '../lib/stats';
import { useWorld } from '../store/world';

function Card({ label, value, unit, sub, meter }: { label: string; value: ReactNode; unit?: string; sub: ReactNode; meter?: number }) {
  return (
    <div className="card w-[188px] px-4 pt-3 pb-3.5">
      <div className="text-[11px] font-medium tracking-wide text-neutral-500 uppercase">{label}</div>
      <div className="mt-1 flex items-baseline gap-1">
        <span className="text-[26px] leading-none font-semibold tracking-tight text-ink tabular-nums">{value}</span>
        {unit && <span className="text-[13px] font-medium text-neutral-500">{unit}</span>}
      </div>
      {meter !== undefined && (
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-neutral-100">
          <div className="h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${Math.max(2, Math.min(100, meter * 100))}%` }} />
        </div>
      )}
      <div className="mt-2 truncate text-[12px] text-neutral-500">{sub}</div>
    </div>
  );
}

/** Headline numbers under the top bar; they follow the department switcher. */
export function StatCards() {
  const ready = useWorld((s) => s.status === 'ready');
  const s = useStats();
  if (!ready) return null;
  return (
    <div className="pointer-events-auto absolute top-[72px] left-5 z-10 flex gap-3">
      <Card
        label="In storage"
        value={s.stored}
        unit="items"
        meter={s.stored / Math.max(1, s.capacity)}
        sub={`${Math.round((s.stored / Math.max(1, s.capacity)) * 100)}% of ${s.capacity} slots full`}
      />
      <Card
        label="Trucks on site"
        value={s.onSite}
        unit={`/ ${s.docksTotal} docks`}
        meter={s.docksBusy / Math.max(1, s.docksTotal)}
        sub={`${s.docksBusy} docks busy · ${s.enRoute} en route`}
      />
      <Card
        label="On-time arrivals"
        value={s.onTimePct ?? '—'}
        unit={s.onTimePct !== null ? '%' : undefined}
        meter={s.onTimePct !== null ? s.onTimePct / 100 : 0}
        sub={`of ${s.arrivals} arrivals, ±30 min`}
      />
    </div>
  );
}
