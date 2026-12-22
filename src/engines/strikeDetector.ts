/**
 * AirBeat — Motion → Hit detection (pure, framework-free, unit-tested)
 *
 * Strike: a tracked point (fingertip / palm / virtual stick tip) entering or moving inside a pad
 *         with downward velocity above threshold. Velocity-sensitive. Segment sweep catches fast
 *         strokes that skip over thin bars between camera frames. Re-arms on rebound or pad change.
 * Shake:  direction reversals with enough speed inside shaker pads (maracas, shekere, ayoyotes…).
 * Scrape: continuous motion inside scraper pads emits grains at a speed-dependent rate (güiro…).
 * Clap:   both palms closing fast to touch (body percussion).
 * Stomp:  knee lifts then drops fast (pose tracking) → foot pedals (kick, hi-hat, surdo, huēhuētl…).
 *
 * © 2026 Igor Cedeno, Quintana Roo, Mexico. All Rights Reserved.
 */
import type { Gesture, Instrument, Kit, PadDef, Shape } from './percussionCatalog';
import { INSTRUMENTS } from './percussionCatalog';

export interface PadGeom {
  index: number;
  pad: PadDef;
  inst: Instrument;
  gesture: Gesture;
  kind: 'ellipse' | 'rect';
  cx: number;
  cy: number;
  /** visual half-extents in px */
  rx: number;
  ry: number;
  /** hit-test half-extents in px (slightly forgiving) */
  hrx: number;
  hry: number;
}

const SQUASH: Partial<Record<Shape, number>> = {
  drum: 0.8, handdrum: 0.8, tabla: 0.8, timpani: 0.78, taiko: 0.8, frame: 0.85, pot: 0.9, bucket: 0.8, talking: 0.8, cuica: 0.8,
  cymbal: 0.5, hihat: 0.5, bowl: 0.7,
};

/** Stage unit = height of the largest 16:9 box that fits → layouts stay proportional on any aspect */
export const stageUnit = (W: number, H: number) => Math.min((W * 9) / 16, H);

export function layoutPads(kit: Kit, W: number, H: number): { unit: number; geoms: PadGeom[] } {
  const unit = stageUnit(W, H);
  const geoms = kit.pads.map((pad, index) => {
    const inst = INSTRUMENTS[pad.inst];
    const cx = pad.x * W;
    const cy = pad.y * H;
    if (pad.w && pad.h) {
      const rx = (pad.w * unit) / 2;
      const ry = (pad.h * unit) / 2;
      return { index, pad, inst, gesture: inst.gesture, kind: 'rect' as const, cx, cy, rx, ry, hrx: rx * 1.06, hry: Math.max(ry, 0.045 * unit) * 1.1 };
    }
    const r = (pad.r ?? 0.1) * unit;
    const ry = r * (SQUASH[inst.shape] ?? 1);
    return { index, pad, inst, gesture: inst.gesture, kind: 'ellipse' as const, cx, cy, rx: r, ry, hrx: r * 1.07, hry: Math.max(ry, r * 0.78) * 1.07 };
  });
  return { unit, geoms };
}

export function contains(g: PadGeom, x: number, y: number): boolean {
  const dx = (x - g.cx) / g.hrx;
  const dy = (y - g.cy) / g.hry;
  if (g.kind === 'rect') return Math.abs(dx) <= 1 && Math.abs(dy) <= 1;
  return dx * dx + dy * dy <= 1;
}

/** Topmost pad (later pads are drawn above earlier ones) */
export function padAt(geoms: PadGeom[], x: number, y: number): PadGeom | null {
  for (let i = geoms.length - 1; i >= 0; i--) if (contains(geoms[i], x, y)) return geoms[i];
  return null;
}

/** Normalized in-pad position for zones & pitch-follow: r = 0 centre … 1 rim, x/y = 0..1 across the box */
export function relPos(g: PadGeom, x: number, y: number) {
  const dx = (x - g.cx) / g.rx;
  const dy = (y - g.cy) / g.ry;
  const r = g.kind === 'rect' ? Math.max(Math.abs(dx), Math.abs(dy)) : Math.sqrt(dx * dx + dy * dy);
  return { r: Math.min(1.2, r), x: Math.min(1, Math.max(0, (dx + 1) / 2)), y: Math.min(1, Math.max(0, (dy + 1) / 2)) };
}

