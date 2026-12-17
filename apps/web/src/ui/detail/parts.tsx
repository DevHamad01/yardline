import type { ReactNode } from 'react';
import type { ContainerStatus, EntityKind, Movement, TruckStatus } from '@yardline/shared';
import { useSelection } from '../../store/selection';
import { ArrowRight, EntityIcon } from '../Icons';
import { fmtDateTime, fmtRelative, humanize } from '../format';
import { t } from '../../lib/i18n';

export type Tone = 'active' | 'attention' | 'ok' | 'pending' | 'muted';

const TONE: Record<Tone, string> = {
  active: 'bg-brand text-white',
  attention: 'bg-brand-pale text-brand-deep ring-1 ring-brand/30',
  ok: 'bg-ink text-white',
  pending: 'bg-white text-neutral-600 ring-1 ring-neutral-300',
  muted: 'bg-neutral-100 text-neutral-500',
};

export const containerTone: Record<ContainerStatus, Tone> = {
  EXPECTED: 'pending',
  ARRIVED: 'attention',
  UNLOADING: 'active',
  STORED: 'ok',
  LOADING: 'active',
  DISPATCHED: 'muted',
  DELIVERED: 'muted',
};

export const truckTone: Record<TruckStatus, Tone> = {
  EN_ROUTE: 'pending',
  AT_GATE: 'attention',
  WAITING: 'attention',
  DOCKING: 'active',
  UNLOADING: 'active',
  LOADING: 'active',
  DEPARTING: 'ok',
  GONE: 'muted',
};

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${TONE[tone]}`}>{typeof children === 'string' ? t(children) : children}</span>;
}

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-neutral-100 px-5 py-4">
      <div className="mb-2.5 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold tracking-wider text-neutral-400 uppercase">{t(title)}</h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function KV({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[13px]">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-neutral-500">{t(k)}</dt>
          <dd className="text-right font-medium text-ink">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Stat({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="rounded-xl bg-neutral-50 px-3 py-2.5">
      <div className="text-[11px] text-neutral-500">{t(label)}</div>
      <div className="mt-0.5 text-[15px] font-semibold text-ink">{typeof value === 'string' ? t(value) : value}</div>
      {sub && <div className="text-[11px] text-neutral-400">{typeof sub === 'string' ? t(sub) : sub}</div>}
    </div>
  );
}

export function Route({ from, to, note }: { from: string; to: string; note?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <div className="text-[11px] text-neutral-500">{t('Origin')}</div>
        <div className="truncate text-[13px] font-semibold">{from}</div>
      </div>
      <div className="flex flex-col items-center text-brand">
        <ArrowRight className="h-5 w-5" />
        {note && <div className="text-[10px] font-medium text-neutral-400">{typeof note === 'string' ? t(note) : note}</div>}
      </div>
      <div className="min-w-0 flex-1 text-right">
        <div className="text-[11px] text-neutral-500">{t('Destination')}</div>
        <div className="truncate text-[13px] font-semibold">{to}</div>
      </div>
    </div>
  );
}

export function Progress({ value, label }: { value: number; label?: ReactNode }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div>
      <div className="mb-1 flex justify-between text-[11px] text-neutral-500">
        <span>{typeof label === 'string' ? t(label) : label}</span>
        <span className="font-semibold text-ink">{pct}%</span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-neutral-100">
        <div className="h-full rounded-full bg-brand transition-[width] duration-700" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/** Row that selects another entity when clicked. */
export function EntityLink({ kind, id, title, subtitle, right }: { kind: EntityKind; id: string; title: ReactNode; subtitle?: ReactNode; right?: ReactNode }) {
  const select = useSelection((s) => s.select);
  return (
    <button
      onClick={() => select({ kind, id })}
      className="group flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-brand-pale"
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-neutral-100 text-neutral-600 group-hover:bg-white group-hover:text-brand">
        <EntityIcon kind={kind} className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold">{title}</span>
        {subtitle && <span className="block truncate text-[11px] text-neutral-500">{subtitle}</span>}
      </span>
      {right}
    </button>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-xl bg-neutral-50 px-3 py-2.5 text-[12px] text-neutral-500">{typeof children === 'string' ? t(children) : children}</p>;
}

/** Vertical time-stamped event list (newest first unless `ascending`). */
export function History({ items, ascending = false, limit = 12 }: { items: Movement[]; ascending?: boolean; limit?: number }) {
  const list = (ascending ? [...items] : [...items].sort((a, b) => b.at.localeCompare(a.at))).slice(0, limit);
  if (!list.length) return <Empty>No movements recorded yet.</Empty>;
  return (
    <ol className="relative space-y-3 pl-4 before:absolute before:top-1.5 before:bottom-1.5 before:left-[3px] before:w-px before:bg-neutral-200">
      {list.map((m) => (
        <li key={m.id} className="relative">
          <span className="absolute top-1.5 -left-4 h-[7px] w-[7px] rounded-full bg-ink ring-2 ring-white" />
          <div className="text-[12.5px] leading-snug text-ink">{m.message}</div>
          <div className="text-[11px] text-neutral-400">
            {fmtDateTime(m.at)} · {fmtRelative(m.at)} · {humanize(m.type.replace(/^(CONTAINER|TRUCK|FORKLIFT)_/, ''))}
          </div>
        </li>
      ))}
    </ol>
  );
}

export function Loading() {
  return (
    <div className="space-y-2 px-5 py-4">
      {[70, 90, 55].map((w) => (
        <div key={w} className="h-3 animate-pulse rounded bg-neutral-100" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}
