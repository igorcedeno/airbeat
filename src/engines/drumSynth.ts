/**
 * AirBeat — Percussion Synthesis Engine
 * ------------------------------------
 * 100% synthesized (zero samples, zero network) Web Audio drum & percussion engine.
 * Every instrument is a stack of "layers" (physical-model-inspired voices):
 *   membrane  – pitched drum heads (pitch envelope + inharmonic membrane partials)
 *   noise     – filtered noise (snares, shakers, claps, brushes, jingles)
 *   metal     – inharmonic oscillator clusters (cymbals, hats, cowbells, gongs)
 *   modal     – decaying sine partials (marimba, steel pan, bells, wood blocks, slit drums)
 *   scrape    – grain trains (güiro, reco-reco, quijada, raspador)
 *   friction  – rubbed-stick glide (cuíca)
 *   whistle   – trilled sine (samba apito)
 *
 * © 2026 Igor Cedeno, Quintana Roo, Mexico. All Rights Reserved.
 */

export type Partial3 = [ratio: number, gain: number, decayMul?: number];

export type Layer =
  | {
      k: 'membrane';
      f0: number;
      fEnd?: number;
      pitchDecay?: number;
      decay: number;
      gain?: number;
      wave?: OscillatorType;
      partials?: Partial3[];
      drive?: number;
      /** final pitch ratio reached after bendTime (talking drum / tabla bayan "ge" sweep) */
      bend?: number;
      bendTime?: number;
      attack?: number;
    }
  | {
      k: 'noise';
      filter: BiquadFilterType;
      freq: number;
      q?: number;
      attack?: number;
      decay: number;
      gain?: number;
      bursts?: number;
      burstGap?: number;
      freqEnd?: number;
      jitter?: number;
    }
  | {
      k: 'metal';
      freqs: number[];
      wave?: OscillatorType;
      decay: number;
      attack?: number;
      hp?: number;
      bp?: number;
      bpQ?: number;
      gain?: number;
      /** pitch ratio reached at the end of the decay (Chinese opera gongs bend up/down) */
      glide?: number;
    }
  | {
      k: 'modal';
      f0: number;
      partials: Partial3[];
      decay: number;
      attack?: number;
      gain?: number;
      tremolo?: [rate: number, depth: number];
      /** beating detune in Hz (singing bowls, handpans) */
      beat?: number;
      glide?: number;
      /** mallet hardness 0..1 – adds a filtered contact click */
      hardness?: number;
    }
  | { k: 'scrape'; freq: number; q?: number; grains: number; gap: number; gain?: number; decay?: number }
  | { k: 'friction'; f0: number; f1: number; decay: number; gain?: number }
  | { k: 'whistle'; f0: number; decay: number; trill?: number; gain?: number };

export interface Voice {
  layers: Layer[];
  gain?: number;
  /** reverb send 0..1 */
  wet?: number;
  /** choke group – a new hit fades out ringing voices of the same group (hi-hats, cuíca, muted surdo) */
  choke?: string;
}

export interface PlayOptions {
  time?: number;
  pitchMul?: number;
  pan?: number;
  /** grain mode for scrapers driven by continuous motion */
  grain?: boolean;
}

