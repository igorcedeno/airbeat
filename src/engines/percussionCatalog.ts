/**
 * AirBeat — World Percussion Catalog
 * 140+ synthesized instruments across 19 kits: drum kits, world percussion and melodic percussion.
 * Each pad sits in a normalized stage (x,y ∈ 0..1, sizes in "stage units" = height of a 16:9 frame),
 * laid out like a real kit seen from the player's seat while keeping the face/torso area clear.
 *
 * © 2026 Igor Cedeno, Quintana Roo, Mexico. All Rights Reserved.
 */
import type { Layer, Partial3, Voice } from './drumSynth';

export type Gesture = 'strike' | 'shake' | 'scrape' | 'any' | 'clap';
export type Shape =
  | 'drum' | 'kick' | 'handdrum' | 'tabla' | 'timpani' | 'taiko' | 'frame' | 'pot' | 'bucket' | 'talking' | 'cuica'
  | 'cymbal' | 'hihat' | 'gong' | 'bowl' | 'pan'
  | 'bar' | 'block' | 'slit' | 'tine' | 'cajon' | 'chime' | 'scraper' | 'washboard' | 'rainstick' | 'pad'
  | 'shaker' | 'bell' | 'triangle' | 'shell' | 'jawbone' | 'whistle' | 'castanets' | 'body';

export interface Instrument {
  id: string;
  name: string;
  es?: string;
  origin: string;
  voice: Voice;
  gesture: Gesture;
  shape: Shape;
  color: string;
  /** GM drum note (channel 10) for drum kits or reference note (C4=60) for melodic voices */
  midi: number;
  /** semitone range mapped from hand height inside the pad (talking drum, bayan, cuíca, 808 bass) */
  pitchFollow?: number;
  icon?: string;
}

export interface PadZone {
  upTo: number;
  inst: string;
  label?: string;
}

export interface PadDef {
  id: string;
  inst: string;
  x: number;
  y: number;
  r?: number;
  w?: number;
  h?: number;
  semis?: number;
  label?: string;
  zones?: PadZone[];
  zoneAxis?: 'r' | 'x' | 'y';
}

export interface PatternRow {
  /** "padId" or "padId:instId" (zone stroke) */
  hit: string;
  steps: string;
}

export interface Pattern {
  id: string;
  name: string;
  es?: string;
  bpm: number;
  beats: number;
  sub: number;
  rows: PatternRow[];
}

export type KitCategory = 'kits' | 'world' | 'melodic';

export interface Kit {
  id: string;
  name: string;
  es: string;
  category: KitCategory;
  region: string;
  emoji: string;
  pads: PadDef[];
  feet?: { right?: string; left?: string };
  patterns: Pattern[];
  melodic?: boolean;
  recommendedMode?: 'index' | 'palm' | 'stick';
}

// ───────────────────────────── layer helpers ─────────────────────────────
type MembraneX = Partial<Omit<Extract<Layer, { k: 'membrane' }>, 'k' | 'f0' | 'fEnd' | 'decay'>>;
type NoiseX = Partial<Omit<Extract<Layer, { k: 'noise' }>, 'k' | 'filter' | 'freq' | 'decay'>>;
type MetalX = Partial<Omit<Extract<Layer, { k: 'metal' }>, 'k' | 'freqs' | 'decay'>>;
type ModalX = Partial<Omit<Extract<Layer, { k: 'modal' }>, 'k' | 'f0' | 'partials' | 'decay'>>;

const mem = (f0: number, fEnd: number, decay: number, x: MembraneX = {}): Layer => ({ k: 'membrane', f0, fEnd, decay, ...x });
const noi = (filter: BiquadFilterType, freq: number, decay: number, x: NoiseX = {}): Layer => ({ k: 'noise', filter, freq, decay, ...x });
const met = (freqs: number[], decay: number, x: MetalX = {}): Layer => ({ k: 'metal', freqs, decay, ...x });
const mod = (f0: number, partials: Partial3[], decay: number, x: ModalX = {}): Layer => ({ k: 'modal', f0, partials, decay, ...x });
const scr = (freq: number, grains: number, gap: number, q = 4, gain = 1, decay = 0.018): Layer => ({ k: 'scrape', freq, grains, gap, q, gain, decay });
const v = (layers: Layer[], gain = 1, wet = 0.25, choke?: string): Voice => ({ layers, gain, wet, choke });

const CYM808 = [205.3, 304.4, 369.6, 522.7, 540, 800];
const cym = (mul: number) => CYM808.map((f) => f * mul);
const jingles = (freq = 7800, bursts = 3, decay = 0.2, gain = 0.8): Layer[] => [
  noi('bandpass', freq, decay, { q: 2.5, bursts, burstGap: 0.011, jitter: 0.006, gain }),
  met([freq * 0.72, freq * 0.91, freq * 1.13, freq * 1.31], decay * 1.6, { wave: 'sine', gain: 0.28 }),
];

const TOM: Partial3[] = [[1.5, 0.3, 0.5], [2.1, 0.12, 0.35]];
const HAND: Partial3[] = [[1.52, 0.35, 0.5], [2.0, 0.15, 0.3]];
const TABLA: Partial3[] = [[2, 0.7, 0.85], [3, 0.45, 0.7], [4, 0.25, 0.55], [5, 0.12, 0.4]];

// ───────────────────────────── instruments ─────────────────────────────
const I: Instrument[] = [];
const add = (
  id: string,
  name: string,
  es: string | undefined,
  origin: string,
  voice: Voice,
  gesture: Gesture,
  shape: Shape,
  color: string,
  midi: number,
  extra: Partial<Instrument> = {}
) => I.push({ id, name, es, origin, voice, gesture, shape, color, midi, ...extra });

// ── Acoustic rock / pop kit
add('kick', 'Kick Drum', 'Bombo', 'Drum kit (USA, 1920s)', v([mem(125, 48, 0.42, { pitchDecay: 0.055 }), noi('lowpass', 1400, 0.03, { gain: 0.55 }), noi('highpass', 3500, 0.006, { gain: 0.3 })], 1.25, 0.08), 'strike', 'kick', '#b91c1c', 36);
add('snare', 'Snare Drum', 'Redoblante', 'Military drum (Europe)', v([mem(225, 175, 0.16, { pitchDecay: 0.03, partials: [[1.6, 0.5, 0.7], [2.3, 0.3, 0.5]], gain: 0.8 }), noi('bandpass', 4500, 0.2, { q: 0.6, gain: 1.05 }), noi('highpass', 7000, 0.07, { gain: 0.4 })], 1, 0.28), 'strike', 'drum', '#dc2626', 38);
add('sideStick', 'Side Stick', 'Aro (rim click)', 'Drum kit', v([noi('bandpass', 1800, 0.03, { q: 3 }), mod(520, [[1, 1], [2.7, 0.5]], 0.05, { hardness: 0.8 })], 0.9, 0.2), 'strike', 'block', '#7f1d1d', 37);
add('hhClosed', 'Hi-Hat (closed)', 'Hi-hat cerrado', 'Drum kit (1920s)', v([met(cym(1.9), 0.05, { hp: 7000, bp: 10000 }), noi('highpass', 8500, 0.04, { gain: 0.45 })], 0.75, 0.12, 'hh'), 'strike', 'hihat', '#eab308', 42);
add('hhOpen', 'Hi-Hat (open)', 'Hi-hat abierto', 'Drum kit', v([met(cym(1.9), 0.48, { hp: 7000, bp: 10000 }), noi('highpass', 8000, 0.42, { gain: 0.45 })], 0.75, 0.2, 'hh'), 'strike', 'hihat', '#facc15', 46);
add('hhPedal', 'Hi-Hat Pedal', 'Pedal de hi-hat', 'Drum kit', v([met(cym(1.9), 0.03, { hp: 6000, bp: 9000 }), noi('bandpass', 2500, 0.02, { gain: 0.25 })], 0.6, 0.1, 'hh'), 'strike', 'pad', '#a16207', 44);
add('crash', 'Crash Cymbal', 'Platillo crash', 'Turkey / China', v([met(cym(1.6), 1.8, { hp: 5000, bp: 8000, bpQ: 0.5 }), noi('highpass', 5000, 1.6, { attack: 0.002, gain: 0.7 }), noi('bandpass', 3000, 0.3, { gain: 0.3 })], 0.9, 0.42), 'any', 'cymbal', '#f59e0b', 49);
add('splash', 'Splash Cymbal', 'Platillo splash', 'Drum kit', v([met(cym(2.3), 0.7, { hp: 7000, bp: 10000, bpQ: 0.5 }), noi('highpass', 7000, 0.6, { gain: 0.6 })], 0.8, 0.4), 'any', 'cymbal', '#fbbf24', 55);
add('china', 'China Cymbal', 'Platillo china', 'China', v([met(cym(1.4), 1.3, { hp: 3000, bp: 4000, bpQ: 1.4 }), noi('bandpass', 3500, 1.2, { q: 1.5, gain: 0.8 })], 0.85, 0.4), 'any', 'cymbal', '#d97706', 52);
add('ride', 'Ride Cymbal', 'Platillo ride', 'Turkey / USA (jazz)', v([met(cym(2.1), 1.2, { hp: 6000, gain: 0.6 }), mod(2400, [[1, 1], [1.48, 0.6], [2.1, 0.4]], 0.8, { gain: 0.2 }), noi('highpass', 9000, 0.9, { gain: 0.25 })], 0.8, 0.35), 'strike', 'cymbal', '#ca8a04', 51);
add('rideBell', 'Ride Bell', 'Campana del ride', 'Drum kit', v([mod(1850, [[1, 1], [1.5, 0.7], [2.43, 0.5], [3.6, 0.2]], 1.2, { hardness: 0.6 }), met(cym(2.4), 0.6, { hp: 6000, gain: 0.35 })], 0.75, 0.35), 'strike', 'cymbal', '#fde047', 53);
add('tomHi', 'High Tom', 'Tom agudo', 'Drum kit', v([mem(265, 185, 0.35, { pitchDecay: 0.08, partials: TOM }), noi('lowpass', 3000, 0.02, { gain: 0.3 })], 1, 0.3), 'strike', 'drum', '#ef4444', 50);
add('tomMid', 'Mid Tom', 'Tom medio', 'Drum kit', v([mem(200, 140, 0.42, { pitchDecay: 0.09, partials: TOM }), noi('lowpass', 2600, 0.02, { gain: 0.3 })], 1, 0.3), 'strike', 'drum', '#dc2626', 47);
add('tomFloor', 'Floor Tom', 'Tom de piso', 'Drum kit', v([mem(130, 88, 0.6, { pitchDecay: 0.12, partials: TOM }), noi('lowpass', 2000, 0.03, { gain: 0.35 })], 1.1, 0.3), 'strike', 'drum', '#b91c1c', 43);

