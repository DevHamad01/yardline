import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import {
  ACCESS_X,
  FENCE,
  FORKLIFT_BAY,
  GATE_WIDTH,
  LANE_WIDTH,
  LANE_Z,
  PARKING_AREA,
  PARKING_EXIT,
  PARKING_STALLS,
  ROAD_WIDTH,
  ROAD_Z,
  ZONES,
  palette,
  zoneExtent,
} from '@yardline/shared';
import { mats } from './models/materials';
import { FONT_BOLD } from './fonts';

/** Flat ground decal: a thin plane lying on the ground. */
function Decal({ x, z, w, d, y = 0.01, color }: { x: number; z: number; w: number; d: number; y?: number; color: string }) {
  return (
    <mesh position={[x, y, z]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
      <planeGeometry args={[w, d]} />
      <meshStandardMaterial color={color} roughness={0.95} />
    </mesh>
  );
}

const tmp = new THREE.Object3D();

/** Generic instanced helper for many identical static boxes/planes. */
function Instances({
  geometry,
  material,
  transforms,
  castShadow = false,
  receiveShadow = true,
}: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  transforms: { p: [number, number, number]; r?: number; s?: [number, number, number] }[];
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

function Roads() {
  const roadDashes = useMemo(() => {
    const t: { p: [number, number, number] }[] = [];
    for (let x = -260; x <= 260; x += 7) t.push({ p: [x, 0.03, ROAD_Z] });
    return t;
  }, []);
  const laneDashes = useMemo(() => {
    const t: { p: [number, number, number]; r?: number }[] = [];
    for (let x = ACCESS_X + 8; x <= FENCE.maxX - 6; x += 7) t.push({ p: [x, 0.04, LANE_Z] });
    for (let z = FENCE.minZ + 4; z <= LANE_Z - 6; z += 7) t.push({ p: [ACCESS_X, 0.04, z], r: Math.PI / 2 });
    return t;
  }, []);

  const laneLen = FENCE.maxX - 4 - (ACCESS_X - LANE_WIDTH / 2);
  const accessLen = LANE_Z + LANE_WIDTH / 2 - (ROAD_Z + ROAD_WIDTH / 2);

  return (
    <group>
      {/* public road with kerbs */}
      <Decal x={0} z={ROAD_Z} w={600} d={ROAD_WIDTH} y={0.02} color={palette.charcoal} />
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.mist} position={[0, 0.08, ROAD_Z + s * (ROAD_WIDTH / 2 + 0.25)]} receiveShadow>
          <boxGeometry args={[600, 0.16, 0.5]} />
        </mesh>
      ))}
      <Instances geometry={dashGeo} material={dashMat} transforms={roadDashes} />
      {/* access road from the gate + internal truck lane */}
      <Decal x={ACCESS_X} z={ROAD_Z + ROAD_WIDTH / 2 + accessLen / 2} w={LANE_WIDTH} d={accessLen} y={0.025} color={palette.graphite} />
      <Decal x={ACCESS_X - LANE_WIDTH / 2 + laneLen / 2} z={LANE_Z} w={laneLen} d={LANE_WIDTH} y={0.026} color={palette.graphite} />
      <Instances geometry={dashGeo} material={dashMat} transforms={laneDashes} />
      {/* drive-through exit from the truck waiting area: north of the stalls, then down beside zone X */}
      <Decal
        x={(PARKING_EXIT.x - EXIT_W / 2 + PARKING_AREA.maxX) / 2}
        z={PARKING_EXIT.z}
        w={PARKING_AREA.maxX - PARKING_EXIT.x + EXIT_W / 2}
        d={EXIT_W}
        y={0.027}
        color={palette.graphite}
      />
      <Decal
        x={PARKING_EXIT.x}
        z={(PARKING_EXIT.z - EXIT_W / 2 + LANE_Z) / 2}
        w={EXIT_W}
        d={LANE_Z - PARKING_EXIT.z + EXIT_W / 2}
        y={0.027}
        color={palette.graphite}
      />
    </group>
  );
}

const EXIT_W = 4.6;

