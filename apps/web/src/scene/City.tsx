import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { FENCE, ROAD_Z, palette } from '@yardline/shared';
import { Instances, canopyGeo, canopyMat, rng, trunkGeo, type Transform } from './Environment';
import { glow, mats } from './models/materials';
import { CITY_X, CITY_Z, SUBURB_Z, STREET_W } from './cityPlan';

/**
 * Scenery around the campus: a small city to the north-west, a suburb, an industrial estate,
 * a village and farmland. None of it is clickable. Everything is built straight into one merged
 * geometry per material, so the whole city costs a dozen or so draw calls.
 *
 * Placement follows the camera: the iso view looks from the north-east or the south-west, so
 * anything tall sits north-west of the campus (off to the side in both views) and the land in
 * front of the campus in either view stays flat.
 */

const std = (color: string, roughness = 0.85, extra: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.02, ...extra });

const M = {
  wallA: std('#F8F8F5'),
  wallB: std('#EFEFEB'),
  wallC: std('#E4E4E0'),
  roof: std('#D6D6D2', 0.9),
  glass: std('#C9CDCF', 0.25, { metalness: 0.12 }),
  glassDeep: std('#A3A8AB', 0.25, { metalness: 0.18 }),
  street: std('#4C4C49', 0.95),
  plinth: std('#E6E6E2', 0.95),
  lawn: std('#E8E9E3', 0.95),
  field: [std('#EFEFEA', 1), std('#E8E9E3', 1), std('#E2E3DC', 1)],
  water: std('#CDD3D6', 0.2, { metalness: 0.1 }),
  orangePale: std(palette.orangePale, 0.7),
  shadow: new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.07, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
};

/** Light comes from (120, 170, −50): a point at height h casts its shadow this far along x and z. */
const SHADOW_PER_M = { x: -120 / 170, z: 50 / 170 };

/** Collects primitives per material and bakes them into merged meshes. */
class Batch {
  private parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private shadowPos: number[] = [];

  add(mat: THREE.Material, g: THREE.BufferGeometry) {
    const ng = g.index ? g.toNonIndexed() : g;
    if (ng !== g) g.dispose();
    for (const name of Object.keys(ng.attributes)) if (name !== 'position' && name !== 'normal') ng.deleteAttribute(name);
    let list = this.parts.get(mat);
    if (!list) this.parts.set(mat, (list = []));
    list.push(ng);
  }

  /** Box standing on y0, centred on (x, z). */
  box(mat: THREE.Material, x: number, y0: number, z: number, w: number, h: number, d: number, rotY = 0) {
    const g = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
    if (rotY) g.rotateY(rotY);
    this.add(mat, g.translate(x, y0, z));
  }

  /** Flat rectangle on the ground. */
  flat(mat: THREE.Material, x: number, z: number, w: number, d: number, y: number) {
    this.add(mat, new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, z));
  }

  cyl(mat: THREE.Material, x: number, y0: number, z: number, rTop: number, rBottom: number, h: number, seg = 12) {
    this.add(mat, new THREE.CylinderGeometry(rTop, rBottom, h, seg).translate(x, y0 + h / 2, z));
  }

  dome(mat: THREE.Material, x: number, y0: number, z: number, r: number) {
    this.add(mat, new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, y0, z));
  }

  /** Soft fake shadow for an axis-aligned block of height h: the hull of its footprint and the footprint moved down-light. */
  shadow(x: number, z: number, w: number, d: number, h: number, y = 0.05) {
    const ox = h * SHADOW_PER_M.x;
    const oz = h * SHADOW_PER_M.z;
    const pts: [number, number][] = [];
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      pts.push([x + (sx * w) / 2, z + (sz * d) / 2]);
      pts.push([x + (sx * w) / 2 + ox, z + (sz * d) / 2 + oz]);
    }
    const hull = convexHull(pts);
    for (let i = 1; i < hull.length - 1; i++)
      for (const p of [hull[0], hull[i + 1], hull[i]]) this.shadowPos.push(p[0], y, p[1]);
  }

  meshes(): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    for (const [mat, list] of this.parts) {
      const geo = mergeGeometries(list, false);
      list.forEach((g) => g.dispose());
      if (!geo) continue;
      out.push(staticMesh(geo, mat));
    }
    if (this.shadowPos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.shadowPos, 3));
      g.computeVertexNormals();
      out.push(staticMesh(g, M.shadow));
    }
    return out;
  }
}