// ── Electronic TR-808 / TR-909
add('k808', '808 Kick', 'Bombo 808', 'Roland TR-808 (Japan, 1980)', v([mem(160, 45, 1.0, { pitchDecay: 0.07, drive: 0.8 }), noi('highpass', 4000, 0.004, { gain: 0.2 })], 1.25, 0.05), 'strike', 'pad', '#a855f7', 36);
add('k909', '909 Kick', 'Bombo 909', 'Roland TR-909 (Japan, 1983)', v([mem(220, 55, 0.38, { pitchDecay: 0.04, drive: 1.6 }), noi('lowpass', 6000, 0.015, { gain: 0.4 })], 1.1, 0.05), 'strike', 'pad', '#9333ea', 35);
add('s808', '808 Snare', 'Caja 808', 'Roland TR-808', v([mem(238, 180, 0.09, { pitchDecay: 0.02, partials: [[1.85, 0.6, 0.8]] }), noi('highpass', 2500, 0.18, { gain: 0.8 })], 1, 0.22), 'strike', 'pad', '#ec4899', 40);
add('clap808', '808 Clap', 'Aplauso 808', 'Roland TR-808', v([noi('bandpass', 1100, 0.22, { q: 1.4, bursts: 4, burstGap: 0.011, gain: 1.2 })], 1, 0.3), 'strike', 'pad', '#f472b6', 39);
add('hc808', '808 Closed Hat', 'Hat cerrado 808', 'Roland TR-808', v([met(CYM808, 0.045, { hp: 8000, bp: 10500 })], 0.9, 0.1, 'hh8'), 'strike', 'pad', '#22d3ee', 42);
add('ho808', '808 Open Hat', 'Hat abierto 808', 'Roland TR-808', v([met(CYM808, 0.35, { hp: 8000, bp: 10500 })], 0.9, 0.15, 'hh8'), 'strike', 'pad', '#06b6d4', 46);
add('cb808', '808 Cowbell', 'Cencerro 808', 'Roland TR-808', v([met([540, 800], 0.32, { bp: 1000, bpQ: 0.9 })], 1.2, 0.15), 'strike', 'pad', '#f97316', 56);
add('rim808', '808 Rimshot', 'Rimshot 808', 'Roland TR-808', v([met([455, 1667], 0.03, { wave: 'triangle', hp: 300, gain: 2 })], 1, 0.15), 'strike', 'pad', '#fb7185', 37);
add('tl808', '808 Low Tom', 'Tom grave 808', 'Roland TR-808', v([mem(120, 90, 0.5, { pitchDecay: 0.2 })], 1.1, 0.2), 'strike', 'pad', '#8b5cf6', 45);
add('th808', '808 High Tom', 'Tom agudo 808', 'Roland TR-808', v([mem(180, 140, 0.4, { pitchDecay: 0.2 })], 1.1, 0.2), 'strike', 'pad', '#7c3aed', 50);
add('cg808', '808 Conga', 'Conga 808', 'Roland TR-808', v([mem(370, 330, 0.18, { pitchDecay: 0.05 })], 1, 0.2), 'strike', 'pad', '#14b8a6', 63);
add('cy808', '808 Cymbal', 'Platillo 808', 'Roland TR-808', v([met(CYM808, 1.6, { hp: 6000, bp: 9000 }), noi('highpass', 7000, 1.4, { gain: 0.4 })], 0.9, 0.3), 'strike', 'pad', '#facc15', 49);
add('bass808', '808 Sub Bass (height = pitch)', 'Bajo 808 (altura = tono)', 'Hip-hop / trap production', v([mem(55, 52, 1.4, { pitchDecay: 0.3, drive: 1 })], 1.2, 0.05), 'strike', 'pad', '#6366f1', 33, { pitchFollow: 12 });

// ── Afro-Cuban / Latin
add('quinto', 'Quinto (conga)', 'Quinto', 'Cuba (Congo roots)', v([mem(400, 380, 0.22, { pitchDecay: 0.03, partials: HAND }), noi('bandpass', 2500, 0.02, { q: 0.8, gain: 0.35 })], 1, 0.25), 'strike', 'handdrum', '#c2410c', 63);
add('conga', 'Conga', 'Conga', 'Cuba (Congo roots)', v([mem(300, 285, 0.28, { pitchDecay: 0.03, partials: HAND }), noi('bandpass', 2200, 0.02, { q: 0.8, gain: 0.35 })], 1, 0.25), 'strike', 'handdrum', '#9a3412', 62);
add('tumba', 'Tumba', 'Tumbadora', 'Cuba', v([mem(215, 205, 0.36, { pitchDecay: 0.03, partials: HAND }), noi('bandpass', 1800, 0.02, { q: 0.8, gain: 0.35 })], 1.1, 0.25), 'strike', 'handdrum', '#7c2d12', 64);
add('bongoMacho', 'Bongo (macho)', 'Bongó macho', 'Oriente, Cuba', v([mem(520, 490, 0.12, { partials: [[1.6, 0.3, 0.5]] }), noi('bandpass', 4000, 0.01, { gain: 0.3 })], 1, 0.22), 'strike', 'handdrum', '#b45309', 60);
add('bongoHembra', 'Bongo (hembra)', 'Bongó hembra', 'Oriente, Cuba', v([mem(380, 360, 0.15, { partials: [[1.6, 0.3, 0.5]] }), noi('bandpass', 3500, 0.01, { gain: 0.3 })], 1, 0.22), 'strike', 'handdrum', '#92400e', 61);
add('timbaleHi', 'Timbal (high)', 'Timbal agudo', 'Cuba (danzón)', v([mem(520, 470, 0.35, { partials: [[1.45, 0.4, 0.7], [2.3, 0.25, 0.5]] }), met([1800, 2650], 0.5, { wave: 'sine', gain: 0.25 }), noi('highpass', 3000, 0.05, { gain: 0.3 })], 1, 0.3), 'strike', 'drum', '#94a3b8', 65);
add('timbaleLo', 'Timbal (low)', 'Timbal grave', 'Cuba (danzón)', v([mem(380, 345, 0.4, { partials: [[1.45, 0.4, 0.7], [2.3, 0.25, 0.5]] }), met([1500, 2200], 0.5, { wave: 'sine', gain: 0.25 }), noi('highpass', 3000, 0.05, { gain: 0.3 })], 1, 0.3), 'strike', 'drum', '#64748b', 66);
add('cencerro', 'Cowbell (cencerro)', 'Cencerro', 'Cuba / Spain', v([met([562, 845], 0.25, { bp: 1500, bpQ: 1.5 }), noi('bandpass', 2500, 0.01, { gain: 0.3 })], 1.3, 0.2), 'strike', 'bell', '#78716c', 56);
add('campana', 'Bongo Bell (campana)', 'Campana de bongó', 'Cuba (son)', v([met([710, 1065], 0.3, { bp: 1800, bpQ: 1.5 }), noi('bandpass', 3000, 0.01, { gain: 0.3 })], 1.2, 0.2), 'strike', 'bell', '#a8a29e', 56);
add('claves', 'Claves', 'Claves', 'Cuba (Afro-Cuban son)', v([mod(2500, [[1, 1], [2.3, 0.15]], 0.07, { hardness: 0.8 })], 1, 0.3), 'strike', 'block', '#a16207', 75);
add('guiro', 'Güiro', 'Güiro', 'Puerto Rico / Cuba (Taíno)', v([scr(3200, 14, 0.012, 3)], 0.9, 0.2), 'scrape', 'scraper', '#ca8a04', 74);
add('maracas', 'Maracas', 'Maracas', 'Taíno / Venezuela / Mexico', v([noi('bandpass', 5500, 0.07, { q: 1.3, attack: 0.006, bursts: 2, burstGap: 0.018, jitter: 0.006 })], 1, 0.2), 'shake', 'shaker', '#e11d48', 70);
add('cabasa', 'Cabasa', 'Cabasa', 'Africa / Brazil', v([noi('highpass', 6000, 0.09, { attack: 0.01 })], 0.9, 0.15), 'shake', 'shaker', '#71717a', 69);
add('jamBlock', 'Jam Block', 'Bloque', 'Latin percussion', v([mod(900, [[1, 1], [2.6, 0.3, 0.5]], 0.1, { hardness: 1 })], 1, 0.25), 'strike', 'block', '#dc2626', 76);
add('vibraslap', 'Vibraslap', 'Vibraslap', 'Modern quijada (USA)', v([scr(2400, 22, 0.028, 6, 0.8, 0.04), mod(1200, [[1, 1], [2.1, 0.5]], 0.9, { gain: 0.25 })], 0.9, 0.3), 'strike', 'jawbone', '#57534e', 58);

// ── Brazil
add('surdoOpen', 'Surdo (open)', 'Surdo abierto', 'Rio de Janeiro, Brazil', v([mem(75, 62, 1.0, { pitchDecay: 0.1, partials: [[1.6, 0.25, 0.5]] }), noi('lowpass', 900, 0.03, { gain: 0.4 })], 1.25, 0.25, 'surdo'), 'strike', 'drum', '#0ea5e9', 41);
add('surdoMute', 'Surdo (muted)', 'Surdo abafado', 'Rio de Janeiro, Brazil', v([mem(80, 70, 0.18, { pitchDecay: 0.05 }), noi('lowpass', 900, 0.03, { gain: 0.4 })], 1.2, 0.2, 'surdo'), 'strike', 'drum', '#0284c7', 43);
add('caixa', 'Caixa', 'Caixa', 'Brazil (samba)', v([mem(320, 290, 0.1, { gain: 0.6 }), noi('bandpass', 5500, 0.22, { q: 0.7, gain: 1.1 })], 1, 0.25), 'strike', 'drum', '#38bdf8', 38);
add('repinique', 'Repinique', 'Repinique', 'Brazil (samba)', v([mem(420, 400, 0.25, { partials: [[1.5, 0.3]] }), noi('bandpass', 3500, 0.04, { gain: 0.4 })], 1, 0.28), 'strike', 'drum', '#7dd3fc', 50);
add('tamborim', 'Tamborim', 'Tamborim', 'Brazil (samba)', v([mem(700, 650, 0.08), noi('bandpass', 3000, 0.02, { gain: 0.5 })], 1, 0.25), 'strike', 'frame', '#e0f2fe', 60);
add('agogoHi', 'Agogô (high)', 'Agogó agudo', 'Yoruba → Brazil', v([mod(880, [[1, 1], [2.56, 0.35, 0.6], [4.6, 0.15, 0.4]], 0.7, { hardness: 0.7 })], 1, 0.3), 'strike', 'bell', '#d4d4d8', 67);
add('agogoLo', 'Agogô (low)', 'Agogó grave', 'Yoruba → Brazil', v([mod(660, [[1, 1], [2.56, 0.35, 0.6], [4.6, 0.15, 0.4]], 0.8, { hardness: 0.7 })], 1, 0.3), 'strike', 'bell', '#a1a1aa', 68);
add('pandeiro', 'Pandeiro', 'Pandeiro', 'Brazil (Portuguese roots)', v([mem(260, 230, 0.12, { gain: 0.6 }), ...jingles(7500, 3, 0.16)], 1, 0.25), 'strike', 'frame', '#fde68a', 54);
add('ganza', 'Ganzá', 'Ganzá', 'Brazil', v([noi('bandpass', 6500, 0.08, { q: 1, attack: 0.012, bursts: 2, burstGap: 0.02 })], 1, 0.15), 'shake', 'shaker', '#cbd5e1', 70);
add('cuica', 'Cuíca (height = pitch)', 'Cuíca (altura = tono)', 'Brazil (Bantu roots)', v([{ k: 'friction', f0: 520, f1: 820, decay: 0.22 }], 1, 0.2, 'cuica'), 'strike', 'cuica', '#fcd34d', 79, { pitchFollow: 9 });
add('recoReco', 'Reco-reco', 'Reco-reco', 'Brazil', v([scr(2600, 16, 0.01, 5)], 0.9, 0.2), 'scrape', 'scraper', '#94a3b8', 73);
add('apito', 'Apito (samba whistle)', 'Apito (silbato)', 'Brazil (samba)', v([{ k: 'whistle', f0: 2800, decay: 0.35 }], 0.8, 0.2), 'strike', 'whistle', '#fbbf24', 71);

