import { Select } from '@react-three/postprocessing';
import type { Forklift } from '@yardline/shared';
import { useWorld } from '../store/world';
import { sameRef, useSelection } from '../store/selection';
import { forkliftHome } from '../lib/poses';
import { registry } from '../lib/sceneRegistry';
import { ForkliftModel } from './models/ForkliftModel';
import { useEntityEvents } from './useEntityEvents';

function ForkliftEntity({ forklift, index }: { forklift: Forklift; index: number }) {
  const ref = { kind: 'forklift' as const, id: forklift.id };
  const highlighted = useSelection((s) => sameRef(s.hovered, ref) || sameRef(s.selected, ref));
  const events = useEntityEvents('forklift', forklift.id);
  const p = forkliftHome(forklift, index);
  return (
    <group ref={(o) => registry.set('forklift', forklift.id, o)} position={[p.x, 0, p.z]} rotation={[0, p.heading, 0]} {...events}>
      <Select enabled={highlighted}>
        <ForkliftModel kind={forklift.kind} lift={0.2} />
      </Select>
    </group>
  );
}

export function Forklifts() {
  const forklifts = useWorld((s) => s.forklifts);
  return (
    <group>
      {Object.values(forklifts)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((f, i) => (
          <ForkliftEntity key={f.id} forklift={f} index={i} />
        ))}
    </group>
  );
}
