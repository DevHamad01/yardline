import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { angleDiff, sampleMotion, type Motion, type MotionPose } from '@yardline/shared';
import { serverNow } from '../lib/clock';
import type { RigState } from './models/ForkliftModel';

/**
 * Drives a vehicle group from its motion (sampled against the server clock every frame).
 * Without a motion the vehicle eases to `rest`, the pose its DB state implies.
 */
export function useMotionPlayer(motion: Motion | undefined, rest: MotionPose | null) {
  const group = useRef<THREE.Group>(null);
  const rig = useRef<RigState>({ lift: rest?.lift ?? 0, shift: rest?.shift ?? 0 });
  const placed = useRef(false);
  const latest = useRef({ motion, rest });
  latest.current = { motion, rest };

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const { motion: m, rest: r } = latest.current;
    const target = m ? sampleMotion(m, serverNow()) : r;
    if (!target) return;
    if (m || !placed.current) {
      g.position.set(target.x, 0, target.z);
      g.rotation.y = target.heading;
      rig.current.lift = target.lift;
      rig.current.shift = target.shift;
      placed.current = true;
      return;
    }
    // no motion: glide to the rest pose (e.g. after a resync)
    const k = 1 - Math.exp(-4 * Math.min(dt, 0.1));
    g.position.x += (target.x - g.position.x) * k;
    g.position.z += (target.z - g.position.z) * k;
    g.rotation.y += angleDiff(g.rotation.y, target.heading) * k;
    rig.current.lift += (target.lift - rig.current.lift) * k;
    rig.current.shift += (target.shift - rig.current.shift) * k;
  });

  return { group, rig };
}
