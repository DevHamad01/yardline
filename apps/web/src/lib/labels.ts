import type { EntityRef } from '../store/selection';
import { useWorld } from '../store/world';

export const KIND_LABEL: Record<EntityRef['kind'], string> = {
  container: 'Container',
  truck: 'Truck',
  dock: 'Dock',
  slot: 'Storage bay',
  forklift: 'Forklift',
};

/** Short human title for an entity (used in labels, search results, the feed). */
export function entityTitle(ref: EntityRef) {
  const w = useWorld.getState();
  switch (ref.kind) {
    case 'container':
      return ref.id;
    case 'truck': {
      const t = w.trucks[ref.id];
      return t ? `${t.plateNumber} · ${t.company}` : ref.id;
    }
    case 'dock':
      return `Dock ${ref.id}`;
    case 'slot': {
      const [zone, bay] = ref.id.split('-');
      return `Zone ${zone} · Bay ${bay}`;
    }
    case 'forklift': {
      const f = w.forklifts[ref.id];
      return f ? `${f.code} · ${f.operator}` : ref.id;
    }
  }
}
