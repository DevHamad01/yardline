import { useEffect, useMemo, useRef, useState } from 'react';
import { ALL_SLOTS, DOCKS, type EntityKind } from '@yardline/shared';
import { useWorld } from '../store/world';
import { useSelection, type EntityRef } from '../store/selection';
import { EntityIcon } from './Icons';
import { humanize } from './format';
import { t as tr } from '../lib/i18n';

interface Hit {
  ref: EntityRef;
  title: string;
  sub: string;
  score: number;
}

const norm = (s: string) => s.toLowerCase().replace(/[\s-]/g, '');

/** Find a container, truck, driver, forklift, dock or bay and fly the camera to it. "/" focuses. */
export function SearchBox() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const select = useSelection((s) => s.select);
  const containers = useWorld((s) => s.containers);
  const trucks = useWorld((s) => s.trucks);
  const drivers = useWorld((s) => s.drivers);
  const forklifts = useWorld((s) => s.forklifts);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        input.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const hits = useMemo<Hit[]>(() => {
    const n = norm(q);
    if (n.length < 2) return [];
    const out: Hit[] = [];
    const test = (ref: EntityRef, title: string, sub: string, fields: string[]) => {
      let best = 0;
      for (const f of fields) {
        const v = norm(f);
        if (v === n) best = Math.max(best, 3);
        else if (v.startsWith(n)) best = Math.max(best, 2);
        else if (v.includes(n)) best = Math.max(best, 1);
      }
      if (best) out.push({ ref, title, sub, score: best });
    };
    for (const c of Object.values(containers)) {
      if (c.status === 'DELIVERED') continue;
      const where = c.slotId ? c.slotId : c.truckId ? `${tr('on')} ${trucks[c.truckId]?.plateNumber ?? c.truckId}` : tr(humanize(c.status));
      test({ kind: 'container', id: c.id }, c.id, `${c.type} · ${c.contents} · ${where}`, [c.id, c.contents, c.customer]);
    }
    for (const t of Object.values(trucks)) {
      const d = drivers[t.driverId];
      test({ kind: 'truck', id: t.id }, t.plateNumber, `${t.company} · ${d?.name ?? ''} · ${tr(humanize(t.status))}`, [t.plateNumber, t.id, t.company, d?.name ?? '']);
    }
    for (const f of Object.values(forklifts)) test({ kind: 'forklift', id: f.id }, f.code, `${tr(f.kind === 'HEAVY' ? 'Side loader' : 'Forklift')} · ${f.operator}`, [f.code, f.operator]);
    for (const d of DOCKS) test({ kind: 'dock', id: d.id }, `${tr('Dock')} ${d.label}`, tr('Loading dock'), [d.id, `dock${d.id}`]);
    if (/^[a-z]-?\d/i.test(q.trim()))
      for (const s of ALL_SLOTS)
        if (s.tier === 1) test({ kind: 'slot', id: s.id }, `${tr('Zone')} ${s.zoneId} · ${tr('Bay')} ${String(s.bay).padStart(2, '0')}`, tr('Storage bay'), [`${s.zoneId}-${String(s.bay).padStart(2, '0')}`]);
    return out.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title)).slice(0, 8);
  }, [q, containers, trucks, drivers, forklifts]);

  const choose = (h: Hit | undefined) => {
    if (!h) return;
    select(h.ref);
    setOpen(false);
    setQ('');
    input.current?.blur();
  };

  return (
    <div className="relative w-[200px] lg:w-[260px] xl:w-[340px]">
      <div className="flex h-9 items-center gap-2 rounded-xl border border-black/5 bg-neutral-100 px-3 focus-within:border-brand/40 focus-within:bg-white focus-within:ring-2 focus-within:ring-brand/15">
        <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0 text-neutral-400" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round">
          <circle cx="9" cy="9" r="5.5" />
          <path d="M13.2 13.2L17 17" />
        </svg>
        <input
          ref={input}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') setActive((a) => Math.min(a + 1, hits.length - 1));
            else if (e.key === 'ArrowUp') setActive((a) => Math.max(a - 1, 0));
            else if (e.key === 'Enter') choose(hits[active]);
            else if (e.key === 'Escape') {
              e.stopPropagation();
              setOpen(false);
              input.current?.blur();
            }
          }}
          placeholder={tr('Search container, truck, driver, bay…')}
          className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none placeholder:text-neutral-400"
        />
        <kbd className="rounded border border-black/10 bg-white px-1.5 text-[10px] font-medium text-neutral-400">/</kbd>
      </div>
      {open && q.trim().length >= 2 && (
        <div className="card absolute top-11 right-0 z-40 w-[min(420px,calc(100vw-24px))] overflow-hidden py-1.5">
          {hits.length === 0 && <div className="px-4 py-3 text-[13px] text-neutral-500">{tr('No matches for “{q}”.', { q })}</div>}
          {hits.map((h, i) => (
            <button
              key={`${h.ref.kind}:${h.ref.id}`}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(h)}
              className={`flex w-full items-center gap-3 px-3 py-2 text-left ${i === active ? 'bg-brand-pale' : ''}`}
            >
              <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${i === active ? 'bg-brand text-white' : 'bg-neutral-100 text-charcoal'}`}>
                <EntityIcon kind={h.ref.kind as EntityKind} className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium text-ink">{h.title}</span>
                <span className="block truncate text-[12px] text-neutral-500">{h.sub}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
