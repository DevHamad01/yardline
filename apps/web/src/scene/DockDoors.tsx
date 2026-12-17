import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { DEPARTMENTS, DOCKS, ROWS } from '@yardline/shared';
import { useWorld } from '../store/world';
import { mats } from './models/materials';

/**
 * Roll-up dock doors that open when a truck backs on and close after it leaves. They hang in
 * the door frames drawn by Buildings, in front of the stacked boxes inside, and are
 * two instanced meshes: the door curtain and its rubber bottom seal.
 */
const OPEN_STATUSES = new Set(['DOCKING', 'UNLOADING', 'LOADING']);
const SPEED = 0.55; // share of the door per second
const panelGeo = new THREE.BoxGeometry(1, 1, 0.08);
const sealGeo = new THREE.BoxGeometry(1, 0.12, 0.14);

interface Door {
  id: string;
  x: number;
  z: number;
  /** rotation around Y: north-row doors face the other way */
  ry: number;
  w: number;
  h: number;
}

const DOORS: Door[] = DOCKS.filter((d) => d.kind === 'door').flatMap((d) => {
  const dep = DEPARTMENTS.find((x) => x.id === d.departmentId)!;
  if (dep.style === 'canopy') return []; // open-sided cross-dock: no doors
  const row = ROWS[dep.row];
  const flip = row.dir > 0;
  const small = dep.id === 'parcels';
  return [{ id: d.id, x: d.x, z: row.frontZ + (flip ? 0.74 : -0.74), ry: flip ? Math.PI : 0, w: small ? 3.4 : 4.2, h: small ? 3.6 : 4.9 }];
});

export function DockDoors() {
  const docks = useWorld((s) => s.docks);
  const trucks = useWorld((s) => s.trucks);
  const panels = useRef<THREE.InstancedMesh>(null);
  const seals = useRef<THREE.InstancedMesh>(null);
  // 0 = shut, 1 = rolled up; doors start shut and catch up with the yard in the first second
  const open = useRef(new Float32Array(DOORS.length));
  const target = useMemo(
    () =>
      DOORS.map((d) => {
        const t = docks[d.id]?.truckId ? trucks[docks[d.id]!.truckId!] : undefined;
        return t && OPEN_STATUSES.has(t.status) ? 1 : 0;
      }),
    [docks, trucks],
  );

  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const p = useMemo(() => new THREE.Vector3(), []);
  const s = useMemo(() => new THREE.Vector3(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);

  useFrame((_, dt) => {
    const pm = panels.current;
    const sm = seals.current;
    if (!pm || !sm) return;
    const step = Math.min(dt, 0.1) * SPEED;
    let changed = pm.userData.placed !== true;
    DOORS.forEach((d, i) => {
      const cur = open.current[i];
      const next = cur < target[i] ? Math.min(target[i], cur + step) : Math.max(target[i], cur - step);
      if (next === cur && !changed) return;
      open.current[i] = next;
      changed = true;
      // the curtain rolls up into the head: what is left hangs from the top
      const hang = Math.max(0.12, d.h * (1 - next * 0.92));
      q.setFromAxisAngle(up, d.ry);
      p.set(d.x, d.h - hang / 2, d.z);
      s.set(d.w, hang, 1);
      pm.setMatrixAt(i, m.compose(p, q, s));
      p.set(d.x, d.h - hang + 0.06, d.z);
      s.set(d.w, 1, 1);
      sm.setMatrixAt(i, m.compose(p, q, s));
    });
    if (changed) {
      pm.instanceMatrix.needsUpdate = true;
      sm.instanceMatrix.needsUpdate = true;
      pm.userData.placed = true;
    }
  });

  return (
    <group>
      <instancedMesh ref={panels} args={[panelGeo, mats.mist, DOORS.length]} castShadow frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={seals} args={[sealGeo, mats.charcoal, DOORS.length]} frustumCulled={false} raycast={() => null} />
    </group>
  );
}
