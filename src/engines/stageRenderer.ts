/**
 * AirBeat — Stage renderer (Canvas 2D)
 * Procedurally paints every instrument (drum heads, cymbals, gongs, bars, slit drums, shakers, pans…),
 * hit flashes & ripples, Rhythm-Coach approach rings, tracked hands / virtual sticks, and knees.
 *
 * © 2026 Igor Cedeno, Quintana Roo, Mexico. All Rights Reserved.
 */
import type { Kit } from './percussionCatalog';
import { INSTRUMENTS } from './percussionCatalog';
import type { PadGeom } from './strikeDetector';
import type { P2, StrikeMode } from './motionTracker';

export interface Ripple {
  t0: number;
  x: number;
  y: number;
  vel: number;
  color: string;
}

export interface FloatText {
  t0: number;
  x: number;
  y: number;
  text: string;
  color: string;
}

export interface HandViz {
  label: 'Left' | 'Right';
  landmarks: P2[];
  tips: Array<{ tip: P2; base: P2 | null }>;
  trails: P2[][];
}

export interface Approach {
  geomIndex: number;
  zoneInst?: string;
  dt: number;
}

export interface RenderState {
  W: number;
  H: number;
  unit: number;
  kit: Kit;
  geoms: PadGeom[];
  flash: number[];
  ripples: Ripple[];
  floats: FloatText[];
  video: HTMLVideoElement | null;
  mirrored: boolean;
  camMode: 'show' | 'dim' | 'hide';
  hands: HandViz[];
  knees: P2[];
  mode: StrikeMode;
  keys: string[];
  names: string[];
  approach: Approach[];
  now: number;
  zoneLabel: (inst: string) => string;
  hint?: string;
}

const HAND_LINKS = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];
const HAND_COLOR = { Left: '#22d3ee', Right: '#fb923c' };
const JINGLE_INSTS = new Set(['pandeiro', 'riq', 'riqShake', 'daf', 'tambourine', 'kanjira']);

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function shade(hex: string, amt: number, alpha = 1): string {
  const [r, g, b] = hexToRgb(hex);
  const f = (c: number) => Math.round(amt >= 0 ? c + (255 - c) * amt : c * (1 + amt));
  return `rgba(${f(r)},${f(g)},${f(b)},${alpha})`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function ellipse(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number) {
  ctx.beginPath();
  ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
}

// ───────────────────────────── instrument painters ─────────────────────────────
function drumTop(ctx: CanvasRenderingContext2D, g: PadGeom, shell: string, opts: { skin?: string; depth?: number; lugs?: number; spot?: 'center' | 'offset'; tacks?: boolean; cords?: boolean; copper?: boolean; jingles?: boolean } = {}) {
  const { cx, cy, rx, ry } = g;
  const depth = (opts.depth ?? 0.45) * ry;
  // shell side
  if (depth > 0) {
    const sg = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
    sg.addColorStop(0, shade(shell, -0.45));
    sg.addColorStop(0.35, shade(shell, 0.15));
    sg.addColorStop(0.65, shell);
    sg.addColorStop(1, shade(shell, -0.5));
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(cx - rx, cy);
    ctx.lineTo(cx - rx * (opts.copper ? 0.7 : 1), cy + depth);
    ctx.ellipse(cx, cy + depth, rx * (opts.copper ? 0.7 : 1), ry * (opts.copper ? 0.7 : 1), 0, Math.PI, 0, true);
    ctx.lineTo(cx + rx, cy);
    ctx.closePath();
    ctx.fill();
  }
  // rim
  ellipse(ctx, cx, cy, rx, ry);
  ctx.fillStyle = shade(shell, -0.35);
  ctx.fill();
  // head
  const skin = opts.skin ?? '#f5f0e6';
  const hg = ctx.createRadialGradient(cx - rx * 0.25, cy - ry * 0.35, rx * 0.05, cx, cy, rx);
  hg.addColorStop(0, shade(skin, 0.4, 0.97));
  hg.addColorStop(0.7, shade(skin, 0, 0.93));
  hg.addColorStop(1, shade(skin, -0.25, 0.93));
  ellipse(ctx, cx, cy, rx * 0.92, ry * 0.92);
  ctx.fillStyle = hg;
  ctx.fill();
  ctx.lineWidth = Math.max(1.5, rx * 0.05);
  ctx.strokeStyle = shade(shell, -0.2);
  ctx.stroke();
  if (opts.spot) {
    const ox = opts.spot === 'offset' ? rx * 0.18 : 0;
    ellipse(ctx, cx + ox, cy, rx * 0.36, ry * 0.36);
    const sp = ctx.createRadialGradient(cx + ox - rx * 0.1, cy - ry * 0.1, 1, cx + ox, cy, rx * 0.36);
    sp.addColorStop(0, '#3f3f46');
    sp.addColorStop(1, '#09090b');
    ctx.fillStyle = sp;
    ctx.fill();
  }
  const lugs = opts.lugs ?? 0;
  for (let i = 0; i < lugs; i++) {
    const a = (i / lugs) * Math.PI * 2;
    const lx = cx + Math.cos(a) * rx * 0.96;
    const ly = cy + Math.sin(a) * ry * 0.96;
    ctx.fillStyle = '#e5e7eb';
    ctx.beginPath();
    ctx.arc(lx, ly, Math.max(1.5, rx * 0.04), 0, Math.PI * 2);
    ctx.fill();
  }
  if (opts.tacks) {
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * rx * 0.97, cy + Math.sin(a) * ry * 0.97, Math.max(1, rx * 0.022), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (opts.cords) {
    ctx.strokeStyle = 'rgba(120,53,15,0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI;
      const x = cx + Math.cos(a) * rx * 0.98;
      ctx.moveTo(x, cy + Math.sin(a) * ry * 0.98);
      ctx.lineTo(x + (i % 2 ? 4 : -4), cy + depth + ry * 0.4);
    }
    ctx.stroke();
  }
  if (opts.jingles) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const jx = cx + Math.cos(a) * rx * 1.0;
      const jy = cy + Math.sin(a) * ry * 1.0;
      const jg = ctx.createRadialGradient(jx - 1, jy - 1, 0, jx, jy, rx * 0.09);
      jg.addColorStop(0, '#fffbeb');
      jg.addColorStop(1, '#a16207');
      ctx.fillStyle = jg;
      ellipse(ctx, jx, jy, rx * 0.09, ry * 0.07);
      ctx.fill();
    }
  }
}

