import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { CARGO_DIMS, CHASSIS_CARGO_FRONT, CHASSIS_DECK_Y, TRUCK_LENGTHS, type TruckType } from '@yardline/shared';
import type { CargoLook } from '../../lib/poses';
import { geometryFor, shapeOf } from '../CargoInstances';
import { mats } from './materials';
import { StaticMerge } from '../StaticMerge';
import type { RigState } from './ForkliftModel';

/**
 * Trucks built from primitives. Local frame: forward = +Z, origin at ground level under the
 * vehicle centre. Each type has its own length (TRUCK_LENGTHS). Swap a body for a GLB later
 * without changing callers.
 */
export type TruckVariant = 'standard' | 'reefer' | 'hazmat';

export interface TruckModelProps {
  type: TruckType;
  /** box truck livery: reefer unit for pharma, hazard placards for hazmat */
  variant?: TruckVariant;
  /** container on a chassis, or the grain load of a tipper */
  cargo?: CargoLook | null;
  /** accent colour on the cab stripe, per company */
  accent?: THREE.Material;
  /** tipper body angle (rig.lift 0..1) */
  rig?: RefObject<RigState>;
}

const W = 2.5;
const WHEEL_R = 0.52;

const wheelGeo = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.38, 14).rotateZ(Math.PI / 2);
const hubGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.4, 10).rotateZ(Math.PI / 2);
const vanWheelGeo = new THREE.CylinderGeometry(0.38, 0.38, 0.28, 12).rotateZ(Math.PI / 2);
const grainMat = new THREE.MeshStandardMaterial({ color: '#E8D9B8', roughness: 1, flatShading: true });
const heapGeo = new THREE.ConeGeometry(1, 1, 7, 1);

function Wheel({ z, small = false, width = W }: { z: number; small?: boolean; width?: number }) {
  const r = small ? 0.38 : WHEEL_R;
  return (
    <>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * (width / 2 - 0.2), r, z]}>
          <mesh geometry={small ? vanWheelGeo : wheelGeo} material={mats.tyre} castShadow />
          <mesh geometry={hubGeo} material={mats.rim} scale={small ? 0.7 : 1} />
        </group>
      ))}
    </>
  );
}

/** Day cab: shared by chassis, box truck and tipper. */
function Cab({ z, accent }: { z: number; accent: THREE.Material }) {
  const cabLen = 2.4;
  return (
    <group position={[0, 0, z]}>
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
      {/* bumper + lights + mirrors */}
      <mesh material={mats.charcoal} position={[0, 1.05, cabLen / 2 + 0.08]}>
        <boxGeometry args={[W, 0.35, 0.2]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={mats.white} position={[s * 0.85, 1.5, cabLen / 2 + 0.02]}>
            <boxGeometry args={[0.4, 0.18, 0.04]} />
          </mesh>
          <mesh material={mats.ink} position={[s * (W / 2 + 0.22), 2.9, cabLen / 2 - 0.25]}>
            <boxGeometry args={[0.08, 0.55, 0.22]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function BoxBody({ len, accent, variant }: { len: number; accent: THREE.Material; variant: TruckVariant }) {
  return (
    <group>
      <mesh material={mats.white} position={[0, 2.65, 0]} castShadow receiveShadow>
        <boxGeometry args={[W + 0.05, 3.1, len]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={variant === 'hazmat' ? mats.orange : accent} position={[s * (W / 2 + 0.04), 1.4, 0]}>
          <boxGeometry args={[0.02, 0.32, len - 0.2]} />
        </mesh>
      ))}
      <mesh material={mats.mist} position={[0, 2.65, -len / 2 - 0.01]}>
        <boxGeometry args={[W - 0.2, 2.9, 0.02]} />
      </mesh>
      {variant === 'reefer' && (
        // refrigeration unit on the front wall, above the cab
        <mesh material={mats.charcoal} position={[0, 3.55, len / 2 + 0.25]} castShadow>
          <boxGeometry args={[W - 0.4, 1.1, 0.5]} />
        </mesh>
      )}
      {variant === 'hazmat' &&
        // hazard placards on both sides and the rear
        [-1, 1].map((s) => (
          <mesh key={s} material={mats.orange} position={[s * (W / 2 + 0.05), 2.7, 0]} rotation={[Math.PI / 4, 0, 0]}>
            <boxGeometry args={[0.02, 0.7, 0.7]} />
          </mesh>
        ))}
      {variant === 'hazmat' && (
        <mesh material={mats.orange} position={[0, 2.7, -len / 2 - 0.03]} rotation={[0, 0, Math.PI / 4]}>
          <boxGeometry args={[0.6, 0.6, 0.02]} />
        </mesh>
      )}
    </group>
  );
}

function ChassisCargo({ cargo }: { cargo: CargoLook }) {
  const shape = shapeOf(cargo.look, cargo.size);
  const geo = useMemo(() => (shape ? geometryFor(shape) : null), [shape]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, color: cargo.color, roughness: 0.78 }), [cargo.color]);
  if (!geo) return null;
  return (
    <mesh
      geometry={geo}
      material={mat}
      // container front sits just behind the cab; a 40ft box overhangs the rear like a real chassis
      position={[0, CHASSIS_DECK_Y + CARGO_DIMS[cargo.size].h / 2, CHASSIS_CARGO_FRONT - CARGO_DIMS[cargo.size].l / 2]}
      rotation={[0, Math.PI / 2, 0]}
      userData={{ noMerge: true }}
      castShadow
      receiveShadow
    />
  );
}

