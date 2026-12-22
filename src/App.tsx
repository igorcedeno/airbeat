/**
 * AirBeat — Motion-tracked World Drums & Percussion
 * © 2026 Igor Cedeno, Quintana Roo, Mexico. All Rights Reserved.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CircleHelp,
  Info,
  Languages,
  ListMusic,
  Maximize,
  Minus,
  Play,
  Plus,
  Repeat,
  Settings,
  Square,
  Trash2,
  Undo2,
  Video,
} from 'lucide-react';
import { DrumSynth } from './engines/drumSynth';
import { STRINGS, type Lang } from './engines/i18n';
import { INSTRUMENTS, KIT_MAP, KITS, PAD_KEYS, instrumentCount, resolveZone, type Kit } from './engines/percussionCatalog';
import { ClapDetector, StompDetector, StrikeDetector, layoutPads, padAt, relPos, type HitKind, type PadGeom } from './engines/strikeDetector';
import { MotionTracker, palmCenter, strikeTips, type P2 } from './engines/motionTracker';
import { Transport, accuracy, type CoachStats, type Judgement, type LooperState } from './engines/transport';
import { MidiOut, type MidiPort } from './engines/midiOut';
import { drawStage, padNames, shortName, type FloatText, type HandViz, type Ripple } from './engines/stageRenderer';
import { HelpModal, InstrumentsPanel, KitPicker, LegalModal, SettingsPanel, type SettingsValues } from './components/Panels';

const JUDGE_COLOR: Record<Judgement, string> = { perfect: '#4ade80', good: '#22d3ee', ok: '#facc15', miss: '#f87171' };
const LS_KEY = 'airbeat-settings-v2';

function loadSettings(): Partial<SettingsValues & { lang: Lang; kitId: string }> {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) ?? '{}');
  } catch {
    return {};
  }
}

export default function App() {
  const saved = useMemo(loadSettings, []);
  const [lang, setLang] = useState<Lang>(saved.lang ?? (navigator.language?.startsWith('es') ? 'es' : 'en'));
  const t = STRINGS[lang];
  const [started, setStarted] = useState(false);
  const [camStatus, setCamStatus] = useState<'off' | 'starting' | 'on' | 'error'>('off');
  const [aiStatus, setAiStatus] = useState<'off' | 'loading' | 'ready' | 'error'>('off');
  const [kitId, setKitId] = useState<string>(saved.kitId && KIT_MAP[saved.kitId] ? saved.kitId : 'rock');
  const kit = KIT_MAP[kitId];
  const [settings, setSettings] = useState<SettingsValues>({
    mode: saved.mode ?? 'index',
    sensitivity: saved.sensitivity ?? 0.6,
    feet: saved.feet ?? false,
    camMode: saved.camMode ?? 'show',
    mirrored: saved.mirrored ?? true,
    volume: saved.volume ?? 0.85,
    room: saved.room ?? 0.35,
    latencyMs: saved.latencyMs ?? 60,
    clickLevel: saved.clickLevel ?? 0.5,
  });
  const [panel, setPanel] = useState<null | 'kits' | 'settings' | 'help' | 'instruments' | 'legal'>(null);
  const [bpm, setBpm] = useState(100);
  const [running, setRunning] = useState(false);
  const [metronome, setMetronome] = useState(true);
  const [patternId, setPatternId] = useState('');
  const [coachOn, setCoachOn] = useState(false);
  const [demoOn, setDemoOn] = useState(false);
  const [stats, setStats] = useState<CoachStats | null>(null);
  const [looper, setLooper] = useState<LooperState>('off');
  const [loopBars, setLoopBars] = useState(2);
  const [recording, setRecording] = useState(false);
  const [midiPorts, setMidiPorts] = useState<MidiPort[] | null>(null);
  const [midiPortId, setMidiPortId] = useState('');
  const [poseLoading, setPoseLoading] = useState(false);
  const [hud, setHud] = useState({ hands: 0, fps: 0, last: '', vel: 0, beat: 0, countIn: false, loop: 0 });

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const synthRef = useRef<DrumSynth | null>(null);
  const trackerRef = useRef<MotionTracker>(new MotionTracker());
  const detectorRef = useRef(new StrikeDetector());
  const clapRef = useRef(new ClapDetector());
  const stompRef = useRef(new StompDetector());
  const transportRef = useRef<Transport | null>(null);
  const midiRef = useRef(new MidiOut());
  const recorderRef = useRef<MediaRecorder | null>(null);
  const tapsRef = useRef<number[]>([]);

  const stageRef = useRef({ W: 960, H: 540, dpr: 1, unit: 540, aspect: 16 / 9 });
  const geomsRef = useRef<PadGeom[]>([]);
  const flashRef = useRef<number[]>([]);
  const ripplesRef = useRef<Ripple[]>([]);
  const floatsRef = useRef<FloatText[]>([]);
  const trailsRef = useRef<Record<string, P2[]>>({});
  const handPadRef = useRef<Record<string, number>>({});
  const liveRef = useRef({ settings, kit, lastHud: 0, frames: 0, fpsT: 0, fps: 0, last: '', vel: 0, hands: 0 });
  liveRef.current.settings = settings;
  liveRef.current.kit = kit;

  // persist settings
  useEffect(() => {
    localStorage.setItem(LS_KEY, JSON.stringify({ ...settings, lang, kitId }));
  }, [settings, lang, kitId]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // ───────── stage sizing (canvas keeps the camera's aspect ratio) ─────────
  const relayout = useCallback(() => {
    const wrap = wrapRef.current;
    const cv = canvasRef.current;
    if (!wrap || !cv) return;
    const st = stageRef.current;
    const aw = wrap.clientWidth;
    const ah = wrap.clientHeight;
    let W = aw;
    let H = aw / st.aspect;
    if (H > ah) {
      H = ah;
      W = ah * st.aspect;
    }
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    st.W = Math.round(W);
    st.H = Math.round(H);
    st.dpr = dpr;
    cv.style.width = `${st.W}px`;
    cv.style.height = `${st.H}px`;
    cv.width = Math.round(st.W * dpr);
    cv.height = Math.round(st.H * dpr);
    const { unit, geoms } = layoutPads(liveRef.current.kit, st.W, st.H);
    st.unit = unit;
    geomsRef.current = geoms;
    flashRef.current = geoms.map(() => 0);
  }, []);

  useEffect(() => {
    if (!started) return;
    relayout();
    const ro = new ResizeObserver(relayout);
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [started, relayout]);

  useEffect(() => {
    relayout();
    detectorRef.current.reset();
  }, [kitId, relayout]);

  // ───────── audio settings ─────────
  useEffect(() => {
    synthRef.current?.setVolume(settings.volume);
  }, [settings.volume, started]);
  useEffect(() => {
    synthRef.current?.setRoom(settings.room);
  }, [settings.room, started]);
  useEffect(() => {
    detectorRef.current.sensitivity = settings.sensitivity;
    stompRef.current.sensitivity = settings.sensitivity;
  }, [settings.sensitivity]);
  useEffect(() => {
    detectorRef.current.reset();
    trailsRef.current = {};
  }, [settings.mode, settings.mirrored]);
  useEffect(() => {
    if (transportRef.current) transportRef.current.clickLevel = settings.clickLevel;
  }, [settings.clickLevel, started]);
  useEffect(() => {
    if (!settings.feet || aiStatus !== 'ready') return;
    setPoseLoading(true);
    trackerRef.current
      .enablePose()
      .catch(() => undefined)
      .finally(() => setPoseLoading(false));
  }, [settings.feet, aiStatus]);

  // ───────── sound + visuals for a pad hit ─────────
  const sound = useCallback((k: Kit, padIndex: number, instId: string, vel: number, opts: { time?: number; pitchMul: number; grain?: boolean }) => {
    const synth = synthRef.current;
    if (!synth) return;
    const inst = INSTRUMENTS[instId];
    const pad = k.pads[padIndex];
    synth.play(inst.voice, vel, { time: opts.time, pitchMul: opts.pitchMul, pan: (pad.x - 0.5) * 1.2, grain: opts.grain });
    const midi = midiRef.current;
    if (midi.active) {
      const delay = Math.max(0, ((opts.time ?? synth.now) - synth.now) * 1000);
      const semis = Math.round(12 * Math.log2(opts.pitchMul));
      const send = () => (k.melodic ? midi.note(0, inst.midi + semis, vel, 250) : midi.note(9, inst.midi, vel));
      if (delay > 5) window.setTimeout(send, delay);
      else send();
    }
  }, []);

  const visualHit = useCallback((g: PadGeom, vel: number, x: number, y: number, label: string, delayMs = 0) => {
    const apply = () => {
      flashRef.current[g.index] = Math.max(flashRef.current[g.index] ?? 0, 0.45 + 0.55 * vel);
      ripplesRef.current.push({ t0: performance.now(), x, y, vel, color: g.inst.color });
      if (ripplesRef.current.length > 40) ripplesRef.current.shift();
      liveRef.current.last = label;
      liveRef.current.vel = vel;
    };
    if (delayMs > 4) window.setTimeout(apply, delayMs);
    else apply();
  }, []);

  /** Live hit from camera / touch / keyboard */
  const triggerPad = useCallback(
    (g: PadGeom, vel: number, kind: HitKind, x: number, y: number) => {
      const synth = synthRef.current;
      if (!synth) return;
      const { kit: k, settings: s } = liveRef.current;
      const rel = relPos(g, x, y);
      const instId = resolveZone(g.pad, rel);
      const inst = INSTRUMENTS[instId];
      let pitchMul = Math.pow(2, (g.pad.semis ?? 0) / 12);
      if (inst.pitchFollow) pitchMul *= Math.pow(2, ((0.5 - rel.y) * inst.pitchFollow) / 12);
      sound(k, g.index, instId, vel, { pitchMul, grain: kind === 'scrape' });
      const name = lang === 'es' ? inst.es ?? inst.name : inst.name;
      visualHit(g, vel, x, y, shortName(g.pad.label && !g.pad.zones ? g.pad.label : name));

      const tr = transportRef.current;
      if (tr) {
        const camKinds: HitKind[] = ['strike', 'shake', 'scrape', 'clap', 'stomp'];
        const tHit = synth.now - (camKinds.includes(kind) ? s.latencyMs / 1000 : 0.01);
        tr.recordHit(`${k.id}/${g.pad.id}:${instId}`, vel, pitchMul, tHit);
        if (kind !== 'scrape') {
          const j = tr.judge(g.pad.id, tHit);
          if (j) floatsRef.current.push({ t0: performance.now(), x: g.cx, y: g.cy - g.ry, text: STRINGS[lang][j], color: JUDGE_COLOR[j] });
        }
      }
    },
    [lang, sound, visualHit]
  );

  /** Scheduled hit (coach demo or looper playback). key = "padId[:inst]" or "kitId/padId:inst" */
  const playAt = useCallback(
    (key: string, vel: number, time: number, pitchMul: number) => {
      const synth = synthRef.current;
      if (!synth) return;
      let kitKey = liveRef.current.kit.id;
      let rest = key;
      if (key.includes('/')) [kitKey, rest] = key.split('/');
      const k = KIT_MAP[kitKey];
      if (!k) return;
      const [padId, zoneInst] = rest.split(':');
      const padIndex = k.pads.findIndex((p) => p.id === padId);
      if (padIndex < 0) return;
      const pad = k.pads[padIndex];
      const instId = zoneInst ?? pad.inst;
      const pm = key.includes('/') ? pitchMul : Math.pow(2, (pad.semis ?? 0) / 12);
      sound(k, padIndex, instId, vel, { time, pitchMul: pm });
      if (k.id === liveRef.current.kit.id) {
        const g = geomsRef.current[padIndex];
        if (g) visualHit(g, vel * 0.8, g.cx, g.cy, shortName(INSTRUMENTS[instId].name), (time - synth.now) * 1000);
      }
    },
    [sound, visualHit]
  );

  // ───────── start ─────────
  const ensureAudio = useCallback(async () => {
    if (!synthRef.current) {
      synthRef.current = new DrumSynth();
      synthRef.current.setVolume(settings.volume);
      synthRef.current.setRoom(settings.room);
      const tr = new Transport(synthRef.current, (k, v, tm, pm) => playAtRef.current(k, v, tm, pm));
      tr.clickLevel = settings.clickLevel;
      transportRef.current = tr;
    }
    await synthRef.current.resume();
  }, [settings.volume, settings.room, settings.clickLevel]);

  const playAtRef = useRef(playAt);
  playAtRef.current = playAt;

  const start = useCallback(
    async (withCamera: boolean) => {
      await ensureAudio();
      setStarted(true);
      if (!withCamera) {
        stageRef.current.aspect = 16 / 9;
        return;
      }
      setCamStatus('starting');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 60, max: 60 } },
          audio: false,
        });
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play();
        stageRef.current.aspect = video.videoWidth && video.videoHeight ? video.videoWidth / video.videoHeight : 16 / 9;
        setCamStatus('on');
        relayout();
        setAiStatus('loading');
        try {
          await trackerRef.current.init();
          setAiStatus('ready');
        } catch {
          setAiStatus('error');
        }
      } catch {
        setCamStatus('error');
      }
    },
    [ensureAudio, relayout]
  );

  // ───────── main render / tracking loop ─────────
  useEffect(() => {
    if (!started) return;
    let raf = 0;
    let lastT = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const cv = canvasRef.current;
      const ctx = cv?.getContext('2d');
      if (!cv || !ctx) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastT) / 1000);
      lastT = now;
      const live = liveRef.current;
      const s = live.settings;
      const st = stageRef.current;
      const geoms = geomsRef.current;
      const video = videoRef.current;
      const tracker = trackerRef.current;
      const hands: HandViz[] = [];
      const knees: P2[] = [];

      if (video && tracker.state === 'ready') {
        const fr = tracker.detect(video, now, s.mirrored, s.feet);
        if (fr.fresh) {
          live.frames++;
          const points = fr.hands.flatMap((h) =>
            strikeTips(h.landmarks, s.mode, st.aspect).map((tp) => ({ id: `${h.label}:${tp.key}`, x: tp.tip.x * st.W, y: tp.tip.y * st.H, t: now }))
          );
          // several fingertips of one hand landing on the same pad together = one hit (keep the strongest)
          const best = new Map<string, ReturnType<StrikeDetector['update']>[number]>();
          for (const hit of detectorRef.current.update(points, geoms, st.unit)) {
            const key = `${hit.pointId.split(':')[0]}|${hit.geom.index}|${hit.kind}`;
            const prev = best.get(key);
            if (!prev || hit.velocity > prev.velocity) best.set(key, hit);
          }
          for (const [key, hit] of best) {
            const last = handPadRef.current[key] ?? 0;
            if (s.mode === 'fingers' && hit.kind === 'strike' && now - last < 90) continue;
            handPadRef.current[key] = now;
            triggerPad(hit.geom, hit.velocity, hit.kind, hit.x, hit.y);
          }
          for (const p of points) {
            const tr = (trailsRef.current[p.id] ??= []);
            tr.push({ x: p.x, y: p.y });
            if (tr.length > 10) tr.shift();
          }
          // clap gesture (body percussion)
          const clapGeom = geoms.find((g) => g.inst.gesture === 'clap');
          if (clapGeom) {
            const L = fr.hands.find((h) => h.label === 'Left');
            const R = fr.hands.find((h) => h.label === 'Right');
            const pa = L ? palmCenter(L.landmarks) : null;
            const pb = R ? palmCenter(R.landmarks) : null;
            const v = clapRef.current.update(pa && { x: pa.x * st.W, y: pa.y * st.H }, pb && { x: pb.x * st.W, y: pb.y * st.H }, now, st.unit);
            if (v && pa && pb) triggerPad(clapGeom, v, 'clap', clapGeom.cx, clapGeom.cy);
          }
          // feet (knee stomps)
          if (s.feet && fr.body && live.kit.feet) {
            const pairs: Array<[P2 | null, string | undefined, string]> = [
              [fr.body.rightKnee, live.kit.feet.right, 'R'],
              [fr.body.leftKnee, live.kit.feet.left, 'L'],
            ];
            for (const [knee, padId, id] of pairs) {
              if (!knee) continue;
              knees.push(knee);
              const v = stompRef.current.update(id, knee.y * st.H, now, st.unit);
              const g = padId ? geoms.find((gg) => gg.pad.id === padId) : undefined;
              if (v && g) triggerPad(g, v, 'stomp', g.cx, g.cy);
            }
          }
        }
        for (const h of fr.hands) {
          const tips = strikeTips(h.landmarks, s.mode, st.aspect);
          hands.push({ label: h.label, landmarks: h.landmarks, tips, trails: tips.map((tp) => trailsRef.current[`${h.label}:${tp.key}`] ?? []) });
        }
        live.hands = fr.hands.length;
      }

      // decay visuals
      const decay = Math.exp(-dt * 7);
      for (let i = 0; i < flashRef.current.length; i++) flashRef.current[i] *= decay;
      ripplesRef.current = ripplesRef.current.filter((r) => now - r.t0 < 520);
      floatsRef.current = floatsRef.current.filter((f) => now - f.t0 < 800);

      // coach approach rings
      const tr = transportRef.current;
      const synth = synthRef.current;
      const approach =
        tr && synth
          ? tr
              .upcoming(synth.now, 1.1)
              .map((u) => ({ geomIndex: geoms.findIndex((g) => g.pad.id === u.padId), zoneInst: u.inst, dt: u.time - synth.now }))
              .filter((a) => a.geomIndex >= 0)
          : [];

      ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
      const zl = (id: string) => shortName(INSTRUMENTS[id]?.name ?? id);
      const k = live.kit;
      drawStage(ctx, {
        W: st.W,
        H: st.H,
        unit: st.unit,
        kit: k,
        geoms,
        flash: flashRef.current,
        ripples: ripplesRef.current,
        floats: floatsRef.current,
        video: video && video.srcObject ? video : null,
        mirrored: s.mirrored,
        camMode: s.camMode,
        hands,
        knees,
        mode: s.mode,
        keys: k.pads.map((_, i) => PAD_KEYS[i] ?? ''),
        names: padNames(k, lang),
        approach,
        now,
        zoneLabel: zl,
        hint: tracker.state === 'ready' && hands.length === 0 ? STRINGS[lang].noHands : undefined,
      });

      // HUD at ~6 Hz
      if (now - live.lastHud > 160) {
        if (now - live.fpsT > 1000) {
          live.fps = Math.round((live.frames * 1000) / (now - live.fpsT || 1));
          live.frames = 0;
          live.fpsT = now;
        }
        live.lastHud = now;
        const pos = tr && synth ? tr.position(synth.now) : { beat: 0, countIn: false };
        setHud({ hands: live.hands, fps: live.fps, last: live.last, vel: live.vel, beat: pos.beat, countIn: pos.countIn, loop: tr && synth ? tr.loopProgress(synth.now) : 0 });
        if (tr) {
          setLooper(tr.looper);
          if (tr.coach) setStats({ ...tr.stats });
        }
      }
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [started, triggerPad, lang]);

  // ───────── touch / mouse ─────────
  const pointerState = useRef<Record<number, { x: number; y: number; t: number; pad: number }>>({});
  const canvasPoint = (e: React.PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const onPointerDown = async (e: React.PointerEvent) => {
    await ensureAudio();
    const { x, y } = canvasPoint(e);
    const g = padAt(geomsRef.current, x, y);
    pointerState.current[e.pointerId] = { x, y, t: performance.now(), pad: g ? g.index : -1 };
    (e.target as Element).setPointerCapture?.(e.pointerId);
    if (g) triggerPad(g, e.pressure && e.pressure !== 0.5 && e.pointerType === 'pen' ? e.pressure : 0.85, 'touch', x, y);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const ps = pointerState.current[e.pointerId];
    if (!ps) return;
    const { x, y } = canvasPoint(e);
    const now = performance.now();
    const g = padAt(geomsRef.current, x, y);
    const dist = Math.hypot(x - ps.x, y - ps.y) / stageRef.current.unit;
    if (g && (g.gesture === 'scrape' || g.gesture === 'shake') && now - ps.t > 45 && dist > 0.012) {
      triggerPad(g, Math.min(1, 0.35 + (dist / ((now - ps.t) / 1000)) / 3), g.gesture === 'scrape' ? 'scrape' : 'shake', x, y);
      pointerState.current[e.pointerId] = { x, y, t: now, pad: g.index };
    } else if (g && g.index !== ps.pad && g.gesture !== 'scrape' && g.gesture !== 'shake') {
      // glissando across bars / pads while dragging
      triggerPad(g, 0.7, 'touch', x, y);
      pointerState.current[e.pointerId] = { x, y, t: now, pad: g.index };
    }
  };
  const onPointerUp = (e: React.PointerEvent) => {
    delete pointerState.current[e.pointerId];
  };

  // ───────── keyboard ─────────
  useEffect(() => {
    if (!started) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const k = liveRef.current.kit;
      const geoms = geomsRef.current;
      let g: PadGeom | undefined;
      if (e.code === 'Space') g = geoms.find((gg) => gg.pad.id === k.feet?.right);
      else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') g = geoms.find((gg) => gg.pad.id === k.feet?.left);
      else {
        const idx = PAD_KEYS.indexOf(e.key.toLowerCase());
        if (idx >= 0) g = geoms[idx];
      }
      if (g) {
        e.preventDefault();
        triggerPad(g, 0.85, 'key', g.cx, g.cy);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [started, triggerPad]);

  // ───────── transport controls ─────────
  const tr = transportRef.current;
  const toggleTransport = () => {
    if (!tr) return;
    if (tr.running) {
      tr.stop();
      setRunning(false);
      setCoachOn(false);
      setDemoOn(false);
      tr.coach = false;
      tr.demo = false;
    } else {
      tr.metronome = metronome;
      tr.start();
      setRunning(true);
    }
  };
  const changeBpm = (v: number) => {
    const b = Math.max(40, Math.min(220, Math.round(v)));
    setBpm(b);
    tr?.setBpm(b);
  };
  const tap = () => {
    const now = performance.now();
    const taps = tapsRef.current.filter((x) => now - x < 2500);
    taps.push(now);
    tapsRef.current = taps;
    if (taps.length >= 3) {
      const iv = (taps[taps.length - 1] - taps[0]) / (taps.length - 1);
      changeBpm(60000 / iv);
    }
  };
  const selectPattern = (id: string) => {
    setPatternId(id);
    const p = kit.patterns.find((x) => x.id === id) ?? null;
    if (!tr) return;
    tr.setPattern(p);
    setBpm(tr.bpm);
    setStats(null);
  };
  const practice = () => {
    if (!tr || !tr.pattern) return;
    const on = !tr.coach;
    tr.coach = on;
    tr.resetScore();
    setCoachOn(on);
    setStats(on ? { ...tr.stats } : null);
    if (on) {
      tr.metronome = metronome;
      tr.restart();
      setRunning(true);
    }
  };
  const listen = () => {
    if (!tr || !tr.pattern) return;
    const on = !tr.demo;
    tr.demo = on;
    setDemoOn(on);
    if (on && !tr.running) {
      tr.metronome = metronome;
      tr.start();
      setRunning(true);
    }
  };
  const pickKit = (id: string) => {
    setKitId(id);
    setPanel(null);
    setPatternId('');
    setCoachOn(false);
    setDemoOn(false);
    setStats(null);
    if (tr) {
      tr.coach = false;
      tr.demo = false;
      tr.setPattern(null);
      tr.bpm = bpm;
    }
  };

  // looper
  const loopRec = () => {
    if (!tr) return;
    tr.loopBars = loopBars;
    tr.metronome = metronome;
    tr.loopRecord();
    setRunning(true);
    setLooper(tr.looper);
  };

  // ───────── record video ─────────
  const toggleRecord = () => {
    if (recording) {
      recorderRef.current?.stop();
      return;
    }
    const cv = canvasRef.current;
    const synth = synthRef.current;
    if (!cv || !synth) return;
    const stream = cv.captureStream(30);
    synth.recordDest.stream.getAudioTracks().forEach((a) => stream.addTrack(a));
    const mime = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 5_000_000 } : undefined);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `AirBeat-${kitId}-${new Date().toISOString().replace(/[:.]/g, '-')}.${(rec.mimeType || '').includes('mp4') ? 'mp4' : 'webm'}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      setRecording(false);
    };
    rec.start(500);
    recorderRef.current = rec;
    setRecording(true);
  };

  const setSetting = <K extends keyof SettingsValues>(k: K, val: SettingsValues[K]) => setSettings((s) => ({ ...s, [k]: val }));

  const kitName = lang === 'es' ? kit.es : kit.name;
  const statusText =
    camStatus === 'error'
      ? t.camError
      : aiStatus === 'loading'
        ? t.loadingAi
        : aiStatus === 'error'
          ? t.aiError
          : aiStatus === 'ready'
            ? `${hud.hands} ${t.hands} · ${hud.fps} fps · ${trackerRef.current.delegate}`
            : camStatus === 'off'
              ? '⌨️ / 👆'
              : '…';

  const videoEl = <video ref={videoRef} className="pointer-events-none fixed left-0 top-0 h-px w-px opacity-0" playsInline muted />;

  // ───────── landing ─────────
  if (!started) {
    return (
      <>
      {videoEl}
      <div className="relative flex min-h-full flex-col items-center justify-center overflow-hidden bg-stone-950 px-5 py-10 text-center">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(245,158,11,0.25),transparent_60%)]" />
        <img src="/icon.svg" alt="" className="pulse-beat relative mb-5 h-24 w-24 drop-shadow-[0_0_30px_rgba(245,158,11,0.5)]" />
        <h1 className="relative text-5xl font-black tracking-tight text-amber-100 sm:text-6xl">AirBeat</h1>
        <p className="relative mt-2 text-lg font-semibold text-amber-300">{t.tagline}</p>
        <p className="relative mt-4 max-w-2xl text-stone-300">{t.intro}</p>
        <div className="relative mt-6 flex max-w-3xl flex-wrap justify-center gap-2">
          {KITS.map((k) => (
            <span key={k.id} className="rounded-full border border-stone-700 bg-stone-900/80 px-3 py-1 text-sm text-stone-200">
              {k.emoji} {lang === 'es' ? k.es : k.name}
            </span>
          ))}
        </div>
        <p className="relative mt-3 text-sm text-amber-200/80">
          {KITS.length} kits · {instrumentCount()} {lang === 'es' ? 'instrumentos sintetizados' : 'synthesized instruments'} · {lang === 'es' ? 'entrenador · looper · MIDI · grabación' : 'coach · looper · MIDI · recording'}
        </p>
        <div className="relative mt-8 flex flex-col gap-3 sm:flex-row">
          <button onClick={() => start(true)} className="flex items-center justify-center gap-2 rounded-2xl bg-amber-500 px-7 py-4 text-lg font-bold text-stone-950 shadow-lg shadow-amber-500/30 hover:bg-amber-400">
            <Camera /> {t.startCam}
          </button>
          <button onClick={() => start(false)} className="rounded-2xl border border-stone-600 px-6 py-4 font-semibold text-stone-200 hover:bg-stone-800">
            {t.startNoCam}
          </button>
        </div>
        <p className="relative mt-6 max-w-md text-xs text-stone-500">🔒 {t.privacy}</p>
        <div className="relative mt-4 flex gap-4 text-xs text-stone-500">
          <button onClick={() => setLang(lang === 'en' ? 'es' : 'en')} className="underline">
            {t.lang}
          </button>
          <button onClick={() => setPanel('legal')} className="underline">
            {t.legal}
          </button>
        </div>
        <p className="relative mt-4 text-[11px] text-stone-600">© 2026 Igor Cedeno · Quintana Roo, Mexico</p>
        {panel === 'legal' && <LegalModal t={t} lang={lang} onClose={() => setPanel(null)} />}
      </div>
      </>
    );
  }

  const pattern = kit.patterns.find((p) => p.id === patternId);

  // ───────── main UI ─────────
  return (
    <>
    {videoEl}
    <div className="flex h-full flex-col bg-stone-950 text-stone-100">
      {/* header */}
      <header className="safe-top flex items-center gap-2 border-b border-stone-800 bg-stone-950/90 px-3 py-2">
        <img src="/icon.svg" alt="" className="h-8 w-8" />
        <span className="hidden text-lg font-black text-amber-100 sm:inline">AirBeat</span>
        <button onClick={() => setPanel('kits')} className="ml-1 flex min-w-0 items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 hover:bg-amber-500/20">
          <span className="text-xl">{kit.emoji}</span>
          <span className="truncate font-semibold">{kitName}</span>
          <span className="text-amber-300">▾</span>
        </button>
        <div className="ml-auto flex items-center gap-1">
          <span className="mr-2 hidden text-xs text-stone-400 md:inline">{statusText}</span>
          <IconBtn label={t.instruments} onClick={() => setPanel('instruments')}>
            <ListMusic size={19} />
          </IconBtn>
          <IconBtn label={t.help} onClick={() => setPanel('help')}>
            <CircleHelp size={19} />
          </IconBtn>
          <IconBtn label={t.settings} onClick={() => setPanel('settings')}>
            <Settings size={19} />
          </IconBtn>
          <IconBtn label={t.lang} onClick={() => setLang(lang === 'en' ? 'es' : 'en')}>
            <Languages size={19} />
          </IconBtn>
          <IconBtn label={t.fullscreen} onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())}>
            <Maximize size={19} />
          </IconBtn>
          <IconBtn label={t.legal} onClick={() => setPanel('legal')}>
            <Info size={19} />
          </IconBtn>
        </div>
      </header>

      {/* stage */}
      <main ref={wrapRef} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden">
        <canvas
          ref={canvasRef}
          className="stage rounded-lg shadow-2xl shadow-black"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
        {/* HUD */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1">
          <span className="rounded-lg bg-black/60 px-2 py-1 text-xs text-stone-200 md:hidden">{statusText}</span>
          {running && (
            <span className="flex gap-1 rounded-lg bg-black/60 px-2 py-1.5">
              {Array.from({ length: transportRef.current?.beats ?? 4 }).map((_, i) => (
                <span key={i} className={`h-2.5 w-2.5 rounded-full ${i === hud.beat ? (i === 0 ? 'bg-amber-400' : 'bg-cyan-300') : 'bg-stone-600'}`} />
              ))}
              {hud.countIn && <span className="ml-1 text-[10px] font-bold text-amber-300">{t.countIn}</span>}
            </span>
          )}
        </div>
        {hud.last && (
          <div className="pointer-events-none absolute right-3 top-3 w-44 rounded-lg bg-black/60 px-3 py-2">
            <div className="truncate text-sm font-bold text-amber-100">{hud.last}</div>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-stone-700">
              <div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-red-500" style={{ width: `${Math.round(hud.vel * 100)}%` }} />
            </div>
          </div>
        )}
        {stats && coachOn && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-3 rounded-xl bg-black/70 px-4 py-2 text-xs">
            <span className="font-bold text-amber-200">
              {t.accuracy} {accuracy(stats)}%
            </span>
            <span className="text-green-400">{t.perfect} {stats.perfect}</span>
            <span className="text-cyan-300">{t.good} {stats.good}</span>
            <span className="text-yellow-300">{t.ok} {stats.ok}</span>
            <span className="text-red-400">{t.miss} {stats.miss}</span>
            <span className="text-stone-200">
              {t.streak} {stats.streak} / {stats.best}
            </span>
          </div>
        )}
      </main>

      {/* dock */}
      <footer className="safe-bottom no-scrollbar flex items-stretch gap-2 overflow-x-auto border-t border-stone-800 bg-stone-900/95 px-2 pt-2">
        {/* metronome / transport */}
        <DockGroup title={t.metronome}>
          <button onClick={toggleTransport} className={`rounded-lg p-2 ${running ? 'bg-red-500 text-white' : 'bg-amber-500 text-stone-950'}`} aria-label={running ? t.stop : 'Play'}>
            {running ? <Square size={18} /> : <Play size={18} />}
          </button>
          <button onClick={() => changeBpm(bpm - 2)} className="rounded-lg bg-stone-800 p-2" aria-label="-">
            <Minus size={16} />
          </button>
          <span className="whitespace-nowrap px-1 text-center text-sm font-bold tabular-nums">{bpm} bpm</span>
          <button onClick={() => changeBpm(bpm + 2)} className="rounded-lg bg-stone-800 p-2" aria-label="+">
            <Plus size={16} />
          </button>
          <button onClick={tap} className="rounded-lg bg-stone-800 px-2 text-xs font-semibold">
            {t.tap}
          </button>
          <label className="flex items-center gap-1 text-xs text-stone-300">
            <input
              type="checkbox"
              className="accent-amber-500"
              checked={metronome}
              onChange={(e) => {
                setMetronome(e.target.checked);
                if (transportRef.current) transportRef.current.metronome = e.target.checked;
              }}
            />
            🔔
          </label>
        </DockGroup>

        {/* coach */}
        <DockGroup title={t.coach}>
          <select value={patternId} onChange={(e) => selectPattern(e.target.value)} className="max-w-44 rounded-lg bg-stone-800 px-2 py-1.5 text-sm">
            <option value="">{t.none}</option>
            {kit.patterns.map((p) => (
              <option key={p.id} value={p.id}>
                {lang === 'es' ? p.es ?? p.name : p.name}
              </option>
            ))}
          </select>
          <button disabled={!pattern} onClick={practice} className={`rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-40 ${coachOn ? 'bg-cyan-400 text-stone-950' : 'bg-stone-800'}`}>
            🎯 {t.practice}
          </button>
          <button disabled={!pattern} onClick={listen} className={`rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-40 ${demoOn ? 'bg-cyan-400 text-stone-950' : 'bg-stone-800'}`}>
            🎧 {t.listen}
          </button>
        </DockGroup>

        {/* looper */}
        <DockGroup title={`${t.looper}${looper !== 'off' ? ` · ${looper}` : ''}`}>
          <button onClick={loopRec} className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-semibold ${looper === 'rec' || looper === 'armed' ? 'animate-pulse bg-red-500 text-white' : 'bg-stone-800'}`}>
            <Repeat size={15} /> {t.rec}
          </button>
          <button
            disabled={looper !== 'play' && looper !== 'overdub'}
            onClick={() => {
              transportRef.current?.toggleOverdub();
              setLooper(transportRef.current?.looper ?? 'off');
            }}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold disabled:opacity-40 ${looper === 'overdub' ? 'bg-red-500 text-white' : 'bg-stone-800'}`}
          >
            <Layers3 /> {t.overdub}
          </button>
          <button onClick={() => transportRef.current?.undoLoop()} disabled={looper === 'off'} className="rounded-lg bg-stone-800 p-2 disabled:opacity-40" aria-label={t.undo}>
            <Undo2 size={15} />
          </button>
          <button
            onClick={() => {
              transportRef.current?.clearLoop();
              setLooper('off');
            }}
            disabled={looper === 'off'}
            className="rounded-lg bg-stone-800 p-2 disabled:opacity-40"
            aria-label={t.clear}
          >
            <Trash2 size={15} />
          </button>
          <select value={loopBars} onChange={(e) => setLoopBars(Number(e.target.value))} className="rounded-lg bg-stone-800 px-1 py-1.5 text-xs" aria-label={t.bars}>
            {[1, 2, 4, 8].map((b) => (
              <option key={b} value={b}>
                {b} {b === 1 ? (lang === 'es' ? 'compás' : 'bar') : t.bars}
              </option>
            ))}
          </select>
          {looper !== 'off' && (
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-stone-700">
              <span className="block h-full bg-red-400" style={{ width: `${Math.round(hud.loop * 100)}%` }} />
            </span>
          )}
        </DockGroup>

        <DockGroup title={t.record}>
          <button onClick={toggleRecord} className={`flex items-center gap-1 rounded-lg px-3 py-1.5 text-sm font-semibold ${recording ? 'animate-pulse bg-red-600 text-white' : 'bg-stone-800'}`}>
            <Video size={15} /> {recording ? t.recording : t.record}
          </button>
        </DockGroup>
      </footer>

      {panel === 'kits' && <KitPicker t={t} lang={lang} current={kitId} onPick={pickKit} onClose={() => setPanel(null)} />}
      {panel === 'instruments' && <InstrumentsPanel t={t} lang={lang} kit={kit} onClose={() => setPanel(null)} />}
      {panel === 'help' && <HelpModal t={t} onClose={() => setPanel(null)} />}
      {panel === 'legal' && <LegalModal t={t} lang={lang} onClose={() => setPanel(null)} />}
      {panel === 'settings' && (
        <SettingsPanel
          t={t}
          v={settings}
          set={setSetting}
          poseLoading={poseLoading}
          midiSupported={midiRef.current.supported}
          midiPorts={midiPorts}
          midiPortId={midiPortId}
          onMidiConnect={async () => {
            try {
              setMidiPorts(await midiRef.current.connect());
            } catch {
              setMidiPorts([]);
            }
          }}
          onMidiSelect={(id) => {
            setMidiPortId(id);
            midiRef.current.select(id || null);
          }}
          onClose={() => setPanel(null)}
        />
      )}
    </div>
    </>
  );
}

function Layers3() {
  return <span aria-hidden>⧉</span>;
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} className="rounded-lg p-2 text-stone-300 hover:bg-stone-800 hover:text-amber-200">
      {children}
    </button>
  );
}

function DockGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col gap-1 rounded-xl bg-stone-800/40 px-2 pb-2 pt-1">
      <span className="text-[10px] font-bold uppercase tracking-widest text-stone-500">{title}</span>
      <div className="flex items-center gap-1.5">{children}</div>
    </div>
  );
}
