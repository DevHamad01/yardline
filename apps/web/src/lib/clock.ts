/**
 * Server clock estimate. Motions are timed in server epoch ms; every snapshot and live event
 * carries the server's clock, and we keep the smallest offset seen (the sample with least latency).
 */
let offset = 0;
let synced = false;

export function syncClock(serverNow: number) {
  const o = serverNow - Date.now();
  if (!synced || o > offset) offset = o; // a later-arriving sample can only under-estimate server time
  synced = true;
}

export const serverNow = () => Date.now() + offset;
