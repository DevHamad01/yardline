import { useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { CARGO_DIMS } from '@yardline/shared';
import type { CargoLook } from '../../lib/poses';
import { mats } from './materials';
import { useCargoMesh, type RigState } from './ForkliftModel';

/**
 * Side loader for ISO containers. Local frame: forward = +Z, load side = +X, origin at ground.
 * Two masts on the load-side edge carry booms; a top-lift spreader hangs from the booms and
 * slides out sideways (`rig.shift`) and up and down (`rig.lift` = container bottom height).
 */
const LEN = 7.6;
const WID = 2.4;
const BOX_H = CARGO_DIMS['20ft'].h;
const MAST_X = 1.45;
const MAST_Z = [-2.2, 2.2];
const MAST_BASE = 0.9;
const unitBox = new THREE.BoxGeometry(1, 1, 1);
const wheel = new THREE.CylinderGeometry(0.5, 0.5, 0.36, 14).rotateZ(Math.PI / 2);

export function SideLoaderModel({ rig, load }: { rig: RefObject<RigState>; load: CargoLook | null }) {
  const masts = useRef<(THREE.Mesh | null)[]>([]);
  const booms = useRef<(THREE.Mesh | null)[]>([]);
  const spreader = useRef<THREE.Mesh>(null);
  const cargo = useRef<THREE.Mesh>(null);
  const mesh = useCargoMesh(load);
  const spreaderLen = load?.size === '40ft' ? 11.6 : 5.6;

  useFrame(() => {
    const lift = rig.current?.lift ?? 0.6;
    const shift = rig.current?.shift ?? 0;
    const top = lift + BOX_H; // container top
    const mastTop = top + 0.6;
    for (const m of masts.current) {
      if (!m) continue;
      const h = mastTop - MAST_BASE;
      m.scale.y = h;
      m.position.y = MAST_BASE + h / 2;
    }
    const a = Math.min(MAST_X, shift);
    const b = Math.max(MAST_X, shift) + 0.25;
    for (const m of booms.current) {
      if (!m) continue;
      m.scale.x = b - a + 0.25;
      m.position.set((a + b) / 2, top + 0.5, m.position.z);
    }
    if (spreader.current) spreader.current.position.set(shift, top + 0.17, 0);
    if (cargo.current && load) cargo.current.position.set(shift, lift + CARGO_DIMS[load.size].h / 2, 0);
  });

  return (
    <group>
      {/* chassis + orange body skirt */}
      <mesh material={mats.charcoal} position={[0, 0.95, 0]} castShadow receiveShadow>
        <boxGeometry args={[WID - 0.2, 0.4, LEN]} />
      </mesh>
      <mesh material={mats.orange} position={[0, 0.65, 0]} castShadow receiveShadow>
        <boxGeometry args={[WID, 0.55, LEN - 0.4]} />
      </mesh>
      {/* cab, front corner away from the load side */}
      <group position={[-0.55, 0, LEN / 2 - 1.05]}>
        <mesh material={mats.ink} position={[0, 1.95, 0]} castShadow>
          <boxGeometry args={[1.25, 1.6, 1.7]} />
        </mesh>
        <mesh material={mats.glass} position={[0, 2.25, 0.86]}>
          <boxGeometry args={[1.05, 0.7, 0.03]} />
        </mesh>
        <mesh material={mats.glass} position={[-0.635, 2.25, 0.1]}>
          <boxGeometry args={[0.03, 0.65, 1.2]} />
        </mesh>
        <mesh material={mats.orange} position={[0, 2.8, 0]}>
          <boxGeometry args={[1.3, 0.1, 1.75]} />
        </mesh>
      </group>
      {/* engine housing at the rear */}
      <mesh material={mats.ink} position={[-0.3, 1.5, -LEN / 2 + 0.8]} castShadow>
        <boxGeometry args={[1.7, 0.75, 1.4]} />
      </mesh>
      {/* telescoping masts + booms + spreader */}
      {MAST_Z.map((z, i) => (
        <group key={z}>
          <mesh material={mats.ink} position={[MAST_X, MAST_BASE + 1.5, z]} castShadow>
            <boxGeometry args={[0.36, 3, 0.36]} />
          </mesh>
          <mesh ref={(m) => void (masts.current[i] = m)} geometry={unitBox} material={mats.charcoal} position={[MAST_X, 3, z]} scale={[0.24, 3, 0.24]} castShadow />
          <mesh ref={(m) => void (booms.current[i] = m)} geometry={unitBox} material={mats.ink} position={[MAST_X, 4, z]} scale={[1, 0.3, 0.3]} castShadow />
        </group>
      ))}
      <mesh ref={spreader} material={mats.orange} position={[0, 3.5, 0]} castShadow>
        <boxGeometry args={[2.3, 0.24, spreaderLen]} />
      </mesh>
      {/* wheels */}
      {[-2.6, -1.4, 1.4, 2.6].map((z) =>
        [-1, 1].map((s) => <mesh key={`${z}${s}`} geometry={wheel} material={mats.tyre} position={[s * (WID / 2 - 0.1), 0.5, z]} castShadow />),
      )}
      {mesh && <mesh ref={cargo} geometry={mesh.geo} material={mesh.mat} rotation={[0, Math.PI / 2, 0]} castShadow receiveShadow />}
    </group>
  );
}
