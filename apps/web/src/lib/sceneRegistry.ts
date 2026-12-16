import * as THREE from 'three';

/**
 * Live scene objects for moving entities (trucks, forklifts), keyed by "kind:id".
 * Lets the camera and selection markers follow an object while it is animating.
 */
const objects = new Map<string, THREE.Object3D>();

export const registry = {
  set(kind: string, id: string, obj: THREE.Object3D | null) {
    const key = `${kind}:${id}`;
    if (obj) objects.set(key, obj);
    else objects.delete(key);
  },
  get(kind: string, id: string) {
    return objects.get(`${kind}:${id}`) ?? null;
  },
};
