import { useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { CARGO_DIMS, DOCKS, DOCK_GAP, SILO_RADIUS, TRUCK_LENGTHS, ZONES, dockRow, zoneSlots, type SlotDef } from '@yardline/shared';
import { sameRef, useSelection } from '../store/selection';
import { useWorld } from '../store/world';
import { CLICK_TOLERANCE_PX, useEntityEvents } from './useEntityEvents';

const invisible = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
const fillHover = new THREE.MeshBasicMaterial({ color: '#FF6A00', transparent: true, opacity: 0.12, depthWrite: false });
const fillSelect = new THREE.MeshBasicMaterial({ color: '#FF6A00', transparent: true, opacity: 0.24, depthWrite: false });
const edge = new THREE.MeshBasicMaterial({ color: '#FF6A00' });

/** Orange rectangle outline lying on the ground. */
function GroundFrame({ x, z, w, d, thick = 0.22 }: { x: number; z: number; w: number; d: number; thick?: number }) {
  return (
    <group position={[x, 0.06, z]}>
      {[
        [0, -d / 2, w + thick, thick],
        [0, d / 2, w + thick, thick],
        [-w / 2, 0, thick, d],
        [w / 2, 0, thick, d],
      ].map(([px, pz, pw, pd], i) => (
        <mesh key={i} material={edge} position={[px, 0, pz]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
          <planeGeometry args={[pw, pd]} />
        </mesh>
      ))}
    </group>
  );
}

function DockArea({ id, x }: { id: string; x: number }) {
  const events = useEntityEvents('dock', id);
  const ref = { kind: 'dock' as const, id };
  const hovered = useSelection((s) => sameRef(s.hovered, ref));
  const selected = useSelection((s) => sameRef(s.selected, ref));
  const row = dockRow(id);
  const truckLen = id.startsWith('V') ? TRUCK_LENGTHS.VAN : TRUCK_LENGTHS.CONTAINER_CHASSIS;
  // from the door out to the end of a parked truck
  const len = DOCK_GAP + truckLen + 0.6;
  const cz = row.frontZ + (row.dir * len) / 2;
  const doorZ = row.frontZ + row.dir * 0.5;
  return (
    <group>
      {/* the bay floor and the door frame are both clickable */}
      <mesh material={invisible} position={[x, 0.07, cz]} rotation={[-Math.PI / 2, 0, 0]} {...events}>
        <planeGeometry args={[4.6, len]} />
      </mesh>
      <mesh material={invisible} position={[x, 2.8, doorZ]} {...events}>
        <boxGeometry args={[5.2, 5.8, 1.2]} />
      </mesh>
      {(hovered || selected) && (
        <>
          <mesh material={selected ? fillSelect : fillHover} position={[x, 0.05, cz]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
            <planeGeometry args={[4.2, len]} />
          </mesh>
          {selected && <GroundFrame x={x} z={cz} w={4.6} d={len} />}
        </>
      )}
    </group>
  );
}

/** Ground of a storage zone: hovering snaps to the nearest bay, clicking opens that bay. */
function ZoneArea({ zoneId }: { zoneId: string }) {
  const zone = ZONES.find((z) => z.id === zoneId)!;
  const d = CARGO_DIMS[zone.size];
  const bays = useMemo(() => zoneSlots(zone).filter((s) => s.tier === 1), [zone]);
  const setHovered = useSelection((s) => s.setHovered);
  const select = useSelection((s) => s.select);
  const hovered = useSelection((s) => (s.hovered?.kind === 'slot' && s.hovered.id.startsWith(`${zoneId}-`) ? s.hovered.id : null));
  const selected = useSelection((s) => (s.selected?.kind === 'slot' && s.selected.id.startsWith(`${zoneId}-`) ? s.selected.id : null));

  const ext = useMemo(() => {
    const xs = bays.map((b) => b.position.x);
    const zs = bays.map((b) => b.position.z);
    return { minX: Math.min(...xs) - d.l / 2 - 1, maxX: Math.max(...xs) + d.l / 2 + 1, minZ: Math.min(...zs) - d.w / 2 - 1, maxZ: Math.max(...zs) + d.w / 2 + 1 };
  }, [bays, d]);

  const bayAt = (e: ThreeEvent<PointerEvent | MouseEvent>): SlotDef | null => {
    const p = e.point;
    let best: SlotDef | null = null;
    let bestD = Infinity;
    for (const b of bays) {
      const dx = Math.abs(p.x - b.position.x);
      const dz = Math.abs(p.z - b.position.z);
      if (zone.silos ? Math.hypot(dx, dz) > SILO_RADIUS + 0.5 : dx > d.l / 2 + 0.6 || dz > d.w / 2 + 1.2) continue;
      const dist = dx + dz;
      if (dist < bestD) {
        bestD = dist;
        best = b;
      }
    }
    return best;
  };

  const frame = (slotId: string | null, thick: number) => {
    const b = slotId ? bays.find((x) => x.id === slotId) : undefined;
    return b ? <GroundFrame x={b.position.x} z={b.position.z} w={d.l + 0.3} d={d.w + 0.3} thick={thick} /> : null;
  };

  return (
    <group>
      <mesh
        material={invisible}
        position={[(ext.minX + ext.maxX) / 2, 0.04, (ext.minZ + ext.maxZ) / 2]}
        rotation={[-Math.PI / 2, 0, 0]}
        onPointerMove={(e) => {
          e.stopPropagation();
          const b = bayAt(e);
          if (b) setHovered({ kind: 'slot', id: b.id });
          else if (hovered) useSelection.getState().clearHovered({ kind: 'slot', id: hovered });
        }}
        onPointerOut={() => hovered && useSelection.getState().clearHovered({ kind: 'slot', id: hovered })}
        onClick={(e) => {
          e.stopPropagation();
          if (e.delta > CLICK_TOLERANCE_PX) return;
          const b = bayAt(e);
          if (b && zone.silos) {
            // a silo opens its newest lot, or the empty silo itself
            const lots = Object.values(useWorld.getState().containers).filter((c) => c.slotId?.startsWith(b.id.slice(0, -2)));
            const top = lots.sort((p, q) => (q.slotId ?? '').localeCompare(p.slotId ?? ''))[0];
            select(top ? { kind: 'container', id: top.id } : { kind: 'slot', id: b.id });
            return;
          }
          select(b ? { kind: 'slot', id: b.id } : null);
        }}
      >
        <planeGeometry args={[ext.maxX - ext.minX, ext.maxZ - ext.minZ]} />
      </mesh>
      {hovered !== selected && frame(hovered, 0.16)}
      {frame(selected, 0.3)}
    </group>
  );
}

export function HitAreas() {
  return (
    <group>
      {DOCKS.map((d) => (
        <DockArea key={d.id} id={d.id} x={d.x} />
      ))}
      {ZONES.map((z) => (
        <ZoneArea key={z.id} zoneId={z.id} />
      ))}
    </group>
  );
}
