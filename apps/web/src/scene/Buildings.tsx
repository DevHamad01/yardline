import { useMemo } from 'react';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import {
  DEPARTMENTS,
  DOCKS,
  DOCK_GAP,
  ROWS,
  SILO_HEIGHT,
  SILO_RADIUS,
  TRUCK_LENGTHS,
  ZONE_BY_ID,
  palette,
  type DepartmentDef,
  type DockDef,
} from '@yardline/shared';
import { mats } from './models/materials';
import { FONT_BOLD } from './fonts';

/*
 * Every building is drawn in a local frame: x along the front, z = 0 at the dock face, the building
 * extending towards +z and its docks facing -z. The north row is the same drawing turned half a
 * turn, so its docks face south across the yard.
 */

const wallMat = new THREE.MeshStandardMaterial({ color: '#33332F', roughness: 0.85 });
const roofMat = new THREE.MeshStandardMaterial({ color: palette.charcoal, roughness: 0.9 });
const glazingMat = new THREE.MeshStandardMaterial({ color: '#D5D7D6', roughness: 0.25, metalness: 0.1 });
const bayLineMat = new THREE.MeshStandardMaterial({ color: palette.orange, roughness: 0.9 });
const siloMat = new THREE.MeshStandardMaterial({ color: '#F4F4F1', roughness: 0.55, metalness: 0.15, flatShading: true });
const gratingMat = new THREE.MeshStandardMaterial({ color: '#232321', roughness: 0.9 });

interface Frame {
  /** width along the front */
  w: number;
  /** depth away from the front */
  d: number;
  h: number;
}

const frameOf = (dep: DepartmentDef): Frame => ({ w: dep.building.maxX - dep.building.minX, d: dep.building.maxZ - dep.building.minZ, h: dep.building.height });

/** Box walls with a white trim band, dark plinth and panel seams on the front. */
function Walls({ f, mat = wallMat, seams = true }: { f: Frame; mat?: THREE.Material; seams?: boolean }) {
  return (
    <group>
      <mesh material={mat} position={[0, f.h / 2, f.d / 2]} castShadow receiveShadow>
        <boxGeometry args={[f.w, f.h, f.d]} />
      </mesh>
      <mesh material={mats.white} position={[0, f.h - 0.25, f.d / 2]}>
        <boxGeometry args={[f.w + 0.08, 0.5, f.d + 0.08]} />
      </mesh>
      <mesh material={mats.ink} position={[0, 0.3, f.d / 2]}>
        <boxGeometry args={[f.w + 0.06, 0.6, f.d + 0.06]} />
      </mesh>
      {seams &&
        Array.from({ length: Math.floor(f.w / 4) }, (_, i) => (
          <mesh key={i} material={mats.graphite} position={[-f.w / 2 + 2 + i * 4, f.h / 2, -0.03]}>
            <boxGeometry args={[0.06, f.h - 1.2, 0.04]} />
          </mesh>
        ))}
    </group>
  );
}

