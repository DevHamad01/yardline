import { useMemo } from 'react';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import { SILO_HEIGHT, SILO_RADIUS, ZONE_BY_ID, palette } from '@yardline/shared';
import { useWorld } from '../store/world';
import { FONT_BOLD } from './fonts';

const trackMat = new THREE.MeshStandardMaterial({ color: '#D0D0CC', roughness: 0.8 });
const fillMat = new THREE.MeshStandardMaterial({ color: palette.orange, roughness: 0.55 });
const GAUGE_H = SILO_HEIGHT - 3;

/** Level gauge on each silo: an orange bar that rises with the lots stored in it. */
export function SiloFill() {
  const containers = useWorld((s) => s.containers);
  const zone = ZONE_BY_ID.get('G');
  const fill = useMemo(() => {
    const n = new Map<number, number>();
    for (const c of Object.values(containers)) {
      if (!c.slotId?.startsWith('G-')) continue;
      const bay = Number(c.slotId.slice(2, 4));
      n.set(bay, (n.get(bay) ?? 0) + 1);
    }
    return n;
  }, [containers]);
  if (!zone?.silos) return null;
  // gauges face the default camera (north-east side of each silo)
  const dir = new THREE.Vector2(1, -1).normalize();
  return (
    <group>
      {zone.silos.map((s, i) => {
        const k = (fill.get(i + 1) ?? 0) / zone.tiers;
        const x = s.x + dir.x * (SILO_RADIUS + 0.12);
        const z = s.z + dir.y * (SILO_RADIUS + 0.12);
        const rot = Math.atan2(dir.x, dir.y);
        return (
          <group key={i} position={[x, 0, z]} rotation={[0, rot, 0]}>
            <mesh material={trackMat} position={[0, 1.5 + GAUGE_H / 2, 0]}>
              <boxGeometry args={[0.7, GAUGE_H, 0.12]} />
            </mesh>
            {k > 0 && (
              <mesh material={fillMat} position={[0, 1.5 + (GAUGE_H * k) / 2, 0.04]}>
                <boxGeometry args={[0.72, GAUGE_H * k, 0.12]} />
              </mesh>
            )}
            <Text font={FONT_BOLD} position={[0, SILO_HEIGHT + 0.6, 0.1]} fontSize={0.9} color={palette.ink} anchorX="center" anchorY="bottom">
              {`SILO ${i + 1} · ${Math.round(k * 100)}%`}
            </Text>
          </group>
        );
      })}
    </group>
  );
}
