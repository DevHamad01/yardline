import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { ACCESS_X, DEPARTMENTS, DOCKS, FENCE, MEDIAN_Z, ROWS } from '@yardline/shared';
import { useWorld } from '../store/world';
import { mats } from './models/materials';

/**
 * Small people in hi-vis vests, for scale and life: a marshal beside every dock with a truck at
 * it, a guard at the gate, and two staff walking the median between the storage zones.
 * Four instanced meshes (legs, vest, head, helmet) for all of them; nothing here is clickable.
 */
const WORKING = new Set(['DOCKING', 'UNLOADING', 'LOADING']);
const MAX = DOCKS.length + 4;

const legsGeo = new THREE.BoxGeometry(0.36, 0.82, 0.22).translate(0, 0.41, 0);
const vestGeo = new THREE.BoxGeometry(0.5, 0.62, 0.3).translate(0, 1.13, 0);
const headGeo = new THREE.SphereGeometry(0.14, 8, 6).translate(0, 1.58, 0);
const hatGeo = new THREE.SphereGeometry(0.17, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 1.64, 0);
const skin = new THREE.MeshStandardMaterial({ color: '#C9B6A3', roughness: 0.9 });

interface Spot {
  x: number;
  z: number;
  heading: number;
  /** 0 = standing, otherwise metres per second of walking pace for the leg swing */
  pace: number;
}

/** Dock marshal position: on the apron beside the truck's rear, facing the truck. */
const MARSHAL = new Map(
  DOCKS.map((d) => {
    const dep = DEPARTMENTS.find((x) => x.id === d.departmentId)!;
    const row = ROWS[dep.row];
    const side = d.kind === 'spout' || d.kind === 'pit' ? 4.2 : 3.4;
    return [d.id, { x: d.x + side, z: row.frontZ + row.dir * 2.2, heading: -Math.PI / 2 }];
  }),
);

/** Back-and-forth walk along the median strip; `phase` spreads the two walkers out. */
function median(t: number, phase: number, from: number, to: number): Spot {
  const len = to - from;
  const speed = 1.3;
  const u = ((t * speed) / len + phase) % 2;
  const forward = u < 1;
  const x = from + (forward ? u : 2 - u) * len;
  return { x, z: MEDIAN_Z + (phase > 0.5 ? 0.9 : -0.9), heading: forward ? Math.PI / 2 : -Math.PI / 2, pace: speed };
}

export function Workers() {
  const docks = useWorld((s) => s.docks);
  const trucks = useWorld((s) => s.trucks);
  const busyDocks = useMemo(
    () =>
      DOCKS.filter((d) => {
        const t = docks[d.id]?.truckId ? trucks[docks[d.id]!.truckId!] : undefined;
        return !!t && WORKING.has(t.status);
      }).map((d) => d.id),
    [docks, trucks],
  );

  const parts = [useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null), useRef<THREE.InstancedMesh>(null)];
  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const e = useMemo(() => new THREE.Euler(), []);
  const p = useMemo(() => new THREE.Vector3(), []);
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const spots: Spot[] = [
      // gate guard beside the booth, watching the road
      { x: ACCESS_X + 5.9, z: FENCE.minZ + 5, heading: -Math.PI / 2, pace: 0 },
      median(t, 0, -90, 70),
      median(t, 0.9, -90, 70),
    ];
    for (const id of busyDocks) {
      const s = MARSHAL.get(id)!;
      spots.push({ ...s, pace: 0 });
    }
    const n = Math.min(MAX, spots.length);
    for (const ref of parts) if (ref.current) ref.current.count = n;
    spots.slice(0, n).forEach((s, i) => {
      // walkers bob and lean a touch; standing people sway slowly
      const bob = s.pace ? Math.abs(Math.sin(t * 6 + i)) * 0.05 : 0;
      const sway = s.pace ? Math.sin(t * 6 + i) * 0.05 : Math.sin(t * 0.8 + i * 1.7) * 0.03;
      e.set(0, s.heading + sway, s.pace ? 0.03 : 0);
      q.setFromEuler(e);
      p.set(s.x, bob, s.z);
      m.compose(p, q, one);
      for (const ref of parts) ref.current?.setMatrixAt(i, m);
    });
    for (const ref of parts) if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  });

  const noRay = () => null;
  return (
    <group>
      <instancedMesh ref={parts[0]} args={[legsGeo, mats.charcoal, MAX]} castShadow frustumCulled={false} raycast={noRay} />
      <instancedMesh ref={parts[1]} args={[vestGeo, mats.orange, MAX]} castShadow frustumCulled={false} raycast={noRay} />
      <instancedMesh ref={parts[2]} args={[headGeo, skin, MAX]} frustumCulled={false} raycast={noRay} />
      <instancedMesh ref={parts[3]} args={[hatGeo, mats.white, MAX]} frustumCulled={false} raycast={noRay} />
    </group>
  );
}
