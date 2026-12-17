import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CARGO_DIMS, type ContainerSize } from '@yardline/shared';

/**
 * Low-poly parts are merged into one BufferGeometry per model with a per-vertex
 * colour. The vertex colour is a *shade* (multiplied by the material or instance colour),
 * so one InstancedMesh can render orange containers with darker frames and ribs.
 * A tuple shade is an absolute colour (used for small accents like labels).
 */
export type Shade = number | [number, number, number];

function paint(g: THREE.BufferGeometry, shade: Shade) {
  const [r, gg, b] = typeof shade === 'number' ? [shade, shade, shade] : shade;
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = r;
    arr[i * 3 + 1] = gg;
    arr[i * 3 + 2] = b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

export function box(w: number, h: number, d: number, x: number, y: number, z: number, shade: Shade = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return paint(g, shade);
}

export function cylinder(r: number, len: number, x: number, y: number, z: number, shade: Shade = 1, axis: 'x' | 'y' | 'z' = 'y', segments = 10) {
  const g = new THREE.CylinderGeometry(r, r, len, segments);
  if (axis === 'x') g.rotateZ(Math.PI / 2);
  if (axis === 'z') g.rotateX(Math.PI / 2);
  g.translate(x, y, z);
  return paint(g, shade);
}

export function merge(parts: THREE.BufferGeometry[]) {
  const merged = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)), false);
  parts.forEach((p) => p.dispose());
  if (!merged) throw new Error('mergeGeometries failed');
  merged.computeVertexNormals();
  merged.computeBoundingBox();
  merged.computeBoundingSphere();
  return merged;
}

/** Orange accent as an absolute vertex colour (linear). */
export const ACCENT: [number, number, number] = [1, 0.144, 0];

/** ISO container, length along X, centred on the origin. */
export function containerGeometry(size: ContainerSize, reefer = false) {
  const { l, h, w } = CARGO_DIMS[size];
  const frame = 0.6;
  const parts: THREE.BufferGeometry[] = [box(l - 0.12, h - 0.16, w - 0.12, 0, 0, 0, 1)];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) parts.push(box(0.16, h, 0.16, sx * (l / 2 - 0.08), 0, sz * (w / 2 - 0.08), frame));
  for (const sy of [-1, 1]) {
    for (const sz of [-1, 1]) parts.push(box(l, 0.14, 0.14, 0, sy * (h / 2 - 0.07), sz * (w / 2 - 0.07), frame));
    for (const sx of [-1, 1]) parts.push(box(0.14, 0.14, w, sx * (l / 2 - 0.07), sy * (h / 2 - 0.07), 0, frame));
  }
  // corrugation ribs on both long sides
  const ribs = Math.round(l / 0.56);
  for (let i = 1; i < ribs; i++) {
    const x = -l / 2 + (i * l) / ribs;
    for (const sz of [-1, 1]) parts.push(box(0.1, h - 0.34, 0.06, x, 0, sz * (w / 2 - 0.03), 0.82));
  }
  // door end: locking bars
  for (const k of [-0.72, -0.26, 0.26, 0.72]) parts.push(box(0.05, h - 0.4, 0.05, l / 2 - 0.02, 0, (k * w) / 2, 0.5));
  if (reefer) {
    // refrigeration unit on the front end
    parts.push(box(0.12, h - 0.5, w - 0.5, -l / 2 - 0.02, 0, 0, 0.28));
    for (let i = 0; i < 3; i++) parts.push(box(0.04, 0.05, w - 0.8, -l / 2 - 0.09, -0.6 + i * 0.25, 0, 0.6));
    parts.push(box(0.03, 0.3, 0.3, -l / 2 - 0.1, 0.65, 0, ACCENT));
  }
  return merge(parts);
}

/** Pallet with a two-layer carton stack, centred on the origin (CARGO_DIMS.pallet). */
export function palletGeometry() {
  const { l, h, w } = CARGO_DIMS.pallet;
  const y0 = -h / 2;
  const wood = 0.22;
  const parts: THREE.BufferGeometry[] = [];
  parts.push(box(l, 0.04, w, 0, y0 + 0.13, 0, wood));
  for (const sx of [-1, 0, 1])
    for (const sz of [-1, 0, 1]) parts.push(box(0.14, 0.1, 0.14, (sx * (l - 0.14)) / 2, y0 + 0.06, (sz * (w - 0.14)) / 2, wood * 0.8));
  parts.push(box(l, 0.02, w, 0, y0 + 0.01, 0, wood));
  const cw = l / 2 - 0.02;
  const cd = w / 2 - 0.02;
  const ch = 0.6;
  let k = 0;
  for (let layer = 0; layer < 2; layer++) {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const y = y0 + 0.15 + ch / 2 + layer * ch;
        parts.push(box(cw, ch - 0.02, cd, (sx * l) / 4, y, (sz * w) / 4, k++ % 2 ? 0.93 : 0.86));
        // orange shipping label on the outward faces
        parts.push(box(0.18, 0.12, 0.01, (sx * l) / 4, y + 0.1, (sz * w) / 2 + sz * 0.005, ACCENT));
      }
  }
  // stretch-wrap cap
  parts.push(box(l - 0.02, 0.03, w - 0.02, 0, y0 + 0.15 + 2 * ch + 0.015, 0, 0.97));
  return merge(parts);
}

