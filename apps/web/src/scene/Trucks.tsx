import { useMemo } from 'react';
import { Select } from '@react-three/postprocessing';
import { CONTAINER_TYPE_SIZE, VISIBLE_TRUCK_STATUSES, toMotionPose, truckRestPose, type Container, type Truck } from '@yardline/shared';
import { motionKey, useWorld } from '../store/world';
import { sameRef, useSelection } from '../store/selection';
import { cargoLook } from '../lib/poses';
import { registry } from '../lib/sceneRegistry';
import { TruckModel, type TruckVariant } from './models/TruckModel';
import { TruckLights } from './models/TruckLights';
import { useEntityEvents } from './useEntityEvents';
import { useMotionPlayer } from './useMotionPlayer';

const variantOf = (t: Truck): TruckVariant => (t.departmentId === 'pharma' ? 'reefer' : t.departmentId === 'hazmat' ? 'hazmat' : 'standard');

function TruckEntity({ truck, cargo }: { truck: Truck; cargo: Container | undefined }) {
  const ref = { kind: 'truck' as const, id: truck.id };
  const highlighted = useSelection((s) => sameRef(s.hovered, ref) || sameRef(s.selected, ref));
  const events = useEntityEvents('truck', truck.id);
  const motion = useWorld((s) => s.motions[motionKey('truck', truck.id)]);
  const rest = truckRestPose(truck);
  const { group, rig } = useMotionPlayer(motion, rest ? toMotionPose(rest) : null);
  const look = useMemo(() => cargoLook(cargo), [cargo]);
  return (
    <group
      ref={(o) => {
        group.current = o;
        registry.set('truck', truck.id, o);
      }}
      {...events}
    >
      <Select enabled={highlighted}>
        <TruckModel type={truck.type} variant={variantOf(truck)} cargo={look} rig={rig} />
      </Select>
      <TruckLights type={truck.type} target={group} />
    </group>
  );
}

export function Trucks() {
  const trucks = useWorld((s) => s.trucks);
  const containers = useWorld((s) => s.containers);
  const motions = useWorld((s) => s.motions);
  const cargoByTruck = useMemo(() => {
    const m = new Map<string, Container>();
    // pallets and cages ride inside box bodies; only containers and grain lots show on the vehicle
    for (const c of Object.values(containers)) if (c.truckId && CONTAINER_TYPE_SIZE[c.type] !== 'pallet' && c.status !== 'DELIVERED') m.set(c.truckId, c);
    return m;
  }, [containers]);

  return (
    <group>
      {Object.values(trucks)
        .filter((t) => VISIBLE_TRUCK_STATUSES.has(t.status) || motions[motionKey('truck', t.id)])
        .map((t) => (
          <TruckEntity key={t.id} truck={t} cargo={cargoByTruck.get(t.id)} />
        ))}
    </group>
  );
}
