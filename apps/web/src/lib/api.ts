import type {
  ActionResult,
  AddTruckInput,
  AlertItem,
  BookShipmentInput,
  BookingOptions,
  ContainerDetail,
  DockSchedule,
  Kpis,
  MoveOptions,
  ShiftReport,
  Snapshot,
  TruckDetail,
} from '@yardline/shared';

async function get<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} — ${path}`);
  return res.json() as Promise<T>;
}

/** Actions answer with { ok, message } or { ok: false, error }, even on a 4xx. */
async function post(path: string, body?: unknown): Promise<ActionResult> {
  try {
    const res = await fetch(path, { method: 'POST', headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
    const data = (await res.json().catch(() => null)) as ActionResult | null;
    return data ?? { ok: false, error: `${res.status} ${res.statusText}` };
  } catch {
    return { ok: false, error: 'The server is not reachable' };
  }
}

const enc = encodeURIComponent;

export const api = {
  snapshot: () => get<Snapshot>('/api/state'),
  container: (id: string) => get<ContainerDetail>(`/api/containers/${encodeURIComponent(id)}`),
  truck: (id: string) => get<TruckDetail>(`/api/trucks/${encodeURIComponent(id)}`),
  replay: (at: number) => get<Snapshot>(`/api/replay?at=${new Date(at).toISOString()}`),
  schedule: (from: number, to: number) => get<DockSchedule>(`/api/schedule?from=${new Date(from).toISOString()}&to=${new Date(to).toISOString()}`),
  kpis: (hours: number) => get<Kpis>(`/api/kpis?hours=${hours}`),
  alerts: () => get<AlertItem[]>('/api/alerts'),
  shiftReport: (hours: number) => get<ShiftReport>(`/api/reports/shift?hours=${hours}`),
  moveOptions: (id: string) => get<MoveOptions>(`/api/containers/${enc(id)}/move-options`),
  bookingOptions: () => get<BookingOptions>('/api/booking-options'),
  // actions
  releaseHold: (id: string) => post(`/api/containers/${enc(id)}/release`),
  moveContainer: (id: string, toSlotId: string) => post(`/api/containers/${enc(id)}/move`, { toSlotId }),
  book: (input: BookShipmentInput) => post('/api/bookings', input),
  addTruck: (input: AddTruckInput) => post('/api/trucks', input),
};

export const reportUrls = {
  movements: (hours: number) => `/api/reports/movements.csv?hours=${hours}`,
  stock: '/api/reports/stock.csv',
};
