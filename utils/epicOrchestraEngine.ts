import fs from 'node:fs';

// Hollywood / Abbey Road Grade 48kHz Stereo Adaptive Film Scoring Engine.
// Built on strict musical theory: true time signatures (4/4, 3/4), authentic genre claves/compás,
// smooth chord-inversion voice leading, 4-bar call-and-response phrases with breathing rests
// (NO random continuous piano notes!), warm stereo orchestral layering, and studio bus EQ + reverb.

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

// Voice-led chord voicing: minimizes note jumps from previous chord so strings/horns glide like real musicians
function buildVoiceLedChord(chordName: string, prevMidis?: number[]): {
  bass: number;
  fifth: number;
  pad: number[];
  scale: number[];
} {
  const m = chordName.trim().match(/^([A-G][#b]?)(m(?!aj)|min|dim|maj7|m7|7|sus4)?/i);
  const rootSemi = NOTE_SEMITONE[m?.[1] || 'D'] ?? 2;
  const q = (m?.[2] || '').toLowerCase();
  const isMinor = q === 'm' || q === 'min' || q === 'm7' || q === 'dim';
  const third = q === 'sus4' ? 5 : isMinor ? 3 : 4;
  const fifth = q === 'dim' ? 6 : 7;

  // Deep contrabass / cello register (D1-C2 range, clean low end)
  let bass = 36 + rootSemi;
  if (bass > 43) bass -= 12;
  if (bass < 31) bass += 12;
  const fifthBass = bass + 7 <= 47 ? bass + 7 : bass - 5;

  const baseTriad = [rootSemi, (rootSemi + third) % 12, (rootSemi + fifth) % 12];
  if (q === 'maj7') baseTriad.push((rootSemi + 11) % 12);
  else if (q === 'm7' || q === '7') baseTriad.push((rootSemi + 10) % 12);

  // Place each voice closest to previous chord voice (register C3-G4: 48..67)
  const pad: number[] = baseTriad.slice(0, 3).map((pc, idx) => {
    const target = prevMidis && prevMidis[idx] ? prevMidis[idx] : 52 + idx * 4;
    let best = 48 + pc;
    while (best < 46) best += 12;
    let bestDist = Math.abs(best - target);
    for (let cand = best - 12; cand <= best + 24; cand += 12) {
      if (cand >= 46 && cand <= 69) {
        const d = Math.abs(cand - target);
        if (d < bestDist) {
          best = cand;
          bestDist = d;
        }
      }
    }
    return best;
  }).sort((a, b) => a - b);

  const scaleIntervals = isMinor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const scale = scaleIntervals.map((iv) => {
    let n = 60 + ((rootSemi + iv) % 12);
    if (n > 72) n -= 12;
    return n;
  });

  return { bass, fifth: fifthBass, pad, scale };
}

interface MoodBlueprint {
  label: string;
  timeSig: '4/4' | '3/4';
  bpm: number;
  progression: string[];
  stringBright: number;
  brassLevel: number;
  taikoLevel: number;
  ostinatoLevel: number;
  pianoLevel: number;
  latinGroove: boolean;
  droneLevel: number;
  // Intentional 4-bar melodic phrasing (beat offsets + scale degree + durBeats; sparse & musical!)
  motifBars: Array<Array<{ beat: number; deg: number; dur: number; oct: number }>>;
}

const MOOD_BLUEPRINTS: Record<CinemaMood, MoodBlueprint> = {
  epic_action: {
    label: 'Orquesta Épica 4/4 (116 BPM · Taiko + Metales + Cuerdas)',
    timeSig: '4/4',
    bpm: 116,
    progression: ['Dm', 'Bb', 'F', 'C'],
    stringBright: 0.28,
    brassLevel: 0.42,
    taikoLevel: 0.56,
    ostinatoLevel: 0.30,
    pianoLevel: 0.0, // Zero random piano in action — pure brass, strings & taiko!
    latinGroove: false,
    droneLevel: 0.24,
    motifBars: [
      [{ beat: 0, deg: 0, dur: 2.0, oct: 0 }, { beat: 2.5, deg: 4, dur: 1.25, oct: 0 }],
      [{ beat: 0, deg: 2, dur: 3.0, oct: 0 }],
      [{ beat: 0, deg: 4, dur: 1.5, oct: 0 }, { beat: 2.0, deg: 2, dur: 1.5, oct: 0 }],
      [{ beat: 0, deg: 1, dur: 2.5, oct: 0 }, { beat: 3.0, deg: 0, dur: 0.9, oct: 0 }],
    ],
  },
  suspense_tension: {
    label: 'Suspense Thriller 4/4 (92 BPM · Chelos Ostinato + Timbales)',
    timeSig: '4/4',
    bpm: 92,
    progression: ['Cm', 'Cm', 'Ab', 'G7'],
    stringBright: 0.16,
    brassLevel: 0.18,
    taikoLevel: 0.30,
    ostinatoLevel: 0.34,
    pianoLevel: 0.16,
    latinGroove: false,
    droneLevel: 0.34,
    motifBars: [
      [{ beat: 0, deg: 0, dur: 2.5, oct: 1 }],
      [{ beat: 2, deg: 4, dur: 1.8, oct: 0 }],
      [{ beat: 0, deg: 5, dur: 2.0, oct: 0 }, { beat: 2.5, deg: 4, dur: 1.4, oct: 0 }],
      [{ beat: 0, deg: 1, dur: 3.2, oct: 0 }],
    ],
  },
  emotional_drama: {
    label: 'Drama Sinfónico 3/4 (76 BPM · Vals de Cuerdas + Piano Expresivo)',
    timeSig: '3/4',
    bpm: 76,
    progression: ['Am', 'Fmaj7', 'C', 'G'],
    stringBright: 0.21,
    brassLevel: 0.08,
    taikoLevel: 0.05,
    ostinatoLevel: 0.0,
    pianoLevel: 0.34,
    latinGroove: false,
    droneLevel: 0.12,
    motifBars: [
      [{ beat: 0, deg: 0, dur: 2.2, oct: 0 }, { beat: 2, deg: 2, dur: 0.9, oct: 0 }],
      [{ beat: 0, deg: 4, dur: 2.8, oct: 0 }],
      [{ beat: 0, deg: 2, dur: 1.5, oct: 0 }, { beat: 1.5, deg: 1, dur: 1.4, oct: 0 }],
      [{ beat: 0, deg: 0, dur: 2.8, oct: 0 }],
    ],
  },
  scifi_mystery: {
    label: 'Sci-Fi Atmosférico 4/4 (88 BPM · Drones Analógicos + Cuerdas)',
    timeSig: '4/4',
    bpm: 88,
    progression: ['Em', 'C', 'Am7', 'Bm'],
    stringBright: 0.22,
    brassLevel: 0.20,
    taikoLevel: 0.22,
    ostinatoLevel: 0.26,
    pianoLevel: 0.20,
    latinGroove: false,
    droneLevel: 0.32,
    motifBars: [
      [{ beat: 0, deg: 0, dur: 3.5, oct: 1 }],
      [{ beat: 0, deg: 4, dur: 2.0, oct: 0 }, { beat: 2.5, deg: 5, dur: 1.2, oct: 0 }],
      [{ beat: 0, deg: 2, dur: 2.8, oct: 0 }],
      [{ beat: 1, deg: 1, dur: 2.6, oct: 0 }],
    ],
  },
  caribbean_warmth: {
    label: 'Sinfónica Caribeña 4/4 (118 BPM · Clave + Tumbao + Metales)',
    timeSig: '4/4',
    bpm: 118,
    progression: ['Gm', 'Eb', 'F', 'Gm'],
    stringBright: 0.24,
    brassLevel: 0.28,
    taikoLevel: 0.14,
    ostinatoLevel: 0.0,
    pianoLevel: 0.22,
    latinGroove: true,
    droneLevel: 0.10,
    motifBars: [
      [{ beat: 0, deg: 0, dur: 1.5, oct: 0 }, { beat: 2.5, deg: 2, dur: 1.2, oct: 0 }],
      [{ beat: 0, deg: 4, dur: 1.75, oct: 0 }, { beat: 2.5, deg: 2, dur: 1.0, oct: 0 }],
      [{ beat: 0, deg: 3, dur: 1.5, oct: 0 }, { beat: 2.0, deg: 1, dur: 1.5, oct: 0 }],
      [{ beat: 0, deg: 0, dur: 3.0, oct: 0 }],
    ],
  },
  climax_finale: {
    label: 'Clímax Sinfónico Total 4/4 (124 BPM · Orquesta Completa)',
    timeSig: '4/4',
    bpm: 124,
    progression: ['Dm', 'F', 'C', 'Bb'],
    stringBright: 0.34,
    brassLevel: 0.48,
    taikoLevel: 0.60,
    ostinatoLevel: 0.32,
    pianoLevel: 0.12,
    latinGroove: false,
    droneLevel: 0.28,
    motifBars: [
      [{ beat: 0, deg: 0, dur: 1.75, oct: 1 }, { beat: 2.0, deg: 4, dur: 1.75, oct: 1 }],
      [{ beat: 0, deg: 2, dur: 2.0, oct: 1 }, { beat: 2.5, deg: 5, dur: 1.4, oct: 1 }],
      [{ beat: 0, deg: 4, dur: 3.0, oct: 1 }],
      [{ beat: 0, deg: 2, dur: 1.75, oct: 1 }, { beat: 2.0, deg: 0, dur: 1.9, oct: 1 }],
    ],
  },
};

export function moodLabelEs(mood: CinemaMood): string {
  return MOOD_BLUEPRINTS[mood]?.label || MOOD_BLUEPRINTS.epic_action.label;
}

export function inferCinemaMood(text: string, genre: string, sceneIdx: number, totalScenes: number): CinemaMood {
  const combined = `${text} ${genre}`.toLowerCase();
  if (sceneIdx === totalScenes - 1 && totalScenes >= 2) return 'climax_finale';
  if (/persecuci|acción|action|lucha|combate|karate|ataque|explosi|operaci|rescate/.test(combined)) return 'epic_action';
  if (/ciencia|nasa|espacio|sci-fi|cuántic|algoritmo|futuro|misterio|código|satélite/.test(combined)) return 'scifi_mystery';
  if (/santo domingo|caribe|dominican|bachata|merengue|música|malecón|barrio|calle|tropical/.test(combined)) return 'caribbean_warmth';
  if (/amor|familia|madre|padre|llanto|drama|esperanza|pérdida|carta|abrazo|recuerdo/.test(combined)) return 'emotional_drama';
  if (/sospech|crimen|forense|muerte|noche|silencio|sombra|thriller|secret|amenaz|investig/.test(combined)) return 'suspense_tension';
  const seq: CinemaMood[] = ['scifi_mystery', 'suspense_tension', 'emotional_drama', 'epic_action', 'climax_finale'];
  return seq[sceneIdx % seq.length];
}

function addStereo(L: Float32Array, R: Float32Array, idx: number, sample: number, pan = 0) {
  if (idx < 0 || idx >= L.length) return;
  const a = ((pan + 1) * Math.PI) / 4;
  L[idx] += sample * Math.cos(a);
  R[idx] += sample * Math.sin(a);
}

// Smooth bowed orchestral string pad with slow bow attack, natural vibrato & warm low-pass
function addStringSwell(
  L: Float32Array,
  R: Float32Array,
  startIdx: number,
  durSec: number,
  freq: number,
  amp: number,
  pan: number,
  brightness = 0.22
) {
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  const atkSec = Math.min(0.42, durSec * 0.28);
  const relSec = Math.min(0.58, durSec * 0.30);
  const vibRate = 4.4 + Math.random() * 0.6;
  let lp1 = 0;
  let lp2 = 0;
  let p1 = Math.random();
  let p2 = Math.random();
  let p3 = Math.random();
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    const atk = t < atkSec ? Math.pow(t / atkSec, 1.45) : 1;
    const rel = t > durSec - relSec ? Math.max(0, (durSec - t) / relSec) : 1;
    const vib = t > 0.28 ? Math.sin(2 * Math.PI * vibRate * t) * 0.0038 : 0;
    const f = freq * (1 + vib);
    p1 += f / SAMPLE_RATE;
    p2 += (f * 1.004) / SAMPLE_RATE;
    p3 += (f * 0.996) / SAMPLE_RATE;
    const raw = (((p1 % 1) * 2 - 1) * 0.44 + ((p2 % 1) * 2 - 1) * 0.28 + ((p3 % 1) * 2 - 1) * 0.28);
    lp1 += brightness * (raw - lp1);
    lp2 += Math.min(0.52, brightness * 1.25) * (lp1 - lp2);
    addStereo(L, R, startIdx + n, lp2 * atk * rel * amp, pan);
  }
}

// Expressive French Horn / Trombone swell (warm rounded brass bloom)
function addHornPhrase(
  L: Float32Array,
  R: Float32Array,
  startIdx: number,
  durSec: number,
  freq: number,
  amp: number,
  pan: number,
  swell = true
) {
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  let p1 = 0;
  let p2 = 0;
  let lp = 0;
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    const atk = swell ? Math.min(1, t / Math.max(0.18, durSec * 0.36)) : Math.min(1, t / 0.055);
    const rel = t > durSec - 0.22 ? Math.max(0, (durSec - t) / 0.22) : 1;
    const env = atk * rel;
    p1 += freq / SAMPLE_RATE;
    p2 += (freq * 1.0022) / SAMPLE_RATE;
    const raw = (((p1 % 1) * 2 - 1) * 0.52 + ((p2 % 1) * 2 - 1) * 0.48) + Math.sin(2 * Math.PI * freq * t) * 0.38;
    lp += (0.06 + env * 0.16) * (raw - lp);
    addStereo(L, R, startIdx + n, Math.tanh(lp * 1.38) * env * amp, pan);
  }
}

// Sparse Grand Piano voice with authentic pedal decay (used ONLY on intentional motif notes!)
function addPianoTone(L: Float32Array, R: Float32Array, startIdx: number, freq: number, durSec: number, amp: number, pan: number) {
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    const atk = Math.min(1, t / 0.008);
    const decay = Math.exp(-t * 1.25);
    const mod = Math.sin(2 * Math.PI * freq * 2.0 * t) * (0.72 * Math.exp(-t * 5.2));
    const tone = Math.sin(2 * Math.PI * freq * t + mod) + Math.sin(2 * Math.PI * freq * 3.0 * t) * 0.07 * Math.exp(-t * 4.0);
    const rel = t > durSec - 0.22 ? Math.max(0, (durSec - t) / 0.22) : 1;
    addStereo(L, R, startIdx + n, tone * atk * decay * rel * amp, pan);
  }
}