// ── West Africa
add('djembeBass', 'Djembe Bass', 'Djembé bajo', 'Mali / Guinea (Mandé)', v([mem(75, 65, 0.35, { pitchDecay: 0.05, partials: [[2.2, 0.2, 0.4]] }), noi('lowpass', 600, 0.02, { gain: 0.3 })], 1.3, 0.25), 'strike', 'handdrum', '#a16207', 64);
add('djembeTone', 'Djembe Tone', 'Djembé tono', 'Mali / Guinea (Mandé)', v([mem(330, 310, 0.2, { partials: [[1.6, 0.4, 0.6], [2.4, 0.2, 0.4]] }), noi('bandpass', 2000, 0.015, { gain: 0.3 })], 1, 0.25), 'strike', 'handdrum', '#ca8a04', 63);
add('djembeSlap', 'Djembe Slap', 'Djembé slap', 'Mali / Guinea (Mandé)', v([mem(420, 400, 0.05, { gain: 0.5 }), noi('bandpass', 2800, 0.07, { q: 0.9, gain: 1.2 }), noi('highpass', 6000, 0.03, { gain: 0.4 })], 1, 0.25), 'strike', 'handdrum', '#eab308', 62);
add('dundunba', 'Dununba', 'Dununba', 'Guinea / Mali', v([mem(70, 60, 0.7), noi('lowpass', 1500, 0.03, { gain: 0.5 })], 1.25, 0.25), 'strike', 'drum', '#78350f', 41);
add('sangban', 'Sangban', 'Sangban', 'Guinea / Mali', v([mem(110, 100, 0.5), noi('lowpass', 1800, 0.03, { gain: 0.5 })], 1.2, 0.25), 'strike', 'drum', '#92400e', 43);
add('kenkeni', 'Kenkeni', 'Kenkeni', 'Guinea / Mali', v([mem(160, 150, 0.35), noi('lowpass', 2200, 0.03, { gain: 0.5 })], 1.1, 0.25), 'strike', 'drum', '#b45309', 45);
add('kenken', 'Kenken Bell', 'Campana kenken', 'Guinea', v([met([1180, 1730, 2620], 0.35, { wave: 'triangle', bp: 2200 })], 1.2, 0.2), 'strike', 'bell', '#a8a29e', 56);
add('talkingDrum', 'Talking Drum (height = pitch)', 'Tambor parlante (altura = tono)', 'Yoruba dùndún (Nigeria)', v([mem(180, 170, 0.5, { pitchDecay: 0.05, bend: 1.35, bendTime: 0.2, partials: [[1.5, 0.3]] })], 1.1, 0.25), 'strike', 'talking', '#d97706', 47, { pitchFollow: 12 });
add('shekere', 'Shekere', 'Shekere', 'Yoruba (Nigeria)', v([noi('bandpass', 4200, 0.12, { q: 0.9, attack: 0.01, bursts: 3, burstGap: 0.015, jitter: 0.008 }), mem(140, 120, 0.06, { gain: 0.25 })], 1, 0.2), 'shake', 'shaker', '#65a30d', 69);
add('gankoguiHi', 'Gankogui (high bell)', 'Gankogui agudo', 'Ewe (Ghana / Togo)', v([mod(1050, [[1, 1], [2.7, 0.4, 0.5], [5.1, 0.2, 0.3]], 0.55, { hardness: 0.9 })], 1, 0.25), 'strike', 'bell', '#d6d3d1', 67);
add('gankoguiLo', 'Gankogui (low bell)', 'Gankogui grave', 'Ewe (Ghana / Togo)', v([mod(760, [[1, 1], [2.7, 0.4, 0.5], [5.1, 0.2, 0.3]], 0.6, { hardness: 0.9 })], 1, 0.25), 'strike', 'bell', '#a8a29e', 68);
add('udu', 'Udu (clay pot)', 'Udu (vasija)', 'Igbo (Nigeria)', v([mem(160, 95, 0.5, { pitchDecay: 0.09 }), noi('lowpass', 800, 0.02, { gain: 0.2 })], 1.2, 0.3), 'strike', 'pot', '#9a3412', 77);
add('logHi', 'Log Drum (high)', 'Tronco (agudo)', 'Central / West Africa', v([mod(240, [[1, 1], [2.3, 0.3, 0.5], [3.9, 0.12, 0.3]], 0.45, { hardness: 0.4 })], 1.2, 0.3), 'strike', 'slit', '#854d0e', 76);
add('logLo', 'Log Drum (low)', 'Tronco (grave)', 'Central / West Africa', v([mod(180, [[1, 1], [2.3, 0.3, 0.5], [3.9, 0.12, 0.3]], 0.5, { hardness: 0.4 })], 1.2, 0.3), 'strike', 'slit', '#713f12', 77);

// ── Middle East & Mediterranean
add('doum', 'Darbuka Doum', 'Darbuka dum', 'Egypt / Turkey / Levant', v([mem(95, 82, 0.45, { pitchDecay: 0.04, partials: [[2.1, 0.2, 0.4]] }), noi('lowpass', 1200, 0.02, { gain: 0.3 })], 1.25, 0.3), 'strike', 'handdrum', '#c0841a', 41);
add('tek', 'Darbuka Tek', 'Darbuka tek', 'Egypt / Turkey / Levant', v([mem(620, 600, 0.06, { gain: 0.4 }), noi('bandpass', 4200, 0.05, { q: 1.2 }), mod(1400, [[1, 1], [1.6, 0.4]], 0.12, { gain: 0.3 })], 1, 0.3), 'strike', 'handdrum', '#e5b25d', 37);
add('ka', 'Darbuka Ka', 'Darbuka ka', 'Egypt / Turkey / Levant', v([noi('bandpass', 3200, 0.04), mem(520, 500, 0.04, { gain: 0.4 })], 0.8, 0.3), 'strike', 'handdrum', '#f2d49b', 62);
add('riq', 'Riq', 'Riq', 'Egypt / Arab world', v([mem(250, 230, 0.15, { gain: 0.7 }), ...jingles(8000, 2, 0.14, 0.6)], 1, 0.25), 'strike', 'frame', '#fef3c7', 54);
add('riqShake', 'Riq Jingles (shake)', 'Sonajas del riq', 'Egypt / Arab world', v(jingles(8000, 4, 0.16, 0.8), 0.9, 0.25), 'shake', 'frame', '#fde68a', 54);
add('bendir', 'Bendir (snare frame drum)', 'Bendir', 'Maghreb (North Africa)', v([mem(85, 75, 0.5), noi('bandpass', 1600, 0.35, { q: 0.8, attack: 0.01, gain: 0.5 })], 1.2, 0.35), 'strike', 'frame', '#d6b98c', 41);
add('daf', 'Daf', 'Daf', 'Persia / Kurdistan', v([mem(110, 100, 0.4), ...jingles(6500, 3, 0.25, 0.5)], 1.1, 0.35), 'strike', 'frame', '#e7d3b0', 41);
add('davul', 'Davul', 'Davul', 'Anatolia / Balkans', v([mem(60, 50, 0.7, { drive: 0.4 }), noi('lowpass', 900, 0.05, { gain: 0.6 })], 1.3, 0.3), 'strike', 'kick', '#7c2d12', 36);
add('zills', 'Zills (finger cymbals)', 'Zills (crótalos)', 'Egypt / Turkey', v([mod(2600, [[1, 1], [1.42, 0.7, 0.9], [2.31, 0.5, 0.7], [3.1, 0.3, 0.5]], 1.6, { hardness: 0.6 })], 0.8, 0.4), 'any', 'cymbal', '#fbbf24', 81);
add('naqqara', 'Naqqara', 'Naqqara', 'Arab world / Persia', v([mem(300, 260, 0.2, { partials: [[1.4, 0.4]] }), noi('bandpass', 2500, 0.03, { gain: 0.4 })], 1, 0.3), 'strike', 'pot', '#b45309', 60);

// ── India
add('tablaNa', 'Tabla Na (rim)', 'Tabla Na (borde)', 'North India (Hindustani)', v([mem(520, 515, 0.4, { pitchDecay: 0.02, partials: TABLA }), noi('bandpass', 3500, 0.01, { gain: 0.3 })], 0.9, 0.3), 'strike', 'tabla', '#57534e', 60);
add('tablaTin', 'Tabla Tin', 'Tabla Tin', 'North India (Hindustani)', v([mem(520, 515, 0.7, { pitchDecay: 0.02, partials: [[2, 0.8], [3, 0.5], [4, 0.3]], gain: 0.7 })], 0.9, 0.3), 'strike', 'tabla', '#44403c', 61);
add('tablaTun', 'Tabla Tun (center)', 'Tabla Tun (centro)', 'North India (Hindustani)', v([mem(520, 515, 0.9, { pitchDecay: 0.02, partials: [[2, 0.2], [3, 0.1]] })], 0.9, 0.3), 'strike', 'tabla', '#292524', 62);
add('bayanGe', 'Bayan Ge (height = bend)', 'Bayan Ge (altura = glissando)', 'North India (Hindustani)', v([mem(90, 85, 0.7, { bend: 1.5, bendTime: 0.25, partials: [[2, 0.25]] })], 1.25, 0.3), 'strike', 'tabla', '#a8a29e', 64, { pitchFollow: 7 });
add('bayanKe', 'Bayan Ke (flat slap)', 'Bayan Ke', 'North India (Hindustani)', v([mem(120, 110, 0.05), noi('lowpass', 900, 0.04, { gain: 0.6 })], 1.1, 0.25), 'strike', 'tabla', '#78716c', 41);
add('dholakHi', 'Dholak (treble)', 'Dholak agudo', 'North India / Pakistan', v([mem(380, 360, 0.15, { partials: [[1.6, 0.4]] }), noi('bandpass', 3000, 0.02, { gain: 0.4 })], 1, 0.25), 'strike', 'drum', '#c2410c', 60);
add('dholakLo', 'Dholak (bass)', 'Dholak grave', 'North India / Pakistan', v([mem(110, 100, 0.4, { bend: 1.15, bendTime: 0.2 }), noi('lowpass', 1200, 0.02, { gain: 0.3 })], 1.2, 0.25), 'strike', 'drum', '#9a3412', 64);
add('ghatam', 'Ghatam', 'Ghatam', 'South India (Carnatic)', v([mod(240, [[1, 1], [1.72, 0.5, 0.6], [2.9, 0.2, 0.4]], 0.25, { hardness: 0.7 }), noi('bandpass', 1800, 0.03, { gain: 0.4 })], 1.2, 0.3), 'strike', 'pot', '#b45309', 77);
add('kanjira', 'Kanjira', 'Kanjira', 'South India (Carnatic)', v([mem(420, 380, 0.25, { bend: 0.85 }), ...jingles(6800, 1, 0.18, 0.5)], 1, 0.25), 'strike', 'frame', '#fcd34d', 54);
add('manjira', 'Manjira', 'Manjira', 'India', v([mod(3100, [[1, 1], [1.38, 0.7], [2.2, 0.5], [2.9, 0.3]], 1.3, { hardness: 0.5 })], 0.8, 0.4), 'any', 'cymbal', '#facc15', 81);
add('ghungroo', 'Ghungroo (ankle bells)', 'Ghungroo (cascabeles)', 'India (Kathak dance)', v([noi('bandpass', 7000, 0.12, { q: 3, bursts: 5, burstGap: 0.009, jitter: 0.01 }), met([6100, 7700, 8900], 0.25, { wave: 'sine', gain: 0.3 })], 0.9, 0.3), 'shake', 'shaker', '#fde047', 54);