export interface TrackPoint {
  id: string;
  x: number;
  y: number;
  t: number;
}

export type HitKind = 'strike' | 'shake' | 'scrape' | 'clap' | 'stomp' | 'touch' | 'key';

export interface HitEvent {
  geom: PadGeom;
  velocity: number;
  kind: HitKind;
  pointId: string;
  x: number;
  y: number;
}

interface PointState {
  x: number;
  y: number;
  t: number;
  vx: number;
  vy: number;
  armed: boolean;
  lastHit: number;
  lastHitPad: number;
  lastSign: number;
  peak: number;
  lastShake: number;
  lastGrain: number;
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class StrikeDetector {
  /** 0 (needs hard hits) … 1 (very light taps) */
  sensitivity = 0.6;
  private st = new Map<string, PointState>();

  get threshold() {
    return 1.7 - 1.3 * this.sensitivity; // stage-units per second
  }

  reset() {
    this.st.clear();
  }

  velocityFrom(speed: number) {
    const n = clamp((speed - this.threshold) / 2.8, 0, 1);
    return clamp(0.25 + 0.75 * Math.sqrt(n), 0.05, 1);
  }

  /** Current smoothed velocity of a point (stage units / s) – used for visuals */
  velocityOf(id: string) {
    const s = this.st.get(id);
    return s ? { vx: s.vx, vy: s.vy } : { vx: 0, vy: 0 };
  }

  update(points: TrackPoint[], geoms: PadGeom[], unit: number): HitEvent[] {
    const out: HitEvent[] = [];
    const thr = this.threshold;
    const now = points.length ? points[0].t : 0;

    for (const p of points) {
      const s = this.st.get(p.id);
      if (!s) {
        this.st.set(p.id, { x: p.x, y: p.y, t: p.t, vx: 0, vy: 0, armed: true, lastHit: -1e9, lastHitPad: -1, lastSign: 0, peak: 0, lastShake: -1e9, lastGrain: -1e9 });
        continue;
      }
      const dt = (p.t - s.t) / 1000;
      if (dt <= 0) continue;
      if (dt > 0.25) {
        // tracking gap → restart without firing
        Object.assign(s, { x: p.x, y: p.y, t: p.t, vx: 0, vy: 0, armed: true, lastSign: 0, peak: 0 });
        continue;
      }
      const rvx = (p.x - s.x) / unit / dt;
      const rvy = (p.y - s.y) / unit / dt;
      s.vx = s.vx * 0.45 + rvx * 0.55;
      s.vy = s.vy * 0.45 + rvy * 0.55;

      // Which pad are we in? Sweep the segment for fast strokes across thin pads.
      let g = padAt(geoms, p.x, p.y);
      let hx = p.x;
      let hy = p.y;
      if (!g) {
        for (const f of [0.75, 0.5, 0.25]) {
          const sx = s.x + (p.x - s.x) * f;
          const sy = s.y + (p.y - s.y) * f;
          const sg = padAt(geoms, sx, sy);
          if (sg && rvy > 0) {
            g = sg;
            hx = sx;
            hy = sy;
            break;
          }
        }
      }
      const padIdx = g ? g.index : -1;

      // re-arm on rebound (moving up) or after leaving the last struck pad
      if (!s.armed && (s.vy < -0.25 * thr || padIdx !== s.lastHitPad)) s.armed = true;

      if (g) {
        const speed = Math.hypot(rvx, rvy);
        const cooled = p.t - s.lastHit > 80;
        let struck = false;
        if (s.armed && cooled) {
          if (g.gesture === 'any') {
            struck = speed > thr * 1.05 && s.vy > -0.2 * thr;
            if (struck) out.push({ geom: g, velocity: this.velocityFrom(speed), kind: 'strike', pointId: p.id, x: hx, y: hy });
          } else {
            const need = g.gesture === 'scrape' ? thr * 1.5 : thr;
            struck = rvy > need && rvy > 0.6 * Math.abs(rvx) && s.vy > 0.35 * thr;
            if (struck) out.push({ geom: g, velocity: this.velocityFrom(rvy), kind: 'strike', pointId: p.id, x: hx, y: hy });
          }
          if (struck) {
            s.armed = false;
            s.lastHit = p.t;
            s.lastHitPad = g.index;
            s.lastShake = p.t;
            s.lastGrain = p.t;
          }
        }

        if (!struck && g.gesture === 'shake') {
          const dom = Math.abs(s.vx) > Math.abs(s.vy) ? s.vx : s.vy;
          const sign = Math.abs(dom) > 0.2 * thr ? Math.sign(dom) : 0;
          s.peak = Math.max(s.peak, Math.abs(dom));
          if (sign !== 0) {
            if (s.lastSign !== 0 && sign !== s.lastSign && s.peak > 0.55 * thr + 0.15 && p.t - s.lastShake > 70) {
              out.push({ geom: g, velocity: clamp(0.2 + s.peak / 3.2, 0.1, 1), kind: 'shake', pointId: p.id, x: p.x, y: p.y });
              s.lastShake = p.t;
              s.peak = 0;
            }
            s.lastSign = sign;
          }
        } else if (!struck && g.gesture === 'scrape') {
          const sp = Math.hypot(s.vx, s.vy);
          const interval = clamp(75 - sp * 18, 22, 75);
          if (sp > 0.25 + 0.35 * (1 - this.sensitivity) && p.t - s.lastGrain > interval) {
            out.push({ geom: g, velocity: clamp(0.25 + sp / 3, 0.1, 1), kind: 'scrape', pointId: p.id, x: p.x, y: p.y });
            s.lastGrain = p.t;
          }
        }
      } else {
        s.lastSign = 0;
        s.peak = 0;
      }

      s.x = p.x;
      s.y = p.y;
      s.t = p.t;
    }

    // forget points that disappeared
    for (const [id, s] of this.st) if (now - s.t > 400) this.st.delete(id);
    return out;
  }
}

/** Two palms closing fast to touch → clap */
export class ClapDetector {
  private prevD = -1;
  private prevT = 0;
  private armed = true;
  private lastFire = -1e9;

