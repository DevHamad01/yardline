import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { CameraControls } from '@react-three/drei';
import CameraControlsImpl from 'camera-controls';
import { DEPARTMENT_BY_ID, ROWS, departmentFocus, dockRow, rowView } from '@yardline/shared';
import { HOME, PANEL_OFFSET_PX, useUi, type CameraView } from '../store/ui';
import { useSelection } from '../store/selection';
import { locate } from '../lib/locate';
import { useWorld } from '../store/world';

/** Isometric-style direction: camera sits north-east of the target, ~39° above the ground. */
export const ISO_OFFSET = new THREE.Vector3(1, 1.15, -1).normalize().multiplyScalar(400);
const POLAR = Math.acos(ISO_OFFSET.y / ISO_OFFSET.length());

/** Camera offset for each view: the south-west view is the north-east one turned half a turn. */
const OFFSETS: Record<CameraView, THREE.Vector3> = {
  ne: ISO_OFFSET,
  sw: new THREE.Vector3(-ISO_OFFSET.x, ISO_OFFSET.y, -ISO_OFFSET.z),
};
/** screen-right direction projected on the ground, per view */
const screenRight = (view: CameraView) => new THREE.Vector3(0, 1, 0).cross(OFFSETS[view].clone().negate()).setY(0).normalize().negate();

const { ACTION } = CameraControlsImpl;

export function CameraRig() {
  const ref = useRef<CameraControls>(null);
  const focus = useUi((s) => s.focus);
  const zoomRequest = useUi((s) => s.zoomRequest);
  const department = useUi((s) => s.department);
  const view = useUi((s) => s.view);
  const viewRef = useRef(view);
  /** how far right (px) the last framing shifted the target, to clear the side panel */
  const shiftPx = useRef(HOME.offsetPx);

  /** Look at (x, y, z) from the current view, with the target shifted right by `offsetPx` at `zoom`. */
  const lookAt = (x: number, y: number, z: number, zoom: number, offsetPx: number, animate: boolean) => {
    const c = ref.current;
    if (!c) return;
    const v = viewRef.current;
    shiftPx.current = offsetPx;
    const shift = screenRight(v).multiplyScalar(offsetPx / zoom);
    const o = OFFSETS[v];
    c.setLookAt(x + shift.x + o.x, y + o.y, z + shift.z + o.z, x + shift.x, y, z + shift.z, animate);
    if (zoom !== c.camera.zoom) c.zoomTo(zoom, animate);
  };

  // initial framing
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    lookAt(HOME.x, 0, HOME.z, HOME.zoom, HOME.offsetPx, false);
    // the campus plus the city and countryside around it
    c.setBoundary(new THREE.Box3(new THREE.Vector3(-640, -5, -540), new THREE.Vector3(640, 20, 380)));
  }, []);

  // turning the view keeps the camera on the same spot of the yard
  useEffect(() => {
    const c = ref.current;
    if (!c || viewRef.current === view) return;
    const from = viewRef.current;
    viewRef.current = view;
    const t = c.getTarget(new THREE.Vector3());
    // the panel shift points the other way on screen once turned: move it across
    const k = shiftPx.current / c.camera.zoom;
    t.sub(screenRight(from).multiplyScalar(k)).add(screenRight(view).multiplyScalar(k));
    const o = OFFSETS[view];
    c.setLookAt(t.x + o.x, t.y + o.y, t.z + o.z, t.x, t.y, t.z, true);
  }, [view]);

  useEffect(() => {
    if (!focus || !ref.current) return;
    const c = ref.current;
    const zoom = focus.zoom ?? Math.max(c.camera.zoom, focus.minZoom ?? 0);
    // shift the look-at point right so the object lands left of centre, clear of the panel
    lookAt(focus.x, focus.y, focus.z, zoom, focus.offsetPx ?? 0, true);
  }, [focus]);

  // selecting something eases the camera to it
  const selected = useSelection((s) => s.selected);
  const focusOn = useUi((s) => s.focusOn);
  useEffect(() => {
    if (!selected) return;
    // a dock or a docked truck is only visible from the side its doors face
    const w = useWorld.getState();
    const dockId = selected.kind === 'dock' ? selected.id : selected.kind === 'truck' ? w.trucks[selected.id]?.dockId : null;
    if (dockId) {
      const want = rowView(dockRow(dockId) === ROWS.north ? 'north' : 'south');
      if (want !== viewRef.current) {
        viewRef.current = want;
        useUi.getState().setView(want);
      }
    }
    const p = locate(selected);
    if (p) focusOn({ x: p.x, y: 0, z: p.z }, { minZoom: selected.kind === 'container' || selected.kind === 'slot' ? 11 : 9, offsetPx: PANEL_OFFSET_PX });
  }, [selected, focusOn]);

  useEffect(() => {
    if (!zoomRequest || !ref.current) return;
    const c = ref.current;
    c.zoomTo(THREE.MathUtils.clamp(c.camera.zoom * zoomRequest.factor, 1.1, 40), true);
  }, [zoomRequest]);

  // department switch → fly to that department (the store has already turned the view to face it)
  useEffect(() => {
    if (department === 'all' || !DEPARTMENT_BY_ID.has(department)) return;
    viewRef.current = useUi.getState().view;
    const p = departmentFocus(department);
    const dep = DEPARTMENT_BY_ID.get(department)!;
    const wide = dep.building.maxX - dep.building.minX > 50;
    lookAt(p.x, 0, p.z, wide ? 7 : 8.5, PANEL_OFFSET_PX, true);
  }, [department]);

  return (
    <CameraControls
      ref={ref}
      makeDefault
      minZoom={1.1}
      maxZoom={40}
      minPolarAngle={POLAR}
      maxPolarAngle={POLAR}
      smoothTime={0.45}
      draggingSmoothTime={0.08}
      dollyToCursor
      mouseButtons={{ left: ACTION.TRUCK, middle: ACTION.TRUCK, right: ACTION.TRUCK, wheel: ACTION.ZOOM }}
      touches={{ one: ACTION.TOUCH_TRUCK, two: ACTION.TOUCH_ZOOM_TRUCK, three: ACTION.NONE }}
    />
  );
}
