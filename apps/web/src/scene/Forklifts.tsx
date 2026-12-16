import { useMemo } from 'react';
import { Select } from '@react-three/postprocessing';
import { forkliftRestPose, type Container, type Forklift } from '@yardline/shared';
import { motionKey, useWorld } from '../store/world';
import { sameRef, useSelection } from '../store/selection';
import { cargoLook } from '../lib/poses';
import { registry } from '../lib/sceneRegistry';
import { ForkliftModel } from './models/ForkliftModel';
import { SideLoaderModel } from './models/SideLoaderModel';
import { useEntityEvents } from './useEntityEvents';
import { useMotionPlayer } from './useMotionPlayer';

function ForkliftEntity({ forklift, index, load }: { forklift: Forklift; index: number; load: Container | undefined }) {
  const ref = { kind: 'forklift' as const, id: forklift.id };
  const highlighted = useSelection((s) => sameRef(s.hovered, ref) || sameRef(s.selected, ref));
  const events = useEntityEvents('forklift', forklift.id);
  const motion = useWorld((s) => s.motions[motionKey('forklift', forklift.id)]);
  const { group, rig } = useMotionPlayer(motion, forkliftRestPose(forklift.kind, index));
  const look = useMemo(() => cargoLook(load), [load]);
  const Model = forklift.kind === 'HEAVY' ? SideLoaderModel : ForkliftModel;
  return (
    <group
      ref={(o) => {
        group.current = o;
        registry.set('forklift', forklift.id, o);
      }}
      {...events}
    >
      <Select enabled={highlighted}>
        <Model rig={rig} load={look} />
      </Select>
    </group>
  );
}

export function Forklifts() {
  const forklifts = useWorld((s) => s.forklifts);
  const containers = useWorld((s) => s.containers);
  return (
    <group>
      {Object.values(forklifts)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((f, i) => (
          <ForkliftEntity
            key={f.id}
            forklift={f}
            index={i}
            load={f.status === 'CARRYING' && f.containerId ? containers[f.containerId] : undefined}
          />
        ))}
    </group>
  );
}
