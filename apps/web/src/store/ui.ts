import { create } from 'zustand';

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

interface UiState {
  department: string; // 'all' or a department id
  focus: FocusRequest | null;
  setDepartment: (id: string) => void;
  focusOn: (p: { x: number; y?: number; z: number }, opts?: { zoom?: number; minZoom?: number; offsetPx?: number }) => void;
  zoomBy: (factor: number) => void;
  zoomRequest: { factor: number; nonce: number } | null;
  resetView: () => void;
}

let nonce = 0;

export const useUi = create<UiState>((set) => ({
  department: 'all',
  focus: null,
  zoomRequest: null,
  setDepartment: (department) => set({ department }),
  focusOn: (p, opts = {}) => set({ focus: { x: p.x, y: p.y ?? 0, z: p.z, ...opts, nonce: ++nonce } }),
  zoomBy: (factor) => set({ zoomRequest: { factor, nonce: ++nonce } }),
  resetView: () => set({ department: 'all', focus: { ...HOME, nonce: ++nonce } }),
}));

/** Width the right-hand panel takes from the canvas, so focused objects sit in the visible area. */
export const PANEL_OFFSET_PX = 200;

export const HOME = { x: -4, y: 0, z: -18, zoom: 4.6 };