function cymbal(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: string) {
  const g = ctx.createRadialGradient(cx - rx * 0.2, cy - ry * 0.3, rx * 0.05, cx, cy, rx);
  g.addColorStop(0, '#fff7d6');
  g.addColorStop(0.25, shade(color, 0.35));
  g.addColorStop(0.75, color);
  g.addColorStop(1, shade(color, -0.4));
  ellipse(ctx, cx, cy, rx, ry);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = shade(color, -0.5, 0.5);
  ctx.lineWidth = 1;
  for (let k = 0.3; k < 1; k += 0.14) {
    ellipse(ctx, cx, cy, rx * k, ry * k);
    ctx.stroke();
  }
  ellipse(ctx, cx, cy, rx * 0.2, ry * 0.2);
  ctx.fillStyle = shade(color, 0.45);
  ctx.fill();
  ctx.fillStyle = '#18181b';
  ellipse(ctx, cx, cy, rx * 0.035, ry * 0.05);
  ctx.fill();
}

function gong(ctx: CanvasRenderingContext2D, g: PadGeom, color: string) {
  const { cx, cy, rx } = g;
  ctx.strokeStyle = 'rgba(250,204,21,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.5, cy - rx * 0.87);
  ctx.lineTo(cx - rx * 0.3, cy - rx * 1.25);
  ctx.moveTo(cx + rx * 0.5, cy - rx * 0.87);
  ctx.lineTo(cx + rx * 0.3, cy - rx * 1.25);
  ctx.stroke();
  const gr = ctx.createRadialGradient(cx - rx * 0.3, cy - rx * 0.3, rx * 0.05, cx, cy, rx);
  gr.addColorStop(0, '#fde68a');
  gr.addColorStop(0.6, color);
  gr.addColorStop(1, shade(color, -0.55));
  ctx.beginPath();
  ctx.arc(cx, cy, rx, 0, Math.PI * 2);
  ctx.fillStyle = gr;
  ctx.fill();
  ctx.lineWidth = rx * 0.07;
  ctx.strokeStyle = shade(color, -0.4);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, rx * 0.3, 0, Math.PI * 2);
  ctx.fillStyle = shade(color, 0.3);
  ctx.fill();
}

function bar(ctx: CanvasRenderingContext2D, g: PadGeom, color: string, metal: boolean) {
  const x = g.cx - g.rx;
  const y = g.cy - g.ry;
  const w = g.rx * 2;
  const h = g.ry * 2;
  const gr = ctx.createLinearGradient(x, 0, x + w, 0);
  if (metal) {
    gr.addColorStop(0, '#64748b');
    gr.addColorStop(0.35, '#f1f5f9');
    gr.addColorStop(0.6, '#cbd5e1');
    gr.addColorStop(1, '#475569');
  } else {
    gr.addColorStop(0, shade(color, -0.45));
    gr.addColorStop(0.4, shade(color, 0.2));
    gr.addColorStop(1, shade(color, -0.35));
  }
  roundRect(ctx, x, y, w, h, Math.min(w, h) * 0.18);
  ctx.fillStyle = gr;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (!metal) {
    ctx.strokeStyle = shade(color, -0.55, 0.35);
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(x + (w * i) / 4, y + 4);
      ctx.bezierCurveTo(x + (w * i) / 4 + 2, y + h * 0.4, x + (w * i) / 4 - 2, y + h * 0.6, x + (w * i) / 4, y + h - 4);
      ctx.stroke();
    }
  }
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  for (const f of [0.22, 0.78]) {
    ctx.beginPath();
    ctx.arc(g.cx, y + h * f, Math.max(1.5, w * 0.06), 0, Math.PI * 2);
    ctx.fill();
  }
}