/** Tipper body: hinged at the rear, raised by rig.lift (0 = down, 1 = fully tipped). */
function TipperBody({ len, loaded, rig }: { len: number; loaded: boolean; rig?: RefObject<RigState> }) {
  const hinge = useRef<THREE.Group>(null);
  const ram = useRef<THREE.Mesh>(null);
  const heap = useRef<THREE.Mesh>(null);
  useFrame(() => {
    const t = Math.max(0, Math.min(1, rig?.current?.lift ?? 0));
    if (hinge.current) hinge.current.rotation.x = -t * 0.85;
    if (ram.current) {
      ram.current.scale.y = 0.4 + t * 3.2;
      ram.current.position.y = 1.4 + (0.4 + t * 3.2) / 2;
    }
    // the load slides out as the body rises
    if (heap.current) heap.current.visible = loaded && t < 0.75;
  });
  const bodyLen = len - 3.4;
  return (
    <group>
      <group ref={hinge} position={[0, 1.35, -len / 2 + 0.7]}>
        <group position={[0, 0, bodyLen / 2]}>
          {/* tub: floor, sides and a raised headboard over the cab */}
          <mesh material={mats.orange} position={[0, 0.15, 0]} castShadow receiveShadow>
            <boxGeometry args={[W, 0.3, bodyLen]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} material={mats.orange} position={[s * (W / 2 - 0.06), 0.95, 0]} castShadow>
              <boxGeometry args={[0.12, 1.6, bodyLen]} />
            </mesh>
          ))}
          <mesh material={mats.orangeLight} position={[0, 1.05, bodyLen / 2 - 0.06]} castShadow>
            <boxGeometry args={[W, 1.8, 0.12]} />
          </mesh>
          <mesh material={mats.charcoal} position={[0, 0.85, -bodyLen / 2 + 0.06]}>
            <boxGeometry args={[W - 0.1, 1.4, 0.1]} />
          </mesh>
          {/* ribs */}
          {[-0.3, 0, 0.3].map((k) =>
            [-1, 1].map((s) => (
              <mesh key={`${k}${s}`} material={mats.orangeDeep} position={[s * (W / 2 + 0.01), 0.95, k * bodyLen]}>
                <boxGeometry args={[0.05, 1.6, 0.14]} />
              </mesh>
            )),
          )}
          <mesh ref={heap} geometry={heapGeo} material={grainMat} position={[0, 1.55, 0]} scale={[1.05, 0.65, bodyLen * 0.42]} userData={{ noMerge: true }} castShadow />
        </group>
      </group>
      {/* hydraulic ram behind the cab */}
      <mesh ref={ram} material={mats.graphite} position={[0, 1.6, len / 2 - 3.1]} userData={{ noMerge: true }}>
        <cylinderGeometry args={[0.12, 0.12, 1, 8]} />
      </mesh>
    </group>
  );
}

