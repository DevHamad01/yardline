import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { CameraControls } from '@react-three/drei';
import CameraControlsImpl from 'camera-controls';
import { DEPARTMENT_BY_ID, departmentFocus } from '@yardline/shared';
import { HOME, PANEL_OFFSET_PX, useUi } from '../store/ui';
import { useSelection } from '../store/selection';
import { locate } from '../lib/locate';

/** Isometric-style direction: camera sits north-east of the target, ~39° above the ground. */
export const ISO_OFFSET = new THREE.Vector3(1, 1.15, -1).normalize().multiplyScalar(400);
const AZIMUTH = Math.atan2(ISO_OFFSET.x, ISO_OFFSET.z);
const POLAR = Math.acos(ISO_OFFSET.y / ISO_OFFSET.length());

const { ACTION } = CameraControlsImpl;
/** screen-right direction projected on the ground */
const SCREEN_RIGHT = new THREE.Vector3(0, 1, 0).cross(ISO_OFFSET.clone().negate()).setY(0).normalize().negate();

export function CameraRig() {
  const ref = useRef<CameraControls>(null);
  const focus = useUi((s) => s.focus);
  const zoomRequest = useUi((s) => s.zoomRequest);
  const department = useUi((s) => s.department);

  // initial framing
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const shift = SCREEN_RIGHT.clone().multiplyScalar(HOME.offsetPx / HOME.zoom);
    const hx = HOME.x + shift.x;
    const hz = HOME.z + shift.z;
    c.setLookAt(hx + ISO_OFFSET.x, ISO_OFFSET.y, hz + ISO_OFFSET.z, hx, 0, hz, false);
    c.zoomTo(HOME.zoom, false);
    c.setBoundary(new THREE.Box3(new THREE.Vector3(-150, -5, -110), new THREE.Vector3(150, 20, 70)));
  }, []);

  useEffect(() => {
    if (!focus || !ref.current) return;
    const c = ref.current;
    const zoom = focus.zoom ?? Math.max(c.camera.zoom, focus.minZoom ?? 0);
    // shift the look-at point right so the object lands left of centre, clear of the panel
    const shift = SCREEN_RIGHT.clone().multiplyScalar((focus.offsetPx ?? 0) / zoom);
    const tx = focus.x + shift.x;
    const tz = focus.z + shift.z;
    c.setLookAt(tx + ISO_OFFSET.x, focus.y + ISO_OFFSET.y, tz + ISO_OFFSET.z, tx, focus.y, tz, true);
    if (zoom !== c.camera.zoom) c.zoomTo(zoom, true);
  }, [focus]);

  // selecting something eases the camera to it
  const selected = useSelection((s) => s.selected);
  const focusOn = useUi((s) => s.focusOn);
  useEffect(() => {
    if (!selected) return;
    const p = locate(selected);
    if (p) focusOn({ x: p.x, y: 0, z: p.z }, { minZoom: selected.kind === 'container' || selected.kind === 'slot' ? 11 : 9, offsetPx: PANEL_OFFSET_PX });
  }, [selected, focusOn]);

  useEffect(() => {
    if (!zoomRequest || !ref.current) return;
    const c = ref.current;
    c.zoomTo(THREE.MathUtils.clamp(c.camera.zoom * zoomRequest.factor, 2, 40), true);
  }, [zoomRequest]);

  // department switch → fly to that department (or back to the whole campus)
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    if (department === 'all' || !DEPARTMENT_BY_ID.has(department)) return;
    const p = departmentFocus(department);
    const zoom = department === 'cold' ? 9 : 7.5;
    const shift = SCREEN_RIGHT.clone().multiplyScalar(PANEL_OFFSET_PX / zoom);
    c.setLookAt(p.x + shift.x + ISO_OFFSET.x, ISO_OFFSET.y, p.z + shift.z + ISO_OFFSET.z, p.x + shift.x, 0, p.z + shift.z, true);
    c.zoomTo(zoom, true);
  }, [department]);

  return (
    <CameraControls
      ref={ref}
      makeDefault
      minZoom={2}
      maxZoom={40}
      minAzimuthAngle={AZIMUTH}
      maxAzimuthAngle={AZIMUTH}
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
