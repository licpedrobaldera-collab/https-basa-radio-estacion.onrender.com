import fs from 'node:fs';

// Hollywood / Netflix Grade 48kHz Stereo Adaptive Orchestral & Live Band Film Scoring Engine.
// Generates one continuous exact-duration score where every scene gets its own mood, chord progression,
// orchestral instrumentation (strings, brass, taiko/timpani, piano/harp, cello ostinato, Latin percussion),
// transition risers/impacts, and smooth concert-hall reverb.

export type CinemaMood =
  | 'epic_action'
  | 'suspense_tension'
  | 'emotional_drama'
  | 'scifi_mystery'
  | 'caribbean_warmth'
  | 'climax_finale';

export interface ScoreSceneCue {
  durationSec: number;
  mood: CinemaMood;
  title?: string;
}

const SAMPLE_RATE = 48000;

const NOTE_SEMITONE: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5,
  'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};

function midiToFreq(midi: number): number {
  return 440.0 * Math.pow(2, (midi - 69) / 12);
}

function parseChordMidis(chord: string): { bass: number; triad: number[]; high: number[] } {
  const m = chord.trim().match(/^([A-G][#b]?)(m(?!aj)|min|dim|maj7|m7|sus4)?/i);
  const rootSemi = NOTE_SEMITONE[m?.[1] || 'D'] ?? 2;
  const q = (m?.[2] || '').toLowerCase();
  const third = q === 'sus4' ? 5 : q.startsWith('m') || q === 'dim' ? 3 : 4;
  const fifth = q === 'dim' ? 6 : 7;

  const bass = 36 + rootSemi <= 43 ? 36 + rootSemi : 24 + rootSemi; // Deep cello / contrabass register
  const midRoot = 48 + rootSemi;
  const triad = [midRoot, midRoot + third, midRoot + fifth];
  if (q === 'maj7') triad.push(midRoot + 11);
  else if (q === 'm7') triad.push(midRoot + 10);
  else triad.push(midRoot + 12);

  const high = [midRoot + 12, midRoot + 12 + third, midRoot + 12 + fifth, midRoot + 24];
  return { bass, triad, high };
}

interface MoodPalette {
  label: string;
  bpm: number;
  chords: string[];
  stringBright: number;
  brassLevel: number;
  taikoLevel: number;
  ostinatoLevel: number;
  pianoLevel: number;
  latinPercLevel: number;
  droneLevel: number;
}

const MOOD_PALETTES: Record<CinemaMood, MoodPalette> = {
  epic_action: {
    label: 'Orquesta Épica de Acción (Taiko + Metales + Cuerdas)',
    bpm: 116,
    chords: ['Dm', 'Bb', 'F', 'C'],
    stringBright: 0.34,
    brassLevel: 0.36,
    taikoLevel: 0.52,
    ostinatoLevel: 0.28,
    pianoLevel: 0.14,
    latinPercLevel: 0,
    droneLevel: 0.22,
  },
  suspense_tension: {
    label: 'Suspense Cinematográfico (Chelos Ostinato + Timbales)',
    bpm: 96,
    chords: ['Cm', 'Ab', 'Fm', 'G'],
    stringBright: 0.20,
    brassLevel: 0.14,
    taikoLevel: 0.28,
    ostinatoLevel: 0.36,
    pianoLevel: 0.18,
    latinPercLevel: 0,
    droneLevel: 0.30,
  },
  emotional_drama: {
    label: 'Drama Emotivo (Piano de Cola + Violines + Violonchelo)',
    bpm: 78,
    chords: ['Am', 'F', 'C', 'G'],
    stringBright: 0.24,
    brassLevel: 0.08,
    taikoLevel: 0.08,
    ostinatoLevel: 0.06,
    pianoLevel: 0.40,
    latinPercLevel: 0,
    droneLevel: 0.14,
  },
  scifi_mystery: {
    label: 'Sci-Fi Atmosférico (Sintetizador Analógico + Cuerdas)',
    bpm: 90,
    chords: ['Em', 'C', 'Bm', 'Am'],
    stringBright: 0.26,
    brassLevel: 0.16,
    taikoLevel: 0.22,
    ostinatoLevel: 0.30,
    pianoLevel: 0.24,
    latinPercLevel: 0,
    droneLevel: 0.32,
  },
  caribbean_warmth: {
    label: 'Banda Caribeña Cinematográfica (Guitarra + Percusión Latina + Cuerdas)',
    bpm: 108,
    chords: ['Gm', 'Eb', 'Bb', 'F'],
    stringBright: 0.28,
    brassLevel: 0.18,
    taikoLevel: 0.18,
    ostinatoLevel: 0.10,
    pianoLevel: 0.30,
    latinPercLevel: 0.34,
    droneLevel: 0.12,
  },
  climax_finale: {
    label: 'Clímax Sinfónico Total (Orquesta Completa + Coro Armónico)',
    bpm: 122,
    chords: ['Dm', 'F', 'C', 'Bb'],
    stringBright: 0.38,
    brassLevel: 0.44,
    taikoLevel: 0.56,
    ostinatoLevel: 0.32,
    pianoLevel: 0.22,
    latinPercLevel: 0.10,
    droneLevel: 0.28,
  },
};

export function moodLabelEs(mood: CinemaMood): string {
  return MOOD_PALETTES[mood]?.label || MOOD_PALETTES.epic_action.label;
}

export function inferCinemaMood(text: string, genre: string, sceneIdx: number, totalScenes: number): CinemaMood {
  const combined = `${text} ${genre}`.toLowerCase();
  if (sceneIdx === totalScenes - 1 && totalScenes >= 2) return 'climax_finale';
  if (/persecuci|acción|action|lucha|combate|karate|ataque|explosi|operaci|rescate/.test(combined)) return 'epic_action';
  if (/ciencia|nasa|espacio|sci-fi|cuántic|algoritmo|futuro|misterio|código|ia |satélite/.test(combined)) return 'scifi_mystery';
  if (/santo domingo|caribe|dominican|bachata|merengue|música|malecón|barrio|calle|tropical/.test(combined)) return 'caribbean_warmth';
  if (/amor|familia|madre|padre|llanto|drama|esperanza|pérdida|carta|abrazo|recuerdo/.test(combined)) return 'emotional_drama';
  if (/sospech|crimen|forense|muerte|noche|silencio|sombra|thriller|secret|amenaz|investig/.test(combined)) return 'suspense_tension';
  const rotation: CinemaMood[] = ['scifi_mystery', 'suspense_tension', 'emotional_drama', 'epic_action', 'climax_finale'];
  return rotation[sceneIdx % rotation.length];
}

function addStereo(L: Float32Array, R: Float32Array, idx: number, sample: number, pan = 0) {
  if (idx < 0 || idx >= L.length) return;
  const a = ((pan + 1) * Math.PI) / 4;
  L[idx] += sample * Math.cos(a);
  R[idx] += sample * Math.sin(a);
}

// Rich bowed orchestral string voice (detuned 3-oscillator ensemble + slow bow swell + gentle vibrato + formant LP)
function addStringSwell(
  L: Float32Array,
  R: Float32Array,
  startIdx: number,
  durSec: number,
  freq: number,
  amp: number,
  pan: number,
  brightness = 0.25
) {
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  const atkSec = Math.min(0.45, durSec * 0.28);
  const relSec = Math.min(0.65, durSec * 0.30);
  const vibRate = 4.6 + Math.random() * 0.7;
  let lp1 = 0;
  let lp2 = 0;
  let p1 = Math.random();
  let p2 = Math.random();
  let p3 = Math.random();
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    const atk = t < atkSec ? Math.pow(t / atkSec, 1.3) : 1;
    const rel = t > durSec - relSec ? Math.max(0, (durSec - t) / relSec) : 1;
    const vib = t > 0.25 ? Math.sin(2 * Math.PI * vibRate * t) * 0.0042 : 0;
    const f = freq * (1 + vib);
    p1 += f / SAMPLE_RATE;
    p2 += (f * 1.0048) / SAMPLE_RATE;
    p3 += (f * 0.9952) / SAMPLE_RATE;
    const raw = (((p1 % 1) * 2 - 1) * 0.44 + ((p2 % 1) * 2 - 1) * 0.28 + ((p3 % 1) * 2 - 1) * 0.28);
    // Double-pole warm bowed string body filter
    lp1 += brightness * (raw - lp1);
    lp2 += Math.min(0.6, brightness * 1.35) * (lp1 - lp2);
    addStereo(L, R, startIdx + n, lp2 * atk * rel * amp, pan);
  }
}

// Hollywood French Horn / Trombone Brass section (warm harmonic saturation + brass bloom envelope)
function addBrassHit(
  L: Float32Array,
  R: Float32Array,
  startIdx: number,
  durSec: number,
  freq: number,
  amp: number,
  pan: number,
  swell = false
) {
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  let p1 = 0;
  let p2 = 0;
  let lp = 0;
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    const atk = swell ? Math.min(1, t / Math.max(0.2, durSec * 0.45)) : Math.min(1, t / 0.045);
    const rel = t > durSec - 0.18 ? Math.max(0, (durSec - t) / 0.18) : 1;
    const dynEnv = atk * rel * (swell ? 1 : 0.72 + 0.28 * Math.exp(-t * 3.5));
    p1 += freq / SAMPLE_RATE;
    p2 += (freq * 1.0028) / SAMPLE_RATE;
    const s1 = (p1 % 1) * 2 - 1;
    const s2 = (p2 % 1) * 2 - 1;
    const raw = (s1 * 0.55 + s2 * 0.45) + Math.sin(2 * Math.PI * freq * t) * 0.35;
    const bright = 0.08 + dynEnv * 0.22;
    lp += bright * (raw - lp);
    const warm = Math.tanh(lp * 1.55);
    addStereo(L, R, startIdx + n, warm * dynEnv * amp, pan);
  }
}

// Booming Cinematic Taiko / Concert Bass Drum Impact
function addTaikoImpact(L: Float32Array, R: Float32Array, startIdx: number, freq: number, durSec: number, amp: number, pan = 0) {
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  let phase = 0;
  let lp = 0;
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    const f = freq + freq * 1.8 * Math.exp(-t * 22);
    phase += (2 * Math.PI * f) / SAMPLE_RATE;
    const skin = t < 0.03 ? (Math.random() * 2 - 1) * (1 - t / 0.03) * 0.55 : 0;
    const body = Math.sin(phase) + Math.sin(phase * 1.58) * 0.22;
    lp += 0.28 * (skin - lp);
    const env = Math.min(1, t / 0.004) * Math.exp(-t * (2.6 / Math.max(0.25, durSec)));
    addStereo(L, R, startIdx + n, Math.tanh((body * 0.85 + lp) * 1.35) * env * amp, pan);
  }
}