// ── Japan / China / Tibet
add('odaiko', 'Ō-daiko', 'Ō-daiko', 'Japan', v([mem(58, 46, 1.6, { pitchDecay: 0.12, partials: [[1.6, 0.3, 0.5], [2.3, 0.15, 0.3]] }), noi('lowpass', 700, 0.06, { gain: 0.7 })], 1.35, 0.45), 'strike', 'taiko', '#7f1d1d', 36);
add('nagado', 'Nagadō-daiko (don)', 'Nagadō-daiko (don)', 'Japan', v([mem(105, 88, 0.9, { partials: [[1.6, 0.3, 0.5]] }), noi('lowpass', 1400, 0.04, { gain: 0.5 })], 1.25, 0.4), 'strike', 'taiko', '#991b1b', 41);
add('kaRim', 'Taiko Rim (ka)', 'Borde del taiko (ka)', 'Japan', v([mod(1200, [[1, 1], [2.4, 0.4]], 0.05, { hardness: 1 })], 1, 0.3), 'strike', 'block', '#451a03', 37);
add('shime', 'Shime-daiko', 'Shime-daiko', 'Japan', v([mem(520, 500, 0.1, { partials: [[1.5, 0.3]] }), noi('bandpass', 3500, 0.02, { gain: 0.5 })], 1, 0.3), 'strike', 'drum', '#b91c1c', 38);
add('chappa', 'Chappa', 'Chappa', 'Japan', v([mod(2900, [[1, 1], [1.5, 0.6], [2.3, 0.4], [3.3, 0.3]], 0.5), noi('highpass', 6000, 0.1, { gain: 0.3 })], 0.8, 0.35), 'any', 'cymbal', '#eab308', 55);
add('luo', 'Chinese Gong (falling)', 'Gong chino (descendente)', 'China', v([met([220, 326, 431, 520, 698], 2.2, { wave: 'sine', glide: 0.82, gain: 1.2 }), noi('bandpass', 1200, 0.05)], 1.1, 0.45), 'any', 'gong', '#b45309', 52);
add('operaGong', 'Opera Gong (rising)', 'Gong de ópera (ascendente)', 'China (Peking opera)', v([met([330, 495, 742], 1.2, { wave: 'sine', glide: 1.25, gain: 1.2 }), noi('bandpass', 1800, 0.04, { gain: 0.6 })], 1.1, 0.4), 'any', 'gong', '#d97706', 52);
add('mokugyoHi', 'Mokugyo (high)', 'Mokugyo agudo', 'China / Japan (temple)', v([mod(620, [[1, 1], [2.25, 0.25, 0.4]], 0.14, { hardness: 0.6 })], 1.1, 0.35), 'strike', 'block', '#b45309', 76);
add('mokugyoMid', 'Mokugyo (mid)', 'Mokugyo medio', 'China / Japan (temple)', v([mod(480, [[1, 1], [2.25, 0.25, 0.4]], 0.15, { hardness: 0.6 })], 1.1, 0.35), 'strike', 'block', '#92400e', 77);
add('mokugyoLo', 'Mokugyo (low)', 'Mokugyo grave', 'China / Japan (temple)', v([mod(360, [[1, 1], [2.25, 0.25, 0.4]], 0.17, { hardness: 0.6 })], 1.1, 0.35), 'strike', 'block', '#78350f', 77);
add('singingBowl', 'Singing Bowl', 'Cuenco tibetano', 'Himalaya (Tibet / Nepal)', v([mod(220, [[1, 1], [2.71, 0.55, 0.8], [5.15, 0.25, 0.6], [8.2, 0.08, 0.4]], 9, { attack: 0.01, beat: 1.3, hardness: 0.2 })], 0.9, 0.5), 'any', 'bowl', '#ca8a04', 81);
add('rin', 'Rin Bell', 'Campana rin', 'Japan (Buddhist temple)', v([mod(740, [[1, 1], [2.6, 0.5, 0.7], [4.9, 0.25, 0.5]], 5, { beat: 2, hardness: 0.4 })], 0.8, 0.5), 'any', 'bowl', '#facc15', 81);

// ── Mayan, Aztec & Mexican ancestral
add('hueBass', 'Huēhuētl (center)', 'Huēhuētl (centro)', 'Mexica / Nahua (Mexico)', v([mem(72, 62, 0.9, { pitchDecay: 0.06, partials: [[1.55, 0.3, 0.5], [2.2, 0.15, 0.3]] }), noi('lowpass', 600, 0.03, { gain: 0.4 })], 1.3, 0.4), 'strike', 'drum', '#7c2d12', 41);
add('hueTone', 'Huēhuētl (edge)', 'Huēhuētl (orilla)', 'Mexica / Nahua (Mexico)', v([mem(150, 140, 0.35, { partials: [[1.6, 0.4]] }), noi('bandpass', 1800, 0.02, { gain: 0.4 })], 1.1, 0.35), 'strike', 'drum', '#9a3412', 43);
add('tepoHi', 'Teponaztli (high tongue)', 'Teponaztli (lengüeta aguda)', 'Mexica / Nahua (Mexico)', v([mod(300, [[1, 1], [2.42, 0.3, 0.5], [4.0, 0.1, 0.3]], 0.55, { hardness: 0.35 })], 1.2, 0.35), 'strike', 'slit', '#a16207', 76);
add('tepoLo', 'Teponaztli (low tongue)', 'Teponaztli (lengüeta grave)', 'Mexica / Nahua (Mexico)', v([mod(225, [[1, 1], [2.42, 0.3, 0.5], [4.0, 0.1, 0.3]], 0.6, { hardness: 0.35 })], 1.2, 0.35), 'strike', 'slit', '#854d0e', 77);
add('tunkulHi', "Tunk'ul (high)", "Tunk'ul (agudo)", 'Maya (Yucatán / Quintana Roo)', v([mod(200, [[1, 1], [2.3, 0.25, 0.5], [3.8, 0.1, 0.3]], 0.9, { hardness: 0.3 })], 1.25, 0.4), 'strike', 'slit', '#713f12', 76);
add('tunkulLo', "Tunk'ul (low)", "Tunk'ul (grave)", 'Maya (Yucatán / Quintana Roo)', v([mod(160, [[1, 1], [2.3, 0.25, 0.5], [3.8, 0.1, 0.3]], 1.0, { hardness: 0.3 })], 1.3, 0.4), 'strike', 'slit', '#5c3310', 77);
add('ayotl', 'Áyotl (turtle shell)', 'Áyotl (caparazón de tortuga)', 'Maya / Mexica (Mesoamerica)', v([mod(650, [[1, 1], [1.55, 0.7, 0.8], [2.3, 0.45, 0.6], [3.4, 0.2, 0.4]], 0.13, { hardness: 0.9 }), noi('bandpass', 2200, 0.02, { q: 1.2, gain: 0.4 })], 1.2, 0.35), 'strike', 'shell', '#65a30d', 76);
add('ayoyotes', 'Ayoyotes (seed rattles)', 'Ayoyotes', 'Mexica danza (Mexico)', v([noi('bandpass', 3500, 0.09, { q: 1.1, attack: 0.004, bursts: 4, burstGap: 0.012, jitter: 0.01 }), mod(1800, [[1, 1], [1.6, 0.6]], 0.03, { gain: 0.2 })], 1, 0.25), 'shake', 'shaker', '#a3a3a3', 69);
add('sonaja', 'Sonaja (gourd rattle)', 'Sonaja de guaje', 'Mesoamerica', v([noi('bandpass', 5200, 0.09, { q: 1.2, bursts: 2, burstGap: 0.016, jitter: 0.006 })], 1, 0.2), 'shake', 'shaker', '#ca8a04', 70);
add('rainstick', 'Rain Stick', 'Palo de lluvia', 'Andes / Mesoamerica', v([scr(4200, 40, 0.03, 2.5, 0.6, 0.03)], 0.9, 0.45), 'any', 'rainstick', '#a16207', 70);
add('quijada', 'Quijada (jawbone)', 'Quijada de burro', 'Afro-Mexican / Afro-Peruvian', v([scr(2200, 18, 0.022, 8, 1, 0.03), mod(900, [[1, 1], [1.8, 0.5]], 0.05, { hardness: 1 })], 1, 0.3), 'strike', 'jawbone', '#e7e5e4', 58);
add('raspador', 'Raspador', 'Raspador', 'Mesoamerica', v([scr(2800, 12, 0.014, 4)], 0.9, 0.25), 'scrape', 'scraper', '#92400e', 73);
add('waterDrum', 'Water Drum', 'Tambor de agua', 'Indigenous North America / Mexico', v([mem(120, 90, 0.7, { pitchDecay: 0.12, partials: [[1.5, 0.35, 0.6]] }), noi('lowpass', 400, 0.05, { gain: 0.3 })], 1.25, 0.4), 'strike', 'pot', '#0e7490', 64);

// ── Orchestra
add('timpani', 'Timpani (height = pedal)', 'Timbales sinfónicos (altura = pedal)', 'Ottoman → European orchestra', v([mem(87.31, 86.4, 2.2, { pitchDecay: 0.1, partials: [[1.5, 0.6, 0.7], [1.99, 0.45, 0.6], [2.44, 0.25, 0.5], [2.9, 0.12, 0.4]] }), noi('lowpass', 400, 0.03, { gain: 0.4 })], 1.2, 0.5), 'strike', 'timpani', '#b87333', 41, { pitchFollow: 4 });
add('concertSnare', 'Concert Snare', 'Tambor de concierto', 'European orchestra', v([mem(260, 220, 0.14, { gain: 0.6 }), noi('bandpass', 5000, 0.3, { q: 0.5, gain: 1.1 })], 1, 0.4), 'strike', 'drum', '#e5e7eb', 38);
add('bassDrum', 'Concert Bass Drum', 'Gran cassa', 'European orchestra', v([mem(55, 48, 1.8, { pitchDecay: 0.15, partials: [[1.6, 0.4, 0.6], [2.3, 0.2, 0.4]] }), noi('lowpass', 300, 0.1, { gain: 0.5 })], 1.35, 0.55), 'strike', 'kick', '#1e3a8a', 35);
add('clash', 'Clash Cymbals', 'Platillos de choque', 'Turkey → orchestra', v([noi('highpass', 3000, 2.2, { attack: 0.003 }), met(cym(1.3), 2, { hp: 4000, bp: 6500 }), noi('bandpass', 2000, 0.08, { gain: 0.6 })], 0.95, 0.5), 'any', 'cymbal', '#eab308', 57);
add('suspCym', 'Suspended Cymbal', 'Platillo suspendido', 'Orchestra', v([noi('highpass', 4000, 2.5, { attack: 0.05, gain: 0.8 }), met(cym(1.5), 2.5, { attack: 0.04, hp: 4500 })], 0.85, 0.5), 'any', 'cymbal', '#fbbf24', 49);
add('triangle', 'Triangle', 'Triángulo', 'Europe (Ottoman influence)', v([mod(1320, [[1, 0.5, 1], [1.81, 0.6, 1], [2.73, 0.5, 0.9], [3.61, 0.45, 0.8], [4.89, 0.35, 0.7], [6.21, 0.25, 0.6]], 3.5, { hardness: 0.9 })], 0.7, 0.4), 'any', 'triangle', '#e5e7eb', 81);
add('tubular', 'Tubular Bells', 'Campanas tubulares', 'Orchestra (19th c.)', v([mod(523.25, [[1, 1, 1], [2, 0.5, 0.8], [3, 0.6, 0.6], [4.2, 0.3, 0.5], [5.4, 0.2, 0.4]], 6, { beat: 1, hardness: 0.5 })], 0.75, 0.5), 'strike', 'chime', '#d1d5db', 72);
add('tamtam', 'Tam-tam', 'Tam-tam', 'China → orchestra', v([met([95, 143, 187, 233, 301, 377, 452, 588], 7, { wave: 'sine', attack: 0.25, gain: 1.4 }), noi('bandpass', 600, 5, { attack: 0.3, gain: 0.4 })], 1.1, 0.6), 'any', 'gong', '#92400e', 52);
add('woodblock', 'Wood Block', 'Caja china', 'China → orchestra', v([mod(1000, [[1, 1], [2.6, 0.35, 0.5]], 0.07, { hardness: 1 })], 1, 0.35), 'strike', 'block', '#b45309', 76);
add('tambourine', 'Tambourine', 'Pandereta', 'Mediterranean / Middle East', v([mem(300, 280, 0.08, { gain: 0.3 }), ...jingles(7800, 3, 0.22, 0.8)], 1, 0.35), 'shake', 'frame', '#fef3c7', 54);
add('castanets', 'Castanets', 'Castañuelas', 'Spain (flamenco)', v([noi('bandpass', 2800, 0.03, { q: 3, bursts: 2, burstGap: 0.028 }), mod(1700, [[1, 1], [2.1, 0.4]], 0.04, { hardness: 1, gain: 0.4 })], 1, 0.35), 'strike', 'castanets', '#7c2d12', 75);

