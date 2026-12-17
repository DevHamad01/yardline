import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Width of an element, kept up to date. Charts draw in real pixels so text never stretches. */
export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    setWidth(Math.floor(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/** A clean axis maximum (1, 2, 2.5, 5 × 10ⁿ) at or above `v`. */
export function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/** Floating tooltip that follows the pointer inside a relatively positioned parent. */
export function Tooltip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-2.5 py-1.5 text-[11px] leading-snug whitespace-nowrap text-white shadow-lg" style={{ left: x, top: y - 8 }}>
      {children}
    </div>
  );
}

export const CHART = {
  grid: '#ECECE8',
  past: '#3A3A38',
  done: '#BDBDB8',
  now: '#FF6A00',
  text: '#6B6B67',
  ink: '#141414',
};
