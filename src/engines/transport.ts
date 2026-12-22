/**
 * AirBeat — Transport: sample-accurate metronome, Rhythm Coach (guided patterns + timing scores)
 * and multi-layer Looper, all scheduled on the AudioContext clock with a look-ahead scheduler.
 *
 * © 2026 Igor Cedeno, Quintana Roo, Mexico. All Rights Reserved.
 */
import type { DrumSynth } from './drumSynth';
import type { Pattern } from './percussionCatalog';

export interface ParsedRow {
  padId: string;
  inst?: string;
  steps: string;
}

export interface UpcomingHit {
  padId: string;
  inst?: string;
  time: number;
  vel: number;
}

export type Judgement = 'perfect' | 'good' | 'ok' | 'miss';

export interface CoachStats {
  perfect: number;
  good: number;
  ok: number;
  miss: number;
  streak: number;
  best: number;
}

export interface LoopEvent {
  key: string;
  vel: number;
  pitchMul: number;
  offset: number;
}

export type LooperState = 'off' | 'armed' | 'rec' | 'play' | 'overdub';

const STEP_VEL: Record<string, number> = { X: 1, x: 0.78, o: 0.78, g: 0.35 };
export const parseRows = (p: Pattern): ParsedRow[] =>
  p.rows.map((r) => {
    const [padId, inst] = r.hit.split(':');
    return { padId, inst, steps: r.steps };
  });

export const emptyStats = (): CoachStats => ({ perfect: 0, good: 0, ok: 0, miss: 0, streak: 0, best: 0 });

export function accuracy(s: CoachStats) {
  const total = s.perfect + s.good + s.ok + s.miss;
  if (!total) return 0;
  return Math.round(((s.perfect + s.good * 0.75 + s.ok * 0.4) / total) * 100);
}

export class Transport {
  bpm = 100;
  beats = 4;
  sub = 4;
  metronome = true;
  clickLevel = 0.5;
  running = false;
  startTime = 0;

  pattern: Pattern | null = null;
  rows: ParsedRow[] = [];
  coach = false;
  demo = false;
  stats: CoachStats = emptyStats();
  /** count-in steps before the pattern starts */
  private patternStart = 0;
  private judgedUntil = 0;
  private matched = new Set<string>();

  looper: LooperState = 'off';
  loopBars = 2;
  loopStart = 0;
  loopEvents: LoopEvent[] = [];
  private loopScheduledUntil = 0;

  private timer: number | null = null;
  private nextStep = 0;
  private nextStepTime = 0;

  onJudge?: (j: Judgement, padId: string) => void;

  constructor(
    private synth: DrumSynth,
    /** play a pad (by id or "padId:inst") at an audio time – used for demo & looper playback */
    private playAt: (key: string, vel: number, time: number, pitchMul: number) => void
  ) {}

  get stepDur() {
    return 60 / this.bpm / this.sub;
  }
  get stepsPerBar() {
    return this.beats * this.sub;
  }
  get loopLength() {
    return this.loopBars * this.beats * (60 / this.bpm);
  }

  setPattern(p: Pattern | null) {
    this.pattern = p;
    this.rows = p ? parseRows(p) : [];
    if (p) {
      this.beats = p.beats;
      this.sub = p.sub;
      this.bpm = p.bpm;
    } else {
      this.beats = 4;
      this.sub = 4;
    }
    this.resetScore();
    if (this.running) this.restart();
  }

  resetScore() {
    this.stats = emptyStats();
    this.matched.clear();
  }

  setBpm(bpm: number) {
    if (!this.running) {
      this.bpm = bpm;
      return;
    }
    // keep phase: re-anchor so the current position stays put
    const now = this.synth.now;
    const pos = (now - this.startTime) / this.stepDur;
    this.bpm = bpm;
    this.startTime = now - pos * this.stepDur;
    this.nextStepTime = this.startTime + this.nextStep * this.stepDur;
    if (this.looper !== 'off') this.clearLoop();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.startTime = this.synth.now + 0.08;
    this.nextStep = 0;
    this.nextStepTime = this.startTime;
    this.patternStart = Math.min(this.stepsPerBar, 4 * this.sub); // count-in: one bar, max 4 beats
    this.judgedUntil = this.patternStart;
    this.matched.clear();
    this.timer = window.setInterval(() => this.tick(), 25);
    this.tick();
  }

  stop() {
    this.running = false;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    if (this.looper === 'armed' || this.looper === 'rec') this.looper = this.loopEvents.length ? 'play' : 'off';
  }

  restart() {
    this.stop();
    this.start();
  }

  private patternActive() {
    return !!this.pattern && (this.coach || this.demo);
  }

  private rowHit(n: number, row: ParsedRow): number {
    if (n < this.patternStart) return 0;
    const c = row.steps[(n - this.patternStart) % row.steps.length];
    return STEP_VEL[c] ?? 0;
  }