const MIN = 0.0001;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export class DrumSynth {
  readonly ctx: AudioContext;
  readonly master: GainNode;
  readonly recordDest: MediaStreamAudioDestinationNode;
  private dry: GainNode;
  private reverb: ConvolverNode;
  private reverbReturn: GainNode;
  private noiseBuf: AudioBuffer;
  private chokeGroups = new Map<string, Set<GainNode>>();
  private driveCurves = new Map<number, Float32Array<ArrayBuffer>>();
  private roomAmount = 0.35;

  constructor() {
    const Ctor: typeof AudioContext =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctor({ latencyHint: 'interactive' });
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.8;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 8;
    comp.ratio.value = 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.18;

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -2;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.08;

    this.dry = ctx.createGain();
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.buildImpulse(2.6);
    this.reverbReturn = ctx.createGain();
    this.reverbReturn.gain.value = this.roomAmount;

    this.dry.connect(this.master);
    this.reverb.connect(this.reverbReturn).connect(this.master);
    this.master.connect(comp).connect(limiter);
    limiter.connect(ctx.destination);
    this.recordDest = ctx.createMediaStreamDestination();
    limiter.connect(this.recordDest);

    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  get now() {
    return this.ctx.currentTime;
  }

  async resume() {
    if (this.ctx.state !== 'running') await this.ctx.resume();
  }

  setVolume(v: number) {
    this.master.gain.setTargetAtTime(clamp(v, 0, 1.2), this.ctx.currentTime, 0.02);
  }

  setRoom(v: number) {
    this.roomAmount = clamp(v, 0, 1);
    this.reverbReturn.gain.setTargetAtTime(this.roomAmount * 1.1, this.ctx.currentTime, 0.05);
  }

  /** Synthetic hall impulse: stereo decorrelated noise with early reflections & exponential tail */
  private buildImpulse(seconds: number): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    const early = [0.011, 0.019, 0.027, 0.037, 0.049, 0.061];
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / rate;
        const env = Math.pow(1 - t / seconds, 2.2) * Math.exp(-t * 2.4);
        data[i] = (Math.random() * 2 - 1) * env * 0.55;
      }
      early.forEach((e, idx) => {
        const at = Math.floor((e + ch * 0.0023) * rate);
        if (at < len) data[at] += (idx % 2 ? -1 : 1) * (0.5 - idx * 0.06);
      });
    }
    return buf;
  }

  private driveCurve(amount: number) {
    const key = Math.round(amount * 10);
    let c = this.driveCurves.get(key);
    if (!c) {
      c = new Float32Array(1024);
      const k = 1 + amount * 6;
      for (let i = 0; i < c.length; i++) {
        const x = (i / (c.length - 1)) * 2 - 1;
        c[i] = Math.tanh(k * x) / Math.tanh(k);
      }
      this.driveCurves.set(key, c);
    }
    return c;
  }

  private env(g: AudioParam, t: number, peak: number, attack: number, decay: number) {
    g.setValueAtTime(MIN, t);
    g.linearRampToValueAtTime(Math.max(peak, MIN * 2), t + Math.max(0.0005, attack));
    g.exponentialRampToValueAtTime(MIN, t + attack + Math.max(0.005, decay));
  }

  private noiseSrc(t: number, dur: number) {
    const s = this.ctx.createBufferSource();
    s.buffer = this.noiseBuf;
    s.start(t, Math.random() * 1.4);
    s.stop(t + dur + 0.05);
    return s;
  }

  /** Play a voice. velocity 0..1. Returns the per-hit output gain node (used for choke). */
  play(voice: Voice, velocity: number, opts: PlayOptions = {}): GainNode {
    const ctx = this.ctx;
    const t = Math.max(opts.time ?? ctx.currentTime, ctx.currentTime);
    const v = clamp(velocity, 0.02, 1);
    const p = opts.pitchMul ?? 1;

    if (voice.choke) {
      const set = this.chokeGroups.get(voice.choke);
      if (set) {
        set.forEach((g) => {
          g.gain.cancelScheduledValues(t);
          g.gain.setTargetAtTime(0, t, 0.012);
        });
        set.clear();
      }
    }

    const out = ctx.createGain();
    out.gain.value = (voice.gain ?? 1) * (0.1 + 0.9 * Math.pow(v, 1.45));
    let tail: AudioNode = out;
    if (typeof ctx.createStereoPanner === 'function') {
      const pan = ctx.createStereoPanner();
      pan.pan.value = clamp(opts.pan ?? 0, -1, 1);
      out.connect(pan);
      tail = pan;
    }
    tail.connect(this.dry);
    const send = ctx.createGain();
    send.gain.value = voice.wet ?? 0.25;
    tail.connect(send).connect(this.reverb);

    let maxDur = 0.1;
    for (const layer of voice.layers) {
      maxDur = Math.max(maxDur, this.renderLayer(layer, out, t, v, p, !!opts.grain));
    }

    if (voice.choke) {
      let set = this.chokeGroups.get(voice.choke);
      if (!set) {
        set = new Set();
        this.chokeGroups.set(voice.choke, set);
      }
      set.add(out);
      const grp = set;
      window.setTimeout(() => grp.delete(out), (t - ctx.currentTime + maxDur) * 1000 + 50);
    }
    // Disconnect after the voice ends to free graph memory
    window.setTimeout(() => {
      try {
        out.disconnect();
        send.disconnect();
        if (tail !== out) tail.disconnect();
      } catch {
        /* already disconnected */
      }
    }, (t - ctx.currentTime + maxDur) * 1000 + 400);
    return out;
  }

  private renderLayer(L: Layer, out: AudioNode, t: number, v: number, p: number, grain: boolean): number {
    const ctx = this.ctx;
    switch (L.k) {
      case 'membrane': {
        const f0 = L.f0 * p * (1 + 0.04 * v);
        const fEnd = (L.fEnd ?? L.f0 * 0.6) * p;
        const pd = L.pitchDecay ?? 0.05;
        const atk = L.attack ?? 0.001;
        const g = ctx.createGain();
        let node: AudioNode = g;
        if (L.drive) {
          const ws = ctx.createWaveShaper();
          ws.curve = this.driveCurve(L.drive);
          g.connect(ws);
          node = ws;
        }
        node.connect(out);
        const mk = (ratio: number, gain: number, decayMul: number) => {
          const o = ctx.createOscillator();
          o.type = ratio === 1 ? (L.wave ?? 'sine') : 'sine';
          o.frequency.setValueAtTime(f0 * ratio, t);
          o.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd * ratio), t + pd);
          if (L.bend) {
            o.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd * ratio * L.bend), t + pd + (L.bendTime ?? 0.18));
          }
          const og = ctx.createGain();
          this.env(og.gain, t, gain * (L.gain ?? 1), atk, L.decay * decayMul);
          o.connect(og).connect(g);
          o.start(t);
          o.stop(t + atk + L.decay * decayMul + 0.05);
        };
        mk(1, 1, 1);
        L.partials?.forEach(([r, gn, dm]) => mk(r, gn, dm ?? 0.6));
        return atk + L.decay + 0.05;
      }
      case 'noise': {
        const bursts = L.bursts ?? 1;
        const gap = L.burstGap ?? 0.01;
        const atk = L.attack ?? 0.001;
        let end = 0;
        for (let b = 0; b < bursts; b++) {
          const jit = (L.jitter ?? 0) * Math.random();
          const tb = t + b * gap + jit;
          const last = b === bursts - 1;
          const dec = last ? L.decay : Math.min(L.decay, gap * 0.9);
          const src = this.noiseSrc(tb, atk + dec);
          const f = ctx.createBiquadFilter();
          f.type = L.filter;
          const bright = 0.75 + 0.35 * v;
          f.frequency.setValueAtTime(clamp(L.freq * bright * Math.sqrt(p), 40, 19000), tb);
          if (L.freqEnd) f.frequency.exponentialRampToValueAtTime(clamp(L.freqEnd * Math.sqrt(p), 40, 19000), tb + atk + dec);
          f.Q.value = L.q ?? 1;
          const g = ctx.createGain();
          const peak = (L.gain ?? 1) * (last ? 1 : 0.8 - b * 0.08);
          this.env(g.gain, tb, peak, atk, dec);
          src.connect(f).connect(g).connect(out);
          end = Math.max(end, tb - t + atk + dec);
        }
        return end + 0.05;
      }
      case 'metal': {
        const atk = L.attack ?? 0.001;
        const g = ctx.createGain();
        this.env(g.gain, t, (L.gain ?? 1) * 0.35, atk, L.decay);
        let node: AudioNode = g;
        if (L.bp) {
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = L.bp;
          bp.Q.value = L.bpQ ?? 0.8;
          node.connect(bp);
          node = bp;
        }
        if (L.hp) {
          const hp = ctx.createBiquadFilter();
          hp.type = 'highpass';
          hp.frequency.value = L.hp;
          node.connect(hp);
          node = hp;
        }
        node.connect(out);
        const n = L.freqs.length;
        for (const fr of L.freqs) {
          const o = ctx.createOscillator();
          o.type = L.wave ?? 'square';
          const f = fr * p * (1 + (Math.random() - 0.5) * 0.004);
          o.frequency.setValueAtTime(f, t);
          if (L.glide) o.frequency.exponentialRampToValueAtTime(f * L.glide, t + atk + L.decay * 0.7);
          const og = ctx.createGain();
          og.gain.value = 1 / Math.sqrt(n);
          o.connect(og).connect(g);
          o.start(t);
          o.stop(t + atk + L.decay + 0.05);
        }
        return atk + L.decay + 0.05;
      }
      case 'modal': {
        const atk = L.attack ?? 0.002;
        const g = ctx.createGain();
        g.gain.value = L.gain ?? 1;
        let node: AudioNode = g;
        if (L.tremolo) {
          const trem = ctx.createGain();
          trem.gain.value = 1 - L.tremolo[1] / 2;
          const lfo = ctx.createOscillator();
          lfo.frequency.value = L.tremolo[0];
          const lg = ctx.createGain();
          lg.gain.value = L.tremolo[1] / 2;
          lfo.connect(lg).connect(trem.gain);
          lfo.start(t);
          lfo.stop(t + atk + L.decay + 0.1);
          g.connect(trem);
          node = trem;
        }
        node.connect(out);
        // Lower notes ring longer, higher notes shorter (physical bar behaviour)
        const decayScale = clamp(Math.pow(1 / p, 0.45), 0.4, 2.2);
        let longest = 0;
        L.partials.forEach(([r, gn, dm], idx) => {
          const f = L.f0 * p * r;
          if (f > 18000) return;
          const dec = L.decay * decayScale * (dm ?? 1) * (0.85 + 0.3 * v);
          const voices = L.beat && idx === 0 ? [0, L.beat] : [0];
          voices.forEach((det) => {
            const o = ctx.createOscillator();
            o.type = 'sine';
            o.frequency.setValueAtTime(f + det, t);
            if (L.glide) o.frequency.exponentialRampToValueAtTime((f + det) * L.glide, t + atk + dec);
            const og = ctx.createGain();
            this.env(og.gain, t, (gn * (0.55 + 0.45 * v ** (idx ? 0.6 : 1))) / voices.length, atk, dec);
            o.connect(og).connect(g);
            o.start(t);
            o.stop(t + atk + dec + 0.05);
          });
          longest = Math.max(longest, atk + dec);
        });
        if (L.hardness) {
          const src = this.noiseSrc(t, 0.03);
          const f = ctx.createBiquadFilter();
          f.type = 'bandpass';
          f.frequency.value = clamp(L.f0 * p * 2.5 + 3000 * L.hardness, 300, 14000);
          f.Q.value = 1.2;
          const cg = ctx.createGain();
          this.env(cg.gain, t, 0.35 * L.hardness * v, 0.0005, 0.012);
          src.connect(f).connect(cg).connect(out);
        }
        return longest + 0.05;
      }
      case 'scrape': {
        const grains = grain ? 2 : L.grains;
        let end = 0;
        for (let i = 0; i < grains; i++) {
          const tg = t + i * L.gap * (1 + i * 0.03) + Math.random() * 0.003;
          const src = this.noiseSrc(tg, 0.03);
          const f = ctx.createBiquadFilter();
          f.type = 'bandpass';
          f.frequency.value = L.freq * (0.92 + Math.random() * 0.16);
          f.Q.value = L.q ?? 4;
          const g = ctx.createGain();
          const shape = grain ? 1 : Math.sin((Math.PI * (i + 0.5)) / grains) * 0.6 + 0.4;
          this.env(g.gain, tg, (L.gain ?? 1) * shape, 0.0008, L.decay ?? 0.018);
          src.connect(f).connect(g).connect(out);
          end = tg - t + 0.04;
        }
        return end + 0.05;
      }
      case 'friction': {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        const f0 = L.f0 * p;
        const f1 = L.f1 * p;
        o.frequency.setValueAtTime(f0, t);
        o.frequency.exponentialRampToValueAtTime(f1, t + L.decay * 0.25);
        o.frequency.exponentialRampToValueAtTime(f0 * 0.8, t + L.decay);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = f1 * 1.5;
        bp.Q.value = 2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(MIN, t);
        g.gain.linearRampToValueAtTime((L.gain ?? 1) * 0.9, t + 0.02);
        g.gain.exponentialRampToValueAtTime(MIN, t + L.decay);
        o.connect(bp).connect(g).connect(out);
        o.start(t);
        o.stop(t + L.decay + 0.05);
        return L.decay + 0.05;
      }
      case 'whistle': {
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.value = L.f0 * p;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = L.trill ?? 38;
        const lg = ctx.createGain();
        lg.gain.value = L.f0 * 0.06;
        lfo.connect(lg).connect(o.frequency);
        const g = ctx.createGain();
        g.gain.setValueAtTime(MIN, t);
        g.gain.linearRampToValueAtTime((L.gain ?? 1) * 0.35, t + 0.015);
        g.gain.setValueAtTime((L.gain ?? 1) * 0.35, t + L.decay * 0.8);
        g.gain.exponentialRampToValueAtTime(MIN, t + L.decay);
        o.connect(g).connect(out);
        [o, lfo].forEach((n) => {
          n.start(t);
          n.stop(t + L.decay + 0.05);
        });
        return L.decay + 0.05;
      }
    }
  }

  /** Metronome click (accent on downbeat) */
  click(time: number, accent: boolean, level = 0.5) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = accent ? 1760 : 1175;
    const g = ctx.createGain();
    this.env(g.gain, time, level * (accent ? 0.5 : 0.32), 0.0008, 0.05);
    o.connect(g).connect(this.master);
    o.start(time);
    o.stop(time + 0.08);
  }
}
