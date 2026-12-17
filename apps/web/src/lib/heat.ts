import type { HeatmapMode } from '../store/ui';

/**
 * Sequential ramp for the storage heatmap: one hue (orange), light to dark, in discrete steps
 * (no gradient). Step 0 is an empty bay.
 */
export const HEAT_STEPS = ['#E6E6E2', '#FFDCC2', '#FFB27A', '#FF8A3D', '#FF6A00', '#C24600'] as const;

export const HEAT_LEGEND: Record<Exclude<HeatmapMode, 'off'>, string[]> = {
  fill: ['Empty', '≤ 25%', '≤ 50%', '≤ 75%', 'Almost full', 'Full'],
  dwell: ['Empty', '< 2 d', '2–5 d', '5–10 d', '10–15 d', '15 d +'],
};

/** Step index for a bay: `fill` is 0–1, `days` the age of its oldest item. */
export function heatStep(mode: Exclude<HeatmapMode, 'off'>, fill: number, days: number) {
  if (fill <= 0) return 0;
  if (mode === 'fill') return fill >= 1 ? 5 : fill > 0.75 ? 4 : fill > 0.5 ? 3 : fill > 0.25 ? 2 : 1;
  return days >= 15 ? 5 : days >= 10 ? 4 : days >= 5 ? 3 : days >= 2 ? 2 : 1;
}