/** Pallet base shared by the pallet-sized looks. */
function palletBase(parts: THREE.BufferGeometry[], l: number, w: number, y0: number, wood = 0.22) {
  parts.push(box(l, 0.04, w, 0, y0 + 0.13, 0, wood));
  for (const sx of [-1, 0, 1])
    for (const sz of [-1, 0, 1]) parts.push(box(0.14, 0.1, 0.14, (sx * (l - 0.14)) / 2, y0 + 0.06, (sz * (w - 0.14)) / 2, wood * 0.8));
  parts.push(box(l, 0.02, w, 0, y0 + 0.01, 0, wood));
}

/** Hazmat: four steel drums on a pallet, with orange hazard diamonds. */
export function drumPalletGeometry() {
  const { l, h, w } = CARGO_DIMS.pallet;
  const y0 = -h / 2;
  const parts: THREE.BufferGeometry[] = [];
  palletBase(parts, l, w, y0, 0.2);
  const r = 0.27;
  const dh = 0.92;
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const x = (sx * l) / 4;
      const z = (sz * w) / 4;
      parts.push(cylinder(r, dh, x, y0 + 0.15 + dh / 2, z, 0.3, 'y', 12));
      // rolling hoops + lid rim
      for (const k of [0.3, 0.62]) parts.push(cylinder(r + 0.015, 0.04, x, y0 + 0.15 + dh * k, z, 0.18, 'y', 12));
      parts.push(cylinder(r - 0.02, 0.03, x, y0 + 0.15 + dh + 0.015, z, 0.55, 'y', 12));
      // hazard diamond on the outward face
      parts.push(box(0.2, 0.2, 0.01, x, y0 + 0.15 + dh * 0.48, z + sz * (r + 0.004), ACCENT));
    }
  return merge(parts);
}

/** Pharma: one tall shipper under a white insulated cover, with a temperature tag. */
export function pharmaPalletGeometry() {
  const { l, h, w } = CARGO_DIMS.pallet;
  const y0 = -h / 2;
  const parts: THREE.BufferGeometry[] = [];
  palletBase(parts, l, w, y0, 0.85);
  const ch = h - 0.2;
  parts.push(box(l - 0.04, ch, w - 0.04, 0, y0 + 0.15 + ch / 2, 0, 0.97));
  // quilted cover seams
  for (const k of [0.25, 0.5, 0.75]) parts.push(box(l - 0.02, 0.02, w - 0.02, 0, y0 + 0.15 + ch * k, 0, 0.88));
  // temperature logger tag
  for (const sz of [-1, 1]) parts.push(box(0.22, 0.14, 0.01, 0.25, y0 + 0.15 + ch * 0.62, sz * (w / 2 - 0.01), ACCENT));
  return merge(parts);
}

/** Parcels: a wire roll cage packed with boxes of mixed sizes. */
export function cageGeometry() {
  const { l, h, w } = CARGO_DIMS.pallet;
  const y0 = -h / 2;
  const parts: THREE.BufferGeometry[] = [];
  // base with castors
  parts.push(box(l, 0.08, w, 0, y0 + 0.18, 0, 0.3));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(cylinder(0.07, 0.08, (sx * (l - 0.2)) / 2, y0 + 0.07, (sz * (w - 0.2)) / 2, 0.15, 'x', 8));
  // mesh sides: posts and rails
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(box(0.04, h - 0.22, 0.04, (sx * (l - 0.04)) / 2, y0 + 0.22 + (h - 0.22) / 2, (sz * (w - 0.04)) / 2, 0.45));
  for (const k of [0.33, 0.66, 1]) {
    const y = y0 + 0.22 + (h - 0.22) * k - 0.02;
    for (const sz of [-1, 1]) parts.push(box(l, 0.03, 0.03, 0, y, (sz * (w - 0.04)) / 2, 0.45));
    parts.push(box(0.03, 0.03, w, -(l - 0.04) / 2, y, 0, 0.45));
  }
  // parcels inside (a few sizes, light shades)
  const boxes: [number, number, number, number, number, number][] = [
    [0.5, 0.35, 0.42, -0.3, 0, -0.2],
    [0.45, 0.3, 0.4, 0.28, 0, -0.22],
    [0.55, 0.28, 0.38, -0.25, 0, 0.24],
    [0.4, 0.38, 0.36, 0.3, 0, 0.22],
    [0.6, 0.3, 0.42, -0.2, 0.36, -0.15],
    [0.42, 0.26, 0.4, 0.3, 0.33, 0.1],
    [0.5, 0.22, 0.5, 0, 0.64, 0],
  ];
  boxes.forEach(([bw, bh, bd, x, y, z], i) => parts.push(box(bw, bh, bd, x, y0 + 0.22 + bh / 2 + y, z, [0.9, 0.84, 0.93, 0.8][i % 4])));
  return merge(parts);
}
