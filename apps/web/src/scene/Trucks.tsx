import { useMemo } from 'react';
import { useWorld } from '../store/world';
import { VISIBLE_TRUCK, colorOf, isReefer, sizeOf, truckPose } from '../lib/poses';
import { TruckModel } from './models/TruckModel';

export function Trucks() {
  const trucks = useWorld((s) => s.trucks);
  const containers = useWorld((s) => s.containers);
  const cargoByTruck = useMemo(() => {
    const m = new Map<string, (typeof containers)[string]>();
    for (const c of Object.values(containers)) if (c.truckId && c.type !== 'Pallet') m.set(c.truckId, c);
    return m;
  }, [containers]);

  return (
    <group>
      {Object.values(trucks)
        .filter((t) => VISIBLE_TRUCK.has(t.status))
        .map((t) => {
          const pose = truckPose(t);
          if (!pose) return null;
          const c = cargoByTruck.get(t.id);
          return (
            <group key={t.id} position={[pose.x, 0, pose.z]} rotation={[0, pose.heading, 0]}>
              <TruckModel type={t.type} cargo={c ? { size: sizeOf(c), reefer: isReefer(c), color: colorOf(c) } : null} />
            </group>
          );
        })}
    </group>
  );
}