function staticMesh(geo: THREE.BufferGeometry, mat: THREE.Material) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.raycast = () => {}; // scenery is never clickable
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
}

/** Monotone-chain convex hull, counter-clockwise. */
function convexHull(points: [number, number][]) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: [number, number][] = [];
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

// ---------------------------------------------------------------------------------------------
// building kinds

const WALLS = [M.wallA, M.wallB, M.wallC];
const PLINTH_H = 0.15;

/** Flat-roofed building with window bands and a parapet. */
function building(b: Batch, r: () => number, x: number, z: number, w: number, d: number, h: number, opts: { glass?: boolean; floor?: number } = {}) {
  const y0 = PLINTH_H;
  const floor = opts.floor ?? 3.4;
  const body = opts.glass ? M.glassDeep : WALLS[Math.floor(r() * WALLS.length)];
  b.box(body, x, y0, z, w, h, d);
  // window bands (glass on render, white spandrels on a glass tower)
  const band = opts.glass ? M.wallA : M.glass;
  // some window bands are lit at dusk; picked by position so the city layout stays the same
  for (let y = floor - 1.9; y < h - 1.6; y += floor) {
    const lit = !opts.glass && Math.abs(Math.round(x * 3 + z * 7 + y * 11)) % 5 < 2;
    b.box(lit ? glow.window : band, x, y0 + y, z, w + 0.14, opts.glass ? 0.7 : 1.2, d + 0.14);
  }
  // parapet + roof slab + plant
  b.box(M.roof, x, y0 + h, z, w - 0.7, 0.14, d - 0.7);
  if (w > 9 && d > 9) {
    b.box(M.wallC, x + (r() - 0.5) * w * 0.4, y0 + h, z + (r() - 0.5) * d * 0.4, 3 + r() * 3, 1.8, 2.5 + r() * 2);
    if (r() < 0.4) b.box(mats.charcoal, x - w * 0.25, y0 + h, z + d * 0.2, 1.6, 1.1, 1.6);
  }
  b.shadow(x, z, w, d, h + y0);
}

/** Pakistani-style house: flat roof, parapet, a black water tank on top, boundary wall. */
function house(b: Batch, r: () => number, x: number, z: number, w: number, d: number) {
  const h = r() < 0.5 ? 3.4 : 6.6;
  b.box(WALLS[Math.floor(r() * 3)], x, PLINTH_H, z, w, h, d);
  b.box(M.roof, x, PLINTH_H + h, z, w - 0.5, 0.12, d - 0.5);
  b.box(M.wallA, x, PLINTH_H + h, z, w, 0.7, 0.25); // front parapet
  b.cyl(mats.charcoal, x + w * 0.25, PLINTH_H + h, z - d * 0.2, 0.6, 0.6, 1.1, 8);
  if (h > 4) b.box(M.glass, x, PLINTH_H + 4.3, z, w + 0.1, 0.9, d + 0.1);
  b.shadow(x, z, w, d, h);
}

