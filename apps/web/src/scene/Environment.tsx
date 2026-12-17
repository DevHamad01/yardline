import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import {
  ACCESS_X,
  DEPARTMENT_BY_ID,
  FENCE,
  GATE_WIDTH,
  LANE_WIDTH,
  LOOP_X,
  MEDIAN_Z,
  PARKING_AREA,
  PARKING_STALLS,
  ROAD_WIDTH,
  ROAD_Z,
  ROWS,
  STALL_EXIT_Z,
  ZONES,
  palette,
  zoneExtent,
  type ZoneDef,
} from '@yardline/shared';
import { glow, mats } from './models/materials';
import { FONT_BOLD } from './fonts';
import { CITY_LINKS_X, ESTATE_ROAD_X } from './cityPlan';

/** Flat ground decal: a thin plane lying on the ground. */
function Decal({ x, z, w, d, y = 0.01, color }: { x: number; z: number; w: number; d: number; y?: number; color: string }) {
  return (
    <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial color={color} roughness={0.95} />
    </mesh>
  );
}

/** Decal given by its edges. */
const Rect = ({ minX, maxX, minZ, maxZ, y, color }: { minX: number; maxX: number; minZ: number; maxZ: number; y: number; color: string }) => (
  <Decal x={(minX + maxX) / 2} z={(minZ + maxZ) / 2} w={maxX - minX} d={maxZ - minZ} y={y} color={color} />
);

const tmp = new THREE.Object3D();

export type Transform = { p: [number, number, number]; r?: number; s?: [number, number, number] };

