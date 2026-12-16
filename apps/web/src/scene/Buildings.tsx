import { useMemo } from 'react';
import * as THREE from 'three';
import { Text } from '@react-three/drei';
import { BUILDING_FRONT_Z, DEPARTMENTS, DOCKS, DOCKED_TRUCK_Z, palette, type DepartmentDef, type DockDef } from '@yardline/shared';
import { mats } from './models/materials';
import { FONT_BOLD } from './fonts';

const wallMat = new THREE.MeshStandardMaterial({ color: '#33332F', roughness: 0.85 });
const roofMat = new THREE.MeshStandardMaterial({ color: palette.charcoal, roughness: 0.9 });
const roofEdgeMat = mats.ink;
const glazingMat = new THREE.MeshStandardMaterial({ color: '#D5D7D6', roughness: 0.25, metalness: 0.1 });
const bayLineMat = new THREE.MeshStandardMaterial({ color: palette.orange, roughness: 0.9 });

function Walls({ dep }: { dep: DepartmentDef }) {
  const b = dep.building;
  const w = b.maxX - b.minX;
  const d = b.maxZ - b.minZ;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  return (
    <group>
      <mesh material={wallMat} position={[cx, b.height / 2, cz]} castShadow receiveShadow>
        <boxGeometry args={[w, b.height, d]} />
      </mesh>
      {/* white trim band + plinth */}
      <mesh material={mats.white} position={[cx, b.height - 0.25, cz]}>
        <boxGeometry args={[w + 0.08, 0.5, d + 0.08]} />
      </mesh>
      <mesh material={mats.ink} position={[cx, 0.3, cz]}>
        <boxGeometry args={[w + 0.06, 0.6, d + 0.06]} />
      </mesh>
      {/* vertical panel seams on the north face */}
      {Array.from({ length: Math.floor(w / 4) }, (_, i) => (
        <mesh key={i} material={mats.graphite} position={[b.minX + 2 + i * 4, b.height / 2, b.minZ - 0.03]}>
          <boxGeometry args={[0.06, b.height - 1.2, 0.04]} />
        </mesh>
      ))}
    </group>
  );
}

/** Sawtooth roof: teeth run east–west, glazing faces north like a real north-light roof. */
function SawtoothRoof({ dep }: { dep: DepartmentDef }) {
  const b = dep.building;
  const length = b.maxX - b.minX;
  const teeth = 4;
  const depth = (b.maxZ - b.minZ) / teeth;
  const rise = 2.8;
  const geo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(depth, 0);
    s.lineTo(0, rise);
    s.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false });
    // shape (u, v, extrude) → world (x = -extrude, y = v, z = u)
    g.rotateY(-Math.PI / 2);
    g.computeVertexNormals();
    return g;
  }, [depth, length]);
  return (
    <group>
      {Array.from({ length: teeth }, (_, i) => {
        const z0 = b.minZ + i * depth;
        return (
          <group key={i}>
            <mesh geometry={geo} material={roofMat} position={[b.maxX, b.height, z0]} castShadow receiveShadow />
            <mesh material={glazingMat} position={[(b.minX + b.maxX) / 2, b.height + rise / 2, z0 - 0.02]}>
              <boxGeometry args={[length - 0.6, rise - 0.5, 0.04]} />
            </mesh>
            {/* mullions */}
            {Array.from({ length: Math.floor(length / 3) }, (_, k) => (
              <mesh key={k} material={roofEdgeMat} position={[b.minX + 1.5 + k * 3, b.height + rise / 2, z0 - 0.05]}>
                <boxGeometry args={[0.08, rise - 0.5, 0.04]} />
              </mesh>
            ))}
          </group>
        );
      })}
      {/* roof logo disc */}
      <mesh material={mats.orange} position={[(b.minX + b.maxX) / 2 + 14, b.height + 0.9, b.minZ + depth * 2 + depth * 0.62]} rotation={[-Math.atan2(rise, depth), 0, 0]}>
        <cylinderGeometry args={[1.6, 1.6, 0.08, 24]} />
      </mesh>
    </group>
  );
}

