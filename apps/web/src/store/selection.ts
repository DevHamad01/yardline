import { create } from 'zustand';
import type { EntityKind } from '@yardline/shared';

export interface EntityRef {
  kind: EntityKind;
  id: string;
}

interface SelectionState {
  hovered: EntityRef | null;
  selected: EntityRef | null;
  setHovered: (ref: EntityRef | null) => void;
  clearHovered: (ref: EntityRef) => void;
  select: (ref: EntityRef | null) => void;
}

export const sameRef = (a: EntityRef | null, b: EntityRef | null) => !!a && !!b && a.kind === b.kind && a.id === b.id;

export const useSelection = create<SelectionState>((set, get) => ({
  hovered: null,
  selected: null,
  setHovered: (hovered) => {
    if (!sameRef(get().hovered, hovered)) set({ hovered });
  },
  clearHovered: (ref) => {
    if (sameRef(get().hovered, ref)) set({ hovered: null });
  },
  select: (selected) => set({ selected }),
}));

/** Pointer cursor follows hover state. */
useSelection.subscribe((s, prev) => {
  if (s.hovered !== prev.hovered) document.body.style.cursor = s.hovered ? 'pointer' : '';
});
