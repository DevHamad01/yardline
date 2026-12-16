import { useWorld } from '../store/world';
import { forkliftHome } from '../lib/poses';
import { ForkliftModel } from './models/ForkliftModel';

export function Forklifts() {
  const forklifts = useWorld((s) => s.forklifts);
  return (
    <group>
      {Object.values(forklifts)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((f, i) => {
          const p = forkliftHome(f, i);
          return (
            <group key={f.id} position={[p.x, 0, p.z]} rotation={[0, p.heading, 0]}>
              <ForkliftModel kind={f.kind} lift={0.2} />
            </group>
          );
        })}
    </group>
  );
}
