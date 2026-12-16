import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { useSelection } from '../store/selection';
import { useWorld } from '../store/world';
import { locate } from '../lib/locate';
import { entityTitle } from '../lib/labels';

const ringMat = new THREE.MeshBasicMaterial({ color: '#FF6A00', transparent: true, opacity: 0.9, depthWrite: false });
const pinMat = new THREE.MeshStandardMaterial({ color: '#FF6A00', roughness: 0.4 });
const pinDotMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
const pulseMat = new THREE.MeshBasicMaterial({ color: '#FF6A00', transparent: true, opacity: 0.35, depthWrite: false });

/** Ground ring + floating label for the selected entity; follows it while it moves. */
export function SelectionMarker() {
  const selected = useSelection((s) => s.selected);
  // re-render when the world changes so the label text stays current
  useWorld((s) => s.trucks);
  const group = useRef<THREE.Group>(null);
  const pulse = useRef<THREE.Mesh>(null);
  const label = useRef<THREE.Group>(null);
  const pin = useRef<THREE.Group>(null);
  const radius = useRef(3);

  useFrame(({ clock }) => {
    if (!selected || !group.current) return;
    const p = locate(selected);
    group.current.visible = !!p;
    if (!p) return;
    group.current.position.set(p.x, 0, p.z);
    radius.current = p.radius;
    group.current.scale.setScalar(p.radius);
    if (label.current) label.current.position.set(0, (p.top + 5.6) / p.radius, 0);
    if (pin.current) {
      // pin keeps a constant world size, bobbing just above the object
      pin.current.scale.setScalar(1.5 / p.radius);
      pin.current.position.set(0, (p.top + 0.6 + Math.sin(clock.elapsedTime * 3) * 0.25) / p.radius, 0);
    }
    if (pulse.current) {
      const t = (clock.elapsedTime % 1.6) / 1.6;
      pulse.current.scale.setScalar(1 + t * 0.35);
      (pulse.current.material as THREE.MeshBasicMaterial).opacity = 0.4 * (1 - t);
    }
  });

  if (!selected) return null;
  return (
    <group ref={group}>
      <mesh material={ringMat} position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[0.92, 1, 48]} />
      </mesh>
      <mesh ref={pulse} material={pulseMat} position={[0, 0.07, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
        <ringGeometry args={[0.96, 1.04, 48]} />
      </mesh>
      {/* map pin, like the markers in the reference */}
      <group ref={pin}>
        <mesh material={pinMat} position={[0, 0.75, 0]} rotation={[Math.PI, 0, 0]} castShadow raycast={() => null}>
          <coneGeometry args={[0.55, 1.5, 16]} />
        </mesh>
        <mesh material={pinMat} position={[0, 1.65, 0]} castShadow raycast={() => null}>
          <sphereGeometry args={[0.72, 20, 14]} />
        </mesh>
        <mesh material={pinDotMat} position={[0, 1.65, 0]} raycast={() => null}>
          <sphereGeometry args={[0.32, 14, 10]} />
        </mesh>
      </group>
      <group ref={label}>
        <Html center zIndexRange={[5, 0]} style={{ pointerEvents: 'none' }}>
          <div className="-translate-y-4 rounded-full bg-ink px-3 py-1 text-[11px] font-semibold whitespace-nowrap text-white shadow-lg">
            <span className="mr-1.5 inline-block h-1.5 w-1.5 -translate-y-px rounded-full bg-brand align-middle" />
            {entityTitle(selected)}
          </div>
        </Html>
      </group>
    </group>
  );
}
