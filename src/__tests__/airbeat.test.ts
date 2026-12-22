import { describe, expect, it } from 'vitest';
import { INSTRUMENTS, KITS, KIT_MAP, instrumentCount, noteMidi, noteName, resolveZone } from '../engines/percussionCatalog';
import { ClapDetector, StompDetector, StrikeDetector, contains, layoutPads, type PadGeom } from '../engines/strikeDetector';
import { Transport } from '../engines/transport';
import type { DrumSynth } from '../engines/drumSynth';
import { strikeTips } from '../engines/motionTracker';

const W = 1600;
const H = 900;

describe('catalog integrity', () => {
  it('has a large world catalog', () => {
    expect(KITS.length).toBeGreaterThanOrEqual(19);
    expect(instrumentCount()).toBeGreaterThanOrEqual(140);
  });

  it.each(KITS.map((k) => [k.id, k] as const))('kit %s references valid instruments, zones, feet and patterns', (_id, kit) => {
    const ids = new Set<string>();
    for (const p of kit.pads) {
      expect(INSTRUMENTS[p.inst], `${kit.id}/${p.id}`).toBeTruthy();
      p.zones?.forEach((z) => expect(INSTRUMENTS[z.inst], `${kit.id}/${p.id} zone ${z.inst}`).toBeTruthy());
      expect(ids.has(p.id), `duplicate pad ${p.id}`).toBe(false);
      ids.add(p.id);
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(1);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(1);
    }
    if (kit.feet) {
      if (kit.feet.right) expect(ids.has(kit.feet.right)).toBe(true);
      if (kit.feet.left) expect(ids.has(kit.feet.left)).toBe(true);
    }
    expect(kit.patterns.length).toBeGreaterThan(0);
    for (const pat of kit.patterns) {
      for (const row of pat.rows) {
        const [padId, inst] = row.hit.split(':');
        const pad = kit.pads.find((p) => p.id === padId);
        expect(pad, `${kit.id}/${pat.id} → ${padId}`).toBeTruthy();
        if (inst) expect(pad!.zones?.some((z) => z.inst === inst), `${kit.id}/${pat.id} zone ${inst}`).toBe(true);
        expect(row.steps.length, `${kit.id}/${pat.id}/${row.hit}`).toBe(pat.beats * pat.sub);
      }
    }
  });

  it.each(KITS.map((k) => [k.id] as const))('kit %s pads do not overlap on a 16:9 stage', (id) => {
    const { geoms } = layoutPads(KIT_MAP[id], W, H);
    const overlap = (a: PadGeom, b: PadGeom) => {
      let inside = 0;
      let total = 0;
      for (let i = -1; i <= 1; i += 0.1)
        for (let j = -1; j <= 1; j += 0.1) {
          const x = a.cx + i * a.hrx;
          const y = a.cy + j * a.hry;
          if (!contains(a, x, y)) continue;
          total++;
          if (contains(b, x, y)) inside++;
        }
      return inside / Math.max(1, total);
    };
    for (let i = 0; i < geoms.length; i++)
      for (let j = i + 1; j < geoms.length; j++) {
        expect(overlap(geoms[i], geoms[j]), `${id}: ${geoms[i].pad.id} vs ${geoms[j].pad.id}`).toBeLessThan(0.06);
      }
    // every pad stays on stage
    for (const g of geoms) {
      expect(g.cx - g.rx).toBeGreaterThan(-2);
      expect(g.cx + g.rx).toBeLessThan(W + 2);
      expect(g.cy + g.ry).toBeLessThan(H + 2);
    }
  });

  it('converts note names', () => {
    expect(noteMidi('C4')).toBe(60);
    expect(noteMidi('A#3')).toBe(58);
    expect(noteName(69)).toBe('A4');
  });

  it('resolves radial and linear zones', () => {
    const djembe = KIT_MAP.africa.pads.find((p) => p.id === 'djembe')!;
    expect(resolveZone(djembe, { r: 0.2, x: 0.5, y: 0.5 })).toBe('djembeBass');
    expect(resolveZone(djembe, { r: 0.6, x: 0.5, y: 0.5 })).toBe('djembeTone');
    expect(resolveZone(djembe, { r: 0.95, x: 0.5, y: 0.5 })).toBe('djembeSlap');
    const tepo = KIT_MAP.mesoamerica.pads.find((p) => p.id === 'teponaztli')!;
    expect(resolveZone(tepo, { r: 0.5, x: 0.2, y: 0.5 })).toBe('tepoHi');
    expect(resolveZone(tepo, { r: 0.5, x: 0.8, y: 0.5 })).toBe('tepoLo');
  });
});

