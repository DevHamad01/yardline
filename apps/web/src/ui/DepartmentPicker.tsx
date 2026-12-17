import { useEffect, useRef, useState } from 'react';
import { DEPARTMENTS, DEPARTMENT_BY_ID, type RowId } from '@yardline/shared';
import { useUi } from '../store/ui';
import { t } from '../lib/i18n';

const ROW_TITLE: Record<RowId, string> = { south: 'South row', north: 'North row' };

/** Department switcher: a button with a grouped drop-down (south row, north row). */
export function DepartmentPicker() {
  const department = useUi((s) => s.department);
  const setDepartment = useUi((s) => s.setDepartment);
  const resetView = useUi((s) => s.resetView);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);

  const current = DEPARTMENT_BY_ID.get(department);
  const pick = (id: string) => {
    setOpen(false);
    if (id === 'all') resetView();
    else setDepartment(id);
  };

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={`flex h-9 items-center gap-2 rounded-xl border px-3 text-[13px] font-medium transition-colors ${open ? 'border-ink bg-white' : 'border-black/10 bg-neutral-50 hover:border-black/25'}`}
      >
        <span className="hidden text-[11px] tracking-wide text-neutral-500 uppercase lg:inline">{t('Department')}</span>
        <span className="text-ink">{t(current?.name ?? 'All departments')}</span>
        <svg viewBox="0 0 12 12" className={`h-3 w-3 text-neutral-500 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" strokeWidth="1.8">
          <path d="M3 4.5l3 3 3-3" />
        </svg>
      </button>
      {open && (
        <div className="card absolute top-11 left-0 z-50 w-[min(440px,calc(100vw-24px))] p-2">
          <button
            onClick={() => pick('all')}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-[13px] font-semibold ${department === 'all' ? 'bg-ink text-white' : 'text-ink hover:bg-neutral-100'}`}
          >
            {t('All departments')}
            <span className={`text-[11px] font-normal ${department === 'all' ? 'text-white/60' : 'text-neutral-400'}`}>{t('whole campus')}</span>
          </button>
          <div className="mt-1 grid grid-cols-2 gap-2">
            {(['south', 'north'] as RowId[]).map((row) => (
              <div key={row}>
                <div className="px-3 pt-2 pb-1 text-[10px] font-semibold tracking-wider text-neutral-400 uppercase">{t(ROW_TITLE[row])}</div>
                {DEPARTMENTS.filter((d) => d.row === row).map((d) => {
                  const on = department === d.id;
                  return (
                    <button key={d.id} onClick={() => pick(d.id)} className={`block w-full rounded-lg px-3 py-1.5 text-left ${on ? 'bg-brand text-white' : 'hover:bg-neutral-100'}`}>
                      <span className={`block text-[13px] font-medium ${on ? '' : 'text-ink'}`}>{t(d.name)}</span>
                      <span className={`block truncate text-[11px] ${on ? 'text-white/75' : 'text-neutral-500'}`}>{t(d.blurb)}</span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
