import { useEffect, useState } from 'react';
import { REPLAY_HOURS, type KpiBucket, type Kpis } from '@yardline/shared';
import { api } from '../../lib/api';
import { fmtTime } from '../format';
import { CHART, Tooltip, niceMax, useWidth } from './chartParts';
import { t as tr } from '../../lib/i18n';

interface Measure {
  key: string;
  title: string;
  note: string;
  value: (b: KpiBucket) => number | null;
  format: (v: number) => string;
  /** fixed axis top, e.g. 100 % */
  max?: number;
}

const MEASURES: Measure[] = [
  { key: 'trucks', title: 'Trucks through the gate', note: 'arrivals per hour', value: (b) => b.trucksIn, format: (v) => String(Math.round(v)) },
  { key: 'in', title: 'Cargo stored', note: 'units put away per hour', value: (b) => b.unitsIn, format: (v) => String(Math.round(v)) },
  { key: 'out', title: 'Cargo dispatched', note: 'units loaded out per hour', value: (b) => b.unitsOut, format: (v) => String(Math.round(v)) },
  { key: 'dock', title: 'Dock use', note: 'share of dock time with a truck at it', value: (b) => b.dockUse * 100, format: (v) => `${Math.round(v)}%`, max: 100 },
  { key: 'turn', title: 'Truck turnaround', note: 'gate to departure, average minutes', value: (b) => b.turnaroundMin, format: (v) => `${Math.round(v)} min` },
];

