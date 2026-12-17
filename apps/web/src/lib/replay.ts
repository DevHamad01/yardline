/**
 * Replay: show the yard as it was at a past moment. The world store gets a snapshot rebuilt by
 * the server from the movement log; live events are ignored until replay ends, and leaving
 * loads a fresh live snapshot.
 */
import { REPLAY_HOURS } from '@yardline/shared';
import { useWorld } from '../store/world';
import { useSelection } from '../store/selection';
import { api } from './api';
import { resync } from './live';
import { serverNow } from './clock';

let pending: number | null = null;
let loading = false;

export const replayRange = () => {
  const now = serverNow();
  return { min: now - REPLAY_HOURS * 3_600_000, max: now - 30_000 };
};

/** Show the yard at `at` (clamped to the replay range). Rapid calls collapse to the latest. */
export async function showReplayAt(at: number) {
  const { min, max } = replayRange();
  at = Math.min(max, Math.max(min, at));
  if (useWorld.getState().mode !== 'replay') {
    useSelection.getState().select(null);
    useWorld.setState({ mode: 'replay' });
  }
  useWorld.setState({ replayAt: at });
  pending = at;
  if (loading) return;
  loading = true;
  try {
    while (pending !== null) {
      const t = pending;
      pending = null;
      const snap = await api.replay(t);
      if (useWorld.getState().mode !== 'replay') break; // left replay while loading
      useWorld.getState().applySnapshot(snap);
      useWorld.setState({ mode: 'replay', replayAt: t });
    }
  } finally {
    loading = false;
  }
}

export async function exitReplay() {
  pending = null;
  useSelection.getState().select(null);
  useWorld.setState({ mode: 'live', replayAt: null });
  await resync();
}
