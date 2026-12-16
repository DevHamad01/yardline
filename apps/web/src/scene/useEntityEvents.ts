import type { ThreeEvent } from '@react-three/fiber';
import type { EntityKind } from '@yardline/shared';
import { useSelection } from '../store/selection';

/** A click that moved more than this many pixels was a pan, not a selection. */
export const CLICK_TOLERANCE_PX = 5;

export function useEntityEvents(kind: EntityKind, id: string) {
  const setHovered = useSelection((s) => s.setHovered);
  const clearHovered = useSelection((s) => s.clearHovered);
  const select = useSelection((s) => s.select);
  return {
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setHovered({ kind, id });
    },
    onPointerOut: () => clearHovered({ kind, id }),
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (e.delta > CLICK_TOLERANCE_PX) return;
      select({ kind, id });
    },
  };
}