function mosque(b: Batch, x: number, z: number) {
  b.box(M.plinth, x, PLINTH_H, z, 36, 0.5, 36);
  const y = PLINTH_H + 0.5;
  // courtyard walls with a gap on the street side
  b.box(M.wallA, x, y, z - 17.5, 35, 2.6, 0.6);
  b.box(M.wallA, x - 17.5, y, z, 0.6, 2.6, 35);
  b.box(M.wallA, x + 17.5, y, z, 0.6, 2.6, 35);
  b.box(M.wallA, x - 11, y, z + 17.5, 13, 2.6, 0.6);
  b.box(M.wallA, x + 11, y, z + 17.5, 13, 2.6, 0.6);
  // prayer hall + dome
  b.box(M.wallA, x, y, z - 6, 24, 9, 16);
  b.box(M.glass, x, y + 2.5, z - 6, 24.1, 3.2, 16.1);
  b.box(M.roof, x, y + 9, z - 6, 23.4, 0.12, 15.4);
  b.cyl(M.wallA, x, y + 9, z - 6, 6.6, 6.6, 2, 20);
  b.dome(M.wallA, x, y + 11, z - 6, 6.6);
  b.cyl(mats.orange, x, y + 17.4, z - 6, 0.12, 0.25, 2.4, 6);
  // four minarets
  for (const [mx, mz] of [[-15, -15], [15, -15], [-15, 3], [15, 3]]) {
    b.cyl(M.wallA, x + mx, y, z + mz, 0.9, 1.15, 26, 10);
    b.cyl(mats.charcoal, x + mx, y + 19, z + mz, 1.7, 1.7, 0.6, 10);
    b.cyl(M.wallA, x + mx, y + 19.6, z + mz, 1.4, 1.4, 1.2, 10);
    b.cyl(mats.charcoal, x + mx, y + 26, z + mz, 0, 1.0, 3.2, 10);
  }
  // courtyard pool
  b.flat(M.water, x, z + 9, 10, 5, y + 0.03);
  b.shadow(x, z - 6, 24, 16, 13);
  b.shadow(x, z - 6, 4, 4, 26);
}

function telecomTower(b: Batch, x: number, z: number) {
  b.box(M.plinth, x, PLINTH_H, z, 34, 0.3, 34);
  const y = PLINTH_H + 0.3;
  b.cyl(M.wallB, x, y, z, 1.5, 2.6, 78, 14);
  b.cyl(M.wallA, x, y + 56, z, 5.5, 4.2, 3.5, 18);
  b.cyl(M.glassDeep, x, y + 59.5, z, 5.6, 5.6, 2.2, 18);
  b.cyl(mats.orange, x, y + 61.7, z, 5.8, 5.8, 0.9, 18);
  b.cyl(M.wallA, x, y + 62.6, z, 4.2, 5.6, 1.6, 18);
  b.cyl(mats.charcoal, x, y + 78, z, 0.25, 0.5, 18, 6);
  b.cyl(mats.orange, x, y + 92, z, 0.3, 0.3, 1.2, 6);
  // low podium around the base
  b.box(M.wallB, x, y, z + 9, 26, 5, 10);
  b.box(M.glass, x, y + 1.6, z + 9, 26.1, 1.8, 10.1);
  b.shadow(x, z, 3, 3, 80);
  b.shadow(x, z + 9, 26, 10, 5);
}

function market(b: Batch, r: () => number, x: number, z: number) {
  b.box(M.plinth, x, PLINTH_H, z, 38, 0.2, 38);
  const y = PLINTH_H + 0.2;
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      if (j === 0 || i === 0) continue; // two crossing alleys
      const sx = x + i * 5;
      const sz = z + j * 5;
      b.box(M.wallC, sx, y, sz, 3.6, 2.2, 3.6);
      b.box((i + j) % 2 ? M.orangePale : M.wallA, sx, y + 2.2, sz + 0.3, 4.4, 0.25, 4.4);
      if (r() < 0.3) b.box(mats.charcoal, sx, y, sz + 2.2, 1.2, 0.8, 0.6);
    }
  b.shadow(x, z, 34, 34, 2.4);
}

