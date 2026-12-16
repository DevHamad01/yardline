import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { CARGO_DIMS, LIGHT_REACH } from '@yardline/shared';
import type { CargoLook } from '../../lib/poses';
import { containerGeometry, palletGeometry } from './geometry';
import { mats } from './materials';

/** Live lift/boom state, written by the vehicle's motion player every frame. */
export interface RigState {
  /** fork top / load bottom height, metres */
  lift: number;
  /** side-loader boom extension, metres */
  shift: number;
}

export function useCargoMesh(load: CargoLook | null) {
  const geo = useMemo(
    () => (load ? (load.size === 'pallet' ? palletGeometry() : containerGeometry(load.size, load.reefer)) : null),
    [load?.size, load?.reefer],
  );
  const mat = useMemo(() => (load ? new THREE.MeshStandardMaterial({ vertexColors: true, color: load.color, roughness: 0.78 }) : null), [load?.color]);
  return geo && mat ? { geo, mat } : null;
}

const wheel = new THREE.CylinderGeometry(0.28, 0.28, 0.24, 12).rotateZ(Math.PI / 2);
const MAST_H = 2.5;

/**
 * Counterbalance forklift (pallets). Local frame: forward = +Z (forks at the front), origin at
 * ground level. The fork carriage, telescoping mast and load follow `rig.current.lift`.
 */
export function ForkliftModel({ rig, load }: { rig: RefObject<RigState>; load: CargoLook | null }) {
  const carriage = useRef<THREE.Group>(null);
  const inner = useRef<THREE.Group>(null);
  const cargo = useRef<THREE.Mesh>(null);
  const mesh = useCargoMesh(load);

  useFrame(() => {
    const lift = rig.current?.lift ?? 0.1;
    if (carriage.current) carriage.current.position.y = lift - 0.055;
    if (inner.current) inner.current.position.y = Math.max(0, lift + 0.7 - MAST_H);
    if (cargo.current && load) cargo.current.position.y = lift + CARGO_DIMS[load.size].h / 2;
  });

  return (
    <group>
      {/* body */}
      <mesh material={mats.orange} position={[0, 0.62, -0.15]} castShadow receiveShadow>
        <boxGeometry args={[1.15, 0.7, 1.9]} />
      </mesh>
      {/* counterweight */}
      <mesh material={mats.ink} position={[0, 0.72, -1.2]} castShadow>
        <boxGeometry args={[1.15, 0.9, 0.35]} />
      </mesh>
      {/* seat + operator */}
      <mesh material={mats.ink} position={[0, 1.15, -0.45]}>
        <boxGeometry args={[0.55, 0.35, 0.5]} />
      </mesh>
      <mesh material={mats.white} position={[0, 1.55, -0.35]} castShadow>
        <boxGeometry args={[0.42, 0.5, 0.3]} />
      </mesh>
      <mesh material={mats.orange} position={[0, 1.95, -0.33]}>
        <boxGeometry args={[0.3, 0.26, 0.3]} />
      </mesh>
      {/* overhead guard */}
      {[
        [-0.5, 0.35],
        [0.5, 0.35],
        [-0.5, -0.9],
        [0.5, -0.9],
      ].map(([x, z], i) => (
        <mesh key={i} material={mats.ink} position={[x, 1.55, z]}>
          <boxGeometry args={[0.07, 1.25, 0.07]} />
        </mesh>
      ))}
      <mesh material={mats.ink} position={[0, 2.2, -0.28]} castShadow>
        <boxGeometry args={[1.1, 0.06, 1.4]} />
      </mesh>
      {/* mast: outer rails + telescoping inner rails */}
      {[-0.38, 0.38].map((x) => (
        <mesh key={x} material={mats.ink} position={[x, MAST_H / 2 + 0.1, 0.85]} castShadow>
          <boxGeometry args={[0.1, MAST_H, 0.12]} />
        </mesh>
      ))}
      <group ref={inner}>
        {[-0.3, 0.3].map((x) => (
          <mesh key={x} material={mats.charcoal} position={[x, MAST_H / 2 + 0.1, 0.92]} castShadow>
            <boxGeometry args={[0.08, MAST_H, 0.08]} />
          </mesh>
        ))}
      </group>
      {/* carriage + forks */}
      <group ref={carriage}>
        <mesh material={mats.charcoal} position={[0, 0.35, 1.0]}>
          <boxGeometry args={[0.95, 0.7, 0.08]} />
        </mesh>
        {[-0.25, 0.25].map((x) => (
          <mesh key={x} material={mats.graphite} position={[x, 0.03, 1.55]} castShadow>
            <boxGeometry args={[0.12, 0.05, 1.1]} />
          </mesh>
        ))}
      </group>
      {/* wheels */}
      {[
        [-0.55, 0.55],
        [0.55, 0.55],
        [-0.55, -0.95],
        [0.55, -0.95],
      ].map(([x, z], i) => (
        <mesh key={i} geometry={wheel} material={mats.tyre} position={[x, 0.28, z]} castShadow />
      ))}
      {mesh && <mesh ref={cargo} geometry={mesh.geo} material={mesh.mat} position={[0, 0.8, LIGHT_REACH]} castShadow />}
    </group>
  );
}
