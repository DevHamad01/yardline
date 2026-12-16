/** How cargo looks in the scene. Vehicle poses live in @yardline/shared (routes.ts). */
import { CONTAINER_TYPE_SIZE, containerTints, type Container, type ContainerSize } from '@yardline/shared';

export const sizeOf = (c: Container): ContainerSize => CONTAINER_TYPE_SIZE[c.type];
export const isReefer = (c: Container) => c.type === '20ft Reefer';

/** Stable per-container colour: dry boxes get one of the orange tints, reefers are white, pallets neutral. */
export function colorOf(c: Container) {
  if (c.type === 'Pallet') return '#FFFFFF';
  if (isReefer(c)) return '#F3F3F0';
  let h = 0;
  for (let i = 0; i < c.id.length; i++) h = (h * 31 + c.id.charCodeAt(i)) >>> 0;
  return containerTints[h % containerTints.length];
}

export interface CargoLook {
  size: ContainerSize;
  reefer: boolean;
  color: string;
}

export const cargoLook = (c: Container | undefined | null): CargoLook | null =>
  c ? { size: sizeOf(c), reefer: isReefer(c), color: colorOf(c) } : null;