function FlatRoof({ dep }: { dep: DepartmentDef }) {
  const b = dep.building;
  const w = b.maxX - b.minX;
  const d = b.maxZ - b.minZ;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const units = [
    [-w / 4, -d / 6],
    [0, -d / 6],
    [w / 4, -d / 6],
    [-w / 6, d / 5],
    [w / 6, d / 5],
  ];
  return (
    <group>
      <mesh material={roofMat} position={[cx, b.height + 0.05, cz]} receiveShadow>
        <boxGeometry args={[w - 0.6, 0.1, d - 0.6]} />
      </mesh>
      {/* parapet */}
      {[
        [cx, b.minZ + 0.15, w, 0.3],
        [cx, b.maxZ - 0.15, w, 0.3],
      ].map(([x, z, ww, dd], i) => (
        <mesh key={i} material={mats.ink} position={[x, b.height + 0.4, z]} castShadow>
          <boxGeometry args={[ww, 0.8, dd]} />
        </mesh>
      ))}
      {[b.minX + 0.15, b.maxX - 0.15].map((x, i) => (
        <mesh key={i} material={mats.ink} position={[x, b.height + 0.4, cz]} castShadow>
          <boxGeometry args={[0.3, 0.8, d]} />
        </mesh>
      ))}
      {/* refrigeration units */}
      {units.map(([ux, uz], i) => (
        <group key={i} position={[cx + ux, b.height + 0.1, cz + uz]}>
          <mesh material={mats.white} position={[0, 0.7, 0]} castShadow receiveShadow>
            <boxGeometry args={[4.2, 1.4, 2.2]} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={s} material={mats.ink} position={[s * 1.0, 1.42, 0]}>
              <cylinderGeometry args={[0.75, 0.75, 0.05, 16]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

/** Cross-dock: raised dock floor under an open steel canopy. */
function Canopy({ dep }: { dep: DepartmentDef }) {
  const b = dep.building;
  const w = b.maxX - b.minX;
  const d = b.maxZ - b.minZ;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  const cols: [number, number][] = [];
  for (let x = b.minX + 0.5; x <= b.maxX - 0.4; x += 9) for (const z of [b.minZ + 0.5, cz, b.maxZ - 0.5]) cols.push([x, z]);
  return (
    <group>
      <mesh material={mats.mist} position={[cx, 0.6, cz]} castShadow receiveShadow>
        <boxGeometry args={[w, 1.2, d]} />
      </mesh>
      <mesh material={mats.ink} position={[cx, 1.21, b.minZ + 0.2]}>
        <boxGeometry args={[w, 0.04, 0.4]} />
      </mesh>
      {/* staging lanes painted on the dock floor */}
      {[0.3, 0.55].map((f, i) => (
        <mesh key={i} material={bayLineMat} position={[cx, 1.215, b.minZ + d * f]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[w - 4, 0.15]} />
        </mesh>
      ))}
      {cols.map(([x, z], i) => (
        <mesh key={i} material={mats.ink} position={[x, (b.height + 1.2) / 2, z]} castShadow>
          <boxGeometry args={[0.4, b.height - 1.2, 0.4]} />
        </mesh>
      ))}
      <mesh material={roofMat} position={[cx, b.height + 0.3, cz]} castShadow receiveShadow>
        <boxGeometry args={[w + 2, 0.6, d + 3]} />
      </mesh>
      <mesh material={mats.white} position={[cx, b.height - 0.05, cz - 0.6]}>
        <boxGeometry args={[w + 2.04, 0.2, d + 1.84]} />
      </mesh>
      {/* back wall */}
      <mesh material={wallMat} position={[cx, b.height / 2, b.maxZ - 0.2]} castShadow receiveShadow>
        <boxGeometry args={[w, b.height, 0.4]} />
      </mesh>
    </group>
  );
}

function DockDoor({ dock, style }: { dock: DockDef; style: DepartmentDef['style'] }) {
  const z = BUILDING_FRONT_Z;
  const floor = style === 'canopy' ? 1.2 : 0;
  const open = style === 'canopy';
  return (
    <group position={[dock.x, 0, z]}>
      {/* shelter frame */}
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.orange} position={[s * 2.3, 2.5, -0.45]} castShadow>
          <boxGeometry args={[0.4, 5, 0.9]} />
        </mesh>
      ))}
      <mesh material={mats.orange} position={[0, 5.2, -0.45]} castShadow>
        <boxGeometry args={[5, 0.6, 0.9]} />
      </mesh>
      {!open && (
        <>
          <mesh material={mats.ink} position={[0, 2.45, -0.04]}>
            <boxGeometry args={[4.2, 4.9, 0.06]} />
          </mesh>
          {/* half-open roll-up door */}
          <mesh material={mats.mist} position={[0, 4.15, -0.1]}>
            <boxGeometry args={[4.2, 1.5, 0.08]} />
          </mesh>
          {[0, 1, 2].map((i) => (
            <mesh key={i} material={mats.grey} position={[0, 3.6 + i * 0.45, -0.15]}>
              <boxGeometry args={[4.2, 0.04, 0.02]} />
            </mesh>
          ))}
          {/* cartons waiting inside */}
          {[
            [-1.3, 0.4, 0.8],
            [-0.4, 0.4, 0.8],
            [-0.85, 1.15, 0.7],
            [0.9, 0.45, 0.9],
          ].map(([x, y, s], i) => (
            <mesh key={i} material={i % 2 ? mats.white : mats.paper} position={[x, y, -0.35]} castShadow>
              <boxGeometry args={[s, s, s * 0.6]} />
            </mesh>
          ))}
        </>
      )}
      {/* dock number on the shelter header */}
      <Text font={FONT_BOLD} position={[0, 5.2, -0.92]} rotation={[0, Math.PI, 0]} fontSize={0.46} color={palette.white} anchorX="center" anchorY="middle">
        {dock.label}
      </Text>
      {/* bumpers */}
      {[-1, 1].map((s) => (
        <mesh key={s} material={mats.ink} position={[s * 1.4, floor + 0.15 + (open ? 0 : 1.05), -0.95]}>
          <boxGeometry args={[0.35, 0.45, 0.25]} />
        </mesh>
      ))}
      {/* truck bay markings */}
      {[-1, 1].map((s) => (
        <mesh key={s} material={bayLineMat} position={[s * 2.1, 0.035, DOCKED_TRUCK_Z - z - 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.18, 14.5]} />
        </mesh>
      ))}
      <mesh material={bayLineMat} position={[0, 0.035, -1.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[4.4, 0.3]} />
      </mesh>
      <Text font={FONT_BOLD} position={[0, 0.05, DOCKED_TRUCK_Z - z - 6.5]} rotation={[-Math.PI / 2, 0, Math.PI]} fontSize={1.5} color={palette.orange} anchorX="center" anchorY="middle">
        {dock.label}
      </Text>
    </group>
  );
}

function Building({ dep }: { dep: DepartmentDef }) {
  const b = dep.building;
  const docks = DOCKS.filter((d) => d.departmentId === dep.id);
  return (
    <group>
      {dep.style !== 'canopy' && <Walls dep={dep} />}
      {dep.style === 'sawtooth' && <SawtoothRoof dep={dep} />}
      {dep.style === 'flat' && <FlatRoof dep={dep} />}
      {dep.style === 'canopy' && <Canopy dep={dep} />}
      {docks.map((d) => (
        <DockDoor key={d.id} dock={d} style={dep.style} />
      ))}
      {/* department name on the north face */}
      <Text
        font={FONT_BOLD}
        position={[b.maxX - 3, b.height - 1.6, b.minZ - (dep.style === 'canopy' ? 1.9 : 0.06)]}
        rotation={[0, Math.PI, 0]}
        fontSize={1.1}
        letterSpacing={0.12}
        color={palette.white}
        anchorX="left"
        anchorY="middle"
      >
        {dep.name.toUpperCase()}
      </Text>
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
