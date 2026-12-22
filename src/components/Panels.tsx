import { X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Lang, Strings } from '../engines/i18n';
import type { Kit, KitCategory } from '../engines/percussionCatalog';
import { INSTRUMENTS, KITS, PAD_KEYS } from '../engines/percussionCatalog';
import type { StrikeMode } from '../engines/motionTracker';
import type { MidiPort } from '../engines/midiOut';

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div
        className={`max-h-[90vh] w-full ${wide ? 'max-w-5xl' : 'max-w-xl'} overflow-y-auto rounded-2xl border border-amber-500/20 bg-stone-900 p-5 shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold text-amber-200">{title}</h2>
          <button onClick={onClose} className="rounded-full p-2 text-stone-300 hover:bg-stone-800" aria-label="Close">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function KitPicker({ t, lang, current, onPick, onClose }: { t: Strings; lang: Lang; current: string; onPick: (id: string) => void; onClose: () => void }) {
  const cats: Array<[KitCategory, string]> = [
    ['kits', t.catKits],
    ['world', t.catWorld],
    ['melodic', t.catMelodic],
  ];
  return (
    <Modal title={t.kits} onClose={onClose} wide>
      {cats.map(([cat, label]) => (
        <section key={cat} className="mb-5">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-stone-400">{label}</h3>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {KITS.filter((k) => k.category === cat).map((k) => (
              <button
                key={k.id}
                onClick={() => onPick(k.id)}
                className={`flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                  k.id === current ? 'border-amber-400 bg-amber-500/15' : 'border-stone-700 bg-stone-800/60 hover:border-amber-500/50'
                }`}
              >
                <span className="text-3xl leading-none">{k.emoji}</span>
                <span className="min-w-0">
                  <span className="block font-semibold text-stone-100">{lang === 'es' ? k.es : k.name}</span>
                  <span className="block text-xs leading-snug text-stone-400">{k.region}</span>
                  <span className="mt-1 block text-[11px] text-amber-300/80">
                    {k.melodic
                      ? `${k.pads.length} ${lang === 'es' ? 'notas' : 'notes'}`
                      : `${new Set(k.pads.flatMap((p) => [p.inst, ...(p.zones?.map((z) => z.inst) ?? [])])).size} ${lang === 'es' ? 'sonidos' : 'sounds'} · ${k.pads.length} pads`}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </Modal>
  );
}

const gestureText = (t: Strings, g: string) => (g === 'shake' ? t.shake : g === 'scrape' ? t.scrape : g === 'clap' ? t.clapG : g === 'any' ? t.any : t.strike);

export function InstrumentsPanel({ t, lang, kit, onClose }: { t: Strings; lang: Lang; kit: Kit; onClose: () => void }) {
  return (
    <Modal title={`${kit.emoji} ${lang === 'es' ? kit.es : kit.name} — ${t.instruments}`} onClose={onClose} wide>
      <div className="grid gap-2 sm:grid-cols-2">
        {kit.pads.map((p, i) => {
          const insts = p.zones?.length ? p.zones.map((z) => INSTRUMENTS[z.inst]) : [INSTRUMENTS[p.inst]];
          const main = INSTRUMENTS[p.inst];
          return (
            <div key={p.id} className="flex gap-3 rounded-xl border border-stone-700 bg-stone-800/50 p-3">
              <span className="mt-1 h-4 w-4 shrink-0 rounded-full" style={{ background: main.color }} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-stone-100">{p.label ?? (lang === 'es' ? main.es ?? main.name : main.name)}</span>
                  {PAD_KEYS[i] && <kbd className="rounded bg-stone-200 px-1.5 text-xs font-bold text-stone-900">{PAD_KEYS[i].toUpperCase()}</kbd>}
                </div>
                <div className="text-xs text-stone-400">{main.origin}</div>
                <div className="mt-1 flex flex-wrap gap-1">
                  {insts.map((ins, zi) => (
                    <span key={zi} className="rounded-full bg-stone-700/70 px-2 py-0.5 text-[11px] text-stone-200">
                      {p.zones?.[zi]?.label ? `${p.zones[zi].label}: ` : ''}
                      {lang === 'es' ? ins.es ?? ins.name : ins.name}
                    </span>
                  ))}
                  <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-[11px] text-amber-200">{gestureText(t, main.gesture)}</span>
                  {main.pitchFollow && <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-[11px] text-cyan-200">↕ {t.pitch}</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {kit.feet && (
        <p className="mt-4 text-sm text-stone-400">
          🦶 Space → {kit.feet.right} · Shift → {kit.feet.left}
        </p>
      )}
    </Modal>
  );
}

export interface SettingsValues {
  mode: StrikeMode;
  sensitivity: number;
  feet: boolean;
  camMode: 'show' | 'dim' | 'hide';
  mirrored: boolean;
  volume: number;
  room: number;
  latencyMs: number;
  clickLevel: number;
}

export function SettingsPanel({
  t,
  v,
  set,
  poseLoading,
  midiSupported,
  midiPorts,
  midiPortId,
  onMidiConnect,
  onMidiSelect,
  onClose,
}: {
  t: Strings;
  v: SettingsValues;
  set: <K extends keyof SettingsValues>(k: K, val: SettingsValues[K]) => void;
  poseLoading: boolean;
  midiSupported: boolean;
  midiPorts: MidiPort[] | null;
  midiPortId: string;
  onMidiConnect: () => void;
  onMidiSelect: (id: string) => void;
  onClose: () => void;
}) {
  const seg = <T extends string>(val: T, opts: Array<[T, string]>, on: (x: T) => void) => (
    <div className="flex rounded-lg bg-stone-800 p-1">
      {opts.map(([o, label]) => (
        <button key={o} onClick={() => on(o)} className={`flex-1 rounded-md px-2 py-1.5 text-sm ${val === o ? 'bg-amber-500 font-semibold text-stone-950' : 'text-stone-300 hover:bg-stone-700'}`}>
          {label}
        </button>
      ))}
    </div>
  );
  const slider = (label: string, val: number, min: number, max: number, step: number, on: (x: number) => void, fmt: (x: number) => string) => (
    <label className="block">
      <span className="flex justify-between text-sm text-stone-300">
        <span>{label}</span>
        <span className="tabular-nums text-amber-200">{fmt(val)}</span>
      </span>
      <input type="range" className="w-full" min={min} max={max} step={step} value={val} onChange={(e) => on(Number(e.target.value))} />
    </label>
  );
  return (
    <Modal title={t.settings} onClose={onClose}>
      <div className="space-y-5">
        <section className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-widest text-stone-400">{t.tracking}</h3>
          <div className="text-sm text-stone-300">{t.hitWith}</div>
          {seg<StrikeMode>(v.mode, [['index', `☝️ ${t.modeIndex}`], ['fingers', `🖐️ ${t.modeFingers}`], ['stick', `🥢 ${t.modeStick}`], ['palm', `✋ ${t.modePalm}`]], (x) => set('mode', x))}
          <p className="text-xs text-stone-400">{t.modeHint}</p>
          {slider(t.sensitivity, v.sensitivity, 0, 1, 0.05, (x) => set('sensitivity', x), (x) => `${Math.round(x * 100)}%`)}
          <label className="flex items-start gap-3 rounded-lg bg-stone-800/60 p-3">
            <input type="checkbox" className="mt-1 h-4 w-4 accent-amber-500" checked={v.feet} onChange={(e) => set('feet', e.target.checked)} />
            <span>
              <span className="block text-sm font-semibold text-stone-100">🦶 {t.feet} {poseLoading && '…'}</span>
              <span className="block text-xs text-stone-400">{t.feetHint}</span>
            </span>
          </label>
        </section>
        <section className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-widest text-stone-400">{t.camera}</h3>
          {seg<'show' | 'dim' | 'hide'>(v.camMode, [['show', t.camShow], ['dim', t.camDim], ['hide', t.camHide]], (x) => set('camMode', x))}
          <label className="flex items-center gap-3 text-sm text-stone-200">
            <input type="checkbox" className="h-4 w-4 accent-amber-500" checked={v.mirrored} onChange={(e) => set('mirrored', e.target.checked)} />
            {t.mirror}
          </label>
        </section>
        <section className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-widest text-stone-400">{t.sound}</h3>
          {slider(t.volume, v.volume, 0, 1, 0.01, (x) => set('volume', x), (x) => `${Math.round(x * 100)}%`)}
          {slider(t.room, v.room, 0, 1, 0.01, (x) => set('room', x), (x) => `${Math.round(x * 100)}%`)}
          {slider(`${t.metronome} 🔊`, v.clickLevel, 0, 1, 0.05, (x) => set('clickLevel', x), (x) => `${Math.round(x * 100)}%`)}
          {slider(t.latency, v.latencyMs, 0, 200, 5, (x) => set('latencyMs', x), (x) => `${x} ms`)}
        </section>
        <section className="space-y-2">
          <h3 className="text-xs font-bold uppercase tracking-widest text-stone-400">{t.midi}</h3>
          {!midiSupported ? (
            <p className="text-sm text-stone-500">Web MIDI not supported in this browser.</p>
          ) : midiPorts === null ? (
            <button onClick={onMidiConnect} className="rounded-lg bg-stone-800 px-3 py-2 text-sm text-stone-100 hover:bg-stone-700">
              {t.midiConnect}
            </button>
          ) : (
            <select value={midiPortId} onChange={(e) => onMidiSelect(e.target.value)} className="w-full rounded-lg bg-stone-800 px-3 py-2 text-sm">
              <option value="">{t.midiNone}</option>
              {midiPorts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </section>
      </div>
    </Modal>
  );
}

export function HelpModal({ t, onClose }: { t: Strings; onClose: () => void }) {
  return (
    <Modal title={t.help} onClose={onClose}>
      <ul className="space-y-3 text-stone-200">
        {t.helpLines.map((l, i) => (
          <li key={i} className="flex gap-3">
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500/20 text-sm font-bold text-amber-300">{i + 1}</span>
            <span>{l}</span>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

export function LegalModal({ t, lang, onClose }: { t: Strings; lang: Lang; onClose: () => void }) {
  return (
    <Modal title={t.legal} onClose={onClose}>
      <div className="space-y-3 text-sm leading-relaxed text-stone-300">
        <p>
          <strong className="text-stone-100">© 2026 Igor Cedeno</strong>, Quintana Roo, Mexico. {lang === 'es' ? 'Todos los derechos reservados.' : 'All Rights Reserved.'} igor.cedeno@gmail.com
        </p>
        <p>
          {lang === 'es'
            ? 'Privacidad (LFPDPPP): el seguimiento de manos y cuerpo (MediaPipe) y la síntesis de audio se ejecutan 100 % en tu navegador. Ningún cuadro de video, audio ni dato personal se sube a ningún servidor. Las grabaciones de video se guardan solo en tu dispositivo cuando tú las descargas.'
            : 'Privacy (Mexico LFPDPPP): hand & body tracking (MediaPipe) and audio synthesis run 100% in your browser. No video frame, audio or personal data is uploaded to any server. Video recordings are saved only to your device when you download them.'}
        </p>
        <p>
          {lang === 'es'
            ? 'Seguridad: deja espacio libre a tu alrededor, no golpees objetos reales ni personas, y toma descansos para evitar fatiga. Los sonidos son síntesis aproximadas con fines educativos y recreativos; los instrumentos tradicionales y ceremoniales se presentan con respeto a sus culturas de origen.'
            : 'Safety: keep clear space around you, do not strike real objects or people, and take breaks to avoid fatigue. Sounds are synthesized approximations for education and entertainment; traditional and ceremonial instruments are presented with respect for their cultures of origin.'}
        </p>
        <p>
          {lang === 'es'
            ? 'Software proporcionado "TAL CUAL", sin garantías. Melodías incluidas: dominio público (Beethoven, tradicionales).'
            : 'Software provided "AS IS", without warranties. Included melodies are public domain (Beethoven, traditional).'}
        </p>
      </div>
    </Modal>
  );
}