// Concert Grand Piano / Harp expressive note
function addConcertPiano(L: Float32Array, R: Float32Array, startIdx: number, freq: number, durSec: number, amp: number, pan: number) {
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    const atk = Math.min(1, t / 0.005);
    const decay = Math.exp(-t * 1.65);
    const mod = Math.sin(2 * Math.PI * freq * 2.0 * t) * (1.25 * Math.exp(-t * 7.5));
    const h1 = Math.sin(2 * Math.PI * freq * t + mod);
    const h2 = Math.sin(2 * Math.PI * freq * 3.0 * t) * 0.14 * Math.exp(-t * 4.5);
    const click = t < 0.01 ? (Math.random() * 2 - 1) * (1 - t / 0.01) * 0.12 : 0;
    const tail = t > durSec - 0.15 ? Math.max(0, (durSec - t) / 0.15) : 1;
    addStereo(L, R, startIdx + n, (h1 + h2 + click) * atk * decay * tail * amp, pan);
  }
}

// Short Cello / Contrabass Spiccato Ostinato (Hans Zimmer thriller pulse)
function addSpiccatoNote(L: Float32Array, R: Float32Array, startIdx: number, freq: number, amp: number, pan: number) {
  const durSec = 0.19;
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  let phase = 0;
  let lp = 0;
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    phase += freq / SAMPLE_RATE;
    const saw = (phase % 1) * 2 - 1;
    lp += 0.24 * (saw - lp);
    const env = Math.min(1, t / 0.008) * Math.exp(-t * 13);
    addStereo(L, R, startIdx + n, lp * env * amp, pan);
  }
}

