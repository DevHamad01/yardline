/**
 * Live connection: applies the simulator's events to the world store in order.
 * Events that arrive while a snapshot is loading are held and replayed on top of it;
 * a gap in the sequence (missed events) or a reconnect triggers a fresh snapshot.
 */
import { io } from 'socket.io-client';
import type { LiveEvent } from '@yardline/shared';
import type { AlertItem } from '@yardline/shared';
import { useWorld } from '../store/world';
import { useAlerts } from '../store/alerts';
import { api } from './api';

let held: LiveEvent[] = [];
let started = false;

export async function resync() {
  held = [];
  await useWorld.getState().load();
  const { seq } = useWorld.getState();
  const replay = held.filter((e) => e.seq > seq).sort((a, b) => a.seq - b.seq);
  held = [];
  for (const e of replay) apply(e);
}

function apply(e: LiveEvent) {
  const w = useWorld.getState();
  if (w.mode === 'replay') return; // the past is on screen; leaving replay loads a fresh snapshot
  if (w.status !== 'ready') {
    held.push(e);
    return;
  }
  if (e.seq <= w.seq) return; // already in the snapshot
  if (e.seq > w.seq + 1) {
    held.push(e);
    void resync();
    return;
  }
  w.applyEvent(e);
}

export function connectLive() {
  if (started) return;
  started = true;
  const socket = io({ path: '/socket.io', transports: ['websocket'] });
  let connectedBefore = false;
  socket.on('connect', () => {
    useWorld.setState({ connection: 'live' });
    // after a reconnect the server may have moved on (or restarted): start from a fresh snapshot
    if (connectedBefore) void resync();
    connectedBefore = true;
  });
  socket.on('disconnect', () => useWorld.setState({ connection: 'offline' }));
  socket.on('connect_error', () => useWorld.setState({ connection: 'offline' }));
  socket.on('yard:event', apply);
  socket.on('yard:alerts', (list: AlertItem[]) => useAlerts.getState().set(list));
  void resync();
  api.alerts().then((list) => useAlerts.getState().set(list), () => {});
}