function park(b: Batch, r: () => number, x: number, z: number, trees: Transform[]) {
  b.flat(M.lawn, x, z, 39, 39, PLINTH_H + 0.01);
  b.flat(M.plinth, x, z, 39, 3, PLINTH_H + 0.02);
  b.flat(M.plinth, x, z, 3, 39, PLINTH_H + 0.02);
  // pond
  b.add(M.water, new THREE.CircleGeometry(6, 24).rotateX(-Math.PI / 2).scale(1.4, 1, 1).translate(x + 9, PLINTH_H + 0.03, z + 9));
  for (let i = 0; i < 26; i++) {
    const tx = x + (r() - 0.5) * 34;
    const tz = z + (r() - 0.5) * 34;
    if (Math.abs(tx - x) < 3 || Math.abs(tz - z) < 3 || Math.hypot(tx - x - 9, tz - z - 9) < 9) continue;
    const k = 0.9 + r() * 0.6;
    trees.push({ p: [tx, PLINTH_H, tz], r: r() * 6, s: [k, k, k] });
  }
}

function construction(b: Batch, x: number, z: number) {
  b.box(M.plinth, x, PLINTH_H, z, 38, 0.2, 38);
  const y = PLINTH_H + 0.2;
  // hoarding
  for (const [hx, hz, w, d] of [[0, -18.5, 37, 0.3], [0, 18.5, 37, 0.3], [-18.5, 0, 0.3, 37], [18.5, 0, 0.3, 37]] as const)
    b.box(mats.charcoal, x + hx, y, z + hz, w, 2.4, d);
  // concrete frame: slabs and columns
  for (let f = 0; f < 5; f++) b.box(mats.mist, x - 3, y + f * 3.6, z, 24, 0.35, 18);
  for (let i = -2; i <= 2; i++) for (let j = -1; j <= 1; j++) b.box(mats.mist, x - 3 + i * 5.5, y, z + j * 8, 0.6, 3.6 * 4, 0.6);
  // tower crane in orange
  const cx = x + 13;
  const cz = z - 10;
  b.box(mats.orange, cx, y, cz, 1.6, 42, 1.6);
  b.box(mats.charcoal, cx, y + 40.5, cz + 1.2, 2, 2, 2);
  b.box(mats.orange, cx - 14, y + 42, cz, 34, 1.2, 1.2);
  b.box(mats.charcoal, cx + 9, y + 42, cz, 10, 1, 1.2);
  b.box(mats.charcoal, cx + 12, y + 40.6, cz, 2.6, 1.6, 2);
  b.box(mats.orange, cx, y + 42, cz, 0.5, 5, 0.5);
  b.cyl(mats.charcoal, cx - 22, y + 30, cz, 0.05, 0.05, 12, 4);
  b.shadow(x - 3, z, 24, 18, 15);
  b.shadow(cx, cz, 1.6, 1.6, 42);
}

function shed(b: Batch, x: number, z: number, w: number, d: number, h: number) {
  b.box(M.wallB, x, 0, z, w, h, d);
  b.box(M.roof, x, h, z, w + 0.6, 0.25, d + 0.6);
  for (let i = -w / 2 + 3; i < w / 2 - 1; i += 4) b.box(M.wallC, x + i, h + 0.25, z, 0.3, 0.15, d + 0.4);
  for (let i = -w / 2 + 5; i < w / 2 - 3; i += 8) b.box(mats.graphite, x + i, 0, z + d / 2 + 0.05, 4, 4.5, 0.2);
  b.shadow(x, z, w, d, h);
}

// ---------------------------------------------------------------------------------------------

/** Rectangles that fields must not cover. */
const RESERVED = [
  { minX: FENCE.minX - 18, maxX: FENCE.maxX + 18, minZ: FENCE.minZ - 4, maxZ: FENCE.maxZ + 14 },
  { minX: CITY_X[CITY_X.length - 1] - 14, maxX: CITY_X[0] + 10, minZ: CITY_Z[CITY_Z.length - 1] - 12, maxZ: SUBURB_Z + 10 },
  { minX: -2000, maxX: 2000, minZ: ROAD_Z - 12, maxZ: ROAD_Z + 12 },
  { minX: 160, maxX: 345, minZ: -165, maxZ: 26 },
  { minX: 245, maxX: 255, minZ: -170, maxZ: 26 },
  { minX: 262, maxX: 372, minZ: 108, maxZ: 206 },
];
const overlaps = (a: { minX: number; maxX: number; minZ: number; maxZ: number }) =>
  RESERVED.some((b) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ);

