import { Suspense, useEffect, useRef } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { EffectComposer, N8AO, Outline, SMAA, Selection } from '@react-three/postprocessing';
import { KernelSize } from 'postprocessing';
import { palette } from '@yardline/shared';
import { CameraRig, ISO_OFFSET } from './CameraRig';
import { Environment } from './Environment';
import { City } from './City';
import { HeatmapLayer } from './HeatmapLayer';
import { AlertMarkers } from './AlertMarkers';
import { useUi } from '../store/ui';
import { Traffic } from './Traffic';
import { DockDoors } from './DockDoors';
import { Workers } from './Workers';
import { FpsProbe } from './FpsMeter';
import { setDusk } from './models/materials';
import { Buildings } from './Buildings';
import { StaticMerge } from './StaticMerge';
import { StoredCargo } from './StoredCargo';
import { SiloFill } from './SiloFill';
import { Trucks } from './Trucks';
import { Forklifts } from './Forklifts';
import { HitAreas } from './HitAreas';
import { SelectionMarker } from './SelectionMarker';
import { useSelection } from '../store/selection';
import { CLICK_TOLERANCE_PX } from './useEntityEvents';
import { installDevtools } from '../lib/devtools';

const params = new URLSearchParams(location.search);
const AO = params.get('ao') !== '0';

/** Day: bright and neutral. Dusk: low warm sun, cool sky, lamps and windows lit. */
function Lights() {
  const dusk = useUi((st) => st.dusk);
  useEffect(() => setDusk(dusk), [dusk]);
  return (
    <>
      <color attach="background" args={[dusk ? '#26272A' : palette.paper]} />
      <hemisphereLight args={dusk ? ['#D4D8E0', '#4A4B50', 1.0] : ['#FFFFFF', '#D9D6CF', 1.35]} />
      <directionalLight
        position={[120, 170, -50]}
        color={dusk ? '#F4F6FA' : '#FFFFFF'}
        intensity={dusk ? 0.85 : 2.3}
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
  const heatmap = useUi((st) => st.heatmap);
  return (
    <group>
      {/* static scenery is batched into a few draw calls */}
      <StaticMerge>
        <Environment />
        <Buildings />
      </StaticMerge>
      {/* the city around the campus: scenery only, batched separately */}
      <City />
      <Traffic />
      <HitAreas />
      {heatmap === 'off' ? <StoredCargo /> : <HeatmapLayer />}
      <AlertMarkers />
      <SiloFill />
      <DockDoors />
      <Workers />
      <Trucks />
      <Forklifts />
      <SelectionMarker />
    </group>
  );
}

export function Scene() {
  const down = useRef<{ x: number; y: number } | null>(null);
  return (
    <Canvas
      orthographic
      shadows={{ type: THREE.PCFShadowMap }}
      dpr={[1, 2]}
      camera={{ position: [ISO_OFFSET.x, ISO_OFFSET.y, ISO_OFFSET.z], zoom: 4.6, near: 1, far: 2000 }}
      gl={{ antialias: false, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.0, powerPreference: 'high-performance' }}
      onCreated={(state) => {
        state.gl.setClearColor(palette.paper);
        installDevtools(state);
      }}
      onPointerDown={(e) => (down.current = { x: e.clientX, y: e.clientY })}
      onPointerMissed={(e) => {
        const d = down.current;
        // a click on empty ground clears the selection; a drag (pan) does not
        if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) <= CLICK_TOLERANCE_PX) useSelection.getState().select(null);
      }}
    >
      <Lights />
      <Selection>
        <Suspense fallback={null}>
          <Yard />
        </Suspense>
        <EffectComposer multisampling={0} enableNormalPass={false} autoClear={false}>
          {AO ? <N8AO aoRadius={3} distanceFalloff={1.2} intensity={2.2} color="#1a1a1a" halfRes /> : <></>}
          <Outline visibleEdgeColor={0xff6a00} hiddenEdgeColor={0xd94f00} edgeStrength={14} blur kernelSize={KernelSize.VERY_SMALL} xRay />
          <SMAA />
        </EffectComposer>
      </Selection>
      <CameraRig />
      <FpsProbe />
    </Canvas>
  );
}
