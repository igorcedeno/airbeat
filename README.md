# AirBeat — Motion Drums & World Percussion

**By Igor Cedeno (Quintana Roo, Mexico) · © 2026 · All Rights Reserved**

Play drums and percussion from around the world **in the air**. Your camera tracks your hands
(fingertips, palms or virtual drumsticks) and optionally your knees (foot pedals); strike the
instruments drawn on screen and every hit is velocity-sensitive and synthesized live on-device.

## Highlights

| | |
|---|---|
| **19 kits · 142 instruments** | Rock/pop kit, Electronic 808/909, Afro-Cuban & Latin, Brazilian samba, West African, Middle Eastern, Indian classical & folk, Taiko & East Asian temple, **Mayan / Aztec / Mexican ancestral** (huēhuētl, teponaztli, tunk'ul, áyotl, ayoyotes, quijada…), Orchestral, Body & street, Marimba, **Marimba Chiapaneca** (with *charleo* buzz), Xylophone, Vibraphone, Glockenspiel, Kalimba, double Steel Pans, Handpan (D Kurd) |
| **Finger = drumstick** | Your index finger becomes the stick: knuckle = handle, fingertip = stick tip that hits (default). Optional: all five fingertips, long virtual stick, or palm |
| **Motion tracking** | MediaPipe HandLandmarker (2 hands) + optional PoseLandmarker (knee stomps → kick / hi-hat / surdo / huēhuētl). Local WASM + models, GPU→CPU fallback, works offline |
| **Gestures** | Strike (down-stroke, velocity = speed), Shake (maracas, shekere, ayoyotes, ghungroo…), Scrape (güiro, reco-reco, raspador, washboard), Clap (palms together), Stomp (knee drop), **height = pitch** (talking drum, cuíca, bayan, timpani pedal, 808 bass) |
| **Zones** | Djembe bass/tone/slap, tabla tun/tin/na, ride bell/bow, snare head/rim, taiko don/ka, darbuka doum/tek, cajón slap/bass, slit-drum tongues |
| **Sound engine** | 100% synthesized Web Audio (no samples): membranes, filtered noise, inharmonic metals, modal bars/bells, scrapers, friction, whistles; hi-hat choke groups, stereo placement, generated hall reverb, compressor + limiter |
| **Rhythm Coach** | 40+ patterns (rock, funk, jazz, house, trap, son clave, tumbao, samba, kuku, 12/8 bell, maqsum, teentaal, taiko, ceremonial pulse, march, melodies…) with approach rings, Listen demo, count-in and Perfect/Good/OK/Miss scoring |
| **Looper** | 1/2/4/8-bar loops with overdub, undo and **cross-kit layering** |
| **Extras** | Video+audio recording of your performance, Web MIDI out (GM drum map / melodic notes), metronome + tap tempo, touch/mouse/keyboard play, EN/ES UI, PWA install |

## Run

```bash
npm install
npm run dev        # http://localhost:4177
npm test           # 52 unit tests (catalog integrity, layouts, hit detection, gestures, coach)
npm run build
```

Camera access requires `https://` or `localhost`.

## Deploy

Configs included for Cloudflare Workers static assets (`wrangler.jsonc`, `npm run deploy:cf`),
Netlify (`netlify.toml`) and Vercel (`vercel.json`).

## Architecture

```
src/engines/drumSynth.ts         Web Audio percussion synthesizer
src/engines/percussionCatalog.ts Instruments, kits, layouts, zones, patterns
src/engines/strikeDetector.ts    Pure motion → hit logic (strike / shake / scrape / clap / stomp)
src/engines/motionTracker.ts     MediaPipe hands + pose wrapper
src/engines/transport.ts         Metronome, Rhythm Coach scoring, Looper
src/engines/stageRenderer.ts     Canvas painter for instruments, hands, effects
src/engines/midiOut.ts           Web MIDI output
src/App.tsx                      UI
```

See [LEGAL.md](LEGAL.md) for terms and privacy.
