import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { create } from 'zustand';
import { useUi } from '../store/ui';

/**
 * Frame-rate meter for checking performance on a real machine: open the app with ?fps=1 or
 * press Shift+F. The probe runs inside the canvas and publishes twice a second; the readout
 * is plain DOM, so it costs nothing when hidden.
 */
interface Sample {
  fps: number;
  /** slowest frame in the last half second, ms */
  worstMs: number;
  calls: number;
  triangles: number;
}

export const useFpsSample = create<{ sample: Sample | null }>(() => ({ sample: null }));

export function FpsProbe() {
  const on = useUi((s) => s.fps);
  const gl = useThree((s) => s.gl);
  const acc = useRef({ frames: 0, time: 0, worst: 0, calls: 0, triangles: 0 }).current;

  // count every pass of a frame (scene, shadows, effects), not just the last one
  useEffect(() => {
    if (!on) {
      useFpsSample.setState({ sample: null });
      return;
    }
    gl.info.autoReset = false;
    return () => {
      gl.info.autoReset = true;
    };
  }, [on, gl]);

  useFrame((_, dt) => {
    if (!on) return;
    // runs before this frame renders: what the info holds now is the whole previous frame
    acc.calls = gl.info.render.calls;
    acc.triangles = gl.info.render.triangles;
    gl.info.reset();
    acc.frames++;
    acc.time += dt;
    acc.worst = Math.max(acc.worst, dt);
    if (acc.time < 0.5) return;
    useFpsSample.setState({
      sample: { fps: acc.frames / acc.time, worstMs: acc.worst * 1000, calls: acc.calls, triangles: acc.triangles },
    });
    acc.frames = 0;
    acc.time = 0;
    acc.worst = 0;
  });
  return null;
}

/** Shift+F toggles the meter anywhere outside a text field. */
export function useFpsShortcut() {
  const toggle = useUi((s) => s.toggleFps);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.shiftKey && (e.key === 'F' || e.key === 'f')) toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle]);
}

export function FpsReadout() {
  const on = useUi((s) => s.fps);
  const sample = useFpsSample((s) => s.sample);
  useFpsShortcut();
  if (!on) return null;
  const ok = sample ? sample.fps >= 55 : true;
  return (
    <div className="card pointer-events-none absolute bottom-[236px] left-3 z-30 px-3 py-2 font-mono text-[11px] leading-snug text-ink tabular-nums md:bottom-[250px] md:left-5">
      {sample ? (
        <>
          <div className="flex items-baseline gap-1.5">
            <span className={`h-1.5 w-1.5 self-center rounded-full ${ok ? 'bg-ink' : 'bg-brand'}`} />
            <span className="text-[15px] font-semibold">{Math.round(sample.fps)}</span> fps
            <span className="text-neutral-500">· worst {sample.worstMs.toFixed(0)} ms</span>
          </div>
          <div className="text-neutral-500">
            {sample.calls} draw calls · {(sample.triangles / 1000).toFixed(0)}k tris
          </div>
        </>
      ) : (
        'measuring…'
      )}
    </div>
  );
}
