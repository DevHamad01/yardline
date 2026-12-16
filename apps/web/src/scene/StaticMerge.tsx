import { useLayoutEffect, useRef, type ReactNode } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Batches static scenery: after mount, every plain mesh below is baked into world space and
 * merged with others sharing its material and shadow flags, so hundreds of boxes cost a handful
 * of draw calls. The originals stay in the tree (React owns them) but are hidden.
 * Text, instanced meshes and anything marked `userData.noMerge` are left alone.
 */
export function StaticMerge({ children }: { children: ReactNode }) {
  const source = useRef<THREE.Group>(null);
  const merged = useRef<THREE.Group>(null);

  useLayoutEffect(() => {
    const root = source.current;
    const out = merged.current;
    if (!root || !out) return;
    root.updateWorldMatrix(true, true);
    const inverseRoot = root.matrixWorld.clone().invert();
    const groups = new Map<string, { material: THREE.Material; cast: boolean; receive: boolean; geos: THREE.BufferGeometry[]; meshes: THREE.Mesh[] }>();

    root.traverse((o) => {
      const m = o as THREE.Mesh & { isTroikaText?: boolean; isInstancedMesh?: boolean };
      if (!m.isMesh || !m.visible || m.isInstancedMesh || m.isTroikaText || m.userData.noMerge || Array.isArray(m.material)) return;
      if (!m.geometry.attributes.position) return;
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') g.deleteAttribute(name);
      if (!g.attributes.normal) g.computeVertexNormals();
      g = g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverseRoot, m.matrixWorld));
      const attrs = Object.keys(g.attributes).sort().join(',');
      const key = `${m.material.uuid}|${m.castShadow}|${m.receiveShadow}|${attrs}`;
      let entry = groups.get(key);
      if (!entry) groups.set(key, (entry = { material: m.material as THREE.Material, cast: m.castShadow, receive: m.receiveShadow, geos: [], meshes: [] }));
      entry.geos.push(g);
      entry.meshes.push(m);
    });

    const created: THREE.Mesh[] = [];
    for (const e of groups.values()) {
      const geo = mergeGeometries(e.geos, false);
      e.geos.forEach((g) => g.dispose());
      if (!geo) continue;
      const mesh = new THREE.Mesh(geo, e.material);
      mesh.castShadow = e.cast;
      mesh.receiveShadow = e.receive;
      mesh.raycast = () => {};
      out.add(mesh);
      created.push(mesh);
      for (const m of e.meshes) m.visible = false;
    }
    return () => {
      for (const mesh of created) {
        out.remove(mesh);
        mesh.geometry.dispose();
      }
      for (const e of groups.values()) for (const m of e.meshes) m.visible = true;
    };
  }, []);

  return (
    <>
      <group ref={source}>{children}</group>
      <group ref={merged} />
    </>
  );
}
