import { useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import type { AlertItem } from '@yardline/shared';
import { useAlerts } from '../store/alerts';
import { useWorld } from '../store/world';
import { locate } from '../lib/locate';

/** A small orange "!" badge floating over every truck or forklift with a warning. Live view only. */
export function AlertMarkers() {
  const alerts = useAlerts((s) => s.alerts);
  const replay = useWorld((s) => s.mode === 'replay');
  if (replay) return null;
  const targets = alerts.filter((a) => a.severity === 'warning' && a.entity && (a.entity.kind === 'truck' || a.entity.kind === 'forklift'));
  // one badge per entity, even with two alerts on it
  const seen = new Set<string>();
  return (
    <>
      {targets.map((a) => {
        const key = `${a.entity!.kind}:${a.entity!.id}`;
        if (seen.has(key)) return null;
        seen.add(key);
        return <Badge key={key} alert={a} />;
      })}
    </>
  );
}

function Badge({ alert }: { alert: AlertItem }) {
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const p = locate(alert.entity!);
    g.visible = !!p;
    if (p) g.position.set(p.x, p.top + 2.2, p.z);
  });
  return (
    <group ref={group}>
      <Html center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}>
        <div title={alert.title} className="relative grid h-5 w-5 place-items-center rounded-full bg-brand text-[12px] font-bold text-white shadow-md ring-2 ring-white">
          <span className="absolute inset-0 animate-ping rounded-full bg-brand/50" />
          !
        </div>
      </Html>
    </group>
  );
}
