import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { DEPARTMENT_BY_ID, DOCKS, type ContainerStatus, type DockDef, type TruckStatus } from '@yardline/shared';
import { useSelection } from '../store/selection';
import { useUi } from '../store/ui';
import { useWorld } from '../store/world';
import { ArrowRight } from './Icons';
import { ReplayBar } from './ReplayBar';
import { fmtTime, humanize } from './format';
import { t as tr } from '../lib/i18n';

interface Step {
  label: string;
  detail: ReactNode;
}

/**
 * A row that scrolls sideways: the mouse wheel scrolls it left and right, and arrow buttons
 * appear at whichever end has more to show. Touch screens swipe it as usual.
 */
function HScroll({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ends, setEnds] = useState({ left: false, right: false });

  const update = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    setEnds({ left: el.scrollLeft > 2, right: el.scrollLeft + el.clientWidth < el.scrollWidth - 2 });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    update();
    // a plain wheel scrolls up and down; turn it into sideways scrolling while there is room
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      el.scrollBy({ left: e.deltaY });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      el.removeEventListener('wheel', onWheel);
      ro.disconnect();
    };
  }, [update]);

  const page = (dir: number) => ref.current?.scrollBy({ left: dir * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  const arrow = (dir: number) => (
    <button
      onClick={() => page(dir)}
      aria-label={tr(dir < 0 ? 'Scroll left' : 'Scroll right')}
      className={`absolute top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full border border-black/10 bg-white text-ink shadow-md hover:border-brand hover:text-brand ${dir < 0 ? 'left-0' : 'right-0'}`}
    >
      <svg viewBox="0 0 16 16" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d={dir < 0 ? 'M10 3 5 8l5 5' : 'M6 3l5 5-5 5'} />
      </svg>
    </button>
  );

  return (
    <div className="relative min-w-0 flex-1">
      <div ref={ref} onScroll={update} className="no-scrollbar flex gap-1.5 overflow-x-auto">
        {children}
      </div>
      {ends.left && arrow(-1)}
      {ends.right && arrow(1)}
    </div>
  );
}

/** Horizontal tracker: done steps filled orange, the current one ringed, the rest outlined. */
function Stepper({ steps, current }: { steps: Step[]; current: number }) {
  return (
    <ol className="flex flex-1 items-start">
      {steps.map((s, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <li key={s.label} className="relative flex flex-1 flex-col items-center text-center">
            {i > 0 && <span className={`absolute top-[9px] right-1/2 left-[-50%] h-0.5 ${i <= current ? 'bg-brand' : 'bg-neutral-200'}`} />}
            <span
              className={`relative z-10 flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                done ? 'border-brand bg-brand' : now ? 'border-brand bg-white ring-4 ring-brand/20' : 'border-neutral-300 bg-white'
              }`}
            >
              {done && (
                <svg viewBox="0 0 12 12" className="h-3 w-3 text-white" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M2.5 6.2l2.3 2.3 4.7-5" />
                </svg>
              )}
              {now && <span className="h-2 w-2 rounded-full bg-brand" />}
            </span>
            <span className={`mt-2 text-[12px] font-semibold ${i <= current ? 'text-ink' : 'text-neutral-400'}`}>{tr(s.label)}</span>
            <span className="mt-0.5 text-[11px] text-neutral-500 tabular-nums">{s.detail}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Shell({ title, sub, children }: { title: ReactNode; sub: ReactNode; children: ReactNode }) {
  return (
    <div className="card pointer-events-auto flex items-center gap-6 px-5 py-4">
      <div className="w-[150px] shrink-0 xl:w-[210px]">
        <div className="text-[11px] font-medium tracking-wide text-neutral-500 uppercase">{title}</div>
        <div className="mt-1 text-[13px] text-ink">{sub}</div>
      </div>
      {children}
    </div>
  );
}

const SHIPMENT_STEP: Record<ContainerStatus, number> = { EXPECTED: -1, ARRIVED: 0, UNLOADING: 0, STORED: 1, LOADING: 2, DISPATCHED: 3, DELIVERED: 4 };

function ShipmentTracker({ containerId }: { containerId: string }) {
  const c = useWorld((s) => s.containers[containerId]);
  const sh = useWorld((s) => s.shipmentByContainer[containerId]);
  if (!c || !sh) return null;
  const steps: Step[] = [
    { label: 'Arrived', detail: sh.actualArrival ? fmtTime(sh.actualArrival) : `${tr('ETA')} ${fmtTime(sh.plannedArrival)}` },
    { label: 'In storage', detail: c.slotId ?? (SHIPMENT_STEP[c.status] > 1 ? tr('done') : '—') },
    { label: 'Loading', detail: sh.outboundTruckId ? tr(c.status === 'LOADING' ? 'now' : 'booked') : sh.plannedDeparture ? `${tr('plan')} ${fmtTime(sh.plannedDeparture)}` : '—' },
    { label: 'In transit', detail: sh.actualDeparture ? fmtTime(sh.actualDeparture) : '—' },
    { label: 'Delivered', detail: sh.deliveredAt ? fmtTime(sh.deliveredAt) : '—' },
  ];
  return (
    <Shell
      title={`${tr('Shipment')} ${sh.id}`}
      sub={
        <span className="flex items-center gap-1.5">
          <span className="truncate">{sh.origin.split(',')[0]}</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-brand" />
          <span className="truncate font-medium">{sh.destination.split(',')[0]}</span>
        </span>
      }
    >
      <Stepper steps={steps} current={SHIPMENT_STEP[c.status]} />
    </Shell>
  );
}

const TRUCK_STEP: Record<TruckStatus, number> = { EN_ROUTE: 0, AT_GATE: 1, WAITING: 1, DOCKING: 2, UNLOADING: 3, LOADING: 3, DEPARTING: 4, GONE: 5 };

function TruckTracker({ truckId }: { truckId: string }) {
  const t = useWorld((s) => s.trucks[truckId]);
  if (!t) return null;
  const working = t.status === 'LOADING' ? 'Loading' : 'Unloading';
  const steps: Step[] = [
    { label: 'En route', detail: t.status === 'EN_ROUTE' && t.eta ? `${tr('ETA')} ${fmtTime(t.eta)}` : t.origin.split(',')[0] },
    { label: t.status === 'WAITING' ? 'Waiting' : 'At gate', detail: t.status === 'WAITING' ? t.stallId : tr('check-in') },
    { label: 'Docking', detail: t.dockId ?? '—' },
    { label: working, detail: TRUCK_STEP[t.status] === 3 ? `${Math.round(t.progress * 100)}%` : TRUCK_STEP[t.status] > 3 ? tr('done') : '—' },
    { label: 'Departed', detail: t.destination.split(',')[0] },
  ];
  return (
    <Shell title={`${tr('Trip')} · ${t.plateNumber}`} sub={<span className="font-medium">{tr(humanize(t.status))}</span>}>
      <Stepper steps={steps} current={TRUCK_STEP[t.status]} />
    </Shell>
  );
}

const DOCK_KIND: Record<DockDef['kind'], string> = {
  door: 'Dock door',
  bay: 'Open bay',
  pit: 'Intake pit',
  spout: 'Loading spout',
};
const DOCK_PURPOSE = { in: 'receiving only', out: 'dispatch only' } as const;

function DockStrip() {
  const department = useUi((s) => s.department);
  const docks = useWorld((s) => s.docks);
  const trucks = useWorld((s) => s.trucks);
  const select = useSelection((s) => s.select);
  const list = DOCKS.filter((d) => department === 'all' || d.departmentId === department);
  const card = useRef<HTMLDivElement>(null);
  // hover card: which department a dock belongs to, drawn above the strip so the scroller can't clip it
  const [hover, setHover] = useState<{ dock: DockDef; x: number } | null>(null);
  const showHover = (dock: DockDef, el: HTMLElement) => {
    const box = card.current?.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    if (box) setHover({ dock, x: r.left + r.width / 2 - box.left });
  };
  const hoverDep = hover ? DEPARTMENT_BY_ID.get(hover.dock.departmentId) : undefined;
  const hoverTruck = hover && docks[hover.dock.id]?.truckId ? trucks[docks[hover.dock.id]!.truckId!] : undefined;
  return (
    <div ref={card} className="card pointer-events-auto relative flex items-center gap-4 px-4 py-3">
      {hover && hoverDep && (
        <div
          role="tooltip"
          className="pointer-events-none absolute bottom-full z-20 mb-2 w-[230px] -translate-x-1/2 rounded-xl border border-black/10 bg-white px-3 py-2.5 shadow-lg"
          style={{ left: Math.min(Math.max(hover.x, 125), (card.current?.clientWidth ?? 0) - 125) }}
        >
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-ink px-1.5 py-0.5 text-[11px] font-semibold text-white">{hover.dock.label}</span>
            <span className="text-[13px] font-semibold text-ink">{tr(hoverDep.name)}</span>
          </div>
          <div className="mt-1 text-[11px] text-neutral-500">{tr(hoverDep.blurb)}</div>
          <div className="mt-2 flex items-center justify-between border-t border-black/5 pt-2 text-[11px]">
            <span className="text-neutral-500">
              {tr(DOCK_KIND[hover.dock.kind])}
              {hover.dock.purpose ? ` · ${tr(DOCK_PURPOSE[hover.dock.purpose])}` : ''}
            </span>
            <span className={`font-medium ${hoverTruck ? 'text-brand' : 'text-neutral-500'}`}>
              {hoverTruck ? `${hoverTruck.plateNumber} · ${tr(humanize(hoverTruck.status))}` : tr('Free')}
            </span>
          </div>
        </div>
      )}
      <div className="shrink-0 pl-1">
        <div className="text-[11px] font-medium tracking-wide text-neutral-500 uppercase">{tr('Docks')}</div>
        <div className="mt-0.5 text-[13px] font-semibold text-ink tabular-nums">
          {tr('{n}/{total} busy', { n: list.filter((d) => docks[d.id]?.truckId).length, total: list.length })}
        </div>
      </div>
      <HScroll>
        {list.map((d) => {
          const t = docks[d.id]?.truckId ? trucks[docks[d.id]!.truckId!] : undefined;
          const busy = !!t;
          return (
            <button
              key={d.id}
              onClick={() => select({ kind: 'dock', id: d.id })}
              onMouseEnter={(e) => showHover(d, e.currentTarget)}
              onMouseLeave={() => setHover(null)}
              onFocus={(e) => showHover(d, e.currentTarget)}
              onBlur={() => setHover(null)}
              aria-label={`${d.label}, ${tr(DEPARTMENT_BY_ID.get(d.departmentId)?.name ?? '')}`}
              className={`flex ${list.length > 8 ? 'min-w-[92px] shrink-0' : 'min-w-[78px] flex-1'} flex-col rounded-xl border px-3 py-2 text-left transition-colors ${busy ? 'border-brand/30 bg-brand-pale hover:border-brand' : 'border-black/5 bg-neutral-50 hover:border-black/15'}`}
            >
              <span className="flex items-center justify-between text-[12px] font-semibold text-ink">
                {d.label}
                <span className={`h-1.5 w-1.5 rounded-full ${busy ? 'bg-brand' : 'bg-neutral-300'}`} />
              </span>
              <span className="mt-0.5 truncate text-[11px] text-neutral-500">{t ? `${t.plateNumber} · ${tr(humanize(t.status))}` : tr('Free')}</span>
            </button>
          );
        })}
      </HScroll>
    </div>
  );
}

/** Bottom strip: the selected shipment's or truck's progress, otherwise the dock board. */
export function BottomBar() {
  const ready = useWorld((s) => s.status === 'ready');
  const selected = useSelection((s) => s.selected);
  const replay = useWorld((s) => s.mode === 'replay');
  const feedOpen = useUi((s) => s.feedOpen);
  if (!ready) return null;
  // the right panel takes 400 px; on tablets the bar gives way to it instead of squeezing
  const panel = !!selected || feedOpen;
  const box = `pointer-events-none absolute bottom-3 left-[76px] z-10 md:bottom-5 md:left-[88px] ${panel ? 'right-[420px] max-lg:hidden' : 'right-3 md:right-5'}`;
  if (replay)
    return (
      <div className={box}>
        <ReplayBar />
      </div>
    );
  let content: ReactNode = <DockStrip />;
  if (selected?.kind === 'container') content = <ShipmentTracker containerId={selected.id} />;
  else if (selected?.kind === 'truck') content = <TruckTracker truckId={selected.id} />;
  return <div className={box}>{content}</div>;
}
