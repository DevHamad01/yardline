import { Suspense } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { EffectComposer, N8AO, SMAA } from '@react-three/postprocessing';
import { palette } from '@yardline/shared';
import { CameraRig, ISO_OFFSET } from './CameraRig';
import { Environment } from './Environment';
import { Buildings } from './Buildings';
import { StoredCargo } from './StoredCargo';
import { Trucks } from './Trucks';
import { Forklifts } from './Forklifts';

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
  return (
    <group>
      <Environment />
      <Buildings />
      <StoredCargo />
      <Trucks />
      <Forklifts />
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