function buildCity() {
  const b = new Batch();
  const r = rng(20261217);
  const trees: Transform[] = [];
  const tree = (x: number, z: number, y = 0) => {
    const k = 0.8 + r() * 0.55;
    trees.push({ p: [x + (r() - 0.5) * 1.2, y, z + (r() - 0.5) * 1.2], r: r() * 6, s: [k, k, k] });
  };

  // ── streets: the city grid, links down to the highway, the suburb loop ──
  const xMin = CITY_X[CITY_X.length - 1];
  const xMax = CITY_X[0];
  const zMin = CITY_Z[CITY_Z.length - 1];
  const zMax = CITY_Z[0];
  for (const x of CITY_X) b.flat(M.street, x, (zMin + zMax) / 2, STREET_W, zMax - zMin + STREET_W, 0.021);
  for (const z of CITY_Z) b.flat(M.street, (xMin + xMax) / 2, z, xMax - xMin + STREET_W, STREET_W, 0.022);
  for (const x of [xMin, xMax]) {
    b.flat(M.street, x, (zMax + ROAD_Z) / 2, STREET_W, ROAD_Z - zMax, 0.021); // up to the highway
    b.flat(M.street, x, (ROAD_Z + SUBURB_Z) / 2, STREET_W, SUBURB_Z - ROAD_Z, 0.021); // down to the suburb
  }
  b.flat(M.street, (xMin + xMax) / 2, SUBURB_Z, xMax - xMin + STREET_W, STREET_W, 0.022);
  // centre-line dashes on the long avenues
  for (const z of CITY_Z) for (let x = xMin + 8; x < xMax - 4; x += 9) b.flat(mats.white, x, z, 3.2, 0.25, 0.03);
  for (const x of CITY_X) for (let z = zMin + 8; z < zMax - 4; z += 9) b.flat(mats.white, x, z, 0.25, 3.2, 0.03);
  // service road from the highway to the industrial estate
  b.flat(M.street, 250, (ROAD_Z + 20) / 2, 8, 20 - ROAD_Z, 0.021);

  // ── city blocks ──
  const downtown = { i: 3.6, j: 3.4 };
  for (let i = 0; i < CITY_X.length - 1; i++)
    for (let j = 0; j < CITY_Z.length - 1; j++) {
      const cx = (CITY_X[i] + CITY_X[i + 1]) / 2;
      const cz = (CITY_Z[j] + CITY_Z[j + 1]) / 2;
      const inner = Math.abs(CITY_X[i] - CITY_X[i + 1]) - STREET_W - 1; // buildable width
      const key = `${i},${j}`;
      if (key !== '4,0' && key !== '1,3') b.box(M.plinth, cx, 0, cz, inner + 1, PLINTH_H, inner + 1); // kerbed pavement
      if (key === '1,1') { mosque(b, cx, cz); continue; }
      if (key === '3,3') { telecomTower(b, cx, cz); continue; }
      if (key === '0,2') { market(b, r, cx, cz); continue; }
      if (key === '4,0' || key === '1,3') { park(b, r, cx, cz, trees); continue; }
      if (key === '2,4') { construction(b, cx, cz); continue; }
      const dist = Math.hypot(i - downtown.i, j - downtown.j);
      if (dist < 1.9) {
        // towers
        const n = 1 + Math.floor(r() * 3);
        const spots = n === 1 ? [[0, 0]] : n === 2 ? [[-8, -6], [8, 7]] : [[-9, -9], [9, -6], [-4, 10]];
        for (const [ox, oz] of spots) {
          const w = n === 1 ? 18 + r() * 8 : 11 + r() * 5;
          const d = n === 1 ? 16 + r() * 8 : 11 + r() * 5;
          const h = 34 + r() * 46 - dist * 8;
          building(b, r, cx + ox, cz + oz, w, d, h, { glass: r() < 0.55, floor: 3.8 });
        }
      } else if (dist < 3.4) {
        // mid-rise: two or three slabs along the block edges
        const deep = 13 + r() * 5;
        building(b, r, cx, cz - (inner - deep) / 2, inner - 2, deep, 12 + r() * 16);
        if (r() < 0.7) building(b, r, cx - inner / 4, cz + (inner - 12) / 2, inner / 2 - 3, 12, 9 + r() * 12);
        if (r() < 0.6) building(b, r, cx + inner / 4, cz + (inner - 12) / 2, inner / 2 - 3, 12, 9 + r() * 10);
      } else {
        // low-rise houses in a 3 × 3 grid
        for (let a = -1; a <= 1; a++)
          for (let c = -1; c <= 1; c++) {
            if (r() < 0.12) continue;
            house(b, r, cx + a * 12.5, cz + c * 12.5, 9 + r() * 1.5, 9 + r() * 1.5);
          }
      }
      // street trees on the pavement corners
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) tree(cx + (sx * inner) / 2, cz + (sz * inner) / 2, PLINTH_H);
    }

  // ── suburb between the highway and the suburb road: one row of houses ──
  for (let x = xMin + 12; x < xMax - 8; x += 13) {
    if (r() < 0.15) continue;
    house(b, r, x, (ROAD_Z + SUBURB_Z) / 2 + 3, 9, 9);
  }
  // highway tree lines outside the city and the campus
  for (let x = -1000; x < 1000; x += 12) {
    if ((x > xMin - 20 && x < xMax + 15) || (x > FENCE.minX - 25 && x < FENCE.maxX + 10) || Math.abs(x - 250) < 10) continue;
    tree(x, ROAD_Z - 10);
    tree(x + 6, ROAD_Z + 10);
  }

  // ── industrial estate east of the campus ──
  shed(b, 200, -125, 40, 24, 9);
  shed(b, 300, -125, 48, 30, 10.5);
  shed(b, 200, -55, 40, 32, 8);
  shed(b, 300, -50, 46, 36, 11);
  b.flat(M.plinth, 250, -88, 190, 170, 0.008);
  for (let z = -150; z < 15; z += 10) tree(345, z);

  // ── village to the south-east ──
  for (let i = 0; i < 14; i++) house(b, r, 270 + (i % 5) * 20 + (r() - 0.5) * 4, 118 + Math.floor(i / 5) * 28 + (r() - 0.5) * 4, 8 + r() * 3, 8 + r() * 3);
  b.cyl(M.wallA, 320, 0, 200, 4, 4, 9, 16); // village water tower
  b.cyl(mats.charcoal, 320, 9, 200, 0, 4.4, 2.2, 16);

  // ── farmland patchwork everywhere else ──
  const TW = 64;
  const TD = 48;
  for (let x = -640; x < 640; x += TW)
    for (let z = -470; z < 360; z += TD) {
      const t = { minX: x, maxX: x + TW, minZ: z, maxZ: z + TD };
      if (overlaps(t)) continue;
      b.flat(M.field[Math.floor(r() * 3)], x + TW / 2, z + TD / 2, TW - 3, TD - 3, 0.006);
      // furrows on some fields
      if (r() < 0.45) for (let fx = x + 6; fx < x + TW - 4; fx += 4) b.flat(M.field[2], fx, z + TD / 2, 0.5, TD - 8, 0.008);
      if (r() < 0.35) for (let tx = x + 4; tx < x + TW; tx += 9) tree(tx, z);
      if (r() < 0.2) for (let tz = z + 4; tz < z + TD; tz += 9) tree(x, tz);
    }

  return { meshes: b.meshes(), trees };
}

export function City() {
  const { meshes, trees } = useMemo(buildCity, []);
  useEffect(() => () => meshes.forEach((m) => m.geometry.dispose()), [meshes]);
  return (
    <group>
      {meshes.map((m) => (
        <primitive key={m.uuid} object={m} />
      ))}
      <Instances geometry={canopyGeo} material={canopyMat} transforms={trees} />
      <Instances geometry={trunkGeo} material={mats.charcoal} transforms={trees} />
    </group>
  );
}
