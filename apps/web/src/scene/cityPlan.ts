/**
 * Street plan of the scenery around the campus, shared by the city builder and the traffic.
 * The city sits north-west of the campus, north of the highway (ROAD_Z), with a suburb road
 * south of the highway. Street lines are centre lines, east to west and south to north.
 */
import { ROAD_Z } from '@yardline/shared';

export const STREET_W = 10;
/** north–south city streets, east (nearest the campus) to west */
export const CITY_X = [-210, -260, -310, -360, -410, -460, -510, -560];
/** east–west city streets, south (nearest the highway) to north */
export const CITY_Z = [-205, -255, -305, -355, -405, -455, -505];
/** the suburb road south of the highway */
export const SUBURB_Z = -132;
/** streets that join the highway from the city and the suburb */
export const CITY_LINKS_X = [CITY_X[0], CITY_X[CITY_X.length - 1]];
/** service road from the highway to the industrial estate */
export const ESTATE_ROAD_X = 250;

export interface Loop {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/**
 * Closed loops the ambient cars drive. Every loop runs the same way round, so where two loops
 * share a street their cars go in opposite directions, each on its own (left-hand) lane.
 */
export const TRAFFIC_LOOPS: Loop[] = (() => {
  const loops: Loop[] = [];
  const X = CITY_X;
  const Z = CITY_Z;
  const spans = (n: number) => {
    const out: [number, number][] = [];
    for (let a = 0; a < n - 1; a += 2) out.push([a, Math.min(a + 2, n - 1)]);
    return out;
  };
  for (const [xa, xb] of spans(X.length))
    for (const [za, zb] of spans(Z.length)) loops.push({ minX: X[xb], maxX: X[xa], minZ: Z[zb], maxZ: Z[za] });
  // strip between the city and the highway, and the suburb strip south of it
  loops.push({ minX: X[X.length - 1], maxX: X[0], minZ: Z[0], maxZ: ROAD_Z });
  loops.push({ minX: X[X.length - 1], maxX: X[0], minZ: ROAD_Z, maxZ: SUBURB_Z });
  return loops;
})();