describe('strike detection', () => {
  const { unit, geoms } = layoutPads(KIT_MAP.rock, W, H);
  const snare = geoms.find((g) => g.pad.id === 'snare')!;
  const run = (det: StrikeDetector, path: Array<[number, number]>, dtMs = 33, id = 'R') =>
    path.flatMap(([x, y], i) => det.update([{ id, x, y, t: 1000 + i * dtMs }], geoms, unit));

  it('fires once for a fast downward strike into a pad', () => {
    const det = new StrikeDetector();
    const x = snare.cx;
    const path: Array<[number, number]> = [];
    for (let i = 0; i < 8; i++) path.push([x, snare.cy - unit * 0.3 + i * unit * 0.06]);
    const hits = run(det, path);
    expect(hits.filter((h) => h.geom.pad.id === 'snare')).toHaveLength(1);
    expect(hits[0].velocity).toBeGreaterThan(0.2);
  });

  it('louder for faster strikes', () => {
    const slow = run(new StrikeDetector(), Array.from({ length: 10 }, (_, i) => [snare.cx, snare.cy - unit * 0.25 + i * unit * 0.035] as [number, number]));
    const fast = run(new StrikeDetector(), Array.from({ length: 6 }, (_, i) => [snare.cx, snare.cy - unit * 0.3 + i * unit * 0.1] as [number, number]));
    expect(slow.length).toBe(1);
    expect(fast.length).toBe(1);
    expect(fast[0].velocity).toBeGreaterThan(slow[0].velocity);
  });

  it('ignores slow drifting and horizontal sweeps', () => {
    const det = new StrikeDetector();
    const drift = run(det, Array.from({ length: 30 }, (_, i) => [snare.cx, snare.cy - unit * 0.2 + i * unit * 0.004] as [number, number]));
    expect(drift).toHaveLength(0);
    const det2 = new StrikeDetector();
    const sweep = run(det2, Array.from({ length: 12 }, (_, i) => [snare.cx - unit * 0.3 + i * unit * 0.06, snare.cy] as [number, number]));
    expect(sweep).toHaveLength(0);
  });

  it('re-arms after the rebound for repeated strokes', () => {
    const det = new StrikeDetector();
    const path: Array<[number, number]> = [];
    for (let rep = 0; rep < 3; rep++) {
      for (let i = 0; i < 5; i++) path.push([snare.cx, snare.cy - unit * 0.12 + i * unit * 0.05]);
      for (let i = 0; i < 5; i++) path.push([snare.cx, snare.cy + unit * 0.08 - i * unit * 0.05]);
    }
    expect(run(det, path).length).toBe(3);
  });

  it('shakes shakers by direction reversals', () => {
    const k = layoutPads(KIT_MAP.latin, W, H);
    const mar = k.geoms.find((g) => g.pad.id === 'maracas')!;
    const det = new StrikeDetector();
    const hits = Array.from({ length: 24 }, (_, i) => det.update([{ id: 'L', x: mar.cx + Math.sin(i * 1.2) * mar.rx * 0.6, y: mar.cy, t: 1000 + i * 33 }], k.geoms, k.unit)).flat();
    expect(hits.filter((h) => h.kind === 'shake').length).toBeGreaterThanOrEqual(4);
  });

  it('scrapes güiro with continuous motion', () => {
    const k = layoutPads(KIT_MAP.latin, W, H);
    const g = k.geoms.find((gg) => gg.pad.id === 'guiro')!;
    const det = new StrikeDetector();
    const hits = Array.from({ length: 14 }, (_, i) => det.update([{ id: 'L', x: g.cx - g.rx * 0.9 + i * g.rx * 0.13, y: g.cy, t: 1000 + i * 33 }], k.geoms, k.unit)).flat();
    expect(hits.filter((h) => h.kind === 'scrape').length).toBeGreaterThanOrEqual(5);
  });
});

describe('gesture detectors', () => {
  it('detects a clap when palms close fast', () => {
    const c = new ClapDetector();
    let fired: number | null = null;
    for (let i = 0; i < 8; i++) {
      const gap = 400 - i * 55;
      const r = c.update({ x: 800 - gap / 2, y: 400 }, { x: 800 + gap / 2, y: 400 }, 1000 + i * 33, 900);
      if (r) fired = r;
    }
    expect(fired).not.toBeNull();
  });

  it('detects a knee stomp (lift then drop)', () => {
    const s = new StompDetector();
    const ys = [700, 680, 640, 600, 580, 575, 610, 670, 720];
    const out = ys.map((y, i) => s.update('R', y, 1000 + i * 33, 900)).filter(Boolean);
    expect(out.length).toBe(1);
  });
});

describe('finger = drumstick', () => {
  const lm = Array.from({ length: 21 }, (_, i) => ({ x: 0.5 + i * 0.001, y: 0.5 - i * 0.01 }));
  it('index mode: the index finger is the stick (knuckle → fingertip)', () => {
    const tips = strikeTips(lm, 'index', 16 / 9);
    expect(tips).toHaveLength(1);
    expect(tips[0].tip).toBe(lm[8]);
    expect(tips[0].base).toBe(lm[5]);
  });
  it('fingers mode: all five fingertips hit', () => {
    const tips = strikeTips(lm, 'fingers', 16 / 9);
    expect(tips.map((t) => t.tip)).toEqual([lm[8], lm[12], lm[16], lm[20], lm[4]]);
    expect(new Set(tips.map((t) => t.key)).size).toBe(5);
  });
});

describe('rhythm coach', () => {
  it('scores on-time hits as perfect and late ones lower', () => {
    const fake = { now: 0, click: () => undefined } as unknown as DrumSynth;
    const tr = new Transport(fake, () => undefined);
    const pat = KIT_MAP.rock.patterns[0];
    tr.setPattern(pat);
    tr.coach = true;
    // emulate start without timers
    Object.assign(tr, { running: true, startTime: 0, patternStart: tr.stepsPerBar });
    const step = tr.stepDur;
    const firstSnare = tr.stepsPerBar + 4; // count-in bar + beat 2
    expect(tr.judge('snare', firstSnare * step + 0.01)).toBe('perfect');
    expect(tr.judge('snare', (firstSnare + 8) * step + 0.08)).toBe('good');
    expect(tr.judge('snare', 0.5)).toBeNull();
    expect(tr.stats.streak).toBe(2);
  });
});
