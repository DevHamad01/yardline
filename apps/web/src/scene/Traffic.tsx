import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { palette } from '@yardline/shared';
import { rng } from './Environment';
import { TRAFFIC_LOOPS, type Loop } from './cityPlan';

/**
 * Ambient city traffic: cars and buses driving fixed loops through the city streets.
 * Purely decorative: not clickable, not in the database, and it never enters the campus.
 * Every vehicle is one instance; positions are a function of time, so the whole fleet
 * is updated in one pass per frame.
 */

const LANE_OFFSET = 2.4; // keep left of the street centre line
const CORNER_R = 5.5;

/** A loop as a dense polyline (rounded corners) with cumulative lengths for sampling. */
interface Path {
  pts: THREE.Vector2[];
  cum: number[];
  length: number;
}

function loopPath(l: Loop): Path {
  // same corner order for every loop: (minX,minZ) → (maxX,minZ) → (maxX,maxZ) → (minX,maxZ)
  // with this order "left of travel" is the outside of the loop, so shared streets get two lanes
  const o = LANE_OFFSET;
  const corners = [
    new THREE.Vector2(l.minX - o, l.minZ - o),
    new THREE.Vector2(l.maxX + o, l.minZ - o),
    new THREE.Vector2(l.maxX + o, l.maxZ + o),
    new THREE.Vector2(l.minX - o, l.maxZ + o),
  ];
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < 4; i++) {
    const prev = corners[(i + 3) % 4];
    const c = corners[i];
    const next = corners[(i + 1) % 4];
    const a = c.clone().add(prev.clone().sub(c).setLength(CORNER_R));
    const b = c.clone().add(next.clone().sub(c).setLength(CORNER_R));
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      // quadratic Bézier a → c → b
      pts.push(
        new THREE.Vector2(
          (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x,
          (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y,
        ),
      );
    }
  }
  pts.push(pts[0].clone());
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + pts[i].distanceTo(pts[i - 1]));
  return { pts, cum, length: cum[cum.length - 1] };
}

/** Position and heading at distance s along a path (heading 0 = facing +z). */
function sample(p: Path, s: number, out: { x: number; z: number; h: number }) {
  s = ((s % p.length) + p.length) % p.length;
  let lo = 0;
  let hi = p.cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (p.cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  const a = p.pts[lo];
  const b = p.pts[hi];
  const t = (s - p.cum[lo]) / Math.max(1e-6, p.cum[hi] - p.cum[lo]);
  out.x = a.x + (b.x - a.x) * t;
  out.z = a.y + (b.y - a.y) * t;
  out.h = Math.atan2(b.x - a.x, b.y - a.y);
}

/** Box with a flat colour baked into vertex colours (the instance colour tints it). */
function part(w: number, h: number, d: number, y: number, z: number, color: string) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(0, y + h / 2, z);
  g.deleteAttribute('uv');
  const c = new THREE.Color(color);
  const cols = new Float32Array(g.attributes.position.count * 3);
  for (let i = 0; i < cols.length; i += 3) cols.set([c.r, c.g, c.b], i);
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

const carGeo = mergeGeometries([
  part(1.8, 0.35, 3.9, 0.12, 0, '#1E1E1E'), // underbody + wheels
  part(1.8, 0.6, 4.2, 0.4, 0, '#FFFFFF'), // body
  part(1.6, 0.62, 2.2, 1.0, -0.25, '#FFFFFF'), // cabin
  part(1.64, 0.4, 2.0, 1.08, -0.25, '#3A3E40'), // windows
])!;
const busGeo = mergeGeometries([
  part(2.5, 0.4, 10.6, 0.15, 0, '#1E1E1E'),
  part(2.5, 2.5, 11, 0.5, 0, '#FFFFFF'),
  part(2.54, 0.9, 10.2, 1.7, 0, '#3A3E40'),
  part(2.56, 0.35, 11.04, 0.85, 0, palette.orange),
  part(2.3, 0.3, 4, 3.0, 1, '#E4E4E0'), // roof unit
])!;
const vehicleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.05 });

const CAR_COLOURS = ['#FAFAF8', '#FAFAF8', '#E6E6E2', '#C9C9C5', '#9A9A96', '#3A3A38', '#1E1E1E', palette.orange];
const CAR_SPACING = 55; // metres between cars on a loop, on average

interface Vehicle {
  path: number;
  s0: number;
  speed: number;
}

function plan() {
  const r = rng(4242);
  const paths = TRAFFIC_LOOPS.map(loopPath);
  const cars: Vehicle[] = [];
  const buses: Vehicle[] = [];
  const colours: THREE.Color[] = [];
  paths.forEach((p, i) => {
    // one speed per loop keeps the spacing; the long highway strips run faster
    const speed = p.length > 600 ? 13 : 8.5 + r() * 2;
    const n = Math.max(2, Math.round(p.length / CAR_SPACING));
    const gap = p.length / n;
    const busSlot = i % 3 === 0 ? Math.floor(r() * n) : -1;
    for (let k = 0; k < n; k++) {
      const v = { path: i, s0: k * gap + r() * gap * 0.3, speed };
      if (k === busSlot) buses.push(v);
      else {
        cars.push(v);
        colours.push(new THREE.Color(CAR_COLOURS[Math.floor(r() * CAR_COLOURS.length)]));
      }
    }
  });
  return { paths, cars, buses, colours };
}

const tmp = new THREE.Object3D();
const at = { x: 0, z: 0, h: 0 };

export function Traffic() {
  const { paths, cars, buses, colours } = useMemo(plan, []);
  const carRef = useRef<THREE.InstancedMesh>(null);
  const busRef = useRef<THREE.InstancedMesh>(null);

  useLayoutEffect(() => {
    const m = carRef.current;
    if (!m) return;
    colours.forEach((c, i) => m.setColorAt(i, c));
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [colours]);

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    for (const [ref, list] of [
      [carRef, cars],
      [busRef, buses],
    ] as const) {
      const m = ref.current;
      if (!m) continue;
      list.forEach((v, i) => {
        sample(paths[v.path], v.s0 + v.speed * t, at);
        tmp.position.set(at.x, 0, at.z);
        tmp.rotation.set(0, at.h, 0);
        tmp.updateMatrix();
        m.setMatrixAt(i, tmp.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group>
      <instancedMesh ref={carRef} args={[carGeo, vehicleMat, cars.length]} frustumCulled={false} raycast={() => null} />
      <instancedMesh ref={busRef} args={[busGeo, vehicleMat, buses.length]} frustumCulled={false} raycast={() => null} />
    </group>
  );
}
