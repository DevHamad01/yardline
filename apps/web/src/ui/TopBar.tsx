import { DepartmentPicker } from './DepartmentPicker';
import { AlertsMenu } from './AlertsMenu';
import { ChartIcon, ReplayIcon } from './Icons';
import { useUi } from '../store/ui';
import { useWorld } from '../store/world';
import { exitReplay, showReplayAt } from '../lib/replay';
import { serverNow } from '../lib/clock';
import { fmtTime } from './format';
import { Logo } from './Logo';
import { SearchBox } from './SearchBox';

function ToolButton({ on, onClick, label, children }: { on: boolean; onClick: () => void; label: string; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={label}
      className={`flex h-9 items-center gap-2 rounded-xl border px-3 text-[13px] font-medium transition-colors ${on ? 'border-brand bg-brand text-white' : 'border-black/10 bg-neutral-50 text-neutral-600 hover:border-black/25 hover:text-ink'}`}
    >
      {children}
    </button>
  );
}

export function TopBar() {
  const replayAt = useWorld((s) => s.replayAt);
  const replay = useWorld((s) => s.mode === 'replay');
  const ops = useUi((s) => s.ops);
  const setOps = useUi((s) => s.setOps);
  return (
    <header className="pointer-events-auto absolute inset-x-0 top-0 z-30 flex h-14 items-center gap-6 border-b border-black/5 bg-white/95 px-5 backdrop-blur">
      <Logo />
      <DepartmentPicker />
      {replay && replayAt !== null && (
        <span className="rounded-full bg-brand-pale px-3 py-1 text-[12px] font-semibold text-brand-deep tabular-nums">Replaying {fmtTime(new Date(replayAt).toISOString())} · not live</span>
      )}
      <div className="ml-auto flex items-center gap-2">
        <ToolButton on={replay} label={replay ? 'Back to live' : 'Replay the last hours'} onClick={() => (replay ? void exitReplay() : void showReplayAt(serverNow() - 2 * 3_600_000))}>
          <ReplayIcon />
          Replay
        </ToolButton>
        <ToolButton on={!!ops} label="Dock schedule and performance" onClick={() => setOps(ops ? null : 'schedule')}>
          <ChartIcon />
          Operations
        </ToolButton>
        <AlertsMenu />
        <span className="mx-1 h-6 w-px bg-black/10" />
        <SearchBox />
      </div>
    </header>
  );
}