// Warm Taiko / Concert Timpani hit
function addTaikoDrum(L: Float32Array, R: Float32Array, startIdx: number, freq: number, durSec: number, amp: number, pan = 0) {
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  let phase = 0;
  let lp = 0;
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    const f = freq + freq * 1.6 * Math.exp(-t * 24);
    phase += (2 * Math.PI * f) / SAMPLE_RATE;
    const skin = t < 0.025 ? (Math.random() * 2 - 1) * (1 - t / 0.025) * 0.42 : 0;
    lp += 0.24 * (skin - lp);
    const env = Math.min(1, t / 0.004) * Math.exp(-t * (2.5 / Math.max(0.28, durSec)));
    addStereo(L, R, startIdx + n, Math.tanh((Math.sin(phase) * 0.88 + lp) * 1.28) * env * amp, pan);
  }
}

// Crisp Cello Spiccato pulse locked to beat subdivisions
function addCelloOstinato(L: Float32Array, R: Float32Array, startIdx: number, freq: number, amp: number, pan: number) {
  const durSec = 0.16;
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  let p = 0;
  let lp = 0;
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    p += freq / SAMPLE_RATE;
    lp += 0.18 * (((p % 1) * 2 - 1) - lp);
    const env = Math.min(1, t / 0.009) * Math.exp(-t * 14);
    addStereo(L, R, startIdx + n, lp * env * amp, pan);
  }
}

