import { useMemo } from 'react';
import * as THREE from 'three';
import { CARGO_DIMS, SLOT_BY_ID } from '@yardline/shared';
import { useWorld } from '../store/world';
import { useSelection } from '../store/selection';
import { colorOf, lookOf, sizeOf } from '../lib/poses';
import { CargoInstances, type CargoItem } from './CargoInstances';
import { CLICK_TOLERANCE_PX } from './useEntityEvents';
import { useFilterMatches } from '../lib/filter';

/** colour of stored cargo that doesn't match the active filter */
const FADED = '#E2E2DE';

/** Every container/pallet that is in a slot, rendered at that slot's position. */
export function StoredCargo() {
  const containers = useWorld((s) => s.containers);
  const setHovered = useSelection((s) => s.setHovered);
  const clearHovered = useSelection((s) => s.clearHovered);
  const select = useSelection((s) => s.select);
  const matches = useFilterMatches();

  const items = useMemo<CargoItem[]>(() => {
    const out: CargoItem[] = [];
    for (const c of Object.values(containers)) {
      if (!c.slotId) continue;
      const slot = SLOT_BY_ID.get(c.slotId);
      if (!slot) continue;
      out.push({ id: c.id, size: sizeOf(c), look: lookOf(c), x: slot.position.x, y: slot.position.y, z: slot.position.z, color: matches && !matches.has(c.id) ? FADED : colorOf(c) });
    }
    return out;
  }, [containers, matches]);

  return (
    <>
      <CargoInstances
        items={items}
        onPointerOver={(id) => setHovered({ kind: 'container', id })}
        onPointerOut={(id) => clearHovered({ kind: 'container', id })}
        onClick={(id, e) => e.delta <= CLICK_TOLERANCE_PX && select({ kind: 'container', id })}
      />
      <CargoHighlight />
    </>
  );
}

const rimDark = new THREE.MeshBasicMaterial({ color: '#141414', side: THREE.BackSide });
const rimOrange = new THREE.MeshBasicMaterial({ color: '#FF6A00', side: THREE.BackSide });

/**
 * Inverted-hull outline around hovered and selected stored cargo. Containers are orange too,
 * so the orange rim sits outside a dark rim to stay readable.
 */
function CargoHighlight() {
  const hovered = useSelection((s) => s.hovered);
  const selected = useSelection((s) => s.selected);
  const containers = useWorld((s) => s.containers);
  const hull = (id: string | undefined, dark: number, orange: number) => {
    const c = id ? containers[id] : undefined;
    const slot = c?.slotId ? SLOT_BY_ID.get(c.slotId) : undefined;
    if (!c || !slot || sizeOf(c) === 'bulk') return null;
    const d = CARGO_DIMS[sizeOf(c)];
    return (
      <group position={[slot.position.x, slot.position.y, slot.position.z]}>
        <mesh material={rimDark} raycast={() => null} renderOrder={1}>
          <boxGeometry args={[d.l + dark, d.h + dark, d.w + dark]} />
        </mesh>
        <mesh material={rimOrange} raycast={() => null}>
          <boxGeometry args={[d.l + orange, d.h + orange, d.w + orange]} />
        </mesh>
      </group>
    );
  };
  const selectedId = selected?.kind === 'container' ? selected.id : undefined;
  return (
    <>
      {hovered?.kind === 'container' && hovered.id !== selectedId && hull(hovered.id, 0.12, 0.34)}
      {hull(selectedId, 0.16, 0.6)}
    </>
  );
}