// Cinematic Sub-Bass Drone & Subtle Tension Pulse
function addSubDrone(L: Float32Array, R: Float32Array, startIdx: number, durSec: number, freq: number, amp: number) {
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  let p = 0;
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    const atk = Math.min(1, t / 0.8);
    const rel = t > durSec - 0.8 ? Math.max(0, (durSec - t) / 0.8) : 1;
    const breath = 0.82 + 0.18 * Math.sin(2 * Math.PI * 0.35 * t);
    p += (2 * Math.PI * freq) / SAMPLE_RATE;
    const sig = (Math.sin(p) * 0.78 + Math.sin(p * 2) * 0.22) * atk * rel * breath * amp;
    L[startIdx + n] += sig;
    R[startIdx + n] += sig;
  }
}

// Orchestral Cymbal / Whoosh Riser leading into a dramatic scene cut
function addSceneRiser(L: Float32Array, R: Float32Array, endIdx: number, durSec: number, amp: number) {
  const nTot = Math.floor(durSec * SAMPLE_RATE);
  const startIdx = Math.max(0, endIdx - nTot);
  let lp = 0;
  for (let i = startIdx; i < Math.min(L.length, endIdx); i++) {
    const prog = (i - startIdx) / Math.max(1, nTot);
    const env = Math.pow(prog, 2.5);
    const noise = Math.random() * 2 - 1;
    lp += (0.04 + prog * 0.45) * (noise - lp);
    const sig = lp * env * amp;
    addStereo(L, R, i, sig, -0.3 + prog * 0.6);
  }
}

