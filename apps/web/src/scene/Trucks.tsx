import { useMemo } from 'react';
import { Select } from '@react-three/postprocessing';
import type { Container, Truck } from '@yardline/shared';
import { useWorld } from '../store/world';
import { sameRef, useSelection } from '../store/selection';
import { VISIBLE_TRUCK, colorOf, isReefer, sizeOf, truckPose } from '../lib/poses';
import { registry } from '../lib/sceneRegistry';
import { TruckModel } from './models/TruckModel';
import { useEntityEvents } from './useEntityEvents';

function TruckEntity({ truck, cargo }: { truck: Truck; cargo: Container | undefined }) {
  const ref = { kind: 'truck' as const, id: truck.id };
  const highlighted = useSelection((s) => sameRef(s.hovered, ref) || sameRef(s.selected, ref));
  const events = useEntityEvents('truck', truck.id);
  const pose = truckPose(truck);
  if (!pose) return null;
  return (
    <group ref={(o) => registry.set('truck', truck.id, o)} position={[pose.x, 0, pose.z]} rotation={[0, pose.heading, 0]} {...events}>
      <Select enabled={highlighted}>
        <TruckModel type={truck.type} cargo={cargo ? { size: sizeOf(cargo), reefer: isReefer(cargo), color: colorOf(cargo) } : null} />
      </Select>
    </group>
  );
}

export function Trucks() {
  const trucks = useWorld((s) => s.trucks);
  const containers = useWorld((s) => s.containers);
  const cargoByTruck = useMemo(() => {
    const m = new Map<string, Container>();
    for (const c of Object.values(containers)) if (c.truckId && c.type !== 'Pallet') m.set(c.truckId, c);
    return m;
  }, [containers]);

  return (
    <group>
      {Object.values(trucks)
        .filter((t) => VISIBLE_TRUCK.has(t.status))
        .map((t) => (
          <TruckEntity key={t.id} truck={t} cargo={cargoByTruck.get(t.id)} />
        ))}
    </group>
  );
}
