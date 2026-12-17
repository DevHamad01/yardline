import * as THREE from 'three';
import { CARGO_DIMS, DOCK_BY_ID, SLOT_BY_ID, dockRow, dockedTruckPose } from '@yardline/shared';
import type { EntityRef } from '../store/selection';
import { useWorld } from '../store/world';
import { registry } from './sceneRegistry';
import { sizeOf } from './poses';

const tmp = new THREE.Vector3();

export interface Located {
  x: number;
  y: number;
  z: number;
  /** height of the object's top, for labels */
  top: number;
  /** rough footprint radius, for the ground ring */
  radius: number;
}

/** Where an entity is right now (live object if animating, otherwise its DB position). */
export function locate(ref: EntityRef): Located | null {
  const live = registry.get(ref.kind, ref.id);
  const w = useWorld.getState();
  if (ref.kind === 'truck' || ref.kind === 'forklift') {
    if (!live) return null;
    live.getWorldPosition(tmp);
    const heavy = ref.kind === 'forklift' && w.forklifts[ref.id]?.kind === 'HEAVY';
    return { x: tmp.x, y: 0, z: tmp.z, top: ref.kind === 'truck' ? 4.6 : heavy ? 6.5 : 3, radius: ref.kind === 'truck' ? 7.6 : heavy ? 4.5 : 2.2 };
  }
  if (ref.kind === 'container') {
    const c = w.containers[ref.id];
    if (!c) return null;
    const d = CARGO_DIMS[sizeOf(c)];
    if (c.slotId) {
      const s = SLOT_BY_ID.get(c.slotId);
      // grain lots point at their silo
      if (s && sizeOf(c) === 'bulk') return { x: s.position.x, y: 0, z: s.position.z, top: 19, radius: 6 };
      if (s) return { ...s.position, top: s.position.y + d.h / 2 + 0.4, radius: d.l / 2 + 0.8 };
    }
    if (c.truckId) {
      const t = registry.get('truck', c.truckId);
      if (t) {
        t.getWorldPosition(tmp);
        return { x: tmp.x, y: 2.6, z: tmp.z, top: 4.6, radius: 7.6 };
      }
    }
    const fk = Object.values(w.forklifts).find((f) => f.containerId === c.id);
    if (fk) return locate({ kind: 'forklift', id: fk.id });
    return null;
  }
  if (ref.kind === 'dock') {
    const d = DOCK_BY_ID.get(ref.id);
    if (!d) return null;
    const p = dockedTruckPose(d.id);
    return { x: d.x, y: 0, z: (p.z + dockRow(d.id).frontZ) / 2, top: 6.2, radius: 7.5 };
  }
  if (ref.kind === 'slot') {
    const s = SLOT_BY_ID.get(ref.id);
    if (!s) return null;
    return { x: s.position.x, y: 0, z: s.position.z, top: s.position.y + 2, radius: 3 };
  }
  return null;
}