// Clean Deep Bass / Tumbao Tone
function addBassTone(L: Float32Array, R: Float32Array, startIdx: number, freq: number, durSec: number, amp: number) {
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  let p = 0;
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    p += (2 * Math.PI * freq) / SAMPLE_RATE;
    const atk = Math.min(1, t / 0.015);
    const dec = Math.exp(-t * 2.2);
    const rel = t > durSec - 0.12 ? Math.max(0, (durSec - t) / 0.12) : 1;
    const sig = (Math.sin(p) * 0.82 + Math.sin(p * 2) * 0.18) * atk * dec * rel * amp;
    L[startIdx + n] += sig;
    R[startIdx + n] += sig;
  }
}

// Authentic 3-2 Son Clave / Bongó / Güira hits locked to exact 16th-note grid
function addCaribbeanPerc(L: Float32Array, R: Float32Array, startIdx: number, kind: 'clave' | 'bongo_lo' | 'bongo_hi' | 'guira', amp: number) {
  const durSec = kind === 'clave' ? 0.065 : kind === 'guira' ? 0.048 : 0.14;
  const nTot = Math.min(L.length - startIdx, Math.floor(durSec * SAMPLE_RATE));
  if (nTot <= 0) return;
  let p = 0;
  let prev = 0;
  for (let n = 0; n < nTot; n++) {
    const t = n / SAMPLE_RATE;
    if (kind === 'guira') {
      const r = Math.random() * 2 - 1;
      const hp = r - prev * 0.86;
      prev = r;
      addStereo(L, R, startIdx + n, hp * Math.exp(-t * 52) * amp * 0.34, 0.32);
    } else if (kind === 'clave') {
      const env = Math.min(1, t / 0.001) * Math.exp(-t * 58);
      addStereo(L, R, startIdx + n, Math.sin(2 * Math.PI * 1980 * t) * env * amp * 0.42, -0.25);
    } else {
      const baseF = kind === 'bongo_hi' ? 305 : 175;
      p += (2 * Math.PI * (baseF + baseF * 0.55 * Math.exp(-t * 36))) / SAMPLE_RATE;
      const env = Math.min(1, t / 0.002) * Math.exp(-t * 22);
      addStereo(L, R, startIdx + n, Math.sin(p) * env * amp * 0.52, kind === 'bongo_hi' ? 0.25 : -0.2);
    }
  }
}

