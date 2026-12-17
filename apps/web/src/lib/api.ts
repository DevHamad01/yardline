import type { AlertItem, ContainerDetail, DockSchedule, Kpis, Snapshot, TruckDetail } from '@yardline/shared';

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${path}`);
  return res.json() as Promise<T>;
}

export const api = {
  snapshot: () => get<Snapshot>('/api/state'),
  container: (id: string) => get<ContainerDetail>(`/api/containers/${encodeURIComponent(id)}`),
  truck: (id: string) => get<TruckDetail>(`/api/trucks/${encodeURIComponent(id)}`),
  replay: (at: number) => get<Snapshot>(`/api/replay?at=${new Date(at).toISOString()}`),
  schedule: (from: number, to: number) => get<DockSchedule>(`/api/schedule?from=${new Date(from).toISOString()}&to=${new Date(to).toISOString()}`),
  kpis: (hours: number) => get<Kpis>(`/api/kpis?hours=${hours}`),
  alerts: () => get<AlertItem[]>('/api/alerts'),
};
