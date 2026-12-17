import { useWorld } from '../store/world';
import { Logo } from './Logo';
import { t } from '../lib/i18n';

/** Covers the canvas until the first snapshot arrives; shows a retry on failure. */
export function LoadingScreen() {
  const status = useWorld((s) => s.status);
  const error = useWorld((s) => s.error);
  const load = useWorld((s) => s.load);
  if (status === 'ready') return null;
  return (
    <div className="absolute inset-0 z-50 grid place-items-center bg-paper">
      <div className="flex w-72 flex-col items-center gap-5 text-center">
        <Logo />
        {status === 'error' ? (
          <>
            <p className="text-sm text-neutral-600">
              {t("Can't reach the yard server.")}
              <br />
              <span className="text-xs text-neutral-400">{error}</span>
            </p>
            <button onClick={load} className="rounded-xl bg-ink px-4 py-2 text-sm font-medium text-white hover:bg-charcoal">
              {t('Retry')}
            </button>
          </>
        ) : (
          <>
            <div className="h-1 w-full overflow-hidden rounded-full bg-neutral-200">
              <div className="h-full w-1/3 animate-[loading_1.1s_ease-in-out_infinite] rounded-full bg-brand" />
            </div>
            <p className="text-xs font-medium tracking-wide text-neutral-500 uppercase">{t('Loading yard state')}</p>
          </>
        )}
      </div>
    </div>
  );
}
