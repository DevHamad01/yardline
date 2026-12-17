import { useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { TRUCK_LENGTHS, angleDiff, type TruckType } from '@yardline/shared';
import { glow } from './materials';

/**
 * Indicator and reversing lights for one truck, driven by how its group actually moves:
 * the indicators on the inside of a turn blink while the heading swings, and the white
 * reversing lights come on while it backs up (into a dock, mostly).
 *
 * Local frame as in TruckModel: forward = +Z, left = +X.
 */
const lampGeo = new THREE.BoxGeometry(0.34, 0.2, 0.06);
const BLINK_HZ = 1.6;
const TURN_RATE = 0.12; // rad/s of heading change that counts as turning
const HOLD_S = 0.5; // keep blinking a moment after the turn straightens out

export function TruckLights({ type, target }: { type: TruckType; target: RefObject<THREE.Group | null> }) {
  const L = TRUCK_LENGTHS[type];
  const half = type === 'VAN' ? 1.05 : 1.25;
  const front = L / 2 + (type === 'VAN' ? 0.03 : 0.1);
  const rear = -L / 2 - 0.03;
  const y = type === 'VAN' ? 0.9 : 1.1;

  const left = useRef<THREE.Group>(null);
  const right = useRef<THREE.Group>(null);
  const reverse = useRef<THREE.Group>(null);
  const prev = useRef<{ x: number; z: number; h: number } | null>(null);
  const state = useRef({ rate: 0, speed: 0, side: 0, until: 0, t: 0 });

  useFrame((_, dt) => {
    const g = target.current;
    if (!g || !left.current || !right.current || !reverse.current) return;
    const s = state.current;
    s.t += dt;
    const p = prev.current;
    const cur = { x: g.position.x, z: g.position.z, h: g.rotation.y };
    prev.current = cur;
    if (!p || dt <= 0) return;
    const step = Math.min(dt, 0.1);
    const k = 1 - Math.exp(-10 * step);
    // heading rate and speed along the truck's own forward axis, lightly smoothed
    s.rate += (angleDiff(p.h, cur.h) / dt - s.rate) * k;
    const fwd = ((cur.x - p.x) * Math.sin(cur.h) + (cur.z - p.z) * Math.cos(cur.h)) / dt;
    s.speed += (fwd - s.speed) * k;
    if (Math.abs(s.rate) > TURN_RATE && Math.abs(s.speed) > 0.3) {
      // the nose swings left (+X) when the heading grows while driving forward
      s.side = Math.sign(s.rate) * Math.sign(s.speed);
      s.until = s.t + HOLD_S;
    } else if (s.t > s.until) s.side = 0;
    const on = s.side !== 0 && (s.t * BLINK_HZ) % 1 < 0.55;
    left.current.visible = on && s.side > 0;
    right.current.visible = on && s.side < 0;
    reverse.current.visible = s.speed < -0.25;
  });

  return (
    <group>
      {/* indicators: front and rear corner on each side */}
      {(
        [
          [left, 1],
          [right, -1],
        ] as const
      ).map(([ref, side]) => (
        <group key={side} ref={ref} visible={false}>
          <mesh geometry={lampGeo} material={glow.amber} position={[side * (half - 0.15), y, front]} userData={{ noMerge: true }} />
          <mesh geometry={lampGeo} material={glow.amber} position={[side * (half - 0.15), y, rear]} userData={{ noMerge: true }} />
        </group>
      ))}
      <group ref={reverse} visible={false}>
        {[-1, 1].map((side) => (
          <mesh key={side} geometry={lampGeo} material={glow.white} position={[side * (half - 0.55), y, rear]} userData={{ noMerge: true }} />
        ))}
      </group>
    </group>
  );
}
