import { useMemo } from 'react';
import * as THREE from 'three';
import { CARGO_DIMS, type ContainerSize, type ForkliftKind } from '@yardline/shared';
import { containerGeometry, palletGeometry } from './geometry';
import { mats } from './materials';

/**
 * Forklift from primitives. Local frame: forward = +Z (forks at the front), origin at ground.
 * HEAVY = container handler (scaled-up body, carries ISO containers sideways);
 * LIGHT = pallet truck. `lift` is the fork height in metres (world scale).
 */
export interface ForkliftModelProps {
  kind: ForkliftKind;
  lift?: number;
  load?: { size: ContainerSize; reefer?: boolean; color: string } | null;
}

const wheel = new THREE.CylinderGeometry(0.28, 0.28, 0.24, 12).rotateZ(Math.PI / 2);

export function ForkliftModel({ kind, lift = 0.15, load }: ForkliftModelProps) {
  const s = kind === 'HEAVY' ? 2.3 : 1;
  const forkY = lift / s; // fork height in local (unscaled) units
  const mastH = 2.5;
  const innerY = Math.max(0, forkY + 0.3 - mastH + 0.4); // inner mast telescopes when lifting high

  const loadGeo = useMemo(
    () => (load ? (load.size === 'pallet' ? palletGeometry() : containerGeometry(load.size, load.reefer)) : null),
    [load?.size, load?.reefer],
  );
  const loadMat = useMemo(
    () => (load ? new THREE.MeshStandardMaterial({ vertexColors: true, color: load.color, roughness: 0.78 }) : null),
    [load?.color],
  );

  return (
    <group>
      <group scale={s}>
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
        {/* mast: outer + telescoping inner rails */}
        {[-0.38, 0.38].map((x) => (
          <group key={x}>
            <mesh material={mats.ink} position={[x, mastH / 2 + 0.1, 0.85]} castShadow>
              <boxGeometry args={[0.1, mastH, 0.12]} />
            </mesh>
            <mesh material={mats.charcoal} position={[x * 0.8, mastH / 2 + 0.1 + innerY, 0.92]} castShadow>
              <boxGeometry args={[0.08, mastH, 0.08]} />
            </mesh>
          </group>
        ))}
        {/* carriage + forks */}
        <group position={[0, forkY, 0]}>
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
      </group>

      {load && loadGeo && loadMat && (
        <mesh
          geometry={loadGeo}
          material={loadMat}
          // cargo sits on the forks; containers ride sideways (long axis across the forks)
          position={[0, lift + 0.08 + CARGO_DIMS[load.size].h / 2, s * 1.55 + (load.size === 'pallet' ? 0.05 : CARGO_DIMS[load.size].w / 2 - 1.0)]}
          castShadow
        />
      )}
    </group>
  );
}