/** KPIs per hour over the replay window: five single-series column charts and their totals. */
export function KpiView() {
  const [kpis, setKpis] = useState<Kpis | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [table, setTable] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () =>
      api.kpis(REPLAY_HOURS).then(
        (k) => alive && (setKpis(k), setError(null)),
        (e) => alive && setError(String(e)),
      );
    void load();
    const t = setInterval(load, 30_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  if (!kpis) return <div className="px-6 py-16 text-center text-[13px] text-neutral-500">{error ?? 'Loading…'}</div>;
  const t = kpis.totals;
  return (
    <div className="px-5 pt-4 pb-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="text-[13px] font-semibold text-ink">{tr('Last {n} hours', { n: kpis.hours })}</div>
          <div className="text-[12px] text-neutral-500">{tr('Per hour. The current hour, still filling up, is in orange.')}</div>
        </div>
        <button onClick={() => setTable((v) => !v)} className="h-8 rounded-lg border border-black/10 px-3 text-[12px] font-medium text-neutral-600 hover:border-black/25 hover:text-ink">
          {tr(table ? 'Show charts' : 'Show table')}
        </button>
      </div>
      <div className="mt-3 grid grid-cols-5 gap-3">
        <Tile label="Trucks handled" value={String(t.trucks)} />
        <Tile label="Units stored" value={String(t.unitsIn)} />
        <Tile label="Units dispatched" value={String(t.unitsOut)} />
        <Tile label="Avg. dock use" value={`${Math.round(t.dockUse * 100)}%`} />
        <Tile label="Avg. turnaround" value={t.turnaroundMin !== null ? `${Math.round(t.turnaroundMin)} min` : '—'} />
      </div>
      {table ? (
        <KpiTable kpis={kpis} />
      ) : (
        <div className="mt-4 grid grid-cols-3 gap-3">
          {MEASURES.map((m) => (
            <ColumnChart key={m.key} measure={m} buckets={kpis.buckets} />
          ))}
        </div>
      )}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-neutral-50 px-4 py-3">
      <div className="text-[11px] font-medium text-neutral-500">{tr(label)}</div>
      <div className="mt-1 text-[22px] leading-none font-semibold text-ink">{value}</div>
    </div>
  );
}

const H = 150;
const PAD = { top: 18, right: 8, bottom: 22, left: 48 };

function ColumnChart({ measure, buckets }: { measure: Measure; buckets: KpiBucket[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const values = buckets.map(measure.value);
  const max = measure.max ?? niceMax(Math.max(1, ...values.map((v) => v ?? 0)));
  const plotW = Math.max(0, width - PAD.left - PAD.right);
  const plotH = H - PAD.top - PAD.bottom;
  const band = plotW / buckets.length;
  const barW = Math.min(24, band * 0.62);
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH;
  const ticks = [0, max / 2, max];
  const now = Date.now();
  const isCurrent = (b: KpiBucket) => new Date(b.at).getTime() + 3_600_000 > now;
  // label only the peak (selective labels; the tooltip and table carry the rest)
  let peak = -1;
  values.forEach((v, i) => v !== null && (peak < 0 || v > (values[peak] ?? -1)) && (peak = i));

  return (
    <div className="rounded-xl border border-black/5 px-3 pt-3 pb-1">
      <div className="px-1 text-[13px] font-semibold text-ink">{tr(measure.title)}</div>
      <div className="px-1 text-[11px] text-neutral-500">{tr(measure.note)}</div>
      <div ref={ref} className="relative mt-1" onMouseLeave={() => setHover(null)}>
        {width > 0 && (
          <svg width={width} height={H} role="img" aria-label={`${tr(measure.title)}, ${tr('per hour')}`}>
            {ticks.map((tk) => (
              <g key={tk}>
                <line x1={PAD.left} x2={width - PAD.right} y1={y(tk)} y2={y(tk)} stroke={CHART.grid} strokeWidth={1} />
                <text x={PAD.left - 6} y={y(tk)} dy="0.32em" textAnchor="end" fontSize={10} fill={CHART.text} className="tabular-nums">
                  {measure.format(tk)}
                </text>
              </g>
            ))}
            {buckets.map((b, i) => {
              const v = values[i];
              const cx = PAD.left + band * (i + 0.5);
              const top = v ? y(v) : y(0);
              const h = y(0) - top;
              const r = Math.min(4, h, barW / 2);
              return (
                <g key={b.at}>
                  {v !== null && h > 0 && (
                    <path
                      d={`M${cx - barW / 2},${y(0)} V${top + r} Q${cx - barW / 2},${top} ${cx - barW / 2 + r},${top} H${cx + barW / 2 - r} Q${cx + barW / 2},${top} ${cx + barW / 2},${top + r} V${y(0)} Z`}
                      fill={isCurrent(b) ? CHART.now : CHART.past}
                      opacity={hover === null || hover === i ? 1 : 0.55}
                    />
                  )}
                  {i === peak && v !== null && v > 0 && (
                    <text x={cx} y={top - 5} textAnchor="middle" fontSize={10} fontWeight={600} fill={CHART.ink} className="tabular-nums">
                      {measure.format(v)}
                    </text>
                  )}
                  {i % 2 === 0 && (
                    <text x={cx} y={H - 6} textAnchor="middle" fontSize={10} fill={CHART.text} className="tabular-nums">
                      {fmtTime(b.at).replace(/:00/, '')}
                    </text>
                  )}
                  {/* hit target: the whole column band, not just the bar */}
                  <rect x={cx - band / 2} y={PAD.top} width={band} height={plotH} fill="transparent" onMouseEnter={() => setHover(i)} />
                </g>
              );
            })}
            <line x1={PAD.left} x2={width - PAD.right} y1={y(0)} y2={y(0)} stroke="#CFCFCA" strokeWidth={1} />
          </svg>
        )}
        {hover !== null && (
          <Tooltip x={PAD.left + band * (hover + 0.5)} y={values[hover] ? y(values[hover]!) : y(0)}>
            <div className="font-semibold">
              {fmtTime(buckets[hover].at)}–{fmtTime(new Date(new Date(buckets[hover].at).getTime() + 3_600_000).toISOString())}
              {isCurrent(buckets[hover]) ? ' (so far)' : ''}
            </div>
            <div>{values[hover] === null ? 'no trucks left this hour' : measure.format(values[hover]!)}</div>
          </Tooltip>
        )}
      </div>
    </div>
  );
}

function KpiTable({ kpis }: { kpis: Kpis }) {
  return (
    <div className="mt-4 overflow-hidden rounded-xl border border-black/5">
      <table className="w-full text-[12px]">
        <thead className="bg-neutral-50 text-left text-[11px] text-neutral-500">
          <tr>
            {['Hour', 'Trucks in', 'Trucks out', 'Units stored', 'Units dispatched', 'Dock use', 'Turnaround'].map((h) => (
              <th key={h} className="px-3 py-2 font-medium">
                {tr(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {kpis.buckets.map((b) => (
            <tr key={b.at} className="border-t border-black/5">
              <td className="px-3 py-1.5 font-medium text-ink">{fmtTime(b.at)}</td>
              <td className="px-3 py-1.5">{b.trucksIn}</td>
              <td className="px-3 py-1.5">{b.trucksOut}</td>
              <td className="px-3 py-1.5">{b.unitsIn}</td>
              <td className="px-3 py-1.5">{b.unitsOut}</td>
              <td className="px-3 py-1.5">{Math.round(b.dockUse * 100)}%</td>
              <td className="px-3 py-1.5">{b.turnaroundMin !== null ? `${Math.round(b.turnaroundMin)} min` : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