/** Flat roof with a parapet, plus optional rooftop units. */
function FlatRoof({ f, units = [] as [number, number][], unitSize = [4.2, 1.4, 2.2] as [number, number, number] }: { f: Frame; units?: [number, number][]; unitSize?: [number, number, number] }) {
  return (
    <group>
      <mesh material={roofMat} position={[0, f.h + 0.05, f.d / 2]} receiveShadow>
        <boxGeometry args={[f.w - 0.6, 0.1, f.d - 0.6]} />
      </mesh>
      {[0.15, f.d - 0.15].map((z) => (
        <mesh key={z} material={mats.ink} position={[0, f.h + 0.4, z]} castShadow>
          <boxGeometry args={[f.w, 0.8, 0.3]} />
        </mesh>
      ))}
      {[-f.w / 2 + 0.15, f.w / 2 - 0.15].map((x) => (
        <mesh key={x} material={mats.ink} position={[x, f.h + 0.4, f.d / 2]} castShadow>
          <boxGeometry args={[0.3, 0.8, f.d]} />
        </mesh>
      ))}
      {units.map(([ux, uz], i) => (
        <group key={i} position={[ux, f.h + 0.1, uz]}>
          <mesh material={mats.white} position={[0, unitSize[1] / 2, 0]} castShadow receiveShadow>
            <boxGeometry args={unitSize} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} material={mats.ink} position={[s * unitSize[0] * 0.24, unitSize[1] + 0.02, 0]}>
              <cylinderGeometry args={[unitSize[2] * 0.34, unitSize[2] * 0.34, 0.05, 16]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Sawtooth roof: teeth run along the front, glazing faces the dock side like a north-light roof. */
function SawtoothRoof({ f }: { f: Frame }) {
  const teeth = 4;
  const depth = f.d / teeth;
  const rise = 2.8;
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(depth, 0);
    s.lineTo(0, rise);
    s.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: f.w, bevelEnabled: false });
    // shape (u, v, extrude) → (x = -extrude, y = v, z = u)
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  }, [depth, f.w]);
  return (
    <group>
      {Array.from({ length: teeth }, (_, i) => {
        const z0 = i * depth;
        return (
          <group key={i}>
            <mesh geometry={geo} material={roofMat} position={[f.w / 2, f.h, z0]} castShadow receiveShadow />
            <mesh material={glazingMat} position={[0, f.h + rise / 2, z0 - 0.02]}>
              <boxGeometry args={[f.w - 0.6, rise - 0.5, 0.04]} />
            </mesh>
            {Array.from({ length: Math.floor(f.w / 3) }, (_, k) => (
              <mesh key={k} material={mats.ink} position={[-f.w / 2 + 1.5 + k * 3, f.h + rise / 2, z0 - 0.05]}>
                <boxGeometry args={[0.08, rise - 0.5, 0.04]} />
              </mesh>
            ))}
          </group>
        );
      })}
      <mesh material={mats.orange} position={[14, f.h + 0.9, depth * 2.62]} rotation={[-Math.atan2(rise, depth), 0, 0]}>
        <cylinderGeometry args={[1.6, 1.6, 0.08, 24]} />
      </mesh>
    </group>
  );
}

/** Cross-dock: raised dock floor under an open steel canopy. */
function Canopy({ f }: { f: Frame }) {
  const cols: [number, number][] = [];
  for (let x = -f.w / 2 + 0.5; x <= f.w / 2 - 0.4; x += 9) for (const z of [0.5, f.d / 2, f.d - 0.5]) cols.push([x, z]);
  return (
    <group>
      <mesh material={mats.mist} position={[0, 0.6, f.d / 2]} castShadow receiveShadow>
        <boxGeometry args={[f.w, 1.2, f.d]} />
      </mesh>
      <mesh material={mats.ink} position={[0, 1.21, 0.2]}>
        <boxGeometry args={[f.w, 0.04, 0.4]} />
      </mesh>
      {[0.3, 0.55].map((k) => (
        <mesh key={k} material={bayLineMat} position={[0, 1.215, f.d * k]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[f.w - 4, 0.15]} />
        </mesh>
      ))}
      {cols.map(([x, z], i) => (
        <mesh key={i} material={mats.ink} position={[x, (f.h + 1.2) / 2, z]} castShadow>
          <boxGeometry args={[0.4, f.h - 1.2, 0.4]} />
        </mesh>
      ))}
      <mesh material={roofMat} position={[0, f.h + 0.3, f.d / 2]} castShadow receiveShadow>
        <boxGeometry args={[f.w + 2, 0.6, f.d + 3]} />
      </mesh>
      <mesh material={mats.white} position={[0, f.h - 0.05, f.d / 2 - 0.6]}>
        <boxGeometry args={[f.w + 2.04, 0.2, f.d + 1.84]} />
      </mesh>
      <mesh material={wallMat} position={[0, f.h / 2, f.d - 0.2]} castShadow receiveShadow>
        <boxGeometry args={[f.w, f.h, 0.4]} />
      </mesh>
    </group>
  );
}

/** Bonded warehouse: dark shed, orange customs fascia, an office annex and a flagpole. */
function Customs({ f }: { f: Frame }) {
  return (
    <group>
      <Walls f={f} />
      <FlatRoof f={f} units={[[-f.w / 4, f.d * 0.6], [f.w / 5, f.d * 0.35]]} unitSize={[3, 1, 3]} />
      {/* orange fascia band over the docks */}
      <mesh material={mats.orange} position={[0, f.h - 1.4, -0.08]}>
        <boxGeometry args={[f.w, 1.1, 0.12]} />
      </mesh>
      {/* two-storey customs office on the far corner */}
      <group position={[f.w / 2 + 4.2, 0, 4]}>
        <mesh material={mats.white} position={[0, 3.2, 2]} castShadow receiveShadow>
          <boxGeometry args={[8, 6.4, 8]} />
        </mesh>
        {[1.9, 4.6].map((y) => (
          <mesh key={y} material={mats.glassDark} position={[0, y, -2.03]}>
            <boxGeometry args={[7, 1.1, 0.04]} />
          </mesh>
        ))}
        <mesh material={mats.ink} position={[0, 6.55, 2]}>
          <boxGeometry args={[8.3, 0.3, 8.3]} />
        </mesh>
        <mesh material={mats.ink} position={[-3, 4.5, -4]} castShadow>
          <cylinderGeometry args={[0.07, 0.07, 9, 6]} />
        </mesh>
        <mesh material={mats.white} position={[-2.2, 8.2, -4]}>
          <boxGeometry args={[1.6, 1, 0.04]} />
        </mesh>
      </group>
    </group>
  );
}

/** Empty depot: small two-storey office and an open repair canopy; trucks use open bays. */
function Depot({ f }: { f: Frame }) {
  const shedW = f.w * 0.42;
  return (
    <group>
      {/* repair & washing canopy */}
      <group position={[-f.w / 2 + shedW / 2 + 1, 0, f.d / 2 + 2]}>
        {[-1, 1].map((sx) =>
          [-1, 1].map((sz) => (
            <mesh key={`${sx}${sz}`} material={mats.ink} position={[sx * (shedW / 2 - 0.3), 3.6, sz * (f.d / 2 - 3)]} castShadow>
              <boxGeometry args={[0.35, 7.2, 0.35]} />
            </mesh>
          )),
        )}
        <mesh material={roofMat} position={[0, 7.4, 0]} castShadow receiveShadow>
          <boxGeometry args={[shedW + 1, 0.4, f.d - 4]} />
        </mesh>
        <mesh material={mats.orange} position={[0, 7.1, -(f.d - 4) / 2]}>
          <boxGeometry args={[shedW + 1, 0.3, 0.08]} />
        </mesh>
        {/* an empty box on blocks under repair */}
        <mesh material={mats.mist} position={[0, 1.7, 0]} castShadow receiveShadow>
          <boxGeometry args={[6.06, 2.59, 2.44]} />
        </mesh>
      </group>
      {/* office */}
      <group position={[f.w / 2 - 6, 0, f.d - 7]}>
        <mesh material={mats.white} position={[0, 3, 0]} castShadow receiveShadow>
          <boxGeometry args={[10, 6, 8]} />
        </mesh>
        {[1.8, 4.4].map((y) => (
          <mesh key={y} material={mats.glassDark} position={[0, y, -4.02]}>
            <boxGeometry args={[9, 1, 0.04]} />
          </mesh>
        ))}
        <mesh material={mats.ink} position={[0, 6.15, 0]}>
          <boxGeometry args={[10.3, 0.3, 8.3]} />
        </mesh>
      </group>
    </group>
  );
}

/** Hazmat store: low shed with a hazard-striped plinth, roof vents and a spill-kit cabinet. */
function Hazmat({ f }: { f: Frame }) {
  const stripes = Math.floor(f.w / 1.2);
  return (
    <group>
      <Walls f={f} seams={false} />
      <FlatRoof f={f} />
      {/* hazard stripes along the base of the front */}
      {Array.from({ length: stripes }, (_, i) => (
        <mesh key={i} material={i % 2 ? mats.ink : mats.orange} position={[-f.w / 2 + 0.6 + i * 1.2, 0.95, -0.05]}>
          <boxGeometry args={[1.2, 0.7, 0.06]} />
        </mesh>
      ))}
      {/* roof extraction vents */}
      {[-0.3, 0, 0.3].map((k) =>
        [0.3, 0.7].map((dz) => (
          <group key={`${k}${dz}`} position={[k * f.w, f.h + 0.1, dz * f.d]}>
            <mesh material={mats.mist} position={[0, 0.7, 0]} castShadow>
              <cylinderGeometry args={[0.45, 0.45, 1.4, 10]} />
            </mesh>
            <mesh material={mats.ink} position={[0, 1.5, 0]}>
              <cylinderGeometry args={[0.7, 0.55, 0.25, 10]} />
            </mesh>
          </group>
        )),
      )}
      {/* big placard on the front */}
      <mesh material={mats.orange} position={[f.w / 2 - 4, f.h - 2.2, -0.1]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[1.9, 1.9, 0.08]} />
      </mesh>
      <mesh material={mats.ink} position={[f.w / 2 - 4, f.h - 2.2, -0.15]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[1.3, 1.3, 0.04]} />
      </mesh>
      {/* spill-kit cabinet */}
      <mesh material={mats.orange} position={[-f.w / 2 - 1.2, 1, 1.5]} castShadow>
        <boxGeometry args={[1.4, 2, 1]} />
      </mesh>
    </group>
  );
}

/** Pharma: clean white building, dark window band, chillers on the roof, orange cross sign. */
function Pharma({ f }: { f: Frame }) {
  return (
    <group>
      <Walls f={f} mat={mats.white} seams={false} />
      <mesh material={mats.glassDark} position={[0, f.h - 2.1, -0.04]}>
        <boxGeometry args={[f.w - 2, 1.2, 0.05]} />
      </mesh>
      <FlatRoof f={f} units={[[-f.w / 4, f.d * 0.35], [f.w / 4, f.d * 0.35], [0, f.d * 0.72]]} />
      <group position={[f.w / 2 - 3, f.h - 2.1, -0.12]}>
        <mesh material={mats.orange}>
          <boxGeometry args={[2, 0.6, 0.08]} />
        </mesh>
        <mesh material={mats.orange}>
          <boxGeometry args={[0.6, 2, 0.08]} />
        </mesh>
      </group>
    </group>
  );
}

/** Parcels hub: sorting shed with a glazed corner and a rooftop conveyor housing. */
function Parcels({ f }: { f: Frame }) {
  return (
    <group>
      <Walls f={f} />
      <FlatRoof f={f} />
      <mesh material={glazingMat} position={[-f.w / 2 + 3, f.h / 2, -0.05]}>
        <boxGeometry args={[5, f.h - 1.4, 0.06]} />
      </mesh>
      <mesh material={mats.mist} position={[0, f.h + 1.1, f.d * 0.55]} castShadow>
        <boxGeometry args={[f.w * 0.7, 2, 3]} />
      </mesh>
      <mesh material={mats.orange} position={[0, f.h + 2.15, f.d * 0.55]}>
        <boxGeometry args={[f.w * 0.7, 0.1, 3.05]} />
      </mesh>
    </group>
  );
}

/** Grain: four silos, an elevator tower and a conveyor gallery from the intake pit. */
function Silos({ dep }: { dep: DepartmentDef }) {
  const zone = ZONE_BY_ID.get('G');
  const b = dep.building;
  const cx = (b.minX + b.maxX) / 2;
  if (!zone?.silos) return null;
  // silo centres in the local frame (the grain department is in the south row: no rotation)
  const silos = zone.silos.map((s) => ({ x: s.x - cx, z: s.z - b.minZ }));
  const towerX = (silos[0].x + silos[1].x) / 2;
  return (
    <group>
      {silos.map((s, i) => (
        <group key={i} position={[s.x, 0, s.z]}>
          <mesh material={siloMat} position={[0, SILO_HEIGHT / 2, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[SILO_RADIUS, SILO_RADIUS, SILO_HEIGHT, 20]} />
          </mesh>
          {[0.25, 0.5, 0.75].map((k) => (
            <mesh key={k} material={mats.mist} position={[0, SILO_HEIGHT * k, 0]}>
              <cylinderGeometry args={[SILO_RADIUS + 0.05, SILO_RADIUS + 0.05, 0.25, 20]} />
            </mesh>
          ))}
          <mesh material={mats.mist} position={[0, SILO_HEIGHT + 1.2, 0]} castShadow>
            <coneGeometry args={[SILO_RADIUS + 0.2, 2.4, 20]} />
          </mesh>
          <mesh material={mats.ink} position={[0, 0.4, 0]}>
            <cylinderGeometry args={[SILO_RADIUS + 0.15, SILO_RADIUS + 0.15, 0.8, 20]} />
          </mesh>
        </group>
      ))}
      {/* bucket elevator tower between the front silos, catwalk across the roofs */}
      <mesh material={wallMat} position={[towerX, (SILO_HEIGHT + 6) / 2, silos[0].z - 2]} castShadow>
        <boxGeometry args={[2.6, SILO_HEIGHT + 6, 2.6]} />
      </mesh>
      <mesh material={mats.orange} position={[towerX, SILO_HEIGHT + 6.2, silos[0].z - 2]}>
        <boxGeometry args={[3, 0.4, 3]} />
      </mesh>
      <mesh material={mats.ink} position={[towerX, SILO_HEIGHT + 2.6, (silos[0].z + silos[2].z) / 2]}>
        <boxGeometry args={[silos[1].x - silos[0].x + 2, 0.5, silos[2].z - silos[0].z + 1]} />
      </mesh>
      {/* control house at the front */}
      <mesh material={mats.white} position={[towerX, 1.6, 2]} castShadow receiveShadow>
        <boxGeometry args={[5, 3.2, 3.6]} />
      </mesh>
      <mesh material={mats.glassDark} position={[towerX, 1.9, 0.18]}>
        <boxGeometry args={[4, 1, 0.04]} />
      </mesh>
    </group>
  );
}

/** Gallery from the intake pit up to the elevator tower. */
function IntakeConveyor({ dock, dep }: { dock: DockDef; dep: DepartmentDef }) {
  const b = dep.building;
  const cx = (b.minX + b.maxX) / 2;
  const zone = ZONE_BY_ID.get('G');
  if (!zone?.silos) return null;
  const towerX = (zone.silos[0].x + zone.silos[1].x) / 2 - cx;
  const pitX = dock.x - cx;
  const from = new THREE.Vector3(pitX, 0.5, -3);
  const to = new THREE.Vector3(towerX - 1.5, SILO_HEIGHT * 0.55, zone.silos[0].z - b.minZ - 2);
  const mid = from.clone().add(to).multiplyScalar(0.5);
  const len = from.distanceTo(to);
  const dir = to.clone().sub(from).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
  return (
    <mesh material={mats.charcoal} position={mid} quaternion={q} castShadow>
      <boxGeometry args={[1.4, 1.2, len]} />
    </mesh>
  );
}

const truckLenFor = (dep: string) => (dep === 'parcels' ? TRUCK_LENGTHS.VAN : dep === 'grain' ? TRUCK_LENGTHS.TIPPER : TRUCK_LENGTHS.CONTAINER_CHASSIS);

/** Bay markings and the dock number painted on the ground (shared by every dock kind). */
function BayMarkings({ dock, x }: { dock: DockDef; x: number }) {
  const len = truckLenFor(dock.departmentId);
  const zMid = -(DOCK_GAP + len / 2) - 0.5;
  return (
    <group position={[x, 0, 0]}>
      {[-1, 1].map((s) => (
        <mesh key={s} material={bayLineMat} position={[s * 2.1, 0.035, zMid]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.18, len + 1.3]} />
        </mesh>
      ))}
      <mesh material={bayLineMat} position={[0, 0.035, -1.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.4, 0.3]} />
      </mesh>
      <Text font={FONT_BOLD} position={[0, 0.05, -(DOCK_GAP + len) + 0.2]} rotation={[-Math.PI / 2, 0, Math.PI]} fontSize={1.5} color={palette.orange} anchorX="center" anchorY="middle">
        {dock.label}
      </Text>
    </group>
  );
}

function DockDoor({ dock, x, open, small }: { dock: DockDef; x: number; open: boolean; small: boolean }) {
  const floor = open ? 1.2 : 0;
  const dw = small ? 3.4 : 4.2;
  const dh = small ? 3.6 : 4.9;
  return (
    <group position={[x, 0, 0]}>
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.orange} position={[s * (dw / 2 + 0.2), (dh + 0.1) / 2, -0.45]} castShadow>
          <boxGeometry args={[0.4, dh + 0.1, 0.9]} />
        </mesh>
      ))}
      <mesh material={mats.orange} position={[0, dh + 0.3, -0.45]} castShadow>
        <boxGeometry args={[dw + 0.8, 0.6, 0.9]} />
      </mesh>
      {!open && (
        <>
          <mesh material={mats.ink} position={[0, dh / 2, -0.04]}>
            <boxGeometry args={[dw, dh, 0.06]} />
          </mesh>
          {/* half-open roll-up door */}
          <mesh material={mats.mist} position={[0, dh - 0.75, -0.1]}>
            <boxGeometry args={[dw, 1.5, 0.08]} />
          </mesh>
          {[0, 1, 2].map((i) => (
            <mesh key={i} material={mats.grey} position={[0, dh - 1.3 + i * 0.45, -0.15]}>
              <boxGeometry args={[dw, 0.04, 0.02]} />
            </mesh>
          ))}
          {[
            [-1.3, 0.4, 0.8],
            [-0.4, 0.4, 0.8],
            [-0.85, 1.15, 0.7],
            [0.9, 0.45, 0.9],
          ].map(([bx, by, s], i) => (
            <mesh key={i} material={i % 2 ? mats.white : mats.paper} position={[bx * (dw / 4.2), by, -0.35]} castShadow>
              <boxGeometry args={[s, s, s * 0.6]} />
            </mesh>
          ))}
        </>
      )}
      <Text font={FONT_BOLD} position={[0, dh + 0.3, -0.92]} rotation={[0, Math.PI, 0]} fontSize={0.46} color={palette.white} anchorX="center" anchorY="middle">
        {dock.label}
      </Text>
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.ink} position={[s * 1.4, floor + 0.15 + (open ? 0 : 1.05), -0.95]}>
          <boxGeometry args={[0.35, 0.45, 0.25]} />
        </mesh>
      ))}
    </group>
  );
}