// Authentic Latin Percussion (Tambora / Bongó / Güira shimmer) for Caribbean drama scenes
function addLatinHit(L: Float32Array, R: Float32Array, startIdx: number, kind: 'tambora' | 'guira' | 'bongo', amp: number) {
  const durSec = kind === 'tambora' ? 0.20 : kind === 'bongo' ? 0.13 : 0.06;
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  let phase = 0;
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    if (kind === 'guira') {
      const env = Math.exp(-t * 48);
      const hp = (Math.random() * 2 - 1) * env * amp * 0.45;
      addStereo(L, R, startIdx + n, hp, 0.35);
    } else {
      const baseF = kind === 'tambora' ? 115 : 275;
      phase += (2 * Math.PI * (baseF + baseF * 0.8 * Math.exp(-t * 32))) / SAMPLE_RATE;
      const env = Math.min(1, t / 0.003) * Math.exp(-t * (kind === 'tambora' ? 16 : 24));
      addStereo(L, R, startIdx + n, Math.sin(phase) * env * amp, kind === 'tambora' ? -0.15 : 0.22);
    }
  }
}

// Lush Hollywood Concert Hall Stereo Reverb + Soft Mastering Limiter
function applyConcertHallMaster(L: Float32Array, R: Float32Array) {
  const tapsL = [
    { d: Math.floor(0.037 * SAMPLE_RATE), g: 0.26 },
    { d: Math.floor(0.089 * SAMPLE_RATE), g: 0.19 },
    { d: Math.floor(0.163 * SAMPLE_RATE), g: 0.13 },
    { d: Math.floor(0.281 * SAMPLE_RATE), g: 0.08 },
    { d: Math.floor(0.419 * SAMPLE_RATE), g: 0.05 },
  ];
  const tapsR = [
    { d: Math.floor(0.043 * SAMPLE_RATE), g: 0.26 },
    { d: Math.floor(0.097 * SAMPLE_RATE), g: 0.19 },
    { d: Math.floor(0.179 * SAMPLE_RATE), g: 0.13 },
    { d: Math.floor(0.307 * SAMPLE_RATE), g: 0.08 },
    { d: Math.floor(0.443 * SAMPLE_RATE), g: 0.05 },
  ];

  const wetL = new Float32Array(L.length);
  const wetR = new Float32Array(R.length);
  for (let i = 0; i < L.length; i++) {
    let sL = 0;
    let sR = 0;
    for (const tp of tapsL) {
      if (i >= tp.d) sL += (L[i - tp.d] * 0.72 + R[i - tp.d] * 0.28) * tp.g;
    }
    for (const tp of tapsR) {
      if (i >= tp.d) sR += (R[i - tp.d] * 0.72 + L[i - tp.d] * 0.28) * tp.g;
    }
    wetL[i] = sL;
    wetR[i] = sR;
  }

  let peak = 0.001;
  for (let i = 0; i < L.length; i++) {
    const outL = L[i] * 0.84 + wetL[i] * 0.42;
    const outR = R[i] * 0.84 + wetR[i] * 0.42;
    L[i] = Math.tanh(outL * 1.12);
    R[i] = Math.tanh(outR * 1.12);
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const gain = 0.94 / peak;
  for (let i = 0; i < L.length; i++) {
    L[i] *= gain;
    R[i] *= gain;
  }
}

function writeStereoWav(outPath: string, L: Float32Array, R: Float32Array) {
  const n = L.length;
  const dataSize = n * 4;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  let off = 44;
  for (let i = 0; i < n; i++) {
    const sL = Math.max(-1, Math.min(1, L[i]));
    const sR = Math.max(-1, Math.min(1, R[i]));
    buf.writeInt16LE(Math.round(sL * 32767), off);
    buf.writeInt16LE(Math.round(sR * 32767), off + 2);
    off += 4;
  }
  fs.writeFileSync(outPath, buf);
}

/**
 * Generates an exact-duration 48kHz stereo adaptive Hollywood orchestral/band score synchronized
 * to every scene cut in the film or episode.
 */
export function generateAdaptiveCinemaScore48k(options: {
  outPath: string;
  cues: ScoreSceneCue[];
}): { durationSec: number; moodsUsed: string[] } {
  const totalDurSec = Math.max(8, options.cues.reduce((a, c) => a + Math.max(2, c.durationSec), 0));
  const totalSamples = Math.ceil(totalDurSec * SAMPLE_RATE);
  const L = new Float32Array(totalSamples);
  const R = new Float32Array(totalSamples);
  const moodsUsed: string[] = [];

  let cursorSec = 0;
  options.cues.forEach((cue, cueIdx) => {
    const pal = MOOD_PALETTES[cue.mood] || MOOD_PALETTES.epic_action;
    if (!moodsUsed.includes(pal.label)) moodsUsed.push(pal.label);

    const sceneStartIdx = Math.floor(cursorSec * SAMPLE_RATE);
    const sceneEndSec = Math.min(totalDurSec, cursorSec + Math.max(2, cue.durationSec));
    const beatSec = 60 / pal.bpm;
    const barSec = beatSec * 4;
    const rootChord = parseChordMidis(pal.chords[0]);

    // Dramatic scene-cut riser leading into this scene (except very first scene)
    if (cueIdx > 0) {
      addSceneRiser(L, R, sceneStartIdx, Math.min(1.6, barSec * 0.6), 0.24);
    }

    // Opening scene impact hit + low cinematic sub drone across whole scene
    addTaikoImpact(L, R, sceneStartIdx, midiToFreq(rootChord.bass), 1.4, 0.30 + pal.taikoLevel * 0.45, 0);
    addSubDrone(L, R, sceneStartIdx, sceneEndSec - cursorSec, midiToFreq(rootChord.bass), pal.droneLevel * 0.48);

    // Bar-by-bar orchestral & band scoring
    let localT = 0;
    let barIdx = 0;
    while (localT < sceneEndSec - cursorSec) {
      const rem = sceneEndSec - cursorSec - localT;
      if (rem < 0.35) break;
      const barDur = Math.min(barSec, rem);
      const chord = parseChordMidis(pal.chords[barIdx % pal.chords.length]);
      const absBarStartIdx = Math.floor((cursorSec + localT) * SAMPLE_RATE);

      // 1. Lush Stereo String Ensemble chord swell
      chord.triad.slice(0, 3).forEach((m, i) => {
        const pan = i === 0 ? -0.58 : i === 1 ? 0 : 0.58;
        addStringSwell(L, R, absBarStartIdx, barDur + 0.35, midiToFreq(m), 0.16, pan, pal.stringBright);
      });
      // High soaring violin counter-line every other bar
      if (barIdx % 2 === 1 || cue.mood === 'climax_finale') {
        const topMidi = chord.high[barIdx % chord.high.length];
        addStringSwell(L, R, absBarStartIdx, barDur + 0.4, midiToFreq(topMidi), 0.11, -0.25, pal.stringBright + 0.08);
      }

      // 2. Hollywood Brass Section stabs & swells on dramatic scenes
      if (pal.brassLevel > 0.12 && (barIdx % 2 === 0 || cue.mood === 'climax_finale')) {
        addBrassHit(L, R, absBarStartIdx, Math.min(barDur * 0.9, 2.2), midiToFreq(chord.triad[0]), pal.brassLevel * 0.38, -0.35, cue.mood !== 'epic_action');
        addBrassHit(L, R, absBarStartIdx, Math.min(barDur * 0.9, 2.2), midiToFreq(chord.triad[2]), pal.brassLevel * 0.30, 0.35, cue.mood !== 'epic_action');
      }

      // 3. Cello / Bass Spiccato 8th-note rhythmic ostinato (drives momentum!)
      if (pal.ostinatoLevel > 0.12) {
        const step = beatSec * 0.5;
        for (let k = 0; k < 8 && k * step < barDur; k++) {
          const stIdx = Math.floor((cursorSec + localT + k * step) * SAMPLE_RATE);
          const acc = k === 0 || k === 3 || k === 6 ? 1.0 : 0.62;
          const noteMidi = k % 4 === 2 ? chord.bass + 7 : chord.bass + 12;
          addSpiccatoNote(L, R, stIdx, midiToFreq(noteMidi), pal.ostinatoLevel * 0.28 * acc, k % 2 === 0 ? -0.18 : 0.18);
        }
      }

      // 4. Taiko / Timpani cinematic beats
      if (pal.taikoLevel > 0.15) {
        const hits = cue.mood === 'epic_action' || cue.mood === 'climax_finale' ? [0, 1.5, 2.0, 3.0, 3.5] : [0, 2.5];
        hits.forEach((bOff) => {
          const tHit = bOff * beatSec;
          if (tHit < barDur - 0.1) {
            const hIdx = Math.floor((cursorSec + localT + tHit) * SAMPLE_RATE);
            addTaikoImpact(L, R, hIdx, midiToFreq(chord.bass) * 0.9, 0.72, pal.taikoLevel * (bOff === 0 ? 0.58 : 0.36), bOff % 2 === 0 ? -0.1 : 0.1);
          }
        });
      }

      // 5. Expressive Concert Grand Piano / Harp Arpeggio motif
      if (pal.pianoLevel > 0.1) {
        const arpSteps = [0, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5];
        arpSteps.forEach((bOff, ai) => {
          const tNote = bOff * beatSec;
          if (tNote < barDur - 0.05) {
            const nIdx = Math.floor((cursorSec + localT + tNote) * SAMPLE_RATE);
            const midi = ai % 4 === 0 ? chord.triad[0] + 12 : chord.high[ai % chord.high.length];
            addConcertPiano(L, R, nIdx, midiToFreq(midi), beatSec * 2.1, pal.pianoLevel * (ai === 0 ? 0.36 : 0.22), -0.3 + (ai % 4) * 0.2);
          }
        });
      }

      // 6. Authentic Caribbean / Latin Percussion when scoring Dominican/tropical scenes
      if (pal.latinPercLevel > 0.1) {
        for (let s = 0; s < 16; s++) {
          const tSub = s * (beatSec / 4);
          if (tSub >= barDur) break;
          const pIdx = Math.floor((cursorSec + localT + tSub) * SAMPLE_RATE);
          if (s % 2 === 0) addLatinHit(L, R, pIdx, 'guira', pal.latinPercLevel * (s % 4 === 0 ? 0.34 : 0.19));
          if (s === 0 || s === 6 || s === 12) addLatinHit(L, R, pIdx, 'tambora', pal.latinPercLevel * 0.55);
          if (s === 3 || s === 7 || s === 10 || s === 14) addLatinHit(L, R, pIdx, 'bongo', pal.latinPercLevel * 0.38);
        }
      }

      localT += barSec;
      barIdx += 1;
    }

    cursorSec = sceneEndSec;
  });

  // Smooth opening fade-in (0.4s) & closing fade-out (1.6s)
  const fadeInN = Math.min(totalSamples, Math.floor(0.4 * SAMPLE_RATE));
  const fadeOutN = Math.min(totalSamples, Math.floor(1.6 * SAMPLE_RATE));
  for (let i = 0; i < fadeInN; i++) {
    const f = i / fadeInN;
    L[i] *= f;
    R[i] *= f;
  }
  for (let i = 0; i < fadeOutN; i++) {
    const f = i / fadeOutN;
    L[totalSamples - 1 - i] *= f;
    R[totalSamples - 1 - i] *= f;
  }

  applyConcertHallMaster(L, R);
  writeStereoWav(options.outPath, L, R);

  return { durationSec: totalDurSec, moodsUsed };
}