  private tick() {
    const now = this.synth.now;
    const horizon = now + 0.12;
    while (this.nextStepTime < horizon) {
      const n = this.nextStep;
      const t = this.nextStepTime;
      if (this.metronome && n % this.sub === 0) {
        const beat = (n / this.sub) % this.beats;
        this.synth.click(t, beat === 0, this.clickLevel);
      }
      if (this.demo && this.pattern) {
        for (const row of this.rows) {
          const v = this.rowHit(n, row);
          if (v) this.playAt(row.inst ? `${row.padId}:${row.inst}` : row.padId, v, t, 1);
        }
      }
      this.nextStep++;
      this.nextStepTime = this.startTime + this.nextStep * this.stepDur;
    }

    // Misses: steps that passed the timing window without a matching hit
    if (this.coach && this.pattern) {
      while (this.startTime + this.judgedUntil * this.stepDur < now - 0.2) {
        const n = this.judgedUntil;
        this.rows.forEach((row, ri) => {
          if (this.rowHit(n, row) && !this.matched.has(`${n}:${ri}`)) {
            this.stats.miss++;
            this.stats.streak = 0;
            this.onJudge?.('miss', row.padId);
          }
          this.matched.delete(`${n}:${ri}`);
        });
        this.judgedUntil++;
      }
    }

    this.scheduleLoop(now, horizon);
  }

  /** Upcoming coach hits for approach-ring visuals */
  upcoming(now: number, horizon: number): UpcomingHit[] {
    if (!this.running || !this.patternActive()) return [];
    const out: UpcomingHit[] = [];
    const first = Math.max(0, Math.floor((now - 0.15 - this.startTime) / this.stepDur));
    const last = Math.ceil((now + horizon - this.startTime) / this.stepDur);
    for (let n = first; n <= last; n++) {
      const t = this.startTime + n * this.stepDur;
      this.rows.forEach((row, ri) => {
        const v = this.rowHit(n, row);
        if (v && !this.matched.has(`${n}:${ri}`)) out.push({ padId: row.padId, inst: row.inst, time: t, vel: v });
      });
    }
    return out;
  }

  /** Current beat position (for HUD) */
  position(now: number) {
    if (!this.running) return { bar: 0, beat: 0, countIn: false };
    const step = Math.max(0, Math.floor((now - this.startTime) / this.stepDur));
    return { bar: Math.floor(step / this.stepsPerBar), beat: Math.floor(step / this.sub) % this.beats, countIn: step < this.patternStart && this.patternActive() };
  }

  /** Score a player hit against the pattern */
  judge(padId: string, time: number): Judgement | null {
    if (!this.running || !this.coach || !this.pattern) return null;
    const center = Math.round((time - this.startTime) / this.stepDur);
    let best: { n: number; ri: number; err: number } | null = null;
    for (let n = center - 2; n <= center + 2; n++) {
      this.rows.forEach((row, ri) => {
        if (row.padId !== padId || !this.rowHit(n, row) || this.matched.has(`${n}:${ri}`)) return;
        const err = Math.abs(time - (this.startTime + n * this.stepDur));
        if (err < 0.16 && (!best || err < best.err)) best = { n, ri, err };
      });
    }
    if (!best) return null;
    const b = best as { n: number; ri: number; err: number };
    this.matched.add(`${b.n}:${b.ri}`);
    const j: Judgement = b.err < 0.05 ? 'perfect' : b.err < 0.1 ? 'good' : 'ok';
    this.stats[j]++;
    this.stats.streak++;
    this.stats.best = Math.max(this.stats.best, this.stats.streak);
    this.onJudge?.(j, padId);
    return j;
  }

  // ───────────── Looper ─────────────
  loopRecord() {
    if (!this.running) this.start();
    const now = this.synth.now;
    const barDur = this.beats * (60 / this.bpm);
    const sinceStart = Math.max(0, now - this.startTime);
    const nextBar = this.startTime + Math.ceil(sinceStart / barDur - 0.001) * barDur;
    this.loopEvents = [];
    this.loopStart = nextBar;
    this.loopScheduledUntil = nextBar;
    this.looper = 'armed';
  }

  toggleOverdub() {
    if (this.looper === 'play') this.looper = 'overdub';
    else if (this.looper === 'overdub') this.looper = 'play';
  }

  clearLoop() {
    this.loopEvents = [];
    this.looper = 'off';
  }

  undoLoop() {
    this.loopEvents.pop();
  }

  /** Record a player hit into the loop (time already latency-compensated) */
  recordHit(key: string, vel: number, pitchMul: number, time: number) {
    if (this.looper === 'armed' && time >= this.loopStart - 0.05) this.looper = 'rec';
    if (this.looper !== 'rec' && this.looper !== 'overdub') return;
    const L = this.loopLength;
    const offset = (((time - this.loopStart) % L) + L) % L;
    this.loopEvents.push({ key, vel, pitchMul, offset });
  }

  loopProgress(now: number) {
    if (this.looper === 'off' || this.looper === 'armed') return 0;
    const L = this.loopLength;
    return ((((now - this.loopStart) % L) + L) % L) / L;
  }

  private scheduleLoop(now: number, horizon: number) {
    if (this.looper === 'off') return;
    const L = this.loopLength;
    if (this.looper === 'armed' && now >= this.loopStart) this.looper = 'rec';
    if (this.looper === 'rec' && now >= this.loopStart + L) this.looper = this.loopEvents.length ? 'play' : 'off';
    if (this.looper !== 'play' && this.looper !== 'overdub') {
      this.loopScheduledUntil = Math.max(this.loopScheduledUntil, horizon);
      return;
    }
    const from = Math.max(this.loopScheduledUntil, this.loopStart + L);
    if (horizon <= from) return;
    for (const e of this.loopEvents) {
      const k = Math.ceil((from - this.loopStart - e.offset) / L);
      const t = this.loopStart + k * L + e.offset;
      if (t >= from && t < horizon) this.playAt(e.key, e.vel, t, e.pitchMul);
    }
    this.loopScheduledUntil = horizon;
  }
}
