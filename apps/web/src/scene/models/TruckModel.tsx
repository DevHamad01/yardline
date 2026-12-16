import { useMemo } from 'react';
import * as THREE from 'three';
import { CARGO_DIMS, CHASSIS_CARGO_FRONT, CHASSIS_DECK_Y, TRUCK_LENGTH, type ContainerSize, type TruckType } from '@yardline/shared';
import { containerGeometry } from './geometry';
import { mats } from './materials';
import { StaticMerge } from '../StaticMerge';

/**
 * Truck built from primitives. Local frame: forward = +Z, length TRUCK_LENGTH, origin at
 * ground level under the vehicle centre. Swap the body for a GLB later without changing callers.
 */
export interface TruckModelProps {
  type: TruckType;
  /** container riding on the chassis (container trucks only) */
  cargo?: { size: ContainerSize; reefer?: boolean; color: string } | null;
  /** accent colour on the cab stripe, per company */
  accent?: THREE.Material;
}

const L = TRUCK_LENGTH;
const W = 2.5;
const WHEEL_R = 0.52;

const wheelGeo = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.38, 14).rotateZ(Math.PI / 2);
const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.4, 10).rotateZ(Math.PI / 2);

function Wheel({ z }: { z: number }) {
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (W / 2 - 0.2), WHEEL_R, z]}>
          <mesh geometry={wheelGeo} material={mats.tyre} castShadow />
          <mesh geometry={hubGeo} material={mats.rim} />
        </group>
      ))}
    </>
  );
}

export function TruckModel({ type, cargo, accent = mats.orange }: TruckModelProps) {
  const front = L / 2;
  const cabLen = 2.4;
  const cabZ = front - cabLen / 2 - 0.1;
  const cargoGeo = useMemo(() => (cargo ? containerGeometry(cargo.size, cargo.reefer) : null), [cargo?.size, cargo?.reefer]);
  const cargoMat = useMemo(
    () => (cargo ? new THREE.MeshStandardMaterial({ vertexColors: true, color: cargo.color, roughness: 0.78 }) : null),
    [cargo?.color],
  );

  // the body never changes, so it is batched into a few draw calls; the cargo mesh comes and goes
  return (
    <StaticMerge key={type}>
      {/* chassis rails */}
      <mesh material={mats.charcoal} position={[0, 0.95, -0.4]} castShadow>
        <boxGeometry args={[1.1, 0.32, L - 1.4]} />
      </mesh>
      {/* cab */}
      <group position={[0, 0, cabZ]}>
        <mesh material={mats.ink} position={[0, 2.25, 0]} castShadow receiveShadow>
          <boxGeometry args={[W, 2.7, cabLen]} />
        </mesh>
        <mesh material={mats.ink} position={[0, 3.75, -0.2]} castShadow>
          <boxGeometry args={[W - 0.2, 0.35, cabLen - 0.6]} />
        </mesh>
        {/* windscreen + side windows */}
        <mesh material={mats.glass} position={[0, 2.85, cabLen / 2 + 0.005]}>
          <boxGeometry args={[W - 0.3, 1.05, 0.04]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} material={mats.glass} position={[s * (W / 2 + 0.005), 2.9, 0.45]}>
            <boxGeometry args={[0.04, 0.85, 0.95]} />
          </mesh>
        ))}
        {/* company stripe */}
        {[-1, 1].map((s) => (
          <mesh key={s} material={accent} position={[s * (W / 2 + 0.01), 1.75, 0]}>
            <boxGeometry args={[0.03, 0.28, cabLen - 0.1]} />
          </mesh>
        ))}
        {/* bumper + lights */}
        <mesh material={mats.charcoal} position={[0, 1.05, cabLen / 2 + 0.08]}>
          <boxGeometry args={[W, 0.35, 0.2]} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} material={mats.white} position={[s * 0.85, 1.5, cabLen / 2 + 0.02]}>
            <boxGeometry args={[0.4, 0.18, 0.04]} />
          </mesh>
        ))}
      </group>

      {type === 'BOX_TRUCK' ? (
        <group position={[0, 0, -cabLen / 2 - 0.1]}>
          <mesh material={mats.white} position={[0, 2.65, 0]} castShadow receiveShadow>
            <boxGeometry args={[W + 0.05, 3.1, L - cabLen - 0.6]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} material={accent} position={[s * (W / 2 + 0.04), 1.4, 0]}>
              <boxGeometry args={[0.02, 0.32, L - cabLen - 0.8]} />
            </mesh>
          ))}
          <mesh material={mats.mist} position={[0, 2.65, -(L - cabLen - 0.6) / 2 - 0.01]}>
            <boxGeometry args={[W - 0.2, 2.9, 0.02]} />
          </mesh>
        </group>
      ) : (
        <group>
          {/* flatbed chassis deck + twist-lock rails */}
          <mesh material={mats.graphite} position={[0, 1.2, -cabLen / 2 - 0.2]} castShadow receiveShadow>
            <boxGeometry args={[W - 0.1, 0.18, L - cabLen - 0.5]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} material={accent} position={[s * (W / 2 - 0.04), 1.2, -cabLen / 2 - 0.2]}>
              <boxGeometry args={[0.04, 0.2, L - cabLen - 0.5]} />
            </mesh>
          ))}
          {cargo && cargoGeo && cargoMat && (
            <mesh
              geometry={cargoGeo}
              material={cargoMat}
              // container front sits just behind the cab; a 40ft box overhangs the rear like a real chassis
              position={[0, CHASSIS_DECK_Y + CARGO_DIMS[cargo.size].h / 2, CHASSIS_CARGO_FRONT - CARGO_DIMS[cargo.size].l / 2]}
              rotation={[0, Math.PI / 2, 0]}
              userData={{ noMerge: true }}
              castShadow
              receiveShadow
            />
          )}
        </group>
      )}

      <Wheel z={front - 1.3} />
      <Wheel z={-L / 2 + 3.4} />
      <Wheel z={-L / 2 + 2.2} />
      <Wheel z={-L / 2 + 1.0} />
    </StaticMerge>
  );
}