  update(a: { x: number; y: number } | null, b: { x: number; y: number } | null, t: number, unit: number): number | null {
    if (!a || !b) {
      this.prevD = -1;
      return null;
    }
    const d = Math.hypot(a.x - b.x, a.y - b.y) / unit;
    let fired: number | null = null;
    if (this.prevD >= 0) {
      const dt = (t - this.prevT) / 1000;
      if (dt > 0 && dt < 0.25) {
        const closing = (this.prevD - d) / dt;
        if (this.armed && d < 0.17 && closing > 0.7 && t - this.lastFire > 150) {
          fired = clamp(0.3 + (closing - 0.7) / 3, 0.2, 1);
          this.armed = false;
          this.lastFire = t;
        }
      }
    }
    if (d > 0.28) this.armed = true;
    this.prevD = d;
    this.prevT = t;
    return fired;
  }
}

/** Knee lift → fast drop = stomp (foot pedal) */
export class StompDetector {
  private st = new Map<string, { y: number; t: number; vy: number; armed: boolean; last: number }>();
  sensitivity = 0.6;

  update(id: string, y: number, t: number, unit: number): number | null {
    const s = this.st.get(id);
    if (!s) {
      this.st.set(id, { y, t, vy: 0, armed: false, last: -1e9 });
      return null;
    }
    const dt = (t - s.t) / 1000;
    if (dt <= 0) return null;
    if (dt > 0.3) {
      Object.assign(s, { y, t, vy: 0, armed: false });
      return null;
    }
    const rvy = (y - s.y) / unit / dt;
    s.vy = s.vy * 0.4 + rvy * 0.6;
    s.y = y;
    s.t = t;
    const up = -(0.5 - 0.3 * this.sensitivity);
    const down = 0.85 - 0.45 * this.sensitivity;
    if (s.vy < up) s.armed = true;
    if (s.armed && s.vy > down && t - s.last > 140) {
      s.armed = false;
      s.last = t;
      return clamp(0.35 + (s.vy - down) / 2.2, 0.2, 1);
    }
    return null;
  }

  reset() {
    this.st.clear();
  }
}
