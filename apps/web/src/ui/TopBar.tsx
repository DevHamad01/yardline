import { useEffect, useState } from 'react';
import { DepartmentPicker } from './DepartmentPicker';
import { AlertsMenu } from './AlertsMenu';
import { ChartIcon, ReplayIcon } from './Icons';
import { useUi } from '../store/ui';
import { useWorld } from '../store/world';
import { exitReplay, showReplayAt } from '../lib/replay';
import { serverNow } from '../lib/clock';
import { t, useLang } from '../lib/i18n';
import { fmtClock, fmtTime } from './format';
import { Logo } from './Logo';
import { SearchBox } from './SearchBox';

function ToolButton({ on, onClick, label, children }: { on: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`flex h-9 items-center gap-2 rounded-xl border px-2.5 text-[13px] font-medium transition-colors xl:px-3 ${on ? 'border-brand bg-brand text-white' : 'border-black/10 bg-neutral-50 text-neutral-600 hover:border-black/25 hover:text-ink'}`}
    >
      {children}
    </button>
  );
}

/** Pakistan time, ticking every second (the yard runs on PKT whatever the viewer's clock says). */
function Clock() {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    const id = setInterval(() => setNow(serverNow()), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="hidden flex-col items-end leading-tight lg:flex" title={t('Pakistan time')}>
      <span className="text-[13px] font-semibold text-ink tabular-nums">{fmtClock(now)}</span>
      <span className="text-[10px] font-medium tracking-wide text-neutral-400">PKT</span>
    </div>
  );
}

function LanguageToggle() {
  const lang = useLang((s) => s.lang);
  const setLang = useLang((s) => s.setLang);
  const next = lang === 'en' ? 'ur' : 'en';
  return (
    <button
      onClick={() => setLang(next)}
      title={next === 'ur' ? 'اردو میں دکھائیں' : 'Show in English'}
      aria-label={next === 'ur' ? 'Switch to Urdu' : 'Switch to English'}
      className="h-9 min-w-9 rounded-xl border border-black/10 bg-neutral-50 px-2.5 text-[13px] font-semibold text-neutral-600 transition-colors hover:border-black/25 hover:text-ink"
    >
      {next === 'ur' ? 'اردو' : 'EN'}
    </button>
  );
}

export function TopBar() {
  const replayAt = useWorld((s) => s.replayAt);
  const replay = useWorld((s) => s.mode === 'replay');
  const ops = useUi((s) => s.ops);
  const setOps = useUi((s) => s.setOps);
  return (
    <header className="pointer-events-auto absolute inset-x-0 top-0 z-30 flex h-14 items-center gap-3 border-b border-black/5 bg-white/95 px-3 backdrop-blur md:px-5 xl:gap-6">
      <Logo />
      <DepartmentPicker />
      {replay && replayAt !== null && (
        <span className="hidden rounded-full bg-brand-pale px-3 py-1 text-[12px] font-semibold whitespace-nowrap text-brand-deep tabular-nums lg:inline">
          {t('Replaying {time} · not live', { time: fmtTime(new Date(replayAt).toISOString()) })}
        </span>
      )}
      <div className="ml-auto flex items-center gap-2">
        <ToolButton on={replay} label={t(replay ? 'Back to live' : 'Replay the last hours')} onClick={() => (replay ? void exitReplay() : void showReplayAt(serverNow() - 2 * 3_600_000))}>
          <ReplayIcon />
          <span className="hidden xl:inline">{t('Replay')}</span>
        </ToolButton>
        <ToolButton on={!!ops} label={t('Operations: docks, performance, bookings, fleet and reports')} onClick={() => setOps(ops ? null : 'schedule')}>
          <ChartIcon />
          <span className="hidden xl:inline">{t('Operations')}</span>
        </ToolButton>
        <AlertsMenu />
        <LanguageToggle />
        <span className="mx-1 hidden h-6 w-px bg-black/10 md:block" />
        <SearchBox />
        <Clock />
      </div>
    </header>
  );
}
