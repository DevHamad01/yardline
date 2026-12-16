import { Suspense, useMemo } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { EffectComposer, N8AO, SMAA } from '@react-three/postprocessing';
import { palette } from '@yardline/shared';
import { CameraRig, ISO_OFFSET } from './CameraRig';
import { Environment } from './Environment';
import { Buildings } from './Buildings';
import { CargoInstances } from './CargoInstances';
import { TruckModel } from './models/TruckModel';
import { ForkliftModel } from './models/ForkliftModel';
import { sampleCargo, sampleForklifts, sampleTrucks } from '../lib/sampleScene';

const params = new URLSearchParams(location.search);
const AO = params.get('ao') !== '0';

function Lights() {
  return (
    <>
      <color attach="background" args={[palette.paper]} />
      <hemisphereLight args={['#FFFFFF', '#D9D6CF', 1.35]} />
      <directionalLight
        position={[120, 170, -50]}
        intensity={2.3}
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-camera-left={-170}
        shadow-camera-right={170}
        shadow-camera-top={150}
        shadow-camera-bottom={-150}
        shadow-camera-near={20}
        shadow-camera-far={500}
        shadow-bias={-0.0005}
        shadow-normalBias={0.05}
        shadow-radius={4}
      />
    </>
  );
}

function Yard() {
  const cargo = useMemo(() => sampleCargo(), []);
  return (
    <group>
      <Environment />
      <Buildings />
      <CargoInstances items={cargo} />
      {sampleTrucks.map((t) => (
        <group key={t.id} position={[t.x, 0, t.z]} rotation={[0, t.heading, 0]}>
          <TruckModel type={t.type} cargo={t.cargo} />
        </group>
      ))}
      {sampleForklifts.map((f) => (
        <group key={f.id} position={[f.x, 0, f.z]} rotation={[0, f.heading, 0]}>
          <ForkliftModel kind={f.kind} lift={f.lift} load={f.load} />
        </group>
      ))}
    </group>
  );
}

export function Scene() {
  return (
    <Canvas
      orthographic
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={[1, 2]}
      camera={{ position: [ISO_OFFSET.x, ISO_OFFSET.y, ISO_OFFSET.z], zoom: 4.6, near: 1, far: 2000 }}
      gl={{ antialias: !AO, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.0, powerPreference: 'high-performance' }}
      onCreated={({ gl }) => gl.setClearColor(palette.paper)}
    >
      <Lights />
      <Suspense fallback={null}>
        <Yard />
      </Suspense>
      <CameraRig />
      {AO && (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <N8AO aoRadius={3} distanceFalloff={1.2} intensity={2.2} color="#1a1a1a" halfRes />
          <SMAA />
        </EffectComposer>
      )}
    </Canvas>
  );
}
