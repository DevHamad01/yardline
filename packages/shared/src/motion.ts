/**
 * Motions: time-stamped animation scripts for trucks and forklifts.
 * The server builds them (MotionBuilder) and sends them with each event; the client samples
 * them (sampleMotion) every frame. Both use this file, so timing and paths always agree.
 */
import type { Vec2 } from './layout.ts';

export interface MotionPose {
  x: number;
  z: number;
  /** radians around Y; forward = (sin h, cos h) */
  heading: number;
  /** fork / spreader height (load bottom), metres */
  lift: number;
  /** side-loader boom extension, metres (heavy forklifts only) */
  shift: number;
}

export type MotionSegment =
  | { kind: 'move'; points: Vec2[]; reverse: boolean; length: number; durationMs: number }
  | { kind: 'turn'; to: number; durationMs: number }
  | { kind: 'lift'; to: number; durationMs: number }
  | { kind: 'shift'; to: number; durationMs: number }
  | { kind: 'wait'; durationMs: number };

export interface Motion {
  id: string;
  entityKind: 'truck' | 'forklift';
  entityId: string;
  /** server epoch ms */
  startAt: number;
  start: MotionPose;
  segments: MotionSegment[];
  durationMs: number;
  end: MotionPose;
}

export interface MotionProfile {
  speed: number; // m/s forward
  reverseSpeed: number; // m/s reverse
  turnRate: number; // rad/s for in-place turns
  liftSpeed: number; // m/s
  shiftSpeed: number; // m/s
  radius: number; // corner rounding radius, m
}

export const PROFILES = {
  truck: { speed: 6.5, reverseSpeed: 2.4, turnRate: 0.6, liftSpeed: 1, shiftSpeed: 1, radius: 7 },
  truckRoad: { speed: 12, reverseSpeed: 2.4, turnRate: 0.6, liftSpeed: 1, shiftSpeed: 1, radius: 7 },
  HEAVY: { speed: 3.4, reverseSpeed: 2, turnRate: 0.75, liftSpeed: 0.9, shiftSpeed: 1.1, radius: 3 },
  LIGHT: { speed: 3.8, reverseSpeed: 2.4, turnRate: 1.3, liftSpeed: 0.7, shiftSpeed: 1, radius: 1.6 },
} satisfies Record<string, MotionProfile>;

// ---- geometry helpers ------------------------------------------------------------------------

const TAU = Math.PI * 2;
export const headingOf = (dx: number, dz: number) => Math.atan2(dx, dz);
export const wrapAngle = (a: number) => {
  a = (a + Math.PI) % TAU;
  return (a < 0 ? a + TAU : a) - Math.PI;
};
export const angleDiff = (a: number, b: number) => wrapAngle(b - a);

function dist(a: Vec2, b: Vec2) {
  return Math.hypot(b.x - a.x, b.z - a.z);
}

/** Replace sharp corners with quadratic-Bezier arcs so vehicles turn smoothly. */
export function roundPath(points: Vec2[], radius: number, steps = 8): Vec2[] {
  if (points.length < 3 || radius <= 0) return points.slice();
  const out: Vec2[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1];
    const b = points[i];
    const c = points[i + 1];
    const lin = dist(a, b);
    const lout = dist(b, c);
    if (lin < 1e-6 || lout < 1e-6) continue;
    const ux = (b.x - a.x) / lin;
    const uz = (b.z - a.z) / lin;
    const vx = (c.x - b.x) / lout;
    const vz = (c.z - b.z) / lout;
    if (Math.abs(ux * vz - uz * vx) < 0.05 && ux * vx + uz * vz > 0) {
      out.push(b); // nearly straight
      continue;
    }
    const d = Math.min(radius, lin / 2, lout / 2);
    const p1 = { x: b.x - ux * d, z: b.z - uz * d };
    const p2 = { x: b.x + vx * d, z: b.z + vz * d };
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const m = 1 - t;
      out.push({ x: m * m * p1.x + 2 * m * t * b.x + t * t * p2.x, z: m * m * p1.z + 2 * m * t * b.z + t * t * p2.z });
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

export function pathLength(points: Vec2[]) {
  let l = 0;
  for (let i = 1; i < points.length; i++) l += dist(points[i - 1], points[i]);
  return l;
}

/** Point and travel direction at distance `d` along a polyline. */
export function pointAt(points: Vec2[], d: number): { x: number; z: number; dx: number; dz: number } {
  let acc = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    const seg = dist(a, b);
    if (seg < 1e-9) continue;
    if (acc + seg >= d || i === points.length - 1) {
      const t = Math.max(0, Math.min(1, (d - acc) / seg));
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, dx: (b.x - a.x) / seg, dz: (b.z - a.z) / seg };
    }
    acc += seg;
  }
  const p = points[points.length - 1];
  return { x: p.x, z: p.z, dx: 0, dz: 1 };
}

// ---- builder (server) ------------------------------------------------------------------------

export class MotionBuilder {
  pose: MotionPose;
  readonly start: MotionPose;
  readonly segments: MotionSegment[] = [];

