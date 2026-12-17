import { useToasts } from '../store/toast';
import { CloseIcon } from './Icons';

/** Action results, top centre under the bar. */
export function Toasts() {
  const list = useToasts((s) => s.list);
  const dismiss = useToasts((s) => s.dismiss);
  if (!list.length) return null;
  return (
    <div className="pointer-events-none absolute top-[70px] left-1/2 z-50 flex w-[min(440px,calc(100vw-32px))] -translate-x-1/2 flex-col gap-2" aria-live="polite">
      {list.map((x) => (
        <div key={x.id} role={x.ok ? 'status' : 'alert'} className="card pointer-events-auto flex items-start gap-3 px-4 py-3 animate-[feedIn_.25s_ease-out]">
          <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${x.ok ? 'bg-ink' : 'bg-brand'}`} />
          <p className="flex-1 text-[13px] leading-snug text-ink">{x.text}</p>
          <button onClick={() => dismiss(x.id)} aria-label="Dismiss" className="-mr-1 grid h-6 w-6 place-items-center rounded-md text-neutral-400 hover:bg-neutral-100 hover:text-ink">
            <CloseIcon className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
