import { useMemo } from 'react';
import { SLOT_BY_ID } from '@yardline/shared';
import { useWorld } from '../store/world';
import { colorOf, isReefer, sizeOf } from '../lib/poses';
import { CargoInstances, type CargoItem } from './CargoInstances';

/** Every container/pallet that is in a slot, rendered at that slot's position. */
export function StoredCargo() {
  const containers = useWorld((s) => s.containers);
  const items = useMemo<CargoItem[]>(() => {
    const out: CargoItem[] = [];
    for (const c of Object.values(containers)) {
      if (!c.slotId) continue;
      const slot = SLOT_BY_ID.get(c.slotId);
      if (!slot) continue;
      out.push({ id: c.id, size: sizeOf(c), reefer: isReefer(c), x: slot.position.x, y: slot.position.y, z: slot.position.z, color: colorOf(c) });
    }
    return out;
  }, [containers]);
  return <CargoInstances items={items} />;
}