  constructor(start: MotionPose, private profile: MotionProfile) {
    this.pose = { ...start };
    this.start = { ...start };
  }

  setProfile(p: MotionProfile) {
    this.profile = p;
    return this;
  }

  turn(to: number) {
    const delta = Math.abs(angleDiff(this.pose.heading, to));
    if (delta < 0.02) return this;
    this.segments.push({ kind: 'turn', to, durationMs: Math.round((delta / this.profile.turnRate) * 1000) + 150 });
    this.pose.heading = to;
    return this;
  }

  /** Drive through `points` (current position is the implicit start). */
  drive(points: Vec2[], opts: { reverse?: boolean; radius?: number; autoTurn?: boolean } = {}) {
    const reverse = !!opts.reverse;
    const raw = [{ x: this.pose.x, z: this.pose.z }, ...points].filter((p, i, a) => i === 0 || dist(a[i - 1], p) > 0.01);
    if (raw.length < 2) return this;
    const pts = roundPath(raw, opts.radius ?? this.profile.radius);
    const first = pointAt(pts, 0.01);
    const startHeading = headingOf(first.dx, first.dz) + (reverse ? Math.PI : 0);
    if (opts.autoTurn !== false) this.turn(wrapAngle(startHeading));
    const length = pathLength(pts);
    const speed = reverse ? this.profile.reverseSpeed : this.profile.speed;
    this.segments.push({ kind: 'move', points: pts, reverse, length, durationMs: Math.round((length / speed) * 1000) + 250 });
    const last = pointAt(pts, length);
    this.pose.x = last.x;
    this.pose.z = last.z;
    this.pose.heading = wrapAngle(headingOf(last.dx, last.dz) + (reverse ? Math.PI : 0));
    return this;
  }

  /** Turn to face `face`, then drive straight to `to` (forward or reverse, whichever matches). */
  straight(to: Vec2, face: number) {
    this.turn(wrapAngle(face));
    const dx = to.x - this.pose.x;
    const dz = to.z - this.pose.z;
    if (Math.hypot(dx, dz) < 0.05) return this;
    const forward = Math.sin(face) * dx + Math.cos(face) * dz >= 0;
    return this.drive([to], { reverse: !forward, autoTurn: false });
  }

  lift(to: number) {
    const d = Math.abs(to - this.pose.lift);
    if (d < 0.01) return this;
    this.segments.push({ kind: 'lift', to, durationMs: Math.round((d / this.profile.liftSpeed) * 1000) + 100 });
    this.pose.lift = to;
    return this;
  }

  shift(to: number) {
    const d = Math.abs(to - this.pose.shift);
    if (d < 0.01) return this;
    this.segments.push({ kind: 'shift', to, durationMs: Math.round((d / this.profile.shiftSpeed) * 1000) + 100 });
    this.pose.shift = to;
    return this;
  }

  wait(ms: number) {
    if (ms > 0) this.segments.push({ kind: 'wait', durationMs: ms });
    return this;
  }

  get durationMs() {
    return this.segments.reduce((s, x) => s + x.durationMs, 0);
  }

  build(meta: { id: string; entityKind: Motion['entityKind']; entityId: string; startAt: number }): Motion {
    return { ...meta, start: this.start, segments: this.segments, durationMs: this.durationMs, end: { ...this.pose } };
  }
}

// ---- sampler (client) ------------------------------------------------------------------------

/** Velocity profile: gentle start/stop on short moves, near-constant cruise on long ones. */
function ease(u: number, length: number) {
  const k = Math.min(1, Math.max(0.3, 10 / Math.max(length, 1)));
  return (1 - k) * u + k * (u - Math.sin(TAU * u) / TAU);
}
const smooth = (u: number) => u * u * (3 - 2 * u);

/** Pose of a motion at server time `now` (clamped to its start and end). */
export function sampleMotion(m: Motion, now: number): MotionPose & { done: boolean } {
  let t = now - m.startAt;
  const pose: MotionPose = { ...m.start };
  if (t <= 0) return { ...pose, done: false };
  for (const s of m.segments) {
    const within = t < s.durationMs;
    const u = within ? t / s.durationMs : 1;
    switch (s.kind) {
      case 'move': {
        const p = pointAt(s.points, ease(u, s.length) * s.length);
        pose.x = p.x;
        pose.z = p.z;
        pose.heading = wrapAngle(headingOf(p.dx, p.dz) + (s.reverse ? Math.PI : 0));
        break;
      }
      case 'turn':
        pose.heading = wrapAngle(pose.heading + angleDiff(pose.heading, s.to) * smooth(u));
        break;
      case 'lift':
        pose.lift = pose.lift + (s.to - pose.lift) * smooth(u);
        break;
      case 'shift':
        pose.shift = pose.shift + (s.to - pose.shift) * smooth(u);
        break;
      case 'wait':
        break;
    }
    if (within) return { ...pose, done: false };
    t -= s.durationMs;
  }
  return { ...m.end, done: true };
}