/** Open truck bay (empty depot): kerb stop and a numbered sign post. */
function OpenBay({ dock, x }: { dock: DockDef; x: number }) {
  return (
    <group position={[x, 0, 0]}>
      <mesh material={mats.ink} position={[0, 0.15, -0.6]}>
        <boxGeometry args={[3.6, 0.3, 0.5]} />
      </mesh>
      <mesh material={mats.ink} position={[2.6, 1.6, -0.4]} castShadow>
        <boxGeometry args={[0.15, 3.2, 0.15]} />
      </mesh>
      <mesh material={mats.orange} position={[2.6, 3.1, -0.4]}>
        <boxGeometry args={[1.2, 0.9, 0.08]} />
      </mesh>
      <Text font={FONT_BOLD} position={[2.6, 3.1, -0.46]} rotation={[0, Math.PI, 0]} fontSize={0.5} color={palette.white} anchorX="center" anchorY="middle">
        {dock.label}
      </Text>
    </group>
  );
}

/** Grain intake: a steel grating over the pit, framed in orange, where tippers back up and tip. */
function IntakePit({ dock, x }: { dock: DockDef; x: number }) {
  const len = TRUCK_LENGTHS.TIPPER;
  const z = -(DOCK_GAP + 1.6);
  return (
    <group position={[x, 0, 0]}>
      <mesh material={gratingMat} position={[0, 0.04, z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.6, 3.2]} />
      </mesh>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} material={mats.graphite} position={[-1.6 + i * 0.46, 0.05, z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.06, 3.2]} />
        </mesh>
      ))}
      <mesh material={mats.orange} position={[0, 0.3, -0.5]} castShadow>
        <boxGeometry args={[4.2, 0.6, 0.6]} />
      </mesh>
      <Text font={FONT_BOLD} position={[3.4, 0.05, -(DOCK_GAP + len / 2)]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} fontSize={0.9} color={palette.charcoal} anchorX="center" anchorY="middle">
        INTAKE
      </Text>
    </group>
  );
}