// ── Melodic percussion voices (reference pitch = C4 unless noted)
add('marimba', 'Marimba', 'Marimba', 'Africa → Guatemala / Mexico', v([mod(261.63, [[1, 1, 1], [3.93, 0.28, 0.3], [9.17, 0.08, 0.12]], 1.4, { hardness: 0.35 })], 1, 0.3), 'strike', 'bar', '#9a3412', 60);
add('marimbaChiapas', 'Marimba Chiapaneca (with charleo buzz)', 'Marimba chiapaneca (con charleo)', 'Chiapas, Mexico', v([mod(261.63, [[1, 1, 1], [3.93, 0.3, 0.3], [9.17, 0.08, 0.12]], 1.2, { hardness: 0.45 }), met([262.4], 0.45, { wave: 'sawtooth', bp: 1200, bpQ: 0.7, gain: 0.22 })], 1, 0.3), 'strike', 'bar', '#7c2d12', 60);
add('xylophone', 'Xylophone', 'Xilófono', 'Africa / Asia → Europe', v([mod(523.25, [[1, 1, 1], [3.0, 0.45, 0.45], [6.2, 0.15, 0.25]], 0.55, { hardness: 0.9 })], 0.9, 0.3), 'strike', 'bar', '#c2410c', 72);
add('vibraphone', 'Vibraphone', 'Vibráfono', 'USA (1921)', v([mod(261.63, [[1, 1, 1], [4.0, 0.22, 0.35], [10, 0.06, 0.18]], 3.2, { tremolo: [5.2, 0.45], hardness: 0.3 })], 0.9, 0.4), 'strike', 'bar', '#94a3b8', 60);
add('glockenspiel', 'Glockenspiel', 'Glockenspiel', 'Germany', v([mod(523.25, [[1, 1, 1], [2.76, 0.35, 0.55], [5.4, 0.2, 0.35], [8.93, 0.08, 0.25]], 2.2, { hardness: 0.8 })], 0.7, 0.45), 'strike', 'bar', '#cbd5e1', 72);
add('kalimba', 'Kalimba / Mbira', 'Kalimba / Mbira', 'Zimbabwe / Southern Africa', v([mod(261.63, [[1, 1, 1], [5.93, 0.22, 0.25], [11.3, 0.05, 0.15]], 1.6, { hardness: 0.6 })], 1, 0.35), 'strike', 'tine', '#d6d3d1', 60);
add('steelpan', 'Steel Pan', 'Steel pan (tambor metálico)', 'Trinidad & Tobago', v([mod(261.63, [[1, 1, 1], [2, 0.55, 0.7], [3, 0.3, 0.5], [4, 0.12, 0.35]], 1.8, { attack: 0.003, beat: 0.8, hardness: 0.35 })], 0.9, 0.35), 'strike', 'pan', '#cbd5e1', 60);
add('handpan', 'Handpan', 'Handpan', 'Switzerland (Hang, 2000)', v([mod(146.83, [[1, 1, 1], [2, 0.5, 0.8], [3, 0.22, 0.6]], 3.5, { attack: 0.006, beat: 0.6, hardness: 0.15 })], 1, 0.5), 'strike', 'pan', '#a8a29e', 50);

// ── Body & street
add('stomp', 'Stomp', 'Pisotón', 'Body percussion', v([mem(70, 50, 0.25), noi('lowpass', 400, 0.06, { gain: 0.8 })], 1.3, 0.45), 'strike', 'kick', '#57534e', 36, { icon: '🦶' });
add('clap', 'Hand Clap', 'Palmada', 'Body percussion (everywhere)', v([noi('bandpass', 1400, 0.14, { q: 1.1, bursts: 3, burstGap: 0.009, jitter: 0.003, gain: 1.2 }), noi('highpass', 3000, 0.04, { gain: 0.4 })], 1.1, 0.4), 'clap', 'body', '#f472b6', 39, { icon: '👏' });
add('snap', 'Finger Snap', 'Chasquido', 'Body percussion', v([noi('bandpass', 2800, 0.025, { q: 4 }), mod(1800, [[1, 1]], 0.02, { hardness: 1 })], 1, 0.35), 'strike', 'body', '#a78bfa', 39, { icon: '🫰' });
add('chest', 'Chest Thump', 'Golpe de pecho', 'Body percussion', v([mem(90, 70, 0.12), noi('lowpass', 500, 0.03)], 1.2, 0.3), 'strike', 'body', '#fb923c', 41, { icon: '🫀' });
add('thigh', 'Thigh Slap', 'Palmada en muslo', 'Body percussion (hambone)', v([noi('bandpass', 1200, 0.05, { q: 0.8 }), mem(200, 180, 0.05, { gain: 0.4 })], 1.1, 0.3), 'strike', 'body', '#fdba74', 37, { icon: '🦵' });
add('cajonBass', 'Cajón (bass)', 'Cajón (grave)', 'Afro-Peruvian', v([mem(85, 70, 0.3, { partials: [[1.8, 0.2]] }), noi('lowpass', 1000, 0.03, { gain: 0.5 })], 1.25, 0.25), 'strike', 'cajon', '#a16207', 36);
add('cajonSlap', 'Cajón (slap)', 'Cajón (agudo)', 'Afro-Peruvian', v([mem(300, 280, 0.05, { gain: 0.5 }), noi('bandpass', 3500, 0.16, { q: 0.8, gain: 0.9 })], 1, 0.25), 'strike', 'cajon', '#ca8a04', 38);
add('bucket', 'Bucket Drum', 'Cubeta', 'Street drumming (USA)', v([mem(180, 160, 0.18, { partials: [[1.4, 0.5], [2.3, 0.3]] }), noi('bandpass', 1500, 0.02)], 1.1, 0.3), 'strike', 'bucket', '#2563eb', 47);
add('washboard', 'Washboard', 'Tabla de lavar', 'Zydeco / Jug band (USA)', v([scr(3600, 10, 0.012, 3)], 0.9, 0.2), 'scrape', 'washboard', '#9ca3af', 73);

export const INSTRUMENTS: Record<string, Instrument> = Object.fromEntries(I.map((i) => [i.id, i]));

