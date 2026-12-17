import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { ALL_SLOTS, CARGO_DIMS, ZONE_BY_ID, slotId } from '@yardline/shared';
import { useUi } from '../store/ui';
import { useWorld } from '../store/world';
import { useSelection } from '../store/selection';
import { serverNow } from '../lib/clock';
import { HEAT_STEPS, heatStep } from '../lib/heat';
import { CLICK_TOLERANCE_PX } from './useEntityEvents';

const DAY = 86_400_000;
const unitBox = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const mat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.7 });
const tmp = new THREE.Object3D();
const col = new THREE.Color();

interface Bay {
  slotId: string;
  x: number;
  z: number;
  l: number;
  w: number;
  h: number;
  step: number;
}

/**
 * Storage heatmap: each bay becomes one block as tall as its stack, coloured by how full it is
 * or by how long its oldest item has been stored. Empty bays show as flat grey tiles, so idle
 * space reads at a glance. Clicking a block opens that bay.
 */
export function HeatmapLayer() {
  const mode = useUi((s) => s.heatmap);
  const containers = useWorld((s) => s.containers);
  const shipments = useWorld((s) => s.shipmentByContainer);
  const replayAt = useWorld((s) => s.replayAt);
  const select = useSelection((s) => s.select);
  const ref = useRef<THREE.InstancedMesh>(null);

  const bays = useMemo<Bay[]>(() => {
    if (mode === 'off') return [];
    const now = replayAt ?? serverNow();
    const bySlot = new Map<string, string>();
    for (const c of Object.values(containers)) if (c.slotId) bySlot.set(c.slotId, c.id);
    const out: Bay[] = [];
    for (const s of ALL_SLOTS) {
      if (s.tier !== 1) continue;
      const zone = ZONE_BY_ID.get(s.zoneId)!;
      if (zone.silos) continue; // silos have their own gauges
      const dims = CARGO_DIMS[zone.size];
      let used = 0;
      let oldest = now;
      for (let t = 1; t <= zone.tiers; t++) {
        const id = bySlot.get(slotId(zone.id, s.bay, t));
        if (!id) continue;
        used++;
        const arrived = shipments[id]?.actualArrival;
        if (arrived) oldest = Math.min(oldest, new Date(arrived).getTime());
      }
      const fill = used / zone.tiers;
      out.push({
        slotId: s.id,
        x: s.position.x,
        z: s.position.z,
        l: dims.l * 0.96,
        w: dims.w * 0.96,
        h: used ? used * dims.h : 0.06,
        step: heatStep(mode, fill, (now - oldest) / DAY),
      });
    }
    return out;
  }, [mode, containers, shipments, replayAt]);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    bays.forEach((b, i) => {
      tmp.position.set(b.x, 0.02, b.z);
      tmp.scale.set(b.l, b.h, b.w);
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
      m.setColorAt(i, col.set(HEAT_STEPS[b.step]));
    });
    m.count = bays.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [bays]);

  if (mode === 'off') return null;
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (e.delta > CLICK_TOLERANCE_PX || e.instanceId === undefined) return;
    e.stopPropagation();
    select({ kind: 'slot', id: bays[e.instanceId].slotId });
  };
  return <instancedMesh key={bays.length} ref={ref} args={[unitBox, mat, Math.max(1, bays.length)]} castShadow receiveShadow onClick={onClick} />;
}
