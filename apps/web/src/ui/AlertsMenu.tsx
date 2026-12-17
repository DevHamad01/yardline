import { useEffect, useRef, useState } from 'react';
import { DEPARTMENT_BY_ID, type AlertItem } from '@yardline/shared';
import { useAlerts } from '../store/alerts';
import { useSelection } from '../store/selection';
import { useWorld } from '../store/world';
import { BellIcon, EntityIcon } from './Icons';
import { fmtRelative } from './format';
import { t } from '../lib/i18n';

/** Bell in the top bar: warnings that need someone, then information. Clicking one flies to it. */
export function AlertsMenu() {
  const alerts = useAlerts((s) => s.alerts);
  const seen = useAlerts((s) => s.seen);
  const markSeen = useAlerts((s) => s.markSeen);
  const replay = useWorld((s) => s.mode === 'replay');
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    markSeen();
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open, alerts, markSeen]);

  const warnings = alerts.filter((a) => a.severity === 'warning');
  const infos = alerts.filter((a) => a.severity === 'info');
  const fresh = warnings.filter((a) => !seen.has(a.id)).length;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-label={`${t('Alerts')}: ${t('{n} need attention', { n: warnings.length })}`}
        title={t('Alerts')}
        className={`relative grid h-9 w-9 place-items-center rounded-xl border transition-colors ${open ? 'border-ink bg-white text-ink' : 'border-black/10 bg-neutral-50 text-neutral-600 hover:border-black/25 hover:text-ink'}`}
      >
        <BellIcon />
        {warnings.length > 0 && (
          <span className={`absolute -top-1.5 -right-1.5 grid h-[18px] min-w-[18px] place-items-center rounded-full px-1 text-[10px] font-bold text-white tabular-nums ring-2 ring-white ${fresh ? 'bg-brand' : 'bg-ink'}`}>
            {warnings.length}
          </span>
        )}
      </button>
      {open && (
        <div className="card absolute top-11 right-0 z-50 flex max-h-[min(560px,calc(100vh-90px))] w-[min(400px,calc(100vw-24px))] flex-col overflow-hidden">
          <div className="border-b border-black/5 px-4 pt-3.5 pb-3">
            <div className="text-[11px] font-medium tracking-wide text-neutral-500 uppercase">{t('Alerts')}</div>
            <div className="mt-0.5 text-[14px] font-semibold text-ink">
              {warnings.length ? (warnings.length === 1 ? t('1 needs attention') : t('{n} need attention', { n: warnings.length })) : t('Nothing needs attention')}
            </div>
            {replay && <div className="mt-1 text-[11px] text-neutral-500">{t('Alerts are about the yard right now, not the replayed moment.')}</div>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {warnings.length > 0 && <Group title={t('Needs attention')} items={warnings} expanded={expanded} setExpanded={setExpanded} close={() => setOpen(false)} />}
            {infos.length > 0 && <Group title={t('For information')} items={infos} expanded={expanded} setExpanded={setExpanded} close={() => setOpen(false)} />}
            {!alerts.length && <div className="px-3 py-8 text-center text-[13px] text-neutral-500">{t('All clear: no late trucks, long waits or low batteries.')}</div>}
          </div>
        </div>
      )}
    </div>
  );
}

function Group({ title, items, expanded, setExpanded, close }: { title: string; items: AlertItem[]; expanded: string | null; setExpanded: (id: string | null) => void; close: () => void }) {
  const select = useSelection((s) => s.select);
  const go = (ref: AlertItem['entity']) => {
    if (!ref) return;
    select(ref);
    close();
  };
  return (
    <div className="mb-1">
      <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold tracking-wider text-neutral-400 uppercase">{title}</div>
      {items.map((a) => {
        const dept = a.departmentId ? DEPARTMENT_BY_ID.get(a.departmentId)?.name : null;
        const isOpen = expanded === a.id;
        return (
          <div key={a.id} className="rounded-xl hover:bg-neutral-50">
            <button onClick={() => (a.items?.length ? setExpanded(isOpen ? null : a.id) : go(a.entity))} className="flex w-full gap-3 px-2.5 py-2 text-left">
              <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg ${a.severity === 'warning' ? 'bg-brand text-white' : 'bg-neutral-100 text-charcoal'}`}>
                {a.entity ? <EntityIcon kind={a.entity.kind} className="h-4 w-4" /> : '!'}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] leading-snug font-medium text-ink">{a.title}</span>
                <span className="mt-0.5 block text-[12px] leading-snug text-neutral-500">{a.detail}</span>
                <span className="mt-0.5 block text-[11px] text-neutral-400">
                  {[dept ? t(dept) : null, a.since ? `${t('since')} ${fmtRelative(a.since)}` : null, a.items?.length ? (isOpen ? t('hide list') : t('show {n}', { n: a.items.length })) : null].filter(Boolean).join(' · ')}
                </span>
              </span>
            </button>
            {isOpen && (
              <div className="pb-2 pl-12">
                {a.items!.map((it) => (
                  <button key={it.id} onClick={() => go({ kind: it.kind, id: it.id })} className="flex w-full items-baseline justify-between gap-2 rounded-md px-2 py-1 text-left text-[12px] hover:bg-white">
                    <span className="font-mono font-medium text-ink">{it.id}</span>
                    <span className="text-neutral-500">{it.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
