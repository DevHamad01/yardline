import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { CameraControls } from '@react-three/drei';
import CameraControlsImpl from 'camera-controls';
import { DEPARTMENT_BY_ID, departmentFocus } from '@yardline/shared';
import { HOME, useUi } from '../store/ui';

/** Isometric-style direction: camera sits north-east of the target, ~39° above the ground. */
export const ISO_OFFSET = new THREE.Vector3(1, 1.15, -1).normalize().multiplyScalar(400);
const AZIMUTH = Math.atan2(ISO_OFFSET.x, ISO_OFFSET.z);
const POLAR = Math.acos(ISO_OFFSET.y / ISO_OFFSET.length());

const { ACTION } = CameraControlsImpl;

export function CameraRig() {
  const ref = useRef<CameraControls>(null);
  const focus = useUi((s) => s.focus);
  const zoomRequest = useUi((s) => s.zoomRequest);
  const department = useUi((s) => s.department);

  // initial framing
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    c.setLookAt(HOME.x + ISO_OFFSET.x, ISO_OFFSET.y, HOME.z + ISO_OFFSET.z, HOME.x, 0, HOME.z, false);
    c.zoomTo(HOME.zoom, false);
    c.setBoundary(new THREE.Box3(new THREE.Vector3(-150, -5, -110), new THREE.Vector3(150, 20, 70)));
  }, []);

  useEffect(() => {
    if (!focus || !ref.current) return;
    const c = ref.current;
    c.setLookAt(focus.x + ISO_OFFSET.x, focus.y + ISO_OFFSET.y, focus.z + ISO_OFFSET.z, focus.x, focus.y, focus.z, true);
    if (focus.zoom) c.zoomTo(focus.zoom, true);
  }, [focus]);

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
    c.setLookAt(p.x + ISO_OFFSET.x, ISO_OFFSET.y, p.z + ISO_OFFSET.z, p.x, 0, p.z, true);
    c.zoomTo(department === 'cold' ? 9 : 7.5, true);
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
