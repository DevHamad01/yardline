/** How cargo looks in the scene. Vehicle poses live in @yardline/shared (routes.ts). */
import { CARGO_TYPES, CONTAINER_TYPE_SIZE, containerTints, type CargoLookKind, type Container, type ContainerSize } from '@yardline/shared';

export const sizeOf = (c: Container): ContainerSize => CONTAINER_TYPE_SIZE[c.type] ?? '20ft';
export const lookOf = (c: Container): CargoLookKind => CARGO_TYPES[c.type]?.look ?? 'container';
export const isReefer = (c: Container) => lookOf(c) === 'reefer';

const hash = (s: string) => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
};

const EMPTY_TINTS = ['#D6D6D2', '#CACAC6', '#BFBFBB'];
/** bonded containers read by customs state: dark while held, orange in inspection, pale once cleared */
const CUSTOMS_COLOR = { HELD: '#4A4A47', INSPECTION: '#FF6A00', CLEARED: '#FFB27A' } as const;

/** Stable per-container colour. Instance colours multiply each model's own shading. */
export function colorOf(c: Container) {
  switch (lookOf(c)) {
    case 'reefer':
      return '#F3F3F0';
    case 'empty':
      return EMPTY_TINTS[hash(c.id) % EMPTY_TINTS.length];
    case 'bonded':
      return CUSTOMS_COLOR[c.customs ?? 'HELD'];
    case 'container':
      return containerTints[hash(c.id) % containerTints.length];
    default:
      return '#FFFFFF';
  }
}

export interface CargoLook {
  look: CargoLookKind;
  size: ContainerSize;
  reefer: boolean;
  color: string;
}

export const cargoLook = (c: Container | undefined | null): CargoLook | null =>
  c ? { look: lookOf(c), size: sizeOf(c), reefer: isReefer(c), color: colorOf(c) } : null;