function ZonePads() {
  return (
    <group>
      {ZONES.map((zone) => {
        const e = zoneExtent(zone);
        const m = 1.6;
        return (
          <group key={zone.id}>
            <Decal x={(e.minX + e.maxX) / 2} z={(e.minZ + e.maxZ) / 2} w={e.width + m * 2} d={e.depth + m * 2} y={0.015} color={palette.zoneFloor} />
            {/* orange corner brackets */}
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
            <Text
              font={FONT_BOLD}
              position={[e.maxX - 0.2, 0.04, e.maxZ + m + 2.2]}
              rotation={[-Math.PI / 2, 0, Math.PI]}
              fontSize={2.4}
              color={palette.charcoal}
              anchorX="left"
              anchorY="middle"
              letterSpacing={0.06}
            >
              {`ZONE ${zone.id}`}
            </Text>
          </group>
        );
      })}
      {/* truck waiting area */}
      <Decal
        x={(PARKING_AREA.minX + PARKING_AREA.maxX) / 2}
        z={(PARKING_AREA.minZ + PARKING_AREA.maxZ) / 2}
        w={PARKING_AREA.maxX - PARKING_AREA.minX}
        d={PARKING_AREA.maxZ - PARKING_AREA.minZ}
        y={0.015}
        color={palette.zoneFloor}
      />
      {[...PARKING_STALLS.map((p) => p.x - 2.6), PARKING_STALLS[PARKING_STALLS.length - 1].x + 2.6].map((x, i) => (
        <mesh key={i} material={dashMat} position={[x, 0.03, -41]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.2, 15]} />
        </mesh>
      ))}
      <Text
        font={FONT_BOLD}
        position={[PARKING_AREA.maxX - 1, 0.04, PARKING_AREA.minZ + 2]}
        rotation={[-Math.PI / 2, 0, Math.PI]}
        fontSize={1.6}
        color={palette.charcoal}
        anchorX="left"
        anchorY="middle"
        letterSpacing={0.06}
      >
        TRUCK WAITING
      </Text>
      {/* forklift parking bay */}
      <Decal
        x={(FORKLIFT_BAY.minX + FORKLIFT_BAY.maxX) / 2}
        z={(FORKLIFT_BAY.minZ + FORKLIFT_BAY.maxZ) / 2}
        w={FORKLIFT_BAY.maxX - FORKLIFT_BAY.minX}
        d={FORKLIFT_BAY.maxZ - FORKLIFT_BAY.minZ}
        y={0.015}
        color={palette.zoneFloor}
      />
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} material={orangeLineMat} position={[FORKLIFT_BAY.minX + 0.5 + i * 3.25, 0.03, (FORKLIFT_BAY.minZ + FORKLIFT_BAY.maxZ) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.2, FORKLIFT_BAY.maxZ - FORKLIFT_BAY.minZ - 1]} />
        </mesh>
      ))}
    </group>
  );
}

const postGeo = new THREE.BoxGeometry(0.14, 2.2, 0.14).translate(0, 1.1, 0);
const panelGeo = new THREE.BoxGeometry(3, 1.8, 0.04).translate(0, 1.05, 0);

function Fence() {
  const { posts, panels } = useMemo(() => {
    const posts: { p: [number, number, number]; r?: number }[] = [];
    const panels: { p: [number, number, number]; r?: number }[] = [];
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
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

const canopyGeo = new THREE.IcosahedronGeometry(1.6, 0).translate(0, 3.6, 0);
const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 2.4, 6).translate(0, 1.2, 0);
const canopyMat = new THREE.MeshStandardMaterial({ color: '#F1F1EE', roughness: 0.9, flatShading: true });

function Trees() {
  const transforms = useMemo(() => {
    const r = rng(7);
    const t: { p: [number, number, number]; r: number; s: [number, number, number] }[] = [];
    const add = (x: number, z: number) => {
      const k = 0.8 + r() * 0.5;
      t.push({ p: [x + (r() - 0.5) * 1.5, 0, z + (r() - 0.5) * 1.5], r: r() * 6, s: [k, k, k] });
    };
    for (let x = FENCE.minX + 4; x < FENCE.maxX; x += 9) add(x, FENCE.maxZ + 4);
    for (let z = FENCE.minZ + 6; z < FENCE.maxZ; z += 9) {
      add(FENCE.minX - 4, z);
      add(FENCE.maxX + 4, z);
    }
    for (let x = -200; x < 200; x += 11) if (Math.abs(x - ACCESS_X) > 12) add(x, ROAD_Z - ROAD_WIDTH / 2 - 4);
    return t;
  }, []);
  return (
    <group>
      <Instances geometry={canopyGeo} material={canopyMat} transforms={transforms} castShadow />
      <Instances geometry={trunkGeo} material={mats.charcoal} transforms={transforms} castShadow />
    </group>
  );
}

const windowBandMat = new THREE.MeshStandardMaterial({ color: '#E4E4E0', roughness: 0.6 });

/** Neighbouring blocks outside the fence, kept plain so the yard stays the focus. */
function Neighbourhood() {
  const blocks = useMemo(() => {
    const r = rng(42);
    const out: { x: number; z: number; w: number; d: number; h: number }[] = [];
    for (let x = -200; x < 200; x += 46) out.push({ x: x + r() * 8, z: ROAD_Z - 34 - r() * 10, w: 22 + r() * 10, d: 18 + r() * 6, h: 4 + r() * 6 });
    for (let x = -160; x < 160; x += 52) out.push({ x: x + r() * 8, z: FENCE.maxZ + 30 + r() * 8, w: 26 + r() * 8, d: 16, h: 4 + r() * 5 });
    return out;
  }, []);
  return (
    <group>
      {blocks.map((b, i) => (
        <group key={i} position={[b.x, 0, b.z]}>
          <mesh material={mats.white} position={[0, b.h / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={[b.w, b.h, b.d]} />
          </mesh>
          {Array.from({ length: Math.floor(b.h / 3.2) }, (_, k) => (
            <mesh key={k} material={windowBandMat} position={[0, 2 + k * 3.2, 0]}>
              <boxGeometry args={[b.w + 0.04, 0.9, b.d + 0.04]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

export function Environment() {
  return (
    <group>
      {/* outside ground */}
      <Decal x={0} z={0} w={1400} d={1400} y={0} color={palette.paper} />
      {/* paved campus */}
      <Decal
        x={(FENCE.minX + FENCE.maxX) / 2}
        z={(FENCE.minZ + FENCE.maxZ) / 2}
        w={FENCE.maxX - FENCE.minX}
        d={FENCE.maxZ - FENCE.minZ}
        y={0.008}
        color={palette.apron}
      />
      <Roads />
      <ZonePads />
      <Fence />
      <Trees />
      <Neighbourhood />
    </group>
  );
}