// Smooth Orchestral Cymbal Riser before scene transition
function addSceneRiser(L: Float32Array, R: Float32Array, endIdx: number, durSec: number, amp: number) {
  const nTot = Math.floor(durSec * SAMPLE_RATE);
  const startIdx = Math.max(0, endIdx - nTot);
  let lp = 0;
  for (let i = startIdx; i < Math.min(L.length, endIdx); i++) {
    const prog = (i - startIdx) / Math.max(1, nTot);
    const env = Math.pow(prog, 2.6);
    lp += (0.04 + prog * 0.38) * ((Math.random() * 2 - 1) - lp);
    addStereo(L, R, i, lp * env * amp, -0.25 + prog * 0.5);
  }
}

// Abbey Road style stereo concert-hall reverb + gentle low-cut + glue saturation
function applyAbbeyRoadMaster(L: Float32Array, R: Float32Array) {
  const tapsL = [
    { d: Math.floor(0.031 * SAMPLE_RATE), g: 0.22 },
    { d: Math.floor(0.073 * SAMPLE_RATE), g: 0.16 },
    { d: Math.floor(0.149 * SAMPLE_RATE), g: 0.11 },
    { d: Math.floor(0.263 * SAMPLE_RATE), g: 0.07 },
  ];
  const tapsR = [
    { d: Math.floor(0.037 * SAMPLE_RATE), g: 0.22 },
    { d: Math.floor(0.083 * SAMPLE_RATE), g: 0.16 },
    { d: Math.floor(0.167 * SAMPLE_RATE), g: 0.11 },
    { d: Math.floor(0.289 * SAMPLE_RATE), g: 0.07 },
  ];

  // One-pole 30 Hz rumble cleanup so bass & taiko never turn muddy
  const hpAlpha = Math.exp((-2 * Math.PI * 30) / SAMPLE_RATE);
  let hpXL = 0, hpYL = 0, hpXR = 0, hpYR = 0;
  for (let i = 0; i < L.length; i++) {
    const yL = hpAlpha * (hpYL + L[i] - hpXL);
    hpXL = L[i]; hpYL = yL; L[i] = yL;
    const yR = hpAlpha * (hpYR + R[i] - hpXR);
    hpXR = R[i]; hpYR = yR; R[i] = yR;
  }

  const wL = new Float32Array(L.length);
  const wR = new Float32Array(R.length);
  for (let i = 0; i < L.length; i++) {
    let sL = 0, sR = 0;
    for (const tp of tapsL) if (i >= tp.d) sL += (L[i - tp.d] * 0.72 + R[i - tp.d] * 0.28) * tp.g;
    for (const tp of tapsR) if (i >= tp.d) sR += (R[i - tp.d] * 0.72 + L[i - tp.d] * 0.28) * tp.g;
    wL[i] = sL; wR[i] = sR;
  }

  let peak = 0.001;
  for (let i = 0; i < L.length; i++) {
    L[i] = Math.tanh((L[i] * 0.86 + wL[i] * 0.36) * 1.05);
    R[i] = Math.tanh((R[i] * 0.86 + wR[i] * 0.36) * 1.05);
    peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  }
  const gain = 0.93 / peak;
  for (let i = 0; i < L.length; i++) {
    L[i] *= gain;
    R[i] *= gain;
  }
}

