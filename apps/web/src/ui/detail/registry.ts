import type { ComponentType } from 'react';
import type { EntityKind } from '@yardline/shared';
import { ContainerDetail } from './ContainerDetail';
import { TruckDetail } from './TruckDetail';
import { DockDetail } from './DockDetail';
import { SlotDetail } from './SlotDetail';
import { ForkliftDetail } from './ForkliftDetail';

/**
 * One detail view per entity kind. To support a new kind: add it to EntityKind in
 * @yardline/shared, write a component taking `{ id }`, and register it here.
 */
export const DETAIL_VIEWS: Record<EntityKind, ComponentType<{ id: string }>> = {
  container: ContainerDetail,
  truck: TruckDetail,
  dock: DockDetail,
  slot: SlotDetail,
  forklift: ForkliftDetail,
};