// ───────────────────────────── note helpers ─────────────────────────────
const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const noteName = (midi: number) => `${NOTE_NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
export const noteMidi = (name: string): number => {
  const m = /^([A-G]#?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`Bad note ${name}`);
  return NOTE_NAMES.indexOf(m[1]) + (Number(m[2]) + 1) * 12;
};
const isSharp = (midi: number) => NOTE_NAMES[midi % 12].includes('#');

/** Build a melody pattern: one note (or "-" rest) per step */
function melody(id: string, name: string, es: string, bpm: number, beats: number, sub: number, notes: string[], octaveShift = 0): Pattern {
  const len = beats * sub;
  const rows = new Map<string, string[]>();
  notes.slice(0, len).forEach((n, i) => {
    if (n === '-') return;
    const nn = noteName(noteMidi(n) + octaveShift * 12);
    if (!rows.has(nn)) rows.set(nn, Array(len).fill('.'));
    rows.get(nn)![i] = 'x';
  });
  return { id, name, es, bpm, beats, sub, rows: [...rows.entries()].map(([hit, s]) => ({ hit, steps: s.join('') })) };
}

const SCALE = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5'];
const ODE = ['E4', 'E4', 'F4', 'G4', 'G4', 'F4', 'E4', 'D4', 'C4', 'C4', 'D4', 'E4', 'E4', '-', 'D4', 'D4'];
const TWINKLE = ['C4', 'C4', 'G4', 'G4', 'A4', 'A4', 'G4', '-', 'F4', 'F4', 'E4', 'E4', 'D4', 'D4', 'C4', '-'];
const melodicPatterns = (shift: number) => [
  melody('scale', 'C major scale', 'Escala de Do mayor', 90, 4, 2, SCALE, shift),
  melody('twinkle', 'Twinkle Twinkle (trad.)', 'Estrellita (trad.)', 100, 16, 1, TWINKLE, shift),
  melody('ode', 'Ode to Joy (Beethoven)', 'Himno a la alegría (Beethoven)', 100, 16, 1, ODE, shift),
];

/** Chromatic mallet keyboard: naturals in a front row, sharps in a raised back row */
function malletPads(inst: string, lowMidi: number, highMidi: number): PadDef[] {
  const base = INSTRUMENTS[inst].midi;
  const naturals: number[] = [];
  for (let m = lowMidi; m <= highMidi; m++) if (!isSharp(m)) naturals.push(m);
  const n = naturals.length;
  const x0 = 0.05;
  const x1 = 0.95;
  const step = (x1 - x0) / (n - 1);
  const pads: PadDef[] = [];
  naturals.forEach((m, i) => {
    const h = 0.4 - (i / (n - 1)) * 0.15;
    pads.push({ id: noteName(m), inst, x: x0 + i * step, y: 0.76, w: 0.088, h, semis: m - base, label: noteName(m) });
  });
  naturals.forEach((m, i) => {
    if (i < n - 1 && isSharp(m + 1)) {
      pads.push({ id: noteName(m + 1), inst, x: x0 + (i + 0.5) * step, y: 0.43, w: 0.078, h: 0.19 - (i / (n - 1)) * 0.05, semis: m + 1 - base, label: noteName(m + 1) });
    }
  });
  return pads;
}

function kalimbaPads(): PadDef[] {
  const notes = ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4', 'C5', 'D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6', 'D6', 'E6'];
  return notes.map((nm, i) => {
    // classic kalimba layout: lowest tine in the centre, alternating right / left outward
    const slot = i === 0 ? 0 : i % 2 === 1 ? Math.ceil(i / 2) : -Math.ceil(i / 2);
    const h = 0.42 - i * 0.014;
    return { id: nm, inst: 'kalimba', x: 0.5 + slot * 0.049, y: 0.5 + h / 2, w: 0.072, h, semis: noteMidi(nm) - 60, label: nm };
  });
}

function steelPanPads(): PadDef[] {
  const ring = (cx: number, notes: string[], center: string) => {
    const pads: PadDef[] = notes.map((nm, i) => {
      const a = -Math.PI / 2 + (i / notes.length) * Math.PI * 2;
      return { id: nm, inst: 'steelpan', x: cx + (Math.cos(a) * 0.185) / 1.778, y: 0.6 + Math.sin(a) * 0.185, r: 0.068, semis: noteMidi(nm) - 60, label: nm };
    });
    pads.push({ id: center, inst: 'steelpan', x: cx, y: 0.6, r: 0.075, semis: noteMidi(center) - 60, label: center });
    return pads;
  };
  return [...ring(0.24, ['C4', 'D4', 'E4', 'F4', 'G4', 'A4', 'B4'], 'C5'), ...ring(0.76, ['D5', 'E5', 'F5', 'G5', 'A5', 'B5', 'C6'], 'D6')];
}

function handpanPads(): PadDef[] {
  // D Kurd: D3 ding | A3 Bb3 C4 D4 E4 F4 G4 A4 zig-zag around the shell
  const notes = ['A3', 'A#3', 'C4', 'D4', 'E4', 'F4', 'G4', 'A4'];
  const order = [4, 3, 5, 2, 6, 1, 7, 0]; // angular slots (zig-zag like a real handpan)
  const pads: PadDef[] = notes.map((nm, i) => {
    const a = Math.PI / 2 + ((order[i] + 0.5) / 8) * Math.PI * 2;
    return { id: nm, inst: 'handpan', x: 0.5 + (Math.cos(a) * 0.255) / 1.778, y: 0.62 + Math.sin(a) * 0.255, r: 0.072, semis: noteMidi(nm) - 50, label: nm.replace('#', '♯') };
  });
  pads.push({ id: 'D3', inst: 'handpan', x: 0.5, y: 0.62, r: 0.1, semis: 0, label: 'D3 ding' });
  return pads;
}

// ───────────────────────────── kits ─────────────────────────────
export const KITS: Kit[] = [
  {
    id: 'rock',
    name: 'Rock / Pop Drum Kit',
    es: 'Batería rock / pop',
    category: 'kits',
    region: 'USA / UK',
    emoji: '🥁',
    recommendedMode: 'stick',
    feet: { right: 'kick', left: 'hhPedal' },
    pads: [
      { id: 'crash', inst: 'crash', x: 0.12, y: 0.2, r: 0.13 },
      { id: 'china', inst: 'china', x: 0.29, y: 0.15, r: 0.085 },
      { id: 'hhOpen', inst: 'hhOpen', x: 0.07, y: 0.45, r: 0.085 },
      { id: 'hhClosed', inst: 'hhClosed', x: 0.19, y: 0.6, r: 0.11 },
      { id: 'snare', inst: 'snare', x: 0.33, y: 0.8, r: 0.12, zones: [{ upTo: 0.82, inst: 'snare' }, { upTo: 1.01, inst: 'sideStick', label: 'rim' }] },
      { id: 'tomHi', inst: 'tomHi', x: 0.37, y: 0.47, r: 0.09 },
      { id: 'tomMid', inst: 'tomMid', x: 0.63, y: 0.47, r: 0.095 },
      { id: 'tomFloor', inst: 'tomFloor', x: 0.68, y: 0.81, r: 0.13 },
      { id: 'ride', inst: 'ride', x: 0.87, y: 0.43, r: 0.13, zones: [{ upTo: 0.3, inst: 'rideBell', label: 'bell' }, { upTo: 1.01, inst: 'ride' }] },
      { id: 'splash', inst: 'splash', x: 0.88, y: 0.16, r: 0.085 },
      { id: 'kick', inst: 'kick', x: 0.5, y: 0.89, r: 0.1 },
      { id: 'hhPedal', inst: 'hhPedal', x: 0.16, y: 0.9, r: 0.06 },
    ],
    patterns: [
      { id: 'rock', name: 'Basic Rock Beat', es: 'Ritmo rock básico', bpm: 96, beats: 4, sub: 4, rows: [{ hit: 'hhClosed', steps: 'x.x.x.x.x.x.x.x.' }, { hit: 'snare', steps: '....X.......X...' }, { hit: 'kick', steps: 'x.......x.x.....' }] },
      { id: 'disco', name: 'Disco Four-on-the-Floor', es: 'Disco (bombo a negras)', bpm: 112, beats: 4, sub: 4, rows: [{ hit: 'kick', steps: 'x...x...x...x...' }, { hit: 'hhOpen', steps: '..x...x...x...x.' }, { hit: 'snare', steps: '....x.......x...' }] },
      { id: 'funk', name: '16th-note Funk', es: 'Funk en semicorcheas', bpm: 90, beats: 4, sub: 4, rows: [{ hit: 'hhClosed', steps: 'xgxgxgxgxgxgxgxg' }, { hit: 'snare', steps: '....X..g.g..X..g' }, { hit: 'kick', steps: 'x.x....x..x.....' }] },
      { id: 'jazz', name: 'Jazz Ride Swing', es: 'Swing de jazz (ride)', bpm: 120, beats: 4, sub: 3, rows: [{ hit: 'ride', steps: 'x..x.xx..x.x' }, { hit: 'hhPedal', steps: '...x.....x..' }] },
    ],
  },
  {
    id: 'electro',
    name: 'Electronic 808 / 909',
    es: 'Electrónica 808 / 909',
    category: 'kits',
    region: 'Japan → global',
    emoji: '🎛️',
    recommendedMode: 'index',
    feet: { right: 'k808', left: 'clap808' },
    pads: [
      { id: 'hc808', inst: 'hc808', x: 0.09, y: 0.3, w: 0.17, h: 0.17 },
      { id: 'ho808', inst: 'ho808', x: 0.21, y: 0.3, w: 0.17, h: 0.17 },
      { id: 'clap808', inst: 'clap808', x: 0.09, y: 0.55, w: 0.17, h: 0.17 },
      { id: 's808', inst: 's808', x: 0.21, y: 0.55, w: 0.17, h: 0.17 },
      { id: 'k909', inst: 'k909', x: 0.09, y: 0.8, w: 0.17, h: 0.17 },
      { id: 'k808', inst: 'k808', x: 0.21, y: 0.8, w: 0.17, h: 0.17 },
      { id: 'cy808', inst: 'cy808', x: 0.79, y: 0.3, w: 0.17, h: 0.17 },
      { id: 'cb808', inst: 'cb808', x: 0.91, y: 0.3, w: 0.17, h: 0.17 },
      { id: 'th808', inst: 'th808', x: 0.79, y: 0.55, w: 0.17, h: 0.17 },
      { id: 'cg808', inst: 'cg808', x: 0.91, y: 0.55, w: 0.17, h: 0.17 },
      { id: 'tl808', inst: 'tl808', x: 0.79, y: 0.8, w: 0.17, h: 0.17 },
      { id: 'rim808', inst: 'rim808', x: 0.91, y: 0.8, w: 0.17, h: 0.17 },
      { id: 'bass808', inst: 'bass808', x: 0.5, y: 0.87, w: 0.5, h: 0.17, label: '808 Bass ↕' },
    ],
    patterns: [
      { id: 'house', name: 'House', es: 'House', bpm: 122, beats: 4, sub: 4, rows: [{ hit: 'k909', steps: 'x...x...x...x...' }, { hit: 'clap808', steps: '....x.......x...' }, { hit: 'ho808', steps: '..x...x...x...x.' }] },
      { id: 'boombap', name: 'Boom Bap', es: 'Boom bap', bpm: 90, beats: 4, sub: 4, rows: [{ hit: 'k808', steps: 'x......x.xx.....' }, { hit: 's808', steps: '....X.......X...' }, { hit: 'hc808', steps: 'x.x.x.x.x.x.x.x.' }] },
      { id: 'trap', name: 'Trap (half-time)', es: 'Trap (medio tiempo)', bpm: 70, beats: 4, sub: 4, rows: [{ hit: 'k808', steps: 'x......x..x.....' }, { hit: 'clap808', steps: '........X.......' }, { hit: 'hc808', steps: 'xgxgxgxxxgxgxxxx' }] },
    ],
  },
  {
    id: 'latin',
    name: 'Afro-Cuban & Latin',
    es: 'Afrocubana y latina',
    category: 'world',
    region: 'Cuba · Puerto Rico · Caribbean',
    emoji: '🪘',
    recommendedMode: 'palm',
    feet: { right: 'tumba', left: 'cencerro' },
    pads: [
      { id: 'cencerro', inst: 'cencerro', x: 0.08, y: 0.24, r: 0.07 },
      { id: 'campana', inst: 'campana', x: 0.21, y: 0.2, r: 0.06 },
      { id: 'timbaleHi', inst: 'timbaleHi', x: 0.13, y: 0.5, r: 0.09 },
      { id: 'timbaleLo', inst: 'timbaleLo', x: 0.27, y: 0.55, r: 0.1 },
      { id: 'bongoMacho', inst: 'bongoMacho', x: 0.1, y: 0.79, r: 0.075 },
      { id: 'bongoHembra', inst: 'bongoHembra', x: 0.22, y: 0.82, r: 0.09 },
      { id: 'claves', inst: 'claves', x: 0.38, y: 0.88, w: 0.22, h: 0.07 },
      { id: 'vibraslap', inst: 'vibraslap', x: 0.39, y: 0.66, r: 0.06 },
      { id: 'quinto', inst: 'quinto', x: 0.66, y: 0.6, r: 0.095 },
      { id: 'conga', inst: 'conga', x: 0.78, y: 0.7, r: 0.105, zones: [{ upTo: 0.72, inst: 'conga' }, { upTo: 1.01, inst: 'djembeSlap', label: 'slap' }] },
      { id: 'tumba', inst: 'tumba', x: 0.9, y: 0.79, r: 0.11 },
      { id: 'guiro', inst: 'guiro', x: 0.62, y: 0.89, w: 0.26, h: 0.09 },
      { id: 'jamBlock', inst: 'jamBlock', x: 0.89, y: 0.47, w: 0.14, h: 0.08 },
      { id: 'cabasa', inst: 'cabasa', x: 0.76, y: 0.21, r: 0.075 },
      { id: 'maracas', inst: 'maracas', x: 0.9, y: 0.22, r: 0.08 },
    ],
    patterns: [
      { id: 'clave', name: 'Son Clave 3-2', es: 'Clave de son 3-2', bpm: 100, beats: 4, sub: 4, rows: [{ hit: 'claves', steps: 'x..x..x...x.x...' }] },
      { id: 'tumbao', name: 'Conga Tumbao', es: 'Tumbao de conga', bpm: 100, beats: 4, sub: 4, rows: [{ hit: 'conga', steps: 'g...X...g...x.x.' }, { hit: 'tumba', steps: '..............x.' }, { hit: 'claves', steps: 'x..x..x...x.x...' }] },
      { id: 'chacha', name: 'Cha-cha-chá', es: 'Chachachá', bpm: 116, beats: 4, sub: 4, rows: [{ hit: 'cencerro', steps: 'x...x...x...x...' }, { hit: 'guiro', steps: 'x...x.x.x...x.x.' }, { hit: 'conga', steps: '......x.....x.x.' }] },
    ],
  },
  {
    id: 'brazil',
    name: 'Brazilian Samba Bateria',
    es: 'Batería de samba brasileña',
    category: 'world',
    region: 'Rio de Janeiro · Bahia',
    emoji: '🇧🇷',
    recommendedMode: 'stick',
    feet: { right: 'surdoOpen', left: 'surdoMute' },
    pads: [
      { id: 'agogoHi', inst: 'agogoHi', x: 0.09, y: 0.22, r: 0.06 },
      { id: 'agogoLo', inst: 'agogoLo', x: 0.2, y: 0.27, r: 0.07 },
      { id: 'repinique', inst: 'repinique', x: 0.1, y: 0.53, r: 0.09 },
      { id: 'tamborim', inst: 'tamborim', x: 0.26, y: 0.5, r: 0.07 },
      { id: 'caixa', inst: 'caixa', x: 0.22, y: 0.79, r: 0.11 },
      { id: 'cuica', inst: 'cuica', x: 0.39, y: 0.82, r: 0.08, label: 'Cuíca ↕' },
      { id: 'recoReco', inst: 'recoReco', x: 0.62, y: 0.62, w: 0.2, h: 0.08 },
      { id: 'surdoMute', inst: 'surdoMute', x: 0.65, y: 0.86, r: 0.1 },
      { id: 'surdoOpen', inst: 'surdoOpen', x: 0.86, y: 0.78, r: 0.14 },
      { id: 'pandeiro', inst: 'pandeiro', x: 0.88, y: 0.45, r: 0.1 },
      { id: 'ganza', inst: 'ganza', x: 0.75, y: 0.22, r: 0.08 },
      { id: 'apito', inst: 'apito', x: 0.92, y: 0.18, r: 0.06 },
    ],
    patterns: [
      { id: 'samba', name: 'Samba Batucada', es: 'Batucada de samba', bpm: 100, beats: 4, sub: 4, rows: [{ hit: 'surdoMute', steps: 'x.......x.......' }, { hit: 'surdoOpen', steps: '....X.......X...' }, { hit: 'tamborim', steps: 'x.xx.x.x.x.xx.x.' }, { hit: 'ganza', steps: 'XggxXggxXggxXggx' }] },
      { id: 'agogo', name: 'Agogô Line', es: 'Línea de agogó', bpm: 104, beats: 4, sub: 4, rows: [{ hit: 'agogoHi', steps: 'x.x..x.x..x.x...' }, { hit: 'agogoLo', steps: '...x....x....x..' }] },
    ],
  },
  {
    id: 'africa',
    name: 'West African Ensemble',
    es: 'Ensamble de África Occidental',
    category: 'world',
    region: 'Mali · Guinea · Ghana · Nigeria',
    emoji: '🌍',
    recommendedMode: 'palm',
    feet: { right: 'dundunba', left: 'sangban' },
    pads: [
      { id: 'gankoguiHi', inst: 'gankoguiHi', x: 0.09, y: 0.23, r: 0.06 },
      { id: 'gankoguiLo', inst: 'gankoguiLo', x: 0.21, y: 0.29, r: 0.07 },
      { id: 'kenken', inst: 'kenken', x: 0.11, y: 0.53, r: 0.065 },
      { id: 'talkingDrum', inst: 'talkingDrum', x: 0.27, y: 0.56, r: 0.08, label: 'Talking drum ↕' },
      { id: 'dundunba', inst: 'dundunba', x: 0.1, y: 0.82, r: 0.11 },
      { id: 'sangban', inst: 'sangban', x: 0.23, y: 0.86, r: 0.095 },
      { id: 'kenkeni', inst: 'kenkeni', x: 0.355, y: 0.88, r: 0.08 },
      { id: 'udu', inst: 'udu', x: 0.63, y: 0.6, r: 0.08 },
      { id: 'djembe', inst: 'djembeTone', x: 0.8, y: 0.76, r: 0.16, label: 'Djembe', zones: [{ upTo: 0.42, inst: 'djembeBass', label: 'bass' }, { upTo: 0.78, inst: 'djembeTone', label: 'tone' }, { upTo: 1.01, inst: 'djembeSlap', label: 'slap' }] },
      { id: 'logHi', inst: 'logHi', x: 0.74, y: 0.42, w: 0.15, h: 0.08 },
      { id: 'logLo', inst: 'logLo', x: 0.9, y: 0.49, w: 0.16, h: 0.08 },
      { id: 'shekere', inst: 'shekere', x: 0.9, y: 0.23, r: 0.09 },
    ],
    patterns: [
      { id: 'kuku', name: 'Kuku (djembe)', es: 'Kuku (djembé)', bpm: 110, beats: 4, sub: 4, rows: [{ hit: 'djembe:djembeBass', steps: 'x.......x.......' }, { hit: 'djembe:djembeTone', steps: '..xx......xx....' }, { hit: 'djembe:djembeSlap', steps: '....x.x.....x.x.' }, { hit: 'dundunba', steps: 'x.....x.x.......' }] },
      { id: 'bell128', name: '12/8 Standard Bell', es: 'Campana estándar 12/8', bpm: 96, beats: 4, sub: 3, rows: [{ hit: 'gankoguiHi', steps: 'x.x.xx.x.x.x' }, { hit: 'djembe:djembeBass', steps: 'x..x..x..x..' }] },
    ],
  },
  {
    id: 'mideast',
    name: 'Middle Eastern & Mediterranean',
    es: 'Medio Oriente y Mediterráneo',
    category: 'world',
    region: 'Egypt · Turkey · Persia · Maghreb',
    emoji: '🕌',
    recommendedMode: 'index',
    feet: { right: 'davul', left: 'doholla' },
    pads: [
      { id: 'zills', inst: 'zills', x: 0.1, y: 0.22, r: 0.065 },
      { id: 'riq', inst: 'riq', x: 0.1, y: 0.5, r: 0.1 },
      { id: 'bendir', inst: 'bendir', x: 0.27, y: 0.47, r: 0.1 },
      { id: 'doholla', inst: 'doum', x: 0.24, y: 0.81, r: 0.13, semis: -5, label: 'Doholla', zones: [{ upTo: 0.6, inst: 'doum', label: 'doum' }, { upTo: 1.01, inst: 'tek', label: 'tek' }] },
      { id: 'davul', inst: 'davul', x: 0.5, y: 0.89, r: 0.1 },
      { id: 'darbuka', inst: 'doum', x: 0.78, y: 0.77, r: 0.15, label: 'Darbuka', zones: [{ upTo: 0.55, inst: 'doum', label: 'doum' }, { upTo: 1.01, inst: 'tek', label: 'tek' }] },
      { id: 'ka', inst: 'ka', x: 0.6, y: 0.6, r: 0.065 },
      { id: 'daf', inst: 'daf', x: 0.88, y: 0.42, r: 0.12 },
      { id: 'naqqara1', inst: 'naqqara', x: 0.76, y: 0.18, r: 0.065 },
      { id: 'naqqara2', inst: 'naqqara', x: 0.9, y: 0.17, r: 0.065, semis: -4 },
      { id: 'riqShake', inst: 'riqShake', x: 0.25, y: 0.2, r: 0.065, label: 'Riq shake' },
    ],
    patterns: [
      { id: 'maqsum', name: 'Maqsum', es: 'Maqsum', bpm: 100, beats: 4, sub: 4, rows: [{ hit: 'darbuka:doum', steps: 'x.......x.......' }, { hit: 'darbuka:tek', steps: '..x...x.....x...' }] },
      { id: 'baladi', name: 'Baladi', es: 'Baladi', bpm: 96, beats: 4, sub: 4, rows: [{ hit: 'darbuka:doum', steps: 'x.x.....x.......' }, { hit: 'darbuka:tek', steps: '......x.....x...' }] },
      { id: 'ayoub', name: 'Ayoub (2/4)', es: 'Ayoub (2/4)', bpm: 110, beats: 2, sub: 4, rows: [{ hit: 'darbuka:doum', steps: 'x..x....' }, { hit: 'darbuka:tek', steps: '....x...' }] },
    ],
  },
  {
    id: 'india',
    name: 'Indian Classical & Folk',
    es: 'India clásica y folclórica',
    category: 'world',
    region: 'Hindustani · Carnatic · Punjab',
    emoji: '🪷',
    recommendedMode: 'index',
    feet: { right: 'bayan', left: 'dholakLo' },
    pads: [
      { id: 'manjira', inst: 'manjira', x: 0.1, y: 0.24, r: 0.07 },
      { id: 'dholakHi', inst: 'dholakHi', x: 0.12, y: 0.52, r: 0.08 },
      { id: 'dholakLo', inst: 'dholakLo', x: 0.1, y: 0.8, r: 0.1 },
      { id: 'bayan', inst: 'bayanGe', x: 0.31, y: 0.8, r: 0.13, label: 'Bayan ↕', zones: [{ upTo: 0.62, inst: 'bayanGe', label: 'ge' }, { upTo: 1.01, inst: 'bayanKe', label: 'ke' }] },
      { id: 'dayan', inst: 'tablaNa', x: 0.69, y: 0.8, r: 0.115, label: 'Dayan', zones: [{ upTo: 0.36, inst: 'tablaTun', label: 'tun' }, { upTo: 0.74, inst: 'tablaTin', label: 'tin' }, { upTo: 1.01, inst: 'tablaNa', label: 'na' }] },
      { id: 'kanjira', inst: 'kanjira', x: 0.78, y: 0.42, r: 0.08 },
      { id: 'ghatam', inst: 'ghatam', x: 0.9, y: 0.6, r: 0.1 },
      { id: 'ghungroo', inst: 'ghungroo', x: 0.9, y: 0.22, r: 0.085 },
    ],
    patterns: [
      { id: 'teentaal', name: 'Teentaal Theka (16 matras)', es: 'Teentaal theka (16 matras)', bpm: 120, beats: 16, sub: 1, rows: [{ hit: 'dayan:tablaNa', steps: 'x..xx..xx..xx..x' }, { hit: 'dayan:tablaTin', steps: '.xx..xx..xx..xx.' }, { hit: 'bayan:bayanGe', steps: 'xxxxxxxxx....xxx' }] },
      { id: 'keherwa', name: 'Keherwa (8 matras)', es: 'Keherwa (8 matras)', bpm: 120, beats: 8, sub: 1, rows: [{ hit: 'bayan:bayanGe', steps: 'xx....x.' }, { hit: 'dayan:tablaNa', steps: 'x.x.x..x' }, { hit: 'dayan:tablaTin', steps: '......x.' }] },
    ],
  },
  {
    id: 'eastasia',
    name: 'Taiko & East Asian Temple',
    es: 'Taiko y templo de Asia Oriental',
    category: 'world',
    region: 'Japan · China · Tibet',
    emoji: '⛩️',
    recommendedMode: 'stick',
    feet: { right: 'odaiko', left: 'nagado' },
    pads: [
      { id: 'luo', inst: 'luo', x: 0.1, y: 0.23, r: 0.1 },
      { id: 'chappa', inst: 'chappa', x: 0.25, y: 0.24, r: 0.07 },
      { id: 'shime', inst: 'shime', x: 0.1, y: 0.53, r: 0.08 },
      { id: 'rin', inst: 'rin', x: 0.25, y: 0.5, r: 0.065 },
      { id: 'nagado', inst: 'nagado', x: 0.22, y: 0.8, r: 0.13, zones: [{ upTo: 0.8, inst: 'nagado', label: 'don' }, { upTo: 1.01, inst: 'kaRim', label: 'ka' }] },
      { id: 'mokugyoLo', inst: 'mokugyoLo', x: 0.4, y: 0.9, w: 0.1, h: 0.07 },
      { id: 'mokugyoMid', inst: 'mokugyoMid', x: 0.5, y: 0.92, w: 0.1, h: 0.07 },
      { id: 'mokugyoHi', inst: 'mokugyoHi', x: 0.6, y: 0.9, w: 0.1, h: 0.07 },
      { id: 'odaiko', inst: 'odaiko', x: 0.79, y: 0.76, r: 0.17, zones: [{ upTo: 0.82, inst: 'odaiko', label: 'don' }, { upTo: 1.01, inst: 'kaRim', label: 'ka' }] },
      { id: 'singingBowl', inst: 'singingBowl', x: 0.88, y: 0.47, r: 0.08 },
      { id: 'operaGong', inst: 'operaGong', x: 0.9, y: 0.2, r: 0.08 },
    ],
    patterns: [
      { id: 'dondoko', name: 'Don Doko (taiko)', es: 'Don doko (taiko)', bpm: 120, beats: 4, sub: 4, rows: [{ hit: 'odaiko:odaiko', steps: 'x...x...x...x...' }, { hit: 'nagado:nagado', steps: 'x.x.xxx.x.x.xxx.' }, { hit: 'shime', steps: 'XgxgXgxgXgxgXgxg' }] },
      { id: 'matsuri', name: 'Matsuri', es: 'Matsuri', bpm: 132, beats: 4, sub: 4, rows: [{ hit: 'shime', steps: 'x.xxx.xxx.xxx.xx' }, { hit: 'chappa', steps: 'x...x...x...x...' }, { hit: 'nagado:kaRim', steps: '..x...x...x...x.' }] },
    ],
  },
  {
    id: 'mesoamerica',
    name: 'Mayan, Aztec & Mexican Ancestral',
    es: 'Maya, mexica y ancestral mexicana',
    category: 'world',
    region: 'Mexico · Yucatán · Quintana Roo',
    emoji: '🗿',
    recommendedMode: 'palm',
    feet: { right: 'huehuetl', left: 'ayoyotes' },
    pads: [
      { id: 'sonaja', inst: 'sonaja', x: 0.1, y: 0.26, r: 0.08 },
      { id: 'rainstick', inst: 'rainstick', x: 0.27, y: 0.2, w: 0.22, h: 0.06 },
      { id: 'ayotl', inst: 'ayotl', x: 0.1, y: 0.56, r: 0.08 },
      { id: 'tunkul', inst: 'tunkulHi', x: 0.31, y: 0.58, w: 0.26, h: 0.09, label: "Tunk'ul", zoneAxis: 'x', zones: [{ upTo: 0.5, inst: 'tunkulHi', label: 'hi' }, { upTo: 1.01, inst: 'tunkulLo', label: 'lo' }] },
      { id: 'waterDrum', inst: 'waterDrum', x: 0.08, y: 0.83, r: 0.085 },
      { id: 'teponaztli', inst: 'tepoHi', x: 0.255, y: 0.85, w: 0.3, h: 0.1, label: 'Teponaztli', zoneAxis: 'x', zones: [{ upTo: 0.5, inst: 'tepoHi', label: 'hi' }, { upTo: 1.01, inst: 'tepoLo', label: 'lo' }] },
      { id: 'raspador', inst: 'raspador', x: 0.58, y: 0.9, w: 0.22, h: 0.08 },
      { id: 'huehuetl', inst: 'hueBass', x: 0.79, y: 0.75, r: 0.16, label: 'Huēhuētl', zones: [{ upTo: 0.55, inst: 'hueBass', label: 'center' }, { upTo: 1.01, inst: 'hueTone', label: 'edge' }] },
      { id: 'quijada', inst: 'quijada', x: 0.9, y: 0.48, r: 0.07 },
      { id: 'ayoyotes', inst: 'ayoyotes', x: 0.9, y: 0.23, r: 0.085 },
    ],
    patterns: [
      { id: 'danza', name: 'Ceremonial Pulse (simplified)', es: 'Pulso ceremonial (simplificado)', bpm: 88, beats: 4, sub: 4, rows: [{ hit: 'huehuetl:hueBass', steps: 'x...x...x...x...' }, { hit: 'huehuetl:hueTone', steps: '..x...x...x...x.' }, { hit: 'teponaztli:tepoHi', steps: 'x.x...x.x.x...x.' }, { hit: 'teponaztli:tepoLo', steps: '....x.......x...' }] },
      { id: 'son', name: 'Son 6/8 (quijada & raspador)', es: 'Son 6/8 (quijada y raspador)', bpm: 104, beats: 4, sub: 3, rows: [{ hit: 'quijada', steps: 'x.....x.....' }, { hit: 'raspador', steps: 'x.xx.xx.xx.x' }] },
    ],
  },
  {
    id: 'orchestra',
    name: 'Orchestral Percussion',
    es: 'Percusión sinfónica',
    category: 'world',
    region: 'Symphony orchestra',
    emoji: '🎻',
    recommendedMode: 'stick',
    feet: { right: 'bassDrum', left: 'timpF' },
    pads: [
      { id: 'triangle', inst: 'triangle', x: 0.1, y: 0.24, r: 0.07 },
      { id: 'clash', inst: 'clash', x: 0.3, y: 0.22, r: 0.09 },
      { id: 'woodblock', inst: 'woodblock', x: 0.12, y: 0.52, w: 0.12, h: 0.07 },
      { id: 'concertSnare', inst: 'concertSnare', x: 0.3, y: 0.56, r: 0.09 },
      { id: 'castanets', inst: 'castanets', x: 0.42, y: 0.66, r: 0.05 },
      { id: 'timpD', inst: 'timpani', x: 0.11, y: 0.81, r: 0.12, semis: -3, label: 'Timp D2' },
      { id: 'timpF', inst: 'timpani', x: 0.3, y: 0.87, r: 0.11, semis: 0, label: 'Timp F2' },
      { id: 'bassDrum', inst: 'bassDrum', x: 0.5, y: 0.89, r: 0.1 },
      { id: 'timpA', inst: 'timpani', x: 0.7, y: 0.87, r: 0.105, semis: 4, label: 'Timp A2' },
      { id: 'timpC', inst: 'timpani', x: 0.89, y: 0.81, r: 0.1, semis: 7, label: 'Timp C3' },
      { id: 'bellG', inst: 'tubular', x: 0.66, y: 0.54, w: 0.05, h: 0.26, semis: -5, label: 'G4' },
      { id: 'bellC', inst: 'tubular', x: 0.74, y: 0.53, w: 0.05, h: 0.28, semis: 0, label: 'C5' },
      { id: 'bellE', inst: 'tubular', x: 0.82, y: 0.52, w: 0.05, h: 0.3, semis: 4, label: 'E5' },
      { id: 'tambourine', inst: 'tambourine', x: 0.93, y: 0.56, r: 0.065 },
      { id: 'suspCym', inst: 'suspCym', x: 0.7, y: 0.2, r: 0.1 },
      { id: 'tamtam', inst: 'tamtam', x: 0.9, y: 0.22, r: 0.1 },
    ],
    patterns: [
      { id: 'march', name: 'March', es: 'Marcha', bpm: 112, beats: 4, sub: 4, rows: [{ hit: 'concertSnare', steps: 'X.xxX.x.X.xxX.x.' }, { hit: 'bassDrum', steps: 'x.......x.......' }, { hit: 'clash', steps: '........x.......' }] },
      { id: 'fanfare', name: 'Timpani Fanfare', es: 'Fanfarria de timbales', bpm: 96, beats: 4, sub: 4, rows: [{ hit: 'timpD', steps: 'x...........x...' }, { hit: 'timpA', steps: '....x...x.......' }, { hit: 'timpC', steps: '..x..........x..' }, { hit: 'tamtam', steps: '..............x.' }] },
    ],
  },
  {
    id: 'body',
    name: 'Body & Street Percussion',
    es: 'Percusión corporal y callejera',
    category: 'world',
    region: 'Everywhere',
    emoji: '👏',
    recommendedMode: 'palm',
    feet: { right: 'stomp', left: 'stomp' },
    pads: [
      { id: 'clap', inst: 'clap', x: 0.3, y: 0.4, r: 0.08 },
      { id: 'snap', inst: 'snap', x: 0.7, y: 0.4, r: 0.07 },
      { id: 'chest', inst: 'chest', x: 0.5, y: 0.66, r: 0.1 },
      { id: 'thighL', inst: 'thigh', x: 0.27, y: 0.86, r: 0.1 },
      { id: 'thighR', inst: 'thigh', x: 0.73, y: 0.86, r: 0.1, semis: 2 },
      { id: 'stomp', inst: 'stomp', x: 0.5, y: 0.92, r: 0.07 },
      { id: 'cajon', inst: 'cajonBass', x: 0.1, y: 0.56, w: 0.18, h: 0.34, label: 'Cajón', zoneAxis: 'y', zones: [{ upTo: 0.35, inst: 'cajonSlap', label: 'slap' }, { upTo: 1.01, inst: 'cajonBass', label: 'bass' }] },
      { id: 'bucket', inst: 'bucket', x: 0.9, y: 0.64, r: 0.1 },
      { id: 'washboard', inst: 'washboard', x: 0.9, y: 0.27, w: 0.14, h: 0.2 },
    ],
    patterns: [
      { id: 'wwry', name: 'Stomp Stomp Clap', es: 'Pisotón pisotón palmada', bpm: 81, beats: 4, sub: 2, rows: [{ hit: 'stomp', steps: 'xx..xx..' }, { hit: 'clap', steps: '..x...x.' }] },
      { id: 'rumba', name: 'Cajón Rumba', es: 'Rumba de cajón', bpm: 100, beats: 4, sub: 4, rows: [{ hit: 'cajon:cajonBass', steps: 'x..x....x..x....' }, { hit: 'cajon:cajonSlap', steps: '....x.......x.x.' }] },
    ],
  },
  // ── Melodic percussion
  { id: 'marimba', name: 'Marimba', es: 'Marimba', category: 'melodic', region: 'Africa → Central America', emoji: '🎼', melodic: true, recommendedMode: 'stick', pads: malletPads('marimba', 48, 72), patterns: melodicPatterns(-1) },
  { id: 'marimbaChiapas', name: 'Marimba Chiapaneca', es: 'Marimba chiapaneca', category: 'melodic', region: 'Chiapas, Mexico', emoji: '🇲🇽', melodic: true, recommendedMode: 'stick', pads: malletPads('marimbaChiapas', 48, 72), patterns: melodicPatterns(-1) },
  { id: 'xylophone', name: 'Xylophone', es: 'Xilófono', category: 'melodic', region: 'Global', emoji: '🎶', melodic: true, recommendedMode: 'stick', pads: malletPads('xylophone', 72, 96), patterns: melodicPatterns(1) },
  { id: 'vibraphone', name: 'Vibraphone', es: 'Vibráfono', category: 'melodic', region: 'USA (jazz)', emoji: '🎷', melodic: true, recommendedMode: 'stick', pads: malletPads('vibraphone', 53, 77), patterns: melodicPatterns(0) },
  { id: 'glockenspiel', name: 'Glockenspiel', es: 'Glockenspiel', category: 'melodic', region: 'Germany', emoji: '✨', melodic: true, recommendedMode: 'stick', pads: malletPads('glockenspiel', 79, 103), patterns: melodicPatterns(2) },
  { id: 'kalimba', name: 'Kalimba / Mbira', es: 'Kalimba / Mbira', category: 'melodic', region: 'Zimbabwe · Southern Africa', emoji: '🎐', melodic: true, recommendedMode: 'index', pads: kalimbaPads(), patterns: melodicPatterns(0) },
  { id: 'steelpan', name: 'Steel Pans (double)', es: 'Steel pans (dobles)', category: 'melodic', region: 'Trinidad & Tobago', emoji: '🏝️', melodic: true, recommendedMode: 'stick', pads: steelPanPads(), patterns: melodicPatterns(0) },
  {
    id: 'handpan', name: 'Handpan (D Kurd)', es: 'Handpan (Re kurdo)', category: 'melodic', region: 'Switzerland → global', emoji: '🛸', melodic: true, recommendedMode: 'index', pads: handpanPads(),
    patterns: [
      melody('kurd', 'Kurd Groove', 'Groove kurdo', 84, 4, 2, ['D3', 'A3', 'C4', 'D3', 'E4', 'D4', 'A#3', 'A3']),
      melody('kurd2', 'Ding Pulse', 'Pulso del ding', 92, 4, 4, ['D3', '-', 'F4', 'E4', 'D3', '-', 'C4', 'A3', 'D3', '-', 'G4', 'F4', 'D3', 'A4', 'E4', 'D4']),
    ],
  },
];

export const KIT_MAP: Record<string, Kit> = Object.fromEntries(KITS.map((k) => [k.id, k]));

/** Keyboard keys auto-assigned to pads in order (Space = right foot, Shift = left foot) */
export const PAD_KEYS = '1234567890qwertyuiopasdfghjklzxcvbnm,./;'.split('');

/** Resolve which instrument a pad plays at a normalized in-pad position (zones). */
export function resolveZone(pad: PadDef, rel: { r: number; x: number; y: number }): string {
  if (!pad.zones?.length) return pad.inst;
  const axis = pad.zoneAxis ?? 'r';
  const val = axis === 'r' ? rel.r : axis === 'x' ? rel.x : rel.y;
  for (const z of pad.zones) if (val <= z.upTo) return z.inst;
  return pad.zones[pad.zones.length - 1].inst;
}

export const instrumentCount = () => I.length;
