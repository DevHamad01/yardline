import { useEffect, useRef, useState } from 'react';
import { useWorld } from '../store/world';
import { exitReplay, replayRange, showReplayAt } from '../lib/replay';
import { PauseIcon, PlayIcon } from './Icons';
import { fmtTime, pktHour } from './format';
import { t } from '../lib/i18n';

/** Minutes of yard time per second of playback. */
const SPEEDS = [2, 10, 30] as const;
const STEP_MS = 400;

function ago(ms: number) {
  const min = Math.round(ms / 60_000);
  if (min < 60) return t('{m} min ago', { m: min });
  const h = Math.floor(min / 60);
  return t('{h} h {m} min ago', { h, m: min % 60 });
}

/** Bottom bar in replay mode: a time slider over the last hours, play/pause, speed, back to live. */
export function ReplayBar() {
  const at = useWorld((s) => s.replayAt);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<(typeof SPEEDS)[number]>(SPEEDS[1]);
  const atRef = useRef(at);
  atRef.current = at;

  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      const { max } = replayRange();
      const next = (atRef.current ?? max) + speed * 60_000 * (STEP_MS / 1000);
      if (next >= max) {
        setPlaying(false);
        void exitReplay(); // caught up with the present
        return;
      }
      void showReplayAt(next);
    }, STEP_MS);
    return () => clearInterval(timer);
  }, [playing, speed]);

  // Space plays/pauses, Esc goes back to live
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.target.type !== 'range') return;
      if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === 'Escape') void exitReplay();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (at === null) return null;
  const { min, max } = replayRange();
  const hours: number[] = [];
  for (let h = Math.ceil(min / 3_600_000) * 3_600_000; h <= max; h += 3_600_000) hours.push(h);
  const pct = (t: number) => ((t - min) / (max - min)) * 100;

  return (
    <div className="card pointer-events-auto flex items-center gap-5 px-5 py-4 ring-2 ring-brand/70">
      <div className="w-[120px] shrink-0 lg:w-[150px]">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-brand-deep uppercase">
          <span className="h-1.5 w-1.5 rounded-full bg-brand" />
          {t('Replay')}
        </div>
        <div className="mt-0.5 text-[20px] leading-tight font-semibold text-ink tabular-nums">{fmtTime(new Date(at).toISOString())}</div>
        <div className="text-[11px] text-neutral-500">{ago(max + 30_000 - at)}</div>
      </div>
      <button
        onClick={() => setPlaying((p) => !p)}
        aria-label={t(playing ? 'Pause' : 'Play')}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-ink text-white transition-colors hover:bg-brand"
      >
        {playing ? <PauseIcon /> : <PlayIcon className="h-4 w-4 translate-x-px" />}
      </button>
      <div className="relative min-w-0 flex-1 pt-1 pb-5">
        <input
          type="range"
          min={min}
          max={max}
          step={30_000}
          value={at}
          onChange={(e) => {
            setPlaying(false);
            void showReplayAt(Number(e.target.value));
          }}
          aria-label={t('Replay time')}
          className="replay-range w-full"
          style={{ ['--fill' as string]: `${pct(at)}%` }}
        />
        {hours.filter((h) => pktHour(h) % 2 === 0).map((h) => (
          <span key={h} className="absolute bottom-0 -translate-x-1/2 text-[10px] whitespace-nowrap text-neutral-400 tabular-nums" style={{ left: `${pct(h)}%` }}>
            {fmtTime(new Date(h).toISOString())}
          </span>
        ))}
      </div>
      <div className="hidden shrink-0 items-center gap-1 rounded-lg bg-neutral-100 p-0.5 lg:flex" role="group" aria-label={t('Playback speed')}>
        {SPEEDS.map((s) => (
          <button
            key={s}
            onClick={() => setSpeed(s)}
            className={`rounded-md px-2 py-1 text-[11px] font-semibold tabular-nums ${speed === s ? 'bg-white text-ink shadow-sm' : 'text-neutral-500 hover:text-ink'}`}
          >
            {t('{n} min/s', { n: s })}
          </button>
        ))}
      </div>
      <button onClick={() => void exitReplay()} className="h-9 shrink-0 rounded-lg bg-brand px-3.5 text-[13px] font-semibold text-white hover:bg-brand-deep">
        {t('Back to live')}
      </button>
    </div>
  );
}