/** Generic instanced helper for many identical static boxes/planes. */
export function Instances({
  geometry,
  material,
  transforms,
  castShadow = false,
  receiveShadow = true,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  transforms: Transform[];
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current!;
    transforms.forEach((t, i) => {
      tmp.position.set(...t.p);
      tmp.rotation.set(0, t.r ?? 0, 0);
      tmp.scale.set(...(t.s ?? [1, 1, 1]));
      tmp.updateMatrix();
      m.setMatrixAt(i, tmp.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [transforms]);
  return <instancedMesh ref={ref} args={[geometry, material, transforms.length]} castShadow={castShadow} receiveShadow={receiveShadow} />;
}

const dashGeo = new THREE.PlaneGeometry(3, 0.22).rotateX(-Math.PI / 2);
const dashMat = new THREE.MeshStandardMaterial({ color: palette.line, roughness: 0.9 });
const orangeLineMat = new THREE.MeshStandardMaterial({ color: palette.orange, roughness: 0.9 });
const stripeGeo = new THREE.PlaneGeometry(0.9, 3.2).rotateX(-Math.PI / 2);

const LANE_MIN_X = ACCESS_X - LANE_WIDTH / 2;

/** Where side roads meet the highway, so its kerbs leave a gap there. */
const HIGHWAY_JOINS = { north: [...CITY_LINKS_X], south: [...CITY_LINKS_X, ACCESS_X, ESTATE_ROAD_X] };
function kerbRuns(gaps: number[], from = -1000, to = 1000, half = 7) {
  const runs: [number, number][] = [];
  let x = from;
  for (const g of [...gaps].sort((a, b) => a - b)) {
    if (g - half > x) runs.push([x, g - half]);
    x = g + half;
  }
  runs.push([x, to]);
  return runs;
}
const LANE_MAX_X = LOOP_X + LANE_WIDTH / 2;

function Roads() {
  const south = ROWS.south.laneZ;
  const north = ROWS.north.laneZ;
  const roadDashes = useMemo(() => {
    const t: Transform[] = [];
    for (let x = -1000; x <= 1000; x += 7) t.push({ p: [x, 0.03, ROAD_Z] });
    return t;
  }, []);
  const laneDashes = useMemo(() => {
    const t: Transform[] = [];
    for (const z of [south, north]) for (let x = ACCESS_X + 8; x <= LOOP_X - 6; x += 7) t.push({ p: [x, 0.04, z] });
    for (let z = FENCE.minZ + 4; z <= south - 6; z += 7) if (Math.abs(z - north) > 6) t.push({ p: [ACCESS_X, 0.04, z], r: Math.PI / 2 });
    for (let z = north + 6; z <= south - 6; z += 7) t.push({ p: [LOOP_X, 0.04, z], r: Math.PI / 2 });
    return t;
  }, [south, north]);

  return (
    <group>
      {/* public road with kerbs */}
      <Decal x={0} z={ROAD_Z} w={2000} d={ROAD_WIDTH} y={0.02} color={palette.charcoal} />
      {([-1, 1] as const).flatMap((s) =>
        kerbRuns(s < 0 ? HIGHWAY_JOINS.north : HIGHWAY_JOINS.south).map(([a, b]) => (
          <mesh key={`${s}${a}`} material={mats.mist} position={[(a + b) / 2, 0.08, ROAD_Z + s * (ROAD_WIDTH / 2 + 0.25)]} receiveShadow>
            <boxGeometry args={[b - a, 0.16, 0.5]} />
          </mesh>
        )),
      )}
      <Instances geometry={dashGeo} material={dashMat} transforms={roadDashes} />
      {/* access road from the gate down to the south lane */}
      <Rect minX={ACCESS_X - LANE_WIDTH / 2} maxX={ACCESS_X + LANE_WIDTH / 2} minZ={ROAD_Z + ROAD_WIDTH / 2} maxZ={south + LANE_WIDTH / 2} y={0.025} color={palette.graphite} />
      {/* the two lanes and the loop road joining them */}
      {[south, north].map((z) => (
        <Rect key={z} minX={LANE_MIN_X} maxX={LANE_MAX_X} minZ={z - LANE_WIDTH / 2} maxZ={z + LANE_WIDTH / 2} y={0.026} color={palette.graphite} />
      ))}
      <Rect minX={LOOP_X - LANE_WIDTH / 2} maxX={LOOP_X + LANE_WIDTH / 2} minZ={north} maxZ={south} y={0.025} color={palette.graphite} />
      <Instances geometry={dashGeo} material={dashMat} transforms={laneDashes} />
      {/* waiting-area exit: north of the stalls, east to the loop road */}
      <Rect minX={PARKING_AREA.minX} maxX={LOOP_X} minZ={STALL_EXIT_Z - 2.6} maxZ={PARKING_AREA.minZ} y={0.027} color={palette.graphite} />
    </group>
  );
}

const lampPole = new THREE.CylinderGeometry(0.08, 0.1, 6, 6).translate(0, 3, 0);
const lampHead = new THREE.BoxGeometry(0.9, 0.18, 0.35).translate(0.35, 6, 0);
const shrubGeo = new THREE.IcosahedronGeometry(0.9, 0).translate(0, 0.6, 0);
const shrubMat = new THREE.MeshStandardMaterial({ color: '#E9E9E5', roughness: 0.9, flatShading: true });

/** Kerbed strip between the two rows of storage zones, with lamp posts and low planting. */
function Median() {
  const { lamps, shrubs } = useMemo(() => {
    const lamps: Transform[] = [];
    const shrubs: Transform[] = [];
    for (let x = -94; x <= 76; x += 22) lamps.push({ p: [x, 0, MEDIAN_Z], r: (x / 22) % 2 ? 0 : Math.PI });
    for (let x = -96; x <= 76; x += 5.5) shrubs.push({ p: [x + 2.7, 0, MEDIAN_Z + ((x / 5.5) % 2 ? 0.4 : -0.4)], r: x, s: [1, 0.8, 1] });
    return { lamps, shrubs };
  }, []);
  return (
    <group>
      <mesh material={mats.mist} position={[(-100 + 78) / 2, 0.1, MEDIAN_Z]} receiveShadow>
        <boxGeometry args={[178, 0.2, 2.4]} />
      </mesh>
      <Instances geometry={shrubGeo} material={shrubMat} transforms={shrubs} castShadow />
      <Instances geometry={lampPole} material={mats.ink} transforms={lamps} castShadow />
      <Instances geometry={lampHead} material={glow.lamp} transforms={lamps} />
    </group>
  );
}

const bollardGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.0, 8).translate(0, 0.5, 0);

/** Zone pad with corner brackets and a painted name; special zones get their own markings. */
function ZonePad({ zone }: { zone: ZoneDef }) {
  const e = zoneExtent(zone);
  const m = 1.6;
  const north = DEPARTMENT_BY_ID.get(zone.departmentId)?.row === 'north';
  const stripes = useMemo(() => {
    if (!zone.inspection && zone.departmentId !== 'hazmat') return [];
    // hatched border: orange stripes along both long edges
    const t: Transform[] = [];
    for (let x = e.minX - m + 1; x < e.maxX + m - 0.5; x += 2) for (const z of [e.minZ - m + 0.4, e.maxZ + m - 0.4]) t.push({ p: [x, 0.03, z], r: Math.PI / 4, s: [0.5, 1, 0.25] });
    return t;
  }, [zone, e.minX, e.maxX, e.minZ, e.maxZ]);
  const bollards = useMemo(() => {
    if (zone.departmentId !== 'hazmat') return [];
    const t: Transform[] = [];
    for (let x = e.minX - m; x <= e.maxX + m; x += 2.4) for (const z of [e.minZ - m - 0.5, e.maxZ + m + 0.5]) t.push({ p: [x, 0, z] });
    return t;
  }, [zone, e.minX, e.maxX, e.minZ, e.maxZ]);
  const label = zone.inspection ? 'CUSTOMS INSPECTION' : `ZONE ${zone.id}`;
  return (
    <group>
      <Rect minX={e.minX - m} maxX={e.maxX + m} minZ={e.minZ - m} maxZ={e.maxZ + m} y={0.015} color={zone.inspection ? '#E7E2DA' : palette.zoneFloor} />
      {[
        [e.minX - m, e.minZ - m, 1, 1],
        [e.maxX + m, e.minZ - m, -1, 1],
        [e.minX - m, e.maxZ + m, 1, -1],
        [e.maxX + m, e.maxZ + m, -1, -1],
      ].map(([x, z, sx, sz], i) => (
        <group key={i}>
          <mesh material={orangeLineMat} position={[x + sx * 1.5, 0.03, z + sz * 0.15]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[3, 0.3]} />
          </mesh>
          <mesh material={orangeLineMat} position={[x + sx * 0.15, 0.03, z + sz * 1.5]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.3, 3]} />
          </mesh>
        </group>
      ))}
      {stripes.length > 0 && <Instances geometry={stripeGeo} material={orangeLineMat} transforms={stripes} />}
      {bollards.length > 0 && <Instances geometry={bollardGeo} material={mats.orange} transforms={bollards} castShadow />}
      {/* painted on the lane side, readable from the camera that looks at this row */}
      <Text
        font={FONT_BOLD}
        position={north ? [e.minX + 0.2, 0.04, e.minZ - m - 2.2] : [e.maxX - 0.2, 0.04, e.maxZ + m + 2.2]}
        rotation={[-Math.PI / 2, 0, north ? 0 : Math.PI]}
        fontSize={zone.inspection ? 1.4 : 2.4}
        color={zone.inspection ? palette.orangeDeep : palette.charcoal}
        anchorX="left"
        anchorY="middle"
        letterSpacing={0.06}
      >
        {label}
      </Text>
    </group>
  );
}

function ZonePads() {
  return (
    <group>
      {ZONES.filter((z) => !z.silos).map((zone) => (
        <ZonePad key={zone.id} zone={zone} />
      ))}
      {/* truck waiting area */}
      <Rect {...PARKING_AREA} y={0.015} color={palette.zoneFloor} />
      {[...PARKING_STALLS.map((p) => p.x - 2.6), PARKING_STALLS[PARKING_STALLS.length - 1].x + 2.6].map((x, i) => (
        <mesh key={i} material={dashMat} position={[x, 0.03, -41]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.2, 15]} />
        </mesh>
      ))}
      {PARKING_STALLS.map((p) => (
        <Text key={p.id} font={FONT_BOLD} position={[p.x, 0.04, -33]} rotation={[-Math.PI / 2, 0, Math.PI]} fontSize={1.1} color={palette.grey} anchorX="center" anchorY="middle">
          {p.id}
        </Text>
      ))}
      <Text
        font={FONT_BOLD}
        position={[PARKING_AREA.maxX - 1, 0.04, PARKING_AREA.maxZ + 2]}
        rotation={[-Math.PI / 2, 0, Math.PI]}
        fontSize={1.6}
        color={palette.charcoal}
        anchorX="left"
        anchorY="middle"
        letterSpacing={0.06}
      >
        TRUCK WAITING
      </Text>
    </group>
  );
}

