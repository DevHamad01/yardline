import { useEffect, useMemo, useState } from 'react';
import { DEPARTMENTS, DOCKS, type DockSchedule, type DockVisit } from '@yardline/shared';
import { api } from '../../lib/api';
import { serverNow } from '../../lib/clock';
import { useSelection } from '../../store/selection';
import { useUi } from '../../store/ui';
import { useWorld } from '../../store/world';
import { fmtTime } from '../format';
import { CHART, Tooltip, useWidth } from './chartParts';
import { t as tr } from '../../lib/i18n';

const BEFORE = 3 * 3_600_000;
const AFTER = 45 * 60_000;
const ROW = 26;
const LABEL_W = 132;

const WORK: Record<DockVisit['work'], string> = { unload: 'Unloading', load: 'Loading', both: 'Unloading + loading' };

/**
 * Who was, is and will be at each dock: a time chart with one row per dock, grouped by
 * department. Finished stays are grey, trucks at a dock now are orange; trucks on their way
 * (docks are assigned at the gate) are listed by ETA.
 */
export function DockScheduleView() {
  const [data, setData] = useState<DockSchedule | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [table, setTable] = useState(false);
  const department = useUi((s) => s.department);

  useEffect(() => {
    let alive = true;
    const load = () => {
      const now = serverNow();
      api.schedule(now - BEFORE, now + AFTER).then(
        (d) => alive && (setData(d), setError(null)),
        (e) => alive && setError(String(e)),
      );
    };
    load();
    const t = setInterval(load, 15_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  if (!data) return <div className="px-6 py-16 text-center text-[13px] text-neutral-500">{error ?? 'Loading…'}</div>;
  const depts = DEPARTMENTS.filter((d) => department === 'all' || d.id === department);
  return (
    <div className="px-5 pt-4 pb-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <div className="text-[13px] font-semibold text-ink">{tr('Last 3 hours and next 45 minutes')}</div>
          <div className="mt-1 flex items-center gap-4 text-[12px] text-neutral-500">
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-[3px]" style={{ background: CHART.done }} /> {tr('Finished')}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-[3px]" style={{ background: CHART.now }} /> {tr('At the dock now')}
            </span>
            {department !== 'all' && <span>{tr('Showing {dept} only', { dept: tr(depts[0]?.name ?? '') })}</span>}
          </div>
        </div>
        <button onClick={() => setTable((v) => !v)} className="h-8 rounded-lg border border-black/10 px-3 text-[12px] font-medium text-neutral-600 hover:border-black/25 hover:text-ink">
          {tr(table ? 'Show chart' : 'Show table')}
        </button>
      </div>
      {table ? <VisitTable data={data} depts={depts.map((d) => d.id)} /> : <Timeline data={data} depts={depts} />}
      <Expected data={data} />
    </div>
  );
}

function Timeline({ data, depts }: { data: DockSchedule; depts: typeof DEPARTMENTS }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ v: DockVisit; x: number; y: number } | null>(null);
  const select = useSelection((s) => s.select);
  const setOps = useUi((s) => s.setOps);
  const trucks = useWorld((s) => s.trucks);
  const from = new Date(data.from).getTime();
  const to = new Date(data.to).getTime();
  const now = new Date(data.now).getTime();
  const trackW = Math.max(0, width - LABEL_W);
  const x = (t: number) => LABEL_W + ((Math.min(to, Math.max(from, t)) - from) / (to - from)) * trackW;
  const ticks = useMemo(() => {
    const out: number[] = [];
    for (let t = Math.ceil(from / 1_800_000) * 1_800_000; t <= to; t += 1_800_000) out.push(t);
    return out;
  }, [from, to]);

  const rows: ({ kind: 'dept'; name: string } | { kind: 'dock'; id: string })[] = [];
  for (const d of depts) {
    rows.push({ kind: 'dept', name: d.name });
    for (const dock of DOCKS.filter((k) => k.departmentId === d.id)) rows.push({ kind: 'dock', id: dock.id });
  }
  const height = rows.length * ROW + 24;

  return (
    <div ref={ref} className="relative mt-3 select-none" onMouseLeave={() => setHover(null)}>
      {width > 0 && (
        <svg width={width} height={height} role="img" aria-label={tr('Dock schedule')}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={x(t)} x2={x(t)} y1={0} y2={height - 20} stroke={CHART.grid} strokeWidth={1} />
              <text x={x(t)} y={height - 6} textAnchor="middle" fontSize={10} fill={CHART.text} className="tabular-nums">
                {fmtTime(new Date(t).toISOString())}
              </text>
            </g>
          ))}
          {rows.map((r, i) => {
            const top = i * ROW;
            if (r.kind === 'dept')
              return (
                <text key={`d${i}`} x={0} y={top + ROW - 8} fontSize={10} fontWeight={600} fill={CHART.text} letterSpacing={0.6}>
                  {r.name.toUpperCase()}
                </text>
              );
            const visits = data.visits.filter((v) => v.dockId === r.id);
            return (
              <g key={r.id}>
                <line x1={LABEL_W} x2={width} y1={top + ROW / 2} y2={top + ROW / 2} stroke="#F3F3F0" strokeWidth={1} />
                <text x={12} y={top + ROW / 2} dy="0.32em" fontSize={12} fontWeight={600} fill={CHART.ink}>
                  {r.id}
                </text>
                {visits.map((v) => {
                  const a = x(new Date(v.from).getTime());
                  const b = x(v.to ? new Date(v.to).getTime() : now);
                  const w = Math.max(3, b - a - 2); // 2px surface gap between back-to-back stays
                  const open = !v.to;
                  return (
                    <g
                      key={`${v.truckId}${v.from}`}
                      className="cursor-pointer"
                      onMouseMove={(e) => {
                        const box = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
                        setHover({ v, x: e.clientX - box.left, y: top + 4 });
                      }}
                      onClick={() => {
                        if (!trucks[v.truckId]) return;
                        setOps(null);
                        select({ kind: 'truck', id: v.truckId });
                      }}
                    >
                      <rect x={a} y={top + 5} width={w} height={ROW - 10} rx={4} fill={open ? CHART.now : CHART.done} />
                      {w > 62 && (
                        <text x={a + 6} y={top + ROW / 2} dy="0.32em" fontSize={10} fontWeight={600} fill={CHART.ink}>
                          {v.plateNumber}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}
          {/* now: a dashed reference line with its name */}
          <line x1={x(now)} x2={x(now)} y1={0} y2={height - 20} stroke={CHART.text} strokeWidth={1.5} strokeDasharray="6 4" />
          <rect x={x(now) - 16} y={height - 19} width={32} height={15} rx={4} fill="#FFFFFF" />
          <text x={x(now)} y={height - 8} textAnchor="middle" fontSize={10} fontWeight={600} fill={CHART.ink}>
            Now
          </text>
        </svg>
      )}
      {hover && (
        <Tooltip x={hover.x} y={hover.y}>
          <div className="font-semibold">
            {hover.v.plateNumber} · {tr('Dock')} {hover.v.dockId}
          </div>
          <div>
            {fmtTime(hover.v.from)}–{hover.v.to ? fmtTime(hover.v.to) : 'now'} · {Math.round(((hover.v.to ? new Date(hover.v.to).getTime() : now) - new Date(hover.v.from).getTime()) / 60_000)} min
          </div>
          <div className="text-white/70">{tr(WORK[hover.v.work])}</div>
        </Tooltip>
      )}
    </div>
  );
}

function VisitTable({ data, depts }: { data: DockSchedule; depts: string[] }) {
  const docks = new Set(DOCKS.filter((d) => depts.includes(d.departmentId)).map((d) => d.id));
  const rows = data.visits.filter((v) => docks.has(v.dockId)).sort((a, b) => b.from.localeCompare(a.from));
  return (
    <div className="mt-3 max-h-[420px] overflow-y-auto rounded-xl border border-black/5">
      <table className="w-full text-[12px]">
        <thead className="sticky top-0 bg-neutral-50 text-left text-[11px] text-neutral-500">
          <tr>
            {['Dock', 'Truck', 'Arrived at dock', 'Left', 'Minutes', 'Work'].map((h) => (
              <th key={h} className="px-3 py-2 font-medium">
                {tr(h)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="tabular-nums">
          {rows.map((v) => (
            <tr key={`${v.truckId}${v.from}`} className="border-t border-black/5">
              <td className="px-3 py-1.5 font-medium text-ink">{v.dockId}</td>
              <td className="px-3 py-1.5">{v.plateNumber}</td>
              <td className="px-3 py-1.5">{fmtTime(v.from)}</td>
              <td className="px-3 py-1.5">{v.to ? fmtTime(v.to) : 'still there'}</td>
              <td className="px-3 py-1.5">{Math.round(((v.to ? new Date(v.to).getTime() : Date.now()) - new Date(v.from).getTime()) / 60_000)}</td>
              <td className="px-3 py-1.5">{tr(WORK[v.work])}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Expected({ data }: { data: DockSchedule }) {
  const select = useSelection((s) => s.select);
  const setOps = useUi((s) => s.setOps);
  const department = useUi((s) => s.department);
  const list = data.expected.filter((e) => department === 'all' || e.departmentId === department);
  return (
    <div className="mt-4">
      <div className="text-[13px] font-semibold text-ink">{tr('On the way')}</div>
      <div className="text-[12px] text-neutral-500">Docks are given out at the gate, so these trucks don't have one yet.</div>
      {list.length ? (
        <div className="mt-2 flex flex-wrap gap-2">
          {list.map((e) => (
            <button
              key={e.truckId}
              onClick={() => {
                setOps(null);
                select({ kind: 'truck', id: e.truckId });
              }}
              className={`rounded-xl border px-3 py-2 text-left hover:border-black/25 ${e.late ? 'border-brand/50 bg-brand-pale' : 'border-black/10 bg-white'}`}
            >
              <div className="text-[12px] font-semibold text-ink">{e.plateNumber}</div>
              <div className="text-[11px] text-neutral-500 tabular-nums">
                {tr('ETA')} {fmtTime(e.eta)}
                {e.late && <span className="ml-1.5 font-semibold text-brand-deep">· {tr('Late')}</span>}
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="mt-2 text-[12px] text-neutral-500">{tr('No trucks on the way right now.')}</div>
      )}
    </div>
  );
}