function writeStereoWav(outPath: string, L: Float32Array, R: Float32Array) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 4, 4);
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
  buf.writeUInt32LE(n * 4, 40);
  let off = 44;
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), off);
    buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), off + 2);
    off += 4;
  }
  fs.writeFileSync(outPath, buf);
}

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
    const bp = MOOD_BLUEPRINTS[cue.mood] || MOOD_BLUEPRINTS.epic_action;
    if (!moodsUsed.includes(bp.label)) moodsUsed.push(bp.label);

    const beatsPerBar = bp.timeSig === '3/4' ? 3 : 4;
    const beatSec = 60 / bp.bpm;
    const barSec = beatSec * beatsPerBar;
    const sceneDur = Math.max(2, cue.durationSec);
    const sceneStartIdx = Math.floor(cursorSec * SAMPLE_RATE);

    if (cueIdx > 0) {
      addSceneRiser(L, R, sceneStartIdx, Math.min(1.5, barSec * 0.6), 0.20);
    }

    let prevVoicing: number[] | undefined;
    let localT = 0;
    let barIdx = 0;

    while (localT < sceneDur) {
      const rem = sceneDur - localT;
      if (rem < 0.4) break;
      const durThisBar = Math.min(barSec, rem);
      const chordName = bp.progression[barIdx % bp.progression.length];
      const vl = buildVoiceLedChord(chordName, prevVoicing);
      prevVoicing = vl.pad;
      const barStartIdx = Math.floor((cursorSec + localT) * SAMPLE_RATE);

      // 1. Voice-led stereo orchestral string ensemble (smooth sustained harmony)
      vl.pad.forEach((midi, idx) => {
        const pan = idx === 0 ? -0.58 : idx === 1 ? 0.0 : 0.58;
        addStringSwell(L, R, barStartIdx, durThisBar + 0.3, midiToFreq(midi), 0.15, pan, bp.stringBright);
      });

      // 2. Deep sustained bass foundation (locked to downbeat of every bar!)
      if (bp.latinGroove) {
        // Authentic Caribbean Tumbao Bass: root on beat 1, anticipated 5th on "and of 2", root on beat 4!
        addBassTone(L, R, barStartIdx, midiToFreq(vl.bass), beatSec * 1.4, 0.30);
        if (durThisBar > beatSec * 2.5) {
          addBassTone(L, R, Math.floor((cursorSec + localT + beatSec * 1.5) * SAMPLE_RATE), midiToFreq(vl.fifth), beatSec * 1.0, 0.25);
        }
        if (durThisBar > beatSec * 3.5) {
          addBassTone(L, R, Math.floor((cursorSec + localT + beatSec * 3.0) * SAMPLE_RATE), midiToFreq(vl.bass + 12), beatSec * 0.9, 0.22);
        }
      } else {
        addBassTone(L, R, barStartIdx, midiToFreq(vl.bass), durThisBar, 0.24 + bp.droneLevel * 0.30);
      }

      // 3. Call-and-Response Brass / Solo Piano Motif (strictly on intentional beats with rests!)
      const barMotif = bp.motifBars[barIdx % bp.motifBars.length];
      barMotif.forEach((note) => {
        const noteStart = note.beat * beatSec;
        if (noteStart >= durThisBar - 0.15) return;
        const nIdx = Math.floor((cursorSec + localT + noteStart) * SAMPLE_RATE);
        const midi = vl.scale[note.deg % vl.scale.length] + note.oct * 12;
        const nDur = Math.min(note.dur * beatSec, durThisBar - noteStart + 0.25);
        if (bp.brassLevel >= 0.24 && (barIdx % 2 === 0 || cue.mood === 'climax_finale')) {
          addHornPhrase(L, R, nIdx, nDur, midiToFreq(midi - 12), bp.brassLevel * 0.44, barIdx % 4 < 2 ? -0.22 : 0.22, cue.mood !== 'epic_action');
        }
        if (bp.pianoLevel >= 0.12) {
          addPianoTone(L, R, nIdx, midiToFreq(midi), nDur + 0.45, bp.pianoLevel * 0.42, 0.16);
        }
      });

      // 4. Tight Cello Spiccato Ostinato (in 4/4 thriller/action cues only!)
      if (bp.ostinatoLevel > 0.1 && bp.timeSig === '4/4') {
        const sub = beatSec * 0.5;
        for (let k = 0; k < 8 && k * sub < durThisBar; k++) {
          const acc = k === 0 || k === 3 || k === 6 ? 1.0 : 0.58;
          const midi = k === 6 ? vl.fifth + 12 : vl.bass + 12;
          addCelloOstinato(L, R, Math.floor((cursorSec + localT + k * sub) * SAMPLE_RATE), midiToFreq(midi), bp.ostinatoLevel * 0.25 * acc, k % 2 === 0 ? -0.18 : 0.18);
        }
      }

      // 5. Taiko / Timpani locked strictly to strong compás beats
      if (bp.taikoLevel > 0.1) {
        const hits = bp.timeSig === '3/4' ? [0] : cue.mood === 'epic_action' || cue.mood === 'climax_finale' ? [0, 2.0, 3.0] : [0, 2.5];
        hits.forEach((b) => {
          const tHit = b * beatSec;
          if (tHit < durThisBar - 0.1) {
            addTaikoDrum(L, R, Math.floor((cursorSec + localT + tHit) * SAMPLE_RATE), midiToFreq(vl.bass), 0.78, bp.taikoLevel * (b === 0 ? 0.56 : 0.34), b === 0 ? 0 : 0.12);
          }
        });
      }

      // 6. Authentic 3-2 Son Clave + Martillo Bongó + Güira for Caribbean Cinema cues
      if (bp.latinGroove && bp.timeSig === '4/4') {
        const stepSec = beatSec / 4;
        const clavePattern = [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0]; // True 3-2 Son Clave!
        const bongoLo =      [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
        const bongoHi =      [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 1];
        for (let s = 0; s < 16 && s * stepSec < durThisBar; s++) {
          const pIdx = Math.floor((cursorSec + localT + s * stepSec) * SAMPLE_RATE);
          if (s % 2 === 0) addCaribbeanPerc(L, R, pIdx, 'guira', s % 4 === 0 ? 0.34 : 0.18);
          if (clavePattern[s]) addCaribbeanPerc(L, R, pIdx, 'clave', 0.32);
          if (bongoLo[s]) addCaribbeanPerc(L, R, pIdx, 'bongo_lo', 0.36);
          if (bongoHi[s]) addCaribbeanPerc(L, R, pIdx, 'bongo_hi', 0.32);
        }
      }

      localT += barSec;
      barIdx += 1;
    }

    cursorSec += sceneDur;
  });

  // Gentle opening & closing fades
  const fadeIn = Math.min(totalSamples, Math.floor(0.35 * SAMPLE_RATE));
  const fadeOut = Math.min(totalSamples, Math.floor(1.5 * SAMPLE_RATE));
  for (let i = 0; i < fadeIn; i++) {
    const f = i / fadeIn; L[i] *= f; R[i] *= f;
  }
  for (let i = 0; i < fadeOut; i++) {
    const f = i / fadeOut; L[totalSamples - 1 - i] *= f; R[totalSamples - 1 - i] *= f;
  }

  applyAbbeyRoadMaster(L, R);
  writeStereoWav(options.outPath, L, R);

  return { durationSec: totalDurSec, moodsUsed };
}