/** Silo loadout: a portal gantry over the bay with a telescopic spout. */
function Loadout({ x }: { x: number }) {
  const zc = -(DOCK_GAP + TRUCK_LENGTHS.TIPPER / 2);
  return (
    <group position={[x, 0, 0]}>
      {[-1, 1].map((s) =>
        [zc - 3, zc + 3].map((z) => (
          <mesh key={`${s}${z}`} material={mats.ink} position={[s * 2.6, 3.4, z]} castShadow>
            <boxGeometry args={[0.3, 6.8, 0.3]} />
          </mesh>
        )),
      )}
      <mesh material={roofMat} position={[0, 7, zc]} castShadow receiveShadow>
        <boxGeometry args={[6, 0.6, 7]} />
      </mesh>
      <mesh material={mats.orange} position={[0, 5.4, zc]} castShadow>
        <cylinderGeometry args={[0.35, 0.5, 2.6, 10]} />
      </mesh>
      {/* chute up to the silos */}
      <mesh material={mats.charcoal} position={[0, 9, zc + 6]} rotation={[0.9, 0, 0]} castShadow>
        <boxGeometry args={[0.9, 0.9, 12]} />
      </mesh>
    </group>
  );
}

function Building({ dep }: { dep: DepartmentDef }) {
  const row = ROWS[dep.row];
  const b = dep.building;
  const f = frameOf(dep);
  const cx = (b.minX + b.maxX) / 2;
  const flip = row.dir > 0; // north row: turned half a turn
  const local = (x: number) => (x - cx) * (flip ? -1 : 1);
  const docks = DOCKS.filter((d) => d.departmentId === dep.id);
  const nameOnFront = dep.style !== 'depot' && dep.style !== 'silo';
  return (
    <group position={[cx, 0, row.frontZ]} rotation={[0, flip ? Math.PI : 0, 0]}>
      {/* the frame origin is the middle of the front: shift so local z = 0 is the dock face */}
      {dep.style === 'sawtooth' && (
        <>
          <Walls f={f} />
          <SawtoothRoof f={f} />
        </>
      )}
      {dep.style === 'flat' && (
        <>
          <Walls f={f} />
          <FlatRoof f={f} units={[[-f.w / 4, f.d / 3], [0, f.d / 3], [f.w / 4, f.d / 3], [-f.w / 6, f.d * 0.7], [f.w / 6, f.d * 0.7]]} />
        </>
      )}
      {dep.style === 'canopy' && <Canopy f={f} />}
      {dep.style === 'customs' && <Customs f={f} />}
      {dep.style === 'depot' && <Depot f={f} />}
      {dep.style === 'hazmat' && <Hazmat f={f} />}
      {dep.style === 'pharma' && <Pharma f={f} />}
      {dep.style === 'parcels' && <Parcels f={f} />}
      {dep.style === 'silo' && <Silos dep={dep} />}
      {docks.map((d) => (
        <group key={d.id}>
          <BayMarkings dock={d} x={local(d.x)} />
          {d.kind === 'door' && <DockDoor dock={d} x={local(d.x)} open={dep.style === 'canopy'} small={dep.id === 'parcels'} />}
          {d.kind === 'bay' && <OpenBay dock={d} x={local(d.x)} />}
          {d.kind === 'pit' && (
            <>
              <IntakePit dock={d} x={local(d.x)} />
              <IntakeConveyor dock={d} dep={dep} />
            </>
          )}
          {d.kind === 'spout' && <Loadout x={local(d.x)} />}
        </group>
      ))}
      {nameOnFront ? (
        <Text
          font={FONT_BOLD}
          position={[f.w / 2 - 3, f.h - (dep.style === 'customs' ? 1.4 : 1.6), dep.style === 'canopy' ? -1.9 : -0.16]}
          rotation={[0, Math.PI, 0]}
          fontSize={1.1}
          letterSpacing={0.12}
          color={palette.white}
          anchorX="left"
          anchorY="middle"
        >
          {dep.name.toUpperCase()}
        </Text>
      ) : (
        // painted on the apron instead
        <Text
          font={FONT_BOLD}
          position={[f.w / 2 - 2, 0.05, -1.6]}
          rotation={[-Math.PI / 2, 0, Math.PI]}
          fontSize={1.3}
          letterSpacing={0.1}
          color={palette.charcoal}
          anchorX="left"
          anchorY="top"
        >
          {dep.name.toUpperCase()}
        </Text>
      )}
    </group>
  );
}

export function Buildings() {
  return (
    <group>
      {DEPARTMENTS.map((d) => (
        <Building key={d.id} dep={d} />
      ))}
    </group>
  );
}