const postGeo = new THREE.BoxGeometry(0.14, 2.2, 0.14).translate(0, 1.1, 0);
const panelGeo = new THREE.BoxGeometry(3, 1.8, 0.04).translate(0, 1.05, 0);

function Fence() {
  const { posts, panels } = useMemo(() => {
    const posts: Transform[] = [];
    const panels: Transform[] = [];
    const gateMin = ACCESS_X - GATE_WIDTH / 2;
    const gateMax = ACCESS_X + GATE_WIDTH / 2;
    const run = (ax: number, az: number, bx: number, bz: number) => {
      const len = Math.hypot(bx - ax, bz - az);
      const n = Math.round(len / 3);
      const r = Math.atan2(-(bz - az), bx - ax);
      for (let i = 0; i <= n; i++) {
        const x = ax + ((bx - ax) * i) / n;
        const z = az + ((bz - az) * i) / n;
        posts.push({ p: [x, 0, z] });
        if (i < n) {
          const mx = ax + ((bx - ax) * (i + 0.5)) / n;
          const mz = az + ((bz - az) * (i + 0.5)) / n;
          panels.push({ p: [mx, 0, mz], r });
        }
      }
    };
    run(FENCE.minX, FENCE.minZ, gateMin, FENCE.minZ);
    run(gateMax, FENCE.minZ, FENCE.maxX, FENCE.minZ);
    run(FENCE.maxX, FENCE.minZ, FENCE.maxX, FENCE.maxZ);
    run(FENCE.maxX, FENCE.maxZ, FENCE.minX, FENCE.maxZ);
    run(FENCE.minX, FENCE.maxZ, FENCE.minX, FENCE.minZ);
    return { posts, panels };
  }, []);
  return (
    <group>
      <Instances geometry={postGeo} material={mats.ink} transforms={posts} castShadow />
      <Instances geometry={panelGeo} material={mats.fencePanel} transforms={panels} receiveShadow={false} />
      <Gate />
    </group>
  );
}

