import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { ContainerSize } from '@yardline/shared';
import { containerGeometry, palletGeometry } from './models/geometry';

export interface CargoItem {
  id: string;
  size: ContainerSize;
  reefer?: boolean;
  x: number;
  y: number;
  z: number;
  rotationY?: number;
  color: string;
}

type Kind = '20ft' | '40ft' | '20ft-reefer' | 'pallet';
const KINDS: Kind[] = ['20ft', '40ft', '20ft-reefer', 'pallet'];

const kindOf = (c: CargoItem): Kind => (c.size === 'pallet' ? 'pallet' : c.size === '20ft' && c.reefer ? '20ft-reefer' : c.size);

const geometryCache = new Map<Kind, THREE.BufferGeometry>();
function geometryFor(kind: Kind) {
  let g = geometryCache.get(kind);
  if (!g) {
    g = kind === 'pallet' ? palletGeometry() : kind === '20ft-reefer' ? containerGeometry('20ft', true) : containerGeometry(kind);
    geometryCache.set(kind, g);
  }
  return g;
}

const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 });

interface Props {
  items: CargoItem[];
  onPointerOver?: (id: string, e: ThreeEvent<PointerEvent>) => void;
  onPointerOut?: (id: string, e: ThreeEvent<PointerEvent>) => void;
  onClick?: (id: string, e: ThreeEvent<MouseEvent>) => void;
}

/** All stored cargo in four draw calls. Capacity grows in steps so meshes are rarely recreated. */
export function CargoInstances({ items, onPointerOver, onPointerOut, onClick }: Props) {
  const groups = useMemo(() => {
    const m = new Map<Kind, CargoItem[]>(KINDS.map((k) => [k, []]));
    for (const it of items) m.get(kindOf(it))!.push(it);
    return m;
  }, [items]);

  return (
    <group>
      {KINDS.map((k) => (
        <CargoKind key={k} kind={k} items={groups.get(k)!} onPointerOver={onPointerOver} onPointerOut={onPointerOut} onClick={onClick} />
      ))}
    </group>
  );
}

const tmp = new THREE.Object3D();
const tmpColor = new THREE.Color();

function CargoKind({ kind, items, onPointerOver, onPointerOut, onClick }: { kind: Kind; items: CargoItem[] } & Omit<Props, 'items'>) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const capacity = Math.max(32, Math.ceil(items.length / 64) * 64);
  const geometry = geometryFor(kind);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    items.forEach((it, i) => {
      tmp.position.set(it.x, it.y, it.z);
      tmp.rotation.set(0, it.rotationY ?? 0, 0);
      tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
      mesh.setColorAt(i, tmpColor.set(it.color));
    });
    mesh.count = items.length;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items, capacity]);

  const idAt = (i: number | undefined) => (i === undefined ? undefined : items[i]?.id);

  return (
    <instancedMesh
      key={capacity}
      ref={ref}
      args={[geometry, material, capacity]}
      castShadow
      receiveShadow
      frustumCulled={false}
      onPointerOver={(e) => {
        const id = idAt(e.instanceId);
        if (id && onPointerOver) {
          e.stopPropagation();
          onPointerOver(id, e);
        }
      }}
      onPointerOut={(e) => {
        const id = idAt(e.instanceId);
        if (id && onPointerOut) onPointerOut(id, e);
      }}
      onClick={(e) => {
        const id = idAt(e.instanceId);
        if (id && onClick) {
          e.stopPropagation();
          onClick(id, e);
        }
      }}
    />
  );
}
