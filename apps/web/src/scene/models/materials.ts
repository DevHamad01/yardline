import * as THREE from 'three';
import { palette } from '@yardline/shared';

const std = (color: string, roughness = 0.75, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02, ...extra });

/** Shared materials: every model draws from this small set so the look stays consistent. */
export const mats = {
  ink: std(palette.ink, 0.6),
  charcoal: std(palette.charcoal, 0.8),
  graphite: std(palette.graphite, 0.85),
  white: std('#FAFAF8', 0.7),
  paper: std(palette.paper, 0.9),
  mist: std(palette.mist, 0.85),
  grey: std(palette.grey, 0.8),
  glass: std('#BFC3C4', 0.15, { metalness: 0.1 }),
  glassDark: std('#2F3335', 0.2, { metalness: 0.2 }),
  orange: std(palette.orange, 0.55),
  orangeLight: std(palette.orangeLight, 0.6),
  orangeDeep: std(palette.orangeDeep, 0.6),
  tyre: std('#1A1A1A', 0.95),
  rim: std('#8E8E8A', 0.5, { metalness: 0.3 }),
  vertex: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0.02 }),
  fencePanel: new THREE.MeshStandardMaterial({ color: '#E9E9E6', roughness: 0.4, transparent: true, opacity: 0.55, depthWrite: false }),
} as const;
