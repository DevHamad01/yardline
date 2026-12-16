import type { ContainerDetail, Snapshot, TruckDetail } from '@yardline/shared';

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${path}`);
  return res.json() as Promise<T>;
}

export const api = {
  snapshot: () => get<Snapshot>('/api/state'),
  container: (id: string) => get<ContainerDetail>(`/api/containers/${encodeURIComponent(id)}`),
  truck: (id: string) => get<TruckDetail>(`/api/trucks/${encodeURIComponent(id)}`),
};