function Van({ len, accent }: { len: number; accent: THREE.Material }) {
  const vw = 2.1;
  return (
    <group>
      {/* one-piece body: cab + box */}
      <mesh material={mats.white} position={[0, 1.65, -0.5]} castShadow receiveShadow>
        <boxGeometry args={[vw, 2.3, len - 1.4]} />
      </mesh>
      <mesh material={mats.white} position={[0, 1.25, len / 2 - 0.75]} castShadow receiveShadow>
        <boxGeometry args={[vw, 1.5, 1.4]} />
      </mesh>
      <mesh material={mats.glass} position={[0, 2.25, len / 2 - 1.42]} rotation={[-0.5, 0, 0]}>
        <boxGeometry args={[vw - 0.2, 0.75, 0.04]} />
      </mesh>
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh material={mats.glass} position={[s * (vw / 2 + 0.005), 2.05, len / 2 - 1.75]}>
            <boxGeometry args={[0.03, 0.6, 0.7]} />
          </mesh>
          {/* courier stripe */}
          <mesh material={accent} position={[s * (vw / 2 + 0.01), 1.15, -0.3]}>
            <boxGeometry args={[0.02, 0.3, len - 1.2]} />
          </mesh>
        </group>
      ))}
      <mesh material={mats.charcoal} position={[0, 0.55, len / 2 - 0.05]}>
        <boxGeometry args={[vw, 0.3, 0.15]} />
      </mesh>
      <mesh material={mats.mist} position={[0, 1.65, -len / 2 + 0.19]}>
        <boxGeometry args={[vw - 0.2, 2.1, 0.02]} />
      </mesh>
      <Wheel z={len / 2 - 1.1} small width={vw} />
      <Wheel z={-len / 2 + 1.2} small width={vw} />
    </group>
  );
}

export function TruckModel({ type, variant = 'standard', cargo, accent = mats.orange, rig }: TruckModelProps) {
  const L = TRUCK_LENGTHS[type];
  const front = L / 2;
  const cabLen = 2.4;
  const cabZ = front - cabLen / 2 - 0.1;

  if (type === 'VAN')
    return (
      <StaticMerge key={type}>
        <Van len={L} accent={accent} />
      </StaticMerge>
    );

  // the body never changes, so it is batched into a few draw calls; cargo and moving parts stay separate
  return (
    <group>
      <StaticMerge key={`${type}-${variant}`}>
        {/* chassis rails */}
        <mesh material={mats.charcoal} position={[0, 0.95, -0.4]} castShadow>
          <boxGeometry args={[1.1, 0.32, L - 1.4]} />
        </mesh>
        <Cab z={cabZ} accent={accent} />
        {type === 'BOX_TRUCK' && (
          <group position={[0, 0, -cabLen / 2 - 0.1]}>
            <BoxBody len={L - cabLen - 0.6} accent={accent} variant={variant} />
          </group>
        )}
        {type === 'CONTAINER_CHASSIS' && (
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
          </group>
        )}
        <Wheel z={front - 1.3} />
        {type === 'TIPPER' ? (
          <>
            <Wheel z={-L / 2 + 2.4} />
            <Wheel z={-L / 2 + 1.2} />
          </>
        ) : (
          <>
            <Wheel z={-L / 2 + 3.4} />
            <Wheel z={-L / 2 + 2.2} />
            <Wheel z={-L / 2 + 1.0} />
          </>
        )}
      </StaticMerge>
      {type === 'CONTAINER_CHASSIS' && cargo && cargo.look !== 'bulk' && <ChassisCargo cargo={cargo} />}
      {type === 'TIPPER' && <TipperBody len={L} loaded={!!cargo} rig={rig} />}
    </group>
  );
}