function box(ctx: CanvasRenderingContext2D, g: PadGeom, color: string, kind: 'block' | 'slit' | 'cajon' | 'pad' | 'scraper' | 'washboard' | 'rainstick' | 'tine' | 'chime') {
  const x = g.cx - g.rx;
  const y = g.cy - g.ry;
  const w = g.rx * 2;
  const h = g.ry * 2;
  if (kind === 'pad') {
    roundRect(ctx, x, y, w, h, Math.min(w, h) * 0.16);
    const pg = ctx.createLinearGradient(x, y, x, y + h);
    pg.addColorStop(0, 'rgba(24,24,27,0.85)');
    pg.addColorStop(1, 'rgba(9,9,11,0.9)');
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = shade(color, 0, 0.9);
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.shadowBlur = 0;
    return;
  }
  if (kind === 'chime') {
    const cg = ctx.createLinearGradient(x, 0, x + w, 0);
    cg.addColorStop(0, '#78716c');
    cg.addColorStop(0.4, '#fafaf9');
    cg.addColorStop(1, '#57534e');
    roundRect(ctx, x, y, w, h, w * 0.5);
    ctx.fillStyle = cg;
    ctx.fill();
    ctx.fillStyle = '#a8a29e';
    roundRect(ctx, x - w * 0.1, y, w * 1.2, h * 0.07, 3);
    ctx.fill();
    return;
  }
  if (kind === 'tine') {
    const tg = ctx.createLinearGradient(x, 0, x + w, 0);
    tg.addColorStop(0, '#71717a');
    tg.addColorStop(0.5, '#fafafa');
    tg.addColorStop(1, '#52525b');
    roundRect(ctx, x + w * 0.12, y, w * 0.76, h, w * 0.38);
    ctx.fillStyle = tg;
    ctx.fill();
    return;
  }
  const wood = ctx.createLinearGradient(x, y, x, y + h);
  wood.addColorStop(0, shade(color, 0.25));
  wood.addColorStop(0.5, color);
  wood.addColorStop(1, shade(color, -0.45));
  roundRect(ctx, x, y, w, h, kind === 'rainstick' ? h / 2 : Math.min(w, h) * 0.22);
  ctx.fillStyle = wood;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = Math.max(1.5, h * 0.06);
  if (kind === 'block') {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.15, g.cy + h * 0.18);
    ctx.lineTo(x + w * 0.85, g.cy + h * 0.18);
    ctx.stroke();
  } else if (kind === 'slit') {
    ctx.beginPath();
    ctx.moveTo(x + w * 0.1, g.cy);
    ctx.lineTo(x + w * 0.9, g.cy);
    ctx.moveTo(g.cx, g.cy - h * 0.3);
    ctx.lineTo(g.cx, g.cy + h * 0.3);
    ctx.moveTo(x + w * 0.1, g.cy - h * 0.25);
    ctx.lineTo(x + w * 0.1, g.cy + h * 0.25);
    ctx.moveTo(x + w * 0.9, g.cy - h * 0.25);
    ctx.lineTo(x + w * 0.9, g.cy + h * 0.25);
    ctx.stroke();
  } else if (kind === 'cajon') {
    ctx.lineWidth = 1;
    roundRect(ctx, x + w * 0.08, y + h * 0.05, w * 0.84, h * 0.9, 6);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.arc(g.cx, y + h * 0.72, Math.min(w, h) * 0.12, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'scraper' || kind === 'washboard') {
    ctx.lineWidth = 1.2;
    const n = kind === 'washboard' ? Math.floor(h / 5) : Math.floor(w / 6);
    ctx.beginPath();
    for (let i = 1; i < n; i++) {
      if (kind === 'washboard') {
        ctx.moveTo(x + 4, y + (h * i) / n);
        ctx.lineTo(x + w - 4, y + (h * i) / n);
      } else {
        ctx.moveTo(x + (w * i) / n, y + h * 0.15);
        ctx.lineTo(x + (w * i) / n, y + h * 0.85);
      }
    }
    ctx.stroke();
  } else if (kind === 'rainstick') {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    for (let i = 0; i < 14; i++) {
      ctx.beginPath();
      ctx.arc(x + ((i + 0.5) / 14) * w, g.cy + (i % 2 ? -1 : 1) * h * 0.18, Math.max(1, h * 0.08), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function special(ctx: CanvasRenderingContext2D, g: PadGeom, color: string, shape: string, icon?: string) {
  const { cx, cy, rx } = g;
  switch (shape) {
    case 'shaker': {
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = rx * 0.18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx, cy + rx * 0.4);
      ctx.lineTo(cx + rx * 0.15, cy + rx * 1.05);
      ctx.stroke();
      const sg = ctx.createRadialGradient(cx - rx * 0.25, cy - rx * 0.4, rx * 0.05, cx, cy - rx * 0.1, rx * 0.75);
      sg.addColorStop(0, shade(color, 0.5));
      sg.addColorStop(1, shade(color, -0.35));
      ellipse(ctx, cx, cy - rx * 0.1, rx * 0.62, rx * 0.72);
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.5;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.ellipse(cx + i * rx * 0.18, cy - rx * 0.1, rx * 0.1, rx * 0.6, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      break;
    }
    case 'bell': {
      const bg = ctx.createLinearGradient(cx - rx, 0, cx + rx, 0);
      bg.addColorStop(0, shade(color, -0.5));
      bg.addColorStop(0.4, shade(color, 0.5));
      bg.addColorStop(1, shade(color, -0.4));
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.35, cy - rx * 0.8);
      ctx.lineTo(cx + rx * 0.35, cy - rx * 0.8);
      ctx.lineTo(cx + rx * 0.8, cy + rx * 0.8);
      ctx.lineTo(cx - rx * 0.8, cy + rx * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      ellipse(ctx, cx, cy + rx * 0.8, rx * 0.8, rx * 0.18);
      ctx.fill();
      break;
    }
    case 'triangle': {
      ctx.strokeStyle = '#e5e7eb';
      ctx.lineWidth = Math.max(3, rx * 0.12);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.15, cy - rx * 0.85);
      ctx.lineTo(cx - rx * 0.85, cy + rx * 0.7);
      ctx.lineTo(cx + rx * 0.85, cy + rx * 0.7);
      ctx.lineTo(cx + rx * 0.1, cy - rx * 0.75);
      ctx.stroke();
      break;
    }
    case 'shell': {
      const sg = ctx.createRadialGradient(cx - rx * 0.3, cy - rx * 0.3, 1, cx, cy, rx);
      sg.addColorStop(0, '#a3e635');
      sg.addColorStop(1, '#365314');
      ellipse(ctx, cx, cy, rx, rx * 0.8);
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,30,5,0.8)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * rx * 0.3, cy + Math.sin(a) * rx * 0.25);
        ctx.lineTo(cx + Math.cos(a) * rx * 0.95, cy + Math.sin(a) * rx * 0.76);
        ctx.stroke();
      }
      ellipse(ctx, cx, cy, rx * 0.3, rx * 0.25);
      ctx.stroke();
      break;
    }
    case 'jawbone': {
      ctx.strokeStyle = shade(color, -0.1);
      ctx.lineWidth = rx * 0.32;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.8, cy - rx * 0.6);
      ctx.quadraticCurveTo(cx - rx * 0.2, cy + rx * 0.9, cx + rx * 0.85, cy + rx * 0.2);
      ctx.stroke();
      ctx.fillStyle = '#fafaf9';
      for (let i = 0; i < 7; i++) {
        const tt = 0.25 + i * 0.1;
        const px = (1 - tt) * (1 - tt) * (cx - rx * 0.8) + 2 * (1 - tt) * tt * (cx - rx * 0.2) + tt * tt * (cx + rx * 0.85);
        const py = (1 - tt) * (1 - tt) * (cy - rx * 0.6) + 2 * (1 - tt) * tt * (cy + rx * 0.9) + tt * tt * (cy + rx * 0.2);
        ctx.fillRect(px - 2, py - rx * 0.3, 4, rx * 0.18);
      }
      break;
    }
    case 'whistle': {
      ctx.fillStyle = color;
      roundRect(ctx, cx - rx * 0.9, cy - rx * 0.35, rx * 1.4, rx * 0.7, rx * 0.3);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + rx * 0.35, cy + rx * 0.1, rx * 0.55, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#18181b';
      ctx.fillRect(cx - rx * 0.2, cy - rx * 0.35, rx * 0.25, rx * 0.2);
      break;
    }
    case 'castanets': {
      for (const s of [-1, 1]) {
        const cg = ctx.createRadialGradient(cx + s * rx * 0.3, cy - rx * 0.2, 1, cx + s * rx * 0.3, cy, rx * 0.7);
        cg.addColorStop(0, shade(color, 0.4));
        cg.addColorStop(1, shade(color, -0.4));
        ctx.fillStyle = cg;
        ellipse(ctx, cx + s * rx * 0.32, cy, rx * 0.55, rx * 0.75);
        ctx.fill();
      }
      break;
    }
    case 'body': {
      const bg = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx);
      bg.addColorStop(0, shade(color, 0.1, 0.55));
      bg.addColorStop(1, shade(color, -0.4, 0.25));
      ctx.beginPath();
      ctx.arc(cx, cy, rx, 0, Math.PI * 2);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = shade(color, 0.2, 0.9);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      if (icon) {
        ctx.font = `${Math.round(rx * 0.9)}px system-ui, "Apple Color Emoji", "Segoe UI Emoji"`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(icon, cx, cy + 2);
      }
      break;
    }
    case 'pan': {
      const pg = ctx.createRadialGradient(cx - rx * 0.3, cy - rx * 0.3, 1, cx, cy, rx);
      pg.addColorStop(0, '#f8fafc');
      pg.addColorStop(0.7, '#94a3b8');
      pg.addColorStop(1, '#334155');
      ellipse(ctx, cx, cy, rx, g.ry);
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.6)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
    }
    case 'pot': {
      const pg = ctx.createRadialGradient(cx - rx * 0.35, cy - rx * 0.35, rx * 0.1, cx, cy, rx);
      pg.addColorStop(0, shade(color, 0.35));
      pg.addColorStop(1, shade(color, -0.5));
      ellipse(ctx, cx, cy, rx, g.ry);
      ctx.fillStyle = pg;
      ctx.fill();
      ellipse(ctx, cx, cy - g.ry * 0.15, rx * 0.32, g.ry * 0.26);
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fill();
      break;
    }
    case 'bowl': {
      ctx.fillStyle = shade(color, -0.4);
      ctx.beginPath();
      ctx.ellipse(g.cx, g.cy, rx, g.ry, 0, 0, Math.PI);
      ctx.lineTo(g.cx - rx * 0.6, g.cy + g.ry * 1.6);
      ctx.fill();
      cymbal(ctx, cx, cy, rx, g.ry, color);
      ellipse(ctx, cx, cy, rx * 0.78, g.ry * 0.7);
      ctx.fillStyle = shade(color, -0.55, 0.85);
      ctx.fill();
      break;
    }
    case 'kick': {
      const kg = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx);
      kg.addColorStop(0, '#27272a');
      kg.addColorStop(0.85, '#18181b');
      kg.addColorStop(1, shade(color, -0.2));
      ctx.beginPath();
      ctx.arc(cx, cy, rx, 0, Math.PI * 2);
      ctx.fillStyle = kg;
      ctx.fill();
      ctx.lineWidth = rx * 0.1;
      ctx.strokeStyle = color;
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.beginPath();
      ctx.arc(cx, cy, rx * 0.55, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = `700 ${Math.round(rx * 0.26)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillText(icon ?? 'AirBeat', cx, cy);
      break;
    }
  }
}

function paintPad(ctx: CanvasRenderingContext2D, g: PadGeom) {
  const inst = g.inst;
  const c = inst.color;
  switch (inst.shape) {
    case 'drum':
      return drumTop(ctx, g, c, { lugs: 8 });
    case 'handdrum':
      return drumTop(ctx, g, c, { skin: '#e8d3b0', depth: 0.7 });
    case 'tabla':
      return drumTop(ctx, g, c, { skin: '#eadbc4', spot: inst.id.startsWith('bayan') ? 'offset' : 'center', depth: 0.5, cords: true });
    case 'timpani':
      return drumTop(ctx, g, c, { skin: '#f4efe6', depth: 0.9, copper: true, lugs: 8 });
    case 'taiko':
      return drumTop(ctx, g, c, { skin: '#efe2c8', depth: 0.6, tacks: true });
    case 'frame':
      return drumTop(ctx, g, c, { skin: '#efe2c8', depth: 0.12, jingles: JINGLE_INSTS.has(inst.id) });
    case 'talking':
      return drumTop(ctx, g, c, { skin: '#e7cfa6', depth: 0.6, cords: true });
    case 'cuica':
      drumTop(ctx, g, c, { skin: '#f1e6d0', lugs: 6 });
      ctx.fillStyle = '#78350f';
      ellipse(ctx, g.cx, g.cy, g.rx * 0.08, g.ry * 0.08);
      ctx.fill();
      return;
    case 'bucket':
      return drumTop(ctx, g, c, { skin: '#1e293b', depth: 0.55 });
    case 'cymbal':
      return cymbal(ctx, g.cx, g.cy, g.rx, g.ry, c);
    case 'hihat':
      cymbal(ctx, g.cx, g.cy + g.ry * 0.25, g.rx, g.ry, shade(c, -0.25));
      return cymbal(ctx, g.cx, g.cy - g.ry * 0.05, g.rx, g.ry, c);
    case 'gong':
      return gong(ctx, g, c);
    case 'bar':
      return bar(ctx, g, c, inst.id === 'vibraphone' || inst.id === 'glockenspiel');
    case 'block':
    case 'slit':
    case 'cajon':
    case 'pad':
    case 'scraper':
    case 'washboard':
    case 'rainstick':
    case 'tine':
    case 'chime':
      return box(ctx, g, c, inst.shape);
    default:
      return special(ctx, g, c, inst.shape, inst.icon);
  }
}

function kitDecor(ctx: CanvasRenderingContext2D, s: RenderState) {
  const { W, H, unit, kit } = s;
  ctx.save();
  if (kit.id === 'steelpan') {
    for (const x of [0.24, 0.76]) {
      const cx = x * W;
      const cy = 0.6 * H;
      const r = 0.28 * unit;
      const g = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
      g.addColorStop(0, 'rgba(226,232,240,0.55)');
      g.addColorStop(0.85, 'rgba(100,116,139,0.6)');
      g.addColorStop(1, 'rgba(30,41,59,0.85)');
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = unit * 0.015;
      ctx.strokeStyle = '#cbd5e1';
      ctx.stroke();
    }
  } else if (kit.id === 'handpan') {
    const cx = 0.5 * W;
    const cy = 0.62 * H;
    const r = 0.36 * unit;
    const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    g.addColorStop(0, 'rgba(120,113,108,0.75)');
    g.addColorStop(1, 'rgba(28,25,23,0.9)');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(214,211,209,0.6)';
    ctx.stroke();
  } else if (kit.id === 'kalimba') {
    const g = ctx.createLinearGradient(0, 0.46 * H, 0, 0.99 * H);
    g.addColorStop(0, 'rgba(146,64,14,0.75)');
    g.addColorStop(1, 'rgba(69,26,3,0.85)');
    roundRect(ctx, 0.08 * W, 0.46 * H, 0.84 * W, 0.53 * H, unit * 0.06);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.fillStyle = '#d4d4d8';
    ctx.fillRect(0.1 * W, 0.49 * H, 0.8 * W, unit * 0.018);
    ctx.beginPath();
    ctx.arc(0.5 * W, 0.9 * H, unit * 0.05, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fill();
  } else if (kit.melodic) {
    // mallet frame rails + resonators
    const front = s.geoms.filter((g) => g.kind === 'rect' && g.cy > H * 0.6);
    const back = s.geoms.filter((g) => g.kind === 'rect' && g.cy <= H * 0.6);
    for (const row of [front, back]) {
      if (!row.length) continue;
      ctx.strokeStyle = 'rgba(120,53,15,0.85)';
      ctx.lineWidth = unit * 0.012;
      for (const f of [0.22, 0.78]) {
        ctx.beginPath();
        row.forEach((g, i) => {
          const y = g.cy - g.ry + g.ry * 2 * f;
          if (i === 0) ctx.moveTo(g.cx - g.rx * 1.4, y);
          else ctx.lineTo(g.cx, y);
        });
        const lg = row[row.length - 1];
        ctx.lineTo(lg.cx + lg.rx * 1.4, lg.cy - lg.ry + lg.ry * 2 * f);
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}

// ───────────────────────────── main draw ─────────────────────────────
export function drawStage(ctx: CanvasRenderingContext2D, s: RenderState) {
  const { W, H, unit, now } = s;
  ctx.clearRect(0, 0, W, H);

  // background / camera
  if (s.video && s.camMode !== 'hide' && s.video.readyState >= 2) {
    ctx.save();
    if (s.mirrored) {
      ctx.translate(W, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(s.video, 0, 0, W, H);
    ctx.restore();
    ctx.fillStyle = s.camMode === 'dim' ? 'rgba(12,10,9,0.62)' : 'rgba(12,10,9,0.18)';
    ctx.fillRect(0, 0, W, H);
  } else {
    const bg = ctx.createRadialGradient(W / 2, H * 0.1, unit * 0.1, W / 2, H * 0.5, Math.max(W, H));
    bg.addColorStop(0, '#3b1d0b');
    bg.addColorStop(0.5, '#1c1210');
    bg.addColorStop(1, '#0c0a09');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(251,191,36,0.05)';
    for (const x of [0.2, 0.5, 0.8]) {
      ctx.beginPath();
      ctx.moveTo(x * W, 0);
      ctx.lineTo(x * W - unit * 0.4, H);
      ctx.lineTo(x * W + unit * 0.4, H);
      ctx.closePath();
      ctx.fill();
    }
  }

  kitDecor(ctx, s);

  // pads
  const fontPx = Math.max(10, Math.round(unit * 0.026));
  s.geoms.forEach((g, i) => {
    const f = s.flash[i] ?? 0;
    ctx.save();
    if (f > 0.01) {
      const sc = 1 + 0.07 * f;
      ctx.translate(g.cx, g.cy);
      ctx.scale(sc, sc);
      ctx.translate(-g.cx, -g.cy);
      ctx.shadowColor = g.inst.color;
      ctx.shadowBlur = 30 * f;
    }
    ctx.globalAlpha = 0.93;
    paintPad(ctx, g);
    ctx.shadowBlur = 0;
    if (f > 0.01) {
      ctx.globalAlpha = f * 0.45;
      ctx.fillStyle = '#fff';
      if (g.kind === 'rect') roundRect(ctx, g.cx - g.rx, g.cy - g.ry, g.rx * 2, g.ry * 2, 8);
      else ellipse(ctx, g.cx, g.cy, g.rx, g.ry);
      ctx.fill();
    }
    ctx.restore();

    // zones
    const z = g.pad.zones;
    if (z && z.length > 1) {
      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = 'rgba(15,23,42,0.55)';
      ctx.lineWidth = 1.5;
      const axis = g.pad.zoneAxis ?? 'r';
      ctx.font = `700 ${Math.round(fontPx * 0.78)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const zoneText = (txt: string, x: number, y: number) => {
        ctx.save();
        ctx.setLineDash([]);
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(12,10,9,0.85)';
        ctx.strokeText(txt, x, y);
        ctx.fillStyle = '#fef3c7';
        ctx.fillText(txt, x, y);
        ctx.restore();
      };
      z.forEach((zone, zi) => {
        const prev = zi === 0 ? 0 : z[zi - 1].upTo;
        const lab = zone.label ?? s.zoneLabel(zone.inst);
        if (axis === 'r') {
          if (zone.upTo < 1) {
            ellipse(ctx, g.cx, g.cy, g.rx * zone.upTo, g.ry * zone.upTo);
            ctx.stroke();
          }
          const mid = zi === 0 ? 0 : (prev + Math.min(0.92, zone.upTo)) / 2;
          zoneText(lab, g.cx, g.cy - g.ry * mid);
        } else {
          const along = axis === 'x' ? g.rx : g.ry;
          if (zone.upTo < 1) {
            ctx.beginPath();
            if (axis === 'x') {
              const xx = g.cx - g.rx + along * 2 * zone.upTo;
              ctx.moveTo(xx, g.cy - g.ry);
              ctx.lineTo(xx, g.cy + g.ry);
            } else {
              const yy = g.cy - g.ry + along * 2 * zone.upTo;
              ctx.moveTo(g.cx - g.rx, yy);
              ctx.lineTo(g.cx + g.rx, yy);
            }
            ctx.stroke();
          }
          const m = (prev + Math.min(1, zone.upTo)) / 2;
          if (axis === 'x') zoneText(lab, g.cx - g.rx + along * 2 * m, g.cy - g.ry * 0.55);
          else zoneText(lab, g.cx, g.cy - g.ry + along * 2 * m);
        }
      });
      ctx.restore();
    }

    // label + key badge
    ctx.save();
    ctx.font = `700 ${fontPx}px system-ui`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = s.names[i];
    const inside = (g.kind === 'rect' && s.kit.melodic) || g.inst.shape === 'pan';
    let ly = inside
      ? g.kind === 'rect'
        ? g.cy + g.ry - fontPx * 0.9
        : g.cy
      : g.cy + g.ry + fontPx * (g.inst.shape === 'timpani' ? 2.2 : g.inst.shape === 'shaker' ? 1.6 : 0.95);
    if (!inside && ly + fontPx * 0.7 > H) ly = g.cy - g.ry - fontPx * 0.8;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(12,10,9,0.62)';
    roundRect(ctx, g.cx - tw / 2 - 6, ly - fontPx * 0.62, tw + 12, fontPx * 1.25, fontPx * 0.5);
    ctx.fill();
    ctx.fillStyle = '#fafaf9';
    ctx.fillText(label, g.cx, ly);
    const key = s.keys[i];
    if (key) {
      const kx = g.kind === 'rect' ? g.cx + g.rx - fontPx * 0.5 : g.inst.shape === 'pan' ? g.cx : g.cx + g.rx * 0.78;
      const ky = g.kind === 'rect' ? g.cy - g.ry + fontPx * 0.55 : g.inst.shape === 'pan' ? g.cy - g.ry * 0.62 : g.cy - g.ry * 0.78;
      ctx.font = `700 ${Math.round(fontPx * 0.8)}px ui-monospace, monospace`;
      ctx.fillStyle = 'rgba(250,250,249,0.9)';
      roundRect(ctx, kx - fontPx * 0.5, ky - fontPx * 0.5, fontPx, fontPx, 4);
      ctx.fill();
      ctx.fillStyle = '#0c0a09';
      ctx.fillText(key.toUpperCase(), kx, ky + 1);
    }
    ctx.restore();
  });

  // coach approach rings
  for (const a of s.approach) {
    const g = s.geoms[a.geomIndex];
    if (!g) continue;
    let zr = 1;
    if (a.zoneInst && g.pad.zones && (g.pad.zoneAxis ?? 'r') === 'r') {
      const zi = g.pad.zones.findIndex((z) => z.inst === a.zoneInst);
      if (zi >= 0) zr = zi === 0 ? Math.min(1, g.pad.zones[0].upTo) * 0.6 : (Math.min(1, g.pad.zones[zi].upTo) + g.pad.zones[zi - 1].upTo) / 2;
    }
    const k = Math.max(0, a.dt);
    const pad = Math.min(1, k) * unit * (g.kind === 'rect' ? 0.045 : 0.1); // additive growth keeps tall bars from overshooting
    const alpha = Math.max(0, Math.min(1, 1 - k / 1.1)) * (a.dt < -0.05 ? Math.max(0, 1 + a.dt * 6) : 1);
    ctx.save();
    ctx.strokeStyle = `rgba(34,211,238,${alpha})`;
    ctx.lineWidth = 3 + (1 - Math.min(1, k)) * 3;
    ctx.shadowColor = '#22d3ee';
    ctx.shadowBlur = 12;
    if (g.kind === 'rect') {
      const zx = g.pad.zoneAxis === 'x' && a.zoneInst && g.pad.zones ? g.pad.zones.findIndex((z) => z.inst === a.zoneInst) : -1;
      let cx = g.cx;
      let rx = g.rx;
      if (zx >= 0 && g.pad.zones) {
        const lo = zx === 0 ? 0 : g.pad.zones[zx - 1].upTo;
        const hi = Math.min(1, g.pad.zones[zx].upTo);
        cx = g.cx - g.rx + g.rx * (lo + hi);
        rx = g.rx * (hi - lo);
      }
      roundRect(ctx, cx - rx - pad, g.cy - g.ry - pad, (rx + pad) * 2, (g.ry + pad) * 2, 10);
    } else {
      ellipse(ctx, g.cx, g.cy, g.rx * zr + pad, g.ry * zr + pad);
    }
    ctx.stroke();
    ctx.restore();
  }

  // ripples
  for (const r of s.ripples) {
    const age = (now - r.t0) / 520;
    if (age >= 1) continue;
    ctx.save();
    ctx.strokeStyle = shade(r.color, 0.4, (1 - age) * 0.9);
    ctx.lineWidth = 2 + 6 * r.vel * (1 - age);
    ctx.beginPath();
    ctx.arc(r.x, r.y, unit * (0.02 + age * 0.14 * (0.6 + r.vel)), 0, Math.PI * 2);
    ctx.stroke();
    // sparks
    ctx.fillStyle = shade(r.color, 0.6, 1 - age);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + r.t0;
      const d = unit * age * 0.16 * (0.7 + r.vel);
      ctx.beginPath();
      ctx.arc(r.x + Math.cos(a) * d, r.y + Math.sin(a) * d, 2.5 * (1 - age) + 1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // hands
  for (const h of s.hands) {
    const col = HAND_COLOR[h.label];
    const P = (p: P2) => [p.x * W, p.y * H] as const;
    ctx.save();
    ctx.strokeStyle = shade(col, 0, 0.55);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (const [a, b] of HAND_LINKS) {
      const [ax, ay] = P(h.landmarks[a]);
      const [bx, by] = P(h.landmarks[b]);
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();
    ctx.fillStyle = shade(col, 0.3, 0.8);
    for (const p of h.landmarks) {
      const [x, y] = P(p);
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // trails (motion streaks behind each stick tip)
    ctx.lineCap = 'round';
    for (const trail of h.trails) {
      for (let i = 1; i < trail.length; i++) {
        const a = i / trail.length;
        ctx.strokeStyle = shade(col, 0.2, a * 0.6);
        ctx.lineWidth = 2 + a * 5;
        ctx.beginPath();
        ctx.moveTo(trail[i - 1].x, trail[i - 1].y);
        ctx.lineTo(trail[i].x, trail[i].y);
        ctx.stroke();
      }
    }
    const many = h.tips.length > 1;
    for (const { tip, base } of h.tips) {
      const [tx, ty] = P(tip);
      if (base) {
        // the finger rendered as a drumstick: wooden shaft from knuckle to fingertip
        const [bx, by] = P(base);
        const sg = ctx.createLinearGradient(bx, by, tx, ty);
        sg.addColorStop(0, 'rgba(146,64,14,0.95)');
        sg.addColorStop(0.6, 'rgba(217,119,6,0.95)');
        sg.addColorStop(1, 'rgba(253,230,138,1)');
        ctx.strokeStyle = sg;
        ctx.lineWidth = Math.max(many ? 3 : 5, unit * (many ? 0.009 : 0.016));
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
      // glowing stick tip = the hitting point
      const rr = unit * (many ? 0.022 : 0.032);
      const tg = ctx.createRadialGradient(tx, ty, 0, tx, ty, rr * 1.6);
      tg.addColorStop(0, '#ffffff');
      tg.addColorStop(0.35, col);
      tg.addColorStop(1, shade(col, 0, 0));
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(tx, ty, rr * 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.strokeStyle = shade(col, -0.3);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(tx, ty, rr * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // knees
  for (const k of s.knees) {
    ctx.save();
    ctx.font = `${Math.round(unit * 0.05)}px system-ui, "Apple Color Emoji"`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(250,204,21,0.25)';
    ctx.beginPath();
    ctx.arc(k.x * W, k.y * H, unit * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillText('🦶', k.x * W, k.y * H);
    ctx.restore();
  }

  // floating judgement text
  for (const f of s.floats) {
    const age = (now - f.t0) / 800;
    if (age >= 1) continue;
    ctx.save();
    ctx.globalAlpha = 1 - age;
    ctx.font = `800 ${Math.round(unit * 0.045)}px system-ui`;
    ctx.textAlign = 'center';
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 4;
    ctx.strokeText(f.text, f.x, f.y - age * unit * 0.12);
    ctx.fillText(f.text, f.x, f.y - age * unit * 0.12);
    ctx.restore();
  }

  if (s.hint) {
    ctx.save();
    ctx.font = `600 ${Math.round(unit * 0.034)}px system-ui`;
    ctx.textAlign = 'center';
    const tw = ctx.measureText(s.hint).width;
    ctx.fillStyle = 'rgba(12,10,9,0.7)';
    roundRect(ctx, W / 2 - tw / 2 - 16, H * 0.06 - unit * 0.03, tw + 32, unit * 0.06, unit * 0.03);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.textBaseline = 'middle';
    ctx.fillText(s.hint, W / 2, H * 0.06);
    ctx.restore();
  }
}

/** Short display name for a pad label */
export function shortName(name: string) {
  return name.replace(/\s*\(.*?\)\s*/g, ' ').trim();
}

/** Pad labels for a kit; duplicates keep their qualifier, e.g. "Hi-Hat closed" vs "Hi-Hat open" */
export function padNames(kit: Kit, lang: 'en' | 'es'): string[] {
  const full = kit.pads.map((p) => {
    const inst = INSTRUMENTS[p.inst];
    return p.label ?? (lang === 'es' ? inst.es ?? inst.name : inst.name);
  });
  const short = full.map(shortName);
  return short.map((s, i) =>
    short.filter((x) => x === s).length > 1
      ? full[i].replace(/\((?![^)]*=)([^)]*)\)/g, '$1').replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim()
      : s
  );
}

export { INSTRUMENTS };
