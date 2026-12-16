import * as THREE from 'three';
import type { RootState } from '@react-three/fiber';
import { useSelection } from '../store/selection';
import { useWorld } from '../store/world';
import { useUi } from '../store/ui';
import { locate } from './locate';
import { runPreview } from './preview';

/** Dev-only handle for automated checks: window.__yard.project(x, y, z) → screen px. */
export function installDevtools(state: RootState) {
  if (!import.meta.env.DEV) return;
  const v = new THREE.Vector3();
  (window as unknown as Record<string, unknown>).__yard = {
    world: useWorld,
    selection: useSelection,
    ui: useUi,
    locate,
    preview: runPreview,
    zoom: () => state.get().camera.zoom,
    gl: () => state.get().gl,
    scene: () => state.get().scene,
    project(x: number, y: number, z: number) {
      const { camera, size } = state.get();
      v.set(x, y, z).project(camera);
      return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height };
    },
  };
}
