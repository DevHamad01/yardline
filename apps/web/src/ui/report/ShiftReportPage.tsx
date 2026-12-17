import { useEffect, useState } from 'react';
import type { KpiBucket, ShiftReport } from '@yardline/shared';
import { api } from '../../lib/api';
import { t } from '../../lib/i18n';
import { CHART, niceMax } from '../ops/chartParts';
import { fmtDate, fmtDateTime, fmtTime } from '../format';
import { Logo } from '../Logo';

/**
 * Printable shift report (?report=shift&hours=12). Plain document layout, A4 portrait;
 * the browser's print dialog saves it as PDF.
 */
export function ShiftReportPage() {
  const hours = Math.min(24, Math.max(1, Number(new URLSearchParams(location.search).get('hours')) || 12));
  const [r, setR] = useState<ShiftReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = `Yardline · ${t('Shift report')}`;
    api.shiftReport(hours).then(setR, () => setError(t('Could not load the report. Is the server running?')));
  }, [hours]);

  if (error) return <p className="p-10 text-[14px]">{error}</p>;
  if (!r) return <p className="p-10 text-[14px] text-neutral-500">{t('Loading…')}</p>;
  const k = r.kpis.totals;
  const tiles: [string, string][] = [
    [t('Trucks arrived'), String(r.events.trucksArrived)],
    [t('Trucks departed'), String(r.events.trucksDeparted)],
    [t('Units stored'), String(r.events.unitsStored)],
    [t('Units dispatched'), String(r.events.unitsDispatched)],
    [t('Avg turnaround'), k.turnaroundMin !== null ? `${Math.round(k.turnaroundMin)} min` : '—'],
    [t('Dock use'), `${Math.round(k.dockUse * 100)}%`],
  ];
  const total = r.departments.reduce((a, d) => ({ stored: a.stored + d.stored, capacity: a.capacity + d.capacity, onHold: a.onHold + d.onHold, inTransit: a.inTransit + d.inTransit }), { stored: 0, capacity: 0, onHold: 0, inTransit: 0 });

  return (
    <div className="report min-h-full bg-neutral-100 py-8 print:bg-white print:py-0">
      <div className="mx-auto mb-4 flex max-w-[794px] justify-end gap-2 print:hidden">
        <button className="btn btn-ghost" onClick={() => window.close()}>
          {t('Close')}
        </button>
        <button className="btn btn-primary" onClick={() => window.print()}>
          {t('Print or save as PDF')}
        </button>
      </div>
      <article className="mx-auto max-w-[794px] bg-white px-12 py-10 shadow-sm print:max-w-none print:px-0 print:py-0 print:shadow-none">
        <header className="flex items-start justify-between border-b-2 border-ink pb-4">
          <Logo />
          <div className="text-right">
            <h1 className="text-[20px] font-bold tracking-tight">{t('Shift report')}</h1>
            <div className="text-[12px] text-neutral-600">
              {fmtDate(r.from)} · {fmtTime(r.from)}–{fmtTime(r.generatedAt)} PKT
            </div>
          </div>
        </header>

        <section className="mt-5 grid grid-cols-6 gap-2">
          {tiles.map(([label, value]) => (
            <div key={label} className="rounded-lg border border-black/10 px-3 py-2">
              <div className="text-[10px] leading-tight font-medium tracking-wide text-neutral-500 uppercase">{label}</div>
              <div className="mt-1 text-[20px] leading-none font-semibold tabular-nums">{value}</div>
            </div>
          ))}
        </section>

        <section className="mt-6 break-inside-avoid">
          <h2 className="text-[13px] font-semibold">{t('Trucks through the gate, per hour')}</h2>
          <p className="mb-2 text-[11px] text-neutral-500">{t('The current hour, still filling up, is in orange.')}</p>
          <HourBars buckets={r.kpis.buckets} />
        </section>

        <section className="mt-6 break-inside-avoid">
          <h2 className="mb-2 text-[13px] font-semibold">{t('Stock by department')}</h2>
          <table className="w-full text-[12px]">
            <thead>
              <tr className="border-b border-ink text-left text-[10px] tracking-wide text-neutral-500 uppercase">
                <th className="py-1.5 font-semibold">{t('Department')}</th>
                <th className="py-1.5 text-right font-semibold">{t('Stored')}</th>
                <th className="py-1.5 text-right font-semibold">{t('Capacity')}</th>
                <th className="w-[150px] py-1.5 pl-4 font-semibold">{t('Full')}</th>
                <th className="py-1.5 text-right font-semibold">{t('Customs hold')}</th>
                <th className="py-1.5 text-right font-semibold">{t('In transit')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-200 tabular-nums">
              {r.departments.map((d) => (
                <tr key={d.id}>
                  <td className="py-1.5 font-medium">{t(d.name)}</td>
                  <td className="py-1.5 text-right">{d.stored}</td>
                  <td className="py-1.5 text-right text-neutral-500">{d.capacity}</td>
                  <td className="py-1.5 pl-4">
                    <FillBar value={d.stored / Math.max(1, d.capacity)} />
                  </td>
                  <td className="py-1.5 text-right">{d.onHold || '—'}</td>
                  <td className="py-1.5 text-right">{d.inTransit || '—'}</td>
                </tr>
              ))}
              <tr className="border-t border-ink font-semibold">
                <td className="py-1.5">{t('Total')}</td>
                <td className="py-1.5 text-right">{total.stored}</td>
                <td className="py-1.5 text-right text-neutral-500">{total.capacity}</td>
                <td className="py-1.5 pl-4">
                  <FillBar value={total.stored / Math.max(1, total.capacity)} />
                </td>
                <td className="py-1.5 text-right">{total.onHold}</td>
                <td className="py-1.5 text-right">{total.inTransit}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <div className="mt-6 grid grid-cols-2 gap-8">
          <section className="break-inside-avoid">
            <h2 className="mb-2 text-[13px] font-semibold">{t('Largest customers in storage')}</h2>
            <table className="w-full text-[12px]">
              <tbody className="divide-y divide-neutral-200">
                {r.topCustomers.map((c) => (
                  <tr key={c.name}>
                    <td className="py-1.5">{c.name}</td>
                    <td className="py-1.5 text-right tabular-nums">{t('{n} units', { n: c.units })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h2 className="mt-5 mb-2 text-[13px] font-semibold">{t('Other events')}</h2>
            <table className="w-full text-[12px]">
              <tbody className="divide-y divide-neutral-200 tabular-nums">
                <tr>
                  <td className="py-1.5">{t('Cleared by customs')}</td>
                  <td className="py-1.5 text-right">{r.events.customsCleared}</td>
                </tr>
                <tr>
                  <td className="py-1.5">{t('Moves between slots')}</td>
                  <td className="py-1.5 text-right">{r.events.moves}</td>
                </tr>
              </tbody>
            </table>
          </section>
          <section className="break-inside-avoid">
            <h2 className="mb-2 text-[13px] font-semibold">{t('Open alerts')}</h2>
            {r.alerts.length ? (
              <ul className="space-y-2 text-[12px]">
                {r.alerts.map((a) => (
                  <li key={a.title + a.detail} className="border-l-2 border-brand pl-2.5">
                    <div className="font-medium">{a.title}</div>
                    <div className="text-neutral-600">{a.detail}</div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[12px] text-neutral-500">{t('No open alerts.')}</p>
            )}
          </section>
        </div>

        <footer className="mt-8 flex justify-between border-t border-neutral-300 pt-2 text-[10px] text-neutral-500">
          <span>{t('Generated {when} · times are Pakistan time (PKT)', { when: fmtDateTime(r.generatedAt) })}</span>
          <span>Yardline</span>
        </footer>
      </article>
    </div>
  );
}

function FillBar({ value }: { value: number }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-200">
        <div className="h-full rounded-full bg-ink" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-8 text-right text-[11px] tabular-nums">{pct}%</span>
    </div>
  );
}

/** One series, fixed print width: charcoal columns, the current hour in orange, peak labelled. */
function HourBars({ buckets }: { buckets: KpiBucket[] }) {
  const W = 698;
  const H = 150;
  const pad = { l: 28, r: 4, t: 14, b: 20 };
  const max = niceMax(Math.max(1, ...buckets.map((b) => b.trucksIn)));
  const iw = W - pad.l - pad.r;
  const ih = H - pad.t - pad.b;
  const step = iw / Math.max(1, buckets.length);
  const bw = Math.max(4, step - 2); // 2px surface gap between columns
  const peak = buckets.reduce((best, b, i) => (b.trucksIn > (buckets[best]?.trucksIn ?? -1) ? i : best), 0);
  const now = Date.now();
  const ticks = [0, max / 2, max];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t('Trucks through the gate, per hour')}>
      {ticks.map((v) => {
        const y = pad.t + ih - (v / max) * ih;
        return (
          <g key={v}>
            <line x1={pad.l} x2={W - pad.r} y1={y} y2={y} stroke={CHART.grid} strokeWidth={1} />
            <text x={pad.l - 6} y={y + 3} textAnchor="end" fontSize={9} fill={CHART.text}>
              {v}
            </text>
          </g>
        );
      })}
      {buckets.map((b, i) => {
        const h = (b.trucksIn / max) * ih;
        const x = pad.l + i * step + (step - bw) / 2;
        const current = new Date(b.at).getTime() + 3_600_000 > now;
        const r = Math.min(4, bw / 2, h);
        const y = pad.t + ih - h;
        return (
          <g key={b.at}>
            <title>{`${fmtTime(b.at)}: ${b.trucksIn}`}</title>
            {h > 0 && <path d={`M${x},${pad.t + ih} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${pad.t + ih} Z`} fill={current ? CHART.now : CHART.past} />}
            {i === peak && b.trucksIn > 0 && (
              <text x={x + bw / 2} y={y - 4} textAnchor="middle" fontSize={9} fontWeight={600} fill={CHART.ink}>
                {b.trucksIn}
              </text>
            )}
            {i % 2 === 0 && (
              <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize={9} fill={CHART.text}>
                {fmtTime(b.at)}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