function Gate() {
  const z = FENCE.minZ;
  return (
    <group position={[ACCESS_X, 0, z]}>
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.ink} position={[s * (GATE_WIDTH / 2), 1.6, 0]} castShadow>
          <boxGeometry args={[0.5, 3.2, 0.5]} />
        </mesh>
      ))}
      {/* overhead sign */}
      <mesh material={mats.ink} position={[0, 5.4, 0]} castShadow>
        <boxGeometry args={[GATE_WIDTH + 0.5, 1.2, 0.4]} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.ink} position={[s * (GATE_WIDTH / 2), 3.9, 0]}>
          <boxGeometry args={[0.3, 2.2, 0.3]} />
        </mesh>
      ))}
      <Text font={FONT_BOLD} position={[0, 5.4, -0.22]} rotation={[0, Math.PI, 0]} fontSize={0.62} letterSpacing={0.14} color={palette.white} anchorX="center" anchorY="middle">
        YARDLINE
      </Text>
      {/* raised boom barrier */}
      <group position={[-GATE_WIDTH / 2 + 0.4, 1.2, -0.6]} rotation={[0, 0, 1.25]}>
        <mesh material={mats.orange} position={[GATE_WIDTH / 2 - 0.6, 0, 0]} castShadow>
          <boxGeometry args={[GATE_WIDTH - 1.2, 0.16, 0.16]} />
        </mesh>
      </group>
      {/* guard booth */}
      <group position={[GATE_WIDTH / 2 + 3, 0, 3]}>
        <mesh material={mats.white} position={[0, 1.4, 0]} castShadow receiveShadow>
          <boxGeometry args={[3, 2.8, 2.6]} />
        </mesh>
        <mesh material={mats.ink} position={[0, 2.95, 0]} castShadow>
          <boxGeometry args={[3.6, 0.3, 3.2]} />
        </mesh>
        <mesh material={mats.glass} position={[-1.51, 1.7, 0]}>
          <boxGeometry args={[0.04, 1, 1.8]} />
        </mesh>
      </group>
      <Text font={FONT_BOLD} position={[0, 0.06, 5]} rotation={[-Math.PI / 2, 0, Math.PI]} fontSize={1.4} color={palette.white} anchorX="center">
        GATE
      </Text>
    </group>
  );
}

/** Small deterministic RNG so the decor is identical on every load. */
export function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export const canopyGeo = new THREE.IcosahedronGeometry(1.6, 0).translate(0, 3.6, 0);
export const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 2.4, 6).translate(0, 1.2, 0);
export const canopyMat = new THREE.MeshStandardMaterial({ color: '#F1F1EE', roughness: 0.9, flatShading: true });

function Trees() {
  const transforms = useMemo(() => {
    const r = rng(7);
    const t: Transform[] = [];
    const add = (x: number, z: number) => {
      const k = 0.8 + r() * 0.5;
      t.push({ p: [x + (r() - 0.5) * 1.5, 0, z + (r() - 0.5) * 1.5], r: r() * 6, s: [k, k, k] });
    };
    for (let x = FENCE.minX + 4; x < FENCE.maxX; x += 9) add(x, FENCE.maxZ + 4);
    for (let z = FENCE.minZ + 6; z < FENCE.maxZ; z += 9) {
      add(FENCE.minX - 4, z);
      add(FENCE.maxX + 4, z);
    }
    for (let x = -220; x < 240; x += 11) if (Math.abs(x - ACCESS_X) > 12) add(x, ROAD_Z - ROAD_WIDTH / 2 - 4);
    for (let x = FENCE.minX + 4; x < FENCE.maxX; x += 11) if (Math.abs(x - ACCESS_X) > 10) add(x, FENCE.minZ - 3);
    return t;
  }, []);
  return (
    <group>
      <Instances geometry={canopyGeo} material={canopyMat} transforms={transforms} castShadow />
      <Instances geometry={trunkGeo} material={mats.charcoal} transforms={transforms} castShadow />
    </group>
  );
}

export function Environment() {
  return (
    <group>
      {/* outside ground */}
      <Decal x={0} z={-60} w={3200} d={3200} y={0} color={palette.paper} />
      {/* paved campus */}
      <Rect minX={FENCE.minX} maxX={FENCE.maxX} minZ={FENCE.minZ} maxZ={FENCE.maxZ} y={0.008} color={palette.apron} />
      <Roads />
      <Median />
      <ZonePads />
      <Fence />
      <Trees />
    </group>
  );
}
