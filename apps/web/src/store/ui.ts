import { create } from 'zustand';
import { DEPARTMENT_BY_ID, rowView } from '@yardline/shared';

/** Which side the camera looks from: north-east (sees the south row's docks) or south-west (north row). */
export type CameraView = 'ne' | 'sw';

export interface FocusRequest {
  x: number;
  y: number;
  z: number;
  zoom?: number;
  /** zoom in to at least this level, never zoom out */
  minZoom?: number;
  /** keep the target this many px left of centre (room for the right panel) */
  offsetPx?: number;
  /** changes on every request so repeated clicks on the same target still fly */
  nonce: number;
}

/** Cargo filters: statuses in the yard, plus "booked for pickup". */
export type CargoFilterStatus = 'STORED' | 'LOADING' | 'BOOKED_OUT' | 'HELD';

export interface CargoFilter {
  statuses: CargoFilterStatus[];
  zones: string[];
}

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** Storage heatmap: off, or bays coloured by how full they are / how long cargo has sat there. */
export type HeatmapMode = 'off' | 'fill' | 'dwell';
export type OpsTab = 'schedule' | 'kpis' | 'book' | 'fleet' | 'reports';

/** Prefill for the booking form, set by "Book a trip" / "Book pickup" in the detail panels. */
export interface BookingDraft {
  departmentId?: string;
  truckId?: string;
  pickups?: string[];
  nonce: number;
}

interface UiState {
  heatmap: HeatmapMode;
  setHeatmap: (m: HeatmapMode) => void;
  ops: OpsTab | null;
  setOps: (tab: OpsTab | null) => void;
  bookingDraft: BookingDraft | null;
  openBooking: (draft: Omit<BookingDraft, 'nonce'>) => void;
  /** the live activity feed in the right panel; starts folded away on tablet-sized screens */
  feedOpen: boolean;
  setFeedOpen: (open: boolean) => void;
  /** evening light: darker sky, lamps and windows lit */
  dusk: boolean;
  toggleDusk: () => void;
  /** frame-rate meter for checking performance (?fps=1 or Shift+F) */
  fps: boolean;
  toggleFps: () => void;
  department: string; // 'all' or a department id
  view: CameraView;
  setView: (v: CameraView) => void;
  toggleView: () => void;
  filter: CargoFilter;
  toggleStatus: (s: CargoFilterStatus) => void;
  toggleZone: (z: string) => void;
  clearFilter: () => void;
  focus: FocusRequest | null;
  setDepartment: (id: string) => void;
  focusOn: (p: { x: number; y?: number; z: number }, opts?: { zoom?: number; minZoom?: number; offsetPx?: number }) => void;
  zoomBy: (factor: number) => void;
  zoomRequest: { factor: number; nonce: number } | null;
  resetView: () => void;
}

let nonce = 0;

export const useUi = create<UiState>((set) => ({
  heatmap: 'off',
  setHeatmap: (heatmap) => set({ heatmap }),
  ops: null,
  setOps: (ops) => set({ ops }),
  bookingDraft: null,
  feedOpen: typeof window === 'undefined' || window.matchMedia('(min-width: 1100px)').matches,
  setFeedOpen: (feedOpen) => set({ feedOpen }),
  dusk: typeof location !== 'undefined' && new URLSearchParams(location.search).get('dusk') === '1',
  toggleDusk: () => set((s) => ({ dusk: !s.dusk })),
  fps: typeof location !== 'undefined' && new URLSearchParams(location.search).get('fps') === '1',
  toggleFps: () => set((s) => ({ fps: !s.fps })),
  openBooking: (draft) => set({ ops: 'book', bookingDraft: { ...draft, nonce: ++nonce } }),
  department: 'all',
  view: 'ne',
  setView: (view) => set({ view }),
  toggleView: () => set((s) => ({ view: s.view === 'ne' ? 'sw' : 'ne' })),
  filter: { statuses: [], zones: [] },
  toggleStatus: (v) => set((s) => ({ filter: { ...s.filter, statuses: toggle(s.filter.statuses, v) } })),
  toggleZone: (v) => set((s) => ({ filter: { ...s.filter, zones: toggle(s.filter.zones, v) } })),
  clearFilter: () => set({ filter: { statuses: [], zones: [] } }),
  focus: null,
  zoomRequest: null,
  // flying to a department also turns the camera to face that department's docks
  setDepartment: (department) => {
    const dep = DEPARTMENT_BY_ID.get(department);
    set(dep ? { department, view: rowView(dep.row) } : { department });
  },
  focusOn: (p, opts = {}) => set({ focus: { x: p.x, y: p.y ?? 0, z: p.z, ...opts, nonce: ++nonce } }),
  zoomBy: (factor) => set({ zoomRequest: { factor, nonce: ++nonce } }),
  resetView: () => set({ department: 'all', view: 'ne', focus: { ...HOME, nonce: ++nonce } }),
}));

/** Width the right-hand panel takes from the canvas, so focused objects sit in the visible area. */
export const PANEL_OFFSET_PX = 200;

/** Whole-campus view; offset right so the yard sits clear of the side panel. */
export const HOME = { x: 8, y: 0, z: -64, zoom: 3.1, offsetPx: 170 };
