import fs from 'node:fs';

// High-Fidelity 48,000 Hz Stereo Concert A=440Hz Physical-Modeling Music Synthesizer
// Produces multi-section full arrangements (Intro -> Verse -> Chorus -> Mambo/Bridge -> Final Chorus -> Outro)
// with Karplus-Strong plucked strings, FM electric/acoustic keys, detuned brass/accordion, saturated 808s, and stereo room reverb.

export type ProSynthPreset =
  | 'dembow'
  | 'ripiao'
  | 'mambo'
  | 'bachata'
  | 'salsa'
  | 'reggaeton'
  | 'trap_drill'
  | 'afrobeat'
  | 'rnb_jazz'
  | 'pop_rock'
  | 'orchestral';

const SAMPLE_RATE = 48000;

const NOTE_SEMITONE: Record<string, number> = {
  C: 0, 'B#': 0,
  'C#': 1, Db: 1,
  D: 2,
  'D#': 3, Eb: 3,
  E: 4, Fb: 4,
  F: 5, 'E#': 5,
  'F#': 6, Gb: 6,
  G: 7,
  'G#': 8, Ab: 8,
  A: 9,
  'A#': 10, Bb: 10,
  B: 11, Cb: 11,
};

function midiToFreq(midi: number): number {
  return 440.0 * Math.pow(2, (midi - 69) / 12);
}

interface ChordHarmonics {
  rootBassMidi: number;
  fifthBassMidi: number;
  voicingMidis: number[];
  melodyMidis: number[];
}

function parseChord(chordName: string): ChordHarmonics {
  const clean = chordName.trim();
  const match = clean.match(/^([A-G][#b]?)(m(?!aj)|min|dim|maj7|m7|7)?/i);
  const rootToken = match?.[1] || 'A';
  const quality = (match?.[2] || '').toLowerCase();
  const semitone = NOTE_SEMITONE[rootToken] ?? 9;

  const isMinor = quality === 'm' || quality === 'min' || quality === 'm7' || quality === 'dim';
  const isDom7 = quality === '7';
  const isMaj7 = quality === 'maj7';
  const isMin7 = quality === 'm7';

  let bassMidi = 36 + semitone;
  if (bassMidi > 43) bassMidi -= 12;
  if (bassMidi < 31) bassMidi += 12;
  const fifthBassMidi = bassMidi + 7 <= 47 ? bassMidi + 7 : bassMidi - 5;

  let chordRoot = 48 + semitone;
  if (chordRoot > 57) chordRoot -= 12;

  const third = isMinor ? 3 : 4;
  const fifth = quality === 'dim' ? 6 : 7;
  const raw = [chordRoot, chordRoot + third, chordRoot + fifth];
  if (isMin7 || isDom7) raw.push(chordRoot + 10);
  else if (isMaj7) raw.push(chordRoot + 11);
  else raw.push(chordRoot + 12);

  const voicingMidis = raw.map((m) => {
    let n = m;
    while (n < 50) n += 12;
    while (n > 67) n -= 12;
    return n;
  });

  const scale = isMinor ? [0, 3, 5, 7, 10, 12, 15] : [0, 2, 4, 7, 9, 12, 14];
  const melRoot = 60 + semitone;
  const melodyMidis = scale.map((iv) => {
    let n = melRoot + iv;
    while (n < 64) n += 12;
    while (n > 81) n -= 12;
    return n;
  });

  return { rootBassMidi: bassMidi, fifthBassMidi, voicingMidis, melodyMidis };
}

function addStereoSample(
  left: Float32Array,
  right: Float32Array,
  idx: number,
  sample: number,
  pan = 0 // -1 (L) .. +1 (R)
) {
  if (idx < 0 || idx >= left.length) return;
  const angle = ((pan + 1) * Math.PI) / 4;
  left[idx] += sample * Math.cos(angle);
  right[idx] += sample * Math.sin(angle);
}

// Karplus-Strong Real Plucked String Physical Model (Requinto, Nylon, Acoustic, Electric Guitar)
function synthKarplusGuitar(
  left: Float32Array,
  right: Float32Array,
  startIdx: number,
  freq: number,
  durSec: number,
  amp: number,
  pan: number,
  brightness = 0.48
) {
  const N = Math.max(8, Math.round(SAMPLE_RATE / freq));
  const ring = new Float32Array(N);
  // Seed with warm picked noise burst (mix of noise + fundamental for strong body)
  let prevSeed = 0;
  for (let i = 0; i < N; i++) {
    const raw = (Math.random() * 2 - 1) * 0.72 + Math.sin((2 * Math.PI * i) / N) * 0.28;
    prevSeed = prevSeed * 0.35 + raw * 0.65;
    ring[i] = prevSeed;
  }

  const totalSamples = Math.floor(durSec * SAMPLE_RATE);
  const damp = 0.9965; // long realistic string ring
  let ptr = 0;
  for (let n = 0; n < totalSamples; n++) {
    const cur = ring[ptr];
    const next = ring[(ptr + 1) % N];
    // Low-pass averaging string loss filter
    const avg = (cur * brightness + next * (1 - brightness)) * damp;
    ring[ptr] = avg;
    ptr = (ptr + 1) % N;

    const fade = n > totalSamples - 1200 ? (totalSamples - n) / 1200 : 1;
    const body = cur * amp * fade;
    addStereoSample(left, right, startIdx + n, body, pan);
  }
}

// FM Electric Piano / Rhodes / Salsa Piano Montuno Model
function synthFMPiano(
  left: Float32Array,
  right: Float32Array,
  startIdx: number,
  freq: number,
  durSec: number,
  amp: number,
  pan: number,
  brightFactor = 2.2
) {
  const totalSamples = Math.floor(durSec * SAMPLE_RATE);
  for (let n = 0; n < totalSamples; n++) {
    const t = n / SAMPLE_RATE;
    const atk = Math.min(1, t / 0.004);
    const bodyEnv = Math.exp(-t * 3.1);
    const modEnv = Math.exp(-t * 14.0);
    const mod = Math.sin(2 * Math.PI * freq * 2.0 * t) * (brightFactor * modEnv);
    const hammerClick = t < 0.009 ? (Math.random() * 2 - 1) * (1 - t / 0.009) * 0.14 : 0;
    const sig = (Math.sin(2 * Math.PI * freq * t + mod) * bodyEnv + hammerClick) * atk * amp;
    addStereoSample(left, right, startIdx + n, sig, pan);
  }
}

// Musette Accordion / Merengue Brass Section Model (Detuned Multi-Reed + Breath)
function synthReedOrBrass(
  left: Float32Array,
  right: Float32Array,
  startIdx: number,
  freq: number,
  durSec: number,
  amp: number,
  pan: number,
  isBrass = false
) {
  const totalSamples = Math.floor(durSec * SAMPLE_RATE);
  let lp = 0;
  for (let n = 0; n < totalSamples; n++) {
    const t = n / SAMPLE_RATE;
    const atk = Math.min(1, t / (isBrass ? 0.025 : 0.014));
    const rel = t > durSec - 0.04 ? Math.max(0, (durSec - t) / 0.04) : 1;
    const vibrato = t > 0.12 ? Math.sin(2 * Math.PI * 5.2 * t) * 0.004 : 0;
    const f1 = freq * (1 + vibrato);
    const f2 = freq * 1.0045;
    const f3 = freq * 0.9955;

    // Harmonic rich pulse-saw mix
    const w1 = ((f1 * t) % 1) * 2 - 1;
    const w2 = ((f2 * t) % 1) * 2 - 1;
    const w3 = ((f3 * t) % 1) * 2 - 1;
    const raw = (w1 * 0.5 + w2 * 0.25 + w3 * 0.25) + Math.sin(2 * Math.PI * freq * t) * 0.3;
    const cutoffCoeff = isBrass ? 0.24 : 0.19;
    lp = lp + cutoffCoeff * (raw - lp);

    addStereoSample(left, right, startIdx + n, lp * atk * rel * amp, pan);
  }
}

// Saturated 808 / Punchy Kick Model (audible on phone & studio speakers)
function synthKickOr808(
  left: Float32Array,
  right: Float32Array,
  startIdx: number,
  subFreq: number,
  durSec: number,
  amp: number,
  saturated = true
) {
  const totalSamples = Math.floor(durSec * SAMPLE_RATE);
  let phase = 0;
  for (let n = 0; n < totalSamples; n++) {
    const t = n / SAMPLE_RATE;
    const f = subFreq + (145 - subFreq) * Math.exp(-t * 28.0);
    phase += (2 * Math.PI * f) / SAMPLE_RATE;
    const click = t < 0.012 ? Math.sin(2 * Math.PI * 1900 * t) * (1 - t / 0.012) * 0.38 : 0;
    const env = Math.min(1, t / 0.0025) * Math.exp(-t * (1.8 / Math.max(0.18, durSec)));
    let body = Math.sin(phase) * env + click * env;
    if (saturated) {
      body = Math.tanh(body * 1.45);
    }
    const sig = body * amp;
    addStereoSample(left, right, startIdx + n, sig, 0);
  }
}

// Tuned Bass / Log Drum / Electric Bass
function synthBassNote(
  left: Float32Array,
  right: Float32Array,
  startIdx: number,
  freq: number,
  durSec: number,
  amp: number,
  style: 'sub808' | 'electric' | 'upright' | 'logdrum'
) {
  const totalSamples = Math.floor(durSec * SAMPLE_RATE);
  let phase = 0;
  let lp = 0;
  for (let n = 0; n < totalSamples; n++) {
    const t = n / SAMPLE_RATE;
    const f =
      style === 'logdrum'
        ? freq * (1 + 0.9 * Math.exp(-t * 42))
        : style === 'sub808'
        ? freq * (1 + 0.25 * Math.exp(-t * 50))
        : freq;
    phase += (2 * Math.PI * f) / SAMPLE_RATE;

    // Include 2nd and 3rd harmonic so bass is rich & clear on small speakers
    const h1 = Math.sin(phase);
    const h2 = Math.sin(phase * 2) * (style === 'electric' ? 0.42 : style === 'upright' ? 0.32 : 0.24);
    const h3 = Math.sin(phase * 3) * (style === 'electric' ? 0.16 : 0.08);
    const raw = h1 + h2 + h3;

    const coeff = style === 'sub808' ? 0.14 : 0.28;
    lp = lp + coeff * (raw - lp);

    const atk = Math.min(1, t / 0.008);
    const dec = Math.exp(-t * (style === 'sub808' ? 3.2 : 4.6));
    const rel = t > durSec - 0.02 ? Math.max(0, (durSec - t) / 0.02) : 1;

    addStereoSample(left, right, startIdx + n, Math.tanh(lp * 1.15) * atk * dec * rel * amp, 0);
  }
}

// Multi-Oscillator Metallic Güira / Hi-Hat / Crash Model
function synthMetallicPerc(
  left: Float32Array,
  right: Float32Array,
  startIdx: number,
  durSec: number,
  amp: number,
  pan: number,
  isCrash = false
) {
  const totalSamples = Math.floor(durSec * SAMPLE_RATE);
  const ratios = [205.3, 304.1, 369.6, 522.7, 540.0, 800.4];
  let prev = 0;
  for (let n = 0; n < totalSamples; n++) {
    const t = n / SAMPLE_RATE;
    let metal = 0;
    for (let k = 0; k < ratios.length; k++) {
      metal += ((ratios[k] * t) % 1 > 0.5 ? 1 : -1) * 0.16;
    }
    const noise = (Math.random() * 2 - 1) * 0.55;
    const combined = metal + noise;
    // High-pass diff filter
    const hp = combined - prev * 0.88;
    prev = combined;

    const env = Math.min(1, t / 0.002) * Math.exp(-t * (isCrash ? 2.4 : 38.0));
    addStereoSample(left, right, startIdx + n, hp * env * amp, pan);
  }
}

// Acoustic Snare / Clap / Dembow Rimshot
function synthSnareOrRim(
  left: Float32Array,
  right: Float32Array,
  startIdx: number,
  amp: number,
  isClap = false
) {
  const durSec = isClap ? 0.16 : 0.13;
  const totalSamples = Math.floor(durSec * SAMPLE_RATE);
  for (let n = 0; n < totalSamples; n++) {
    const t = n / SAMPLE_RATE;
    const tone = Math.sin(2 * Math.PI * (195 * Math.exp(-t * 14) + 95) * t) * Math.exp(-t * 24) * 0.55;
    // Clap multi-burst envelope
    const clapBurst = isClap
      ? (t < 0.01 ? 1 : t < 0.02 ? 0.4 : t < 0.032 ? 0.95 : Math.exp(-(t - 0.032) * 20))
      : Math.exp(-t * 22);
    const wire = (Math.random() * 2 - 1) * clapBurst * 0.65;
    addStereoSample(left, right, startIdx + n, (tone + wire) * amp, 0.04);
  }
}

// Bongó Martillo / Tambora / Clave Percussion
function synthLatinPerc(
  left: Float32Array,
  right: Float32Array,
  startIdx: number,
  highHit: boolean,
  amp: number,
  isClave = false
) {
  const durSec = isClave ? 0.07 : 0.12;
  const totalSamples = Math.floor(durSec * SAMPLE_RATE);
  const fBase = isClave ? 1120 : highHit ? 310 : 188;
  for (let n = 0; n < totalSamples; n++) {
    const t = n / SAMPLE_RATE;
    const pitch = fBase * (1 + 0.45 * Math.exp(-t * 36));
    const f1 = Math.sin(2 * Math.PI * pitch * t);
    const f2 = Math.sin(2 * Math.PI * pitch * 1.58 * t) * 0.32; // membrane overtone
    const slap = t < 0.008 ? (Math.random() * 2 - 1) * (1 - t / 0.008) * 0.4 : 0;
    const env = Math.min(1, t / 0.002) * Math.exp(-t * (isClave ? 42 : 24));
    const pan = isClave ? 0.18 : highHit ? 0.3 : -0.26;
    addStereoSample(left, right, startIdx + n, (f1 + f2 + slap) * env * amp, pan);
  }
}

// Stereo Algorithmic Room Reverb + Warm Master Soft Limiter (skip reverb on sub-bass for tight club punch)
function applyRoomReverbAndMaster(
  left: Float32Array,
  right: Float32Array,
  options?: { applyReverb?: boolean; targetPeak?: number; wetMix?: number }
) {
  const applyReverb = options?.applyReverb ?? true;
  const targetPeak = options?.targetPeak ?? 0.94;
  const wetMix = options?.wetMix ?? 1.0;
  const tap1 = Math.floor(0.029 * SAMPLE_RATE);
  const tap2 = Math.floor(0.053 * SAMPLE_RATE);
  const tap3 = Math.floor(0.089 * SAMPLE_RATE);
  const len = left.length;

  if (applyReverb) {
    for (let i = tap3; i < len; i++) {
      const revL = (left[i - tap1] * 0.11 + right[i - tap2] * 0.08 + left[i - tap3] * 0.05) * wetMix;
      const revR = (right[i - tap1] * 0.11 + left[i - tap2] * 0.08 + right[i - tap3] * 0.05) * wetMix;
      left[i] += revL;
      right[i] += revR;
    }
  }

  // 30 Hz studio high-pass cleanup so kicks & bass stay tight and punchy without mud
  const hpA = Math.exp((-2 * Math.PI * 30) / SAMPLE_RATE);
  let xL = 0, yL = 0, xR = 0, yR = 0;
  for (let i = 0; i < len; i++) {
    const oL = hpA * (yL + left[i] - xL);
    xL = left[i]; yL = oL; left[i] = oL;
    const oR = hpA * (yR + right[i] - xR);
    xR = right[i]; yR = oR; right[i] = oR;
  }

  // Soft-knee analog-style saturation + peak normalize cleanly
  let peak = 0.001;
  for (let i = 0; i < len; i++) {
    left[i] = Math.tanh(left[i] * 0.94);
    right[i] = Math.tanh(right[i] * 0.94);
    const p = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    if (p > peak) peak = p;
  }
  const norm = Math.min(1.22, targetPeak / peak);
  for (let i = 0; i < len; i++) {
    left[i] *= norm;
    right[i] *= norm;
  }
}

function writeStereoWav48k(outPath: string, left: Float32Array, right: Float32Array) {
  const numSamples = left.length;
  const dataBytes = numSamples * 4;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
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
  buf.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const l = Math.max(-0.99, Math.min(0.99, left[i]));
    const r = Math.max(-0.99, Math.min(0.99, right[i]));
    buf.writeInt16LE(Math.round(l * 32767), offset);
    buf.writeInt16LE(Math.round(r * 32767), offset + 2);
    offset += 4;
  }
  fs.writeFileSync(outPath, buf);
}

interface StyleGroove {
  kick: number[];
  hat: number[];
  snare: number[];
  perc: number[];
  bass: number[];
  chord: number[];
  lead: number[];
  swing: number;
  bassStyle: 'sub808' | 'electric' | 'upright' | 'logdrum';
  chordInst: 'guitar' | 'piano' | 'accordion' | 'brass';
  leadInst: 'guitar' | 'piano' | 'accordion' | 'brass';
}

const STYLE_GROOVES: Record<ProSynthPreset, StyleGroove> = {
  // Authentic Dominican Bachata 4/4 (Derecho/Majao): Martillo bongo slap on beat 4, güira 8ths, sparse requinto motif
  bachata: {
    kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
    hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
    snare: [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
    perc:  [0,1,0,1, 1,0,1,0, 0,1,0,1, 1,0,1,1],
    bass:  [1,0,0,0, 0,0,2,0, 1,0,0,0, 0,0,2,0],
    chord: [1,0,0,0, 2,0,0,2, 1,0,0,0, 2,0,0,0],
    lead:  [0,-1,-1,2, -1,4,-1,-1, -1,-1,2,-1, 1,-1,0,-1],
    swing: 0.035,
    bassStyle: 'electric',
    chordInst: 'guitar',
    leadInst: 'guitar',
  },
  // Authentic Dominican Dembow 4/4 (tumpa-tumpa tresillo snare on 1-a, 2-and, 3-a, 4-and!)
  dembow: {
    kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
    hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
    snare: [0,0,0,1, 0,0,1,0, 0,0,0,1, 0,0,1,0],
    perc:  [0,0,0,0, 0,0,0,1, 0,0,0,0, 0,1,0,0],
    bass:  [1,0,0,0, 0,0,3,0, 1,0,0,0, 0,0,2,0],
    chord: [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
    lead:  [0,-1,-1,-1, 2,-1,4,-1, -1,-1,-1,-1, 3,-1,0,-1],
    swing: 0.02,
    bassStyle: 'sub808',
    chordInst: 'piano',
    leadInst: 'brass',
  },
  // Authentic Merengue Típico / Perico Ripiao (fast 4/4 güira + tambora + syncopated accordion jaleo)
  ripiao: {
    kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
    hat:   [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
    snare: [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,1,0,1],
    perc:  [1,0,0,1, 0,0,1,0, 1,0,0,1, 0,0,1,0],
    bass:  [1,0,0,0, 2,0,0,0, 1,0,0,0, 2,0,3,0],
    chord: [1,0,0,2, 0,0,1,0, 0,0,2,0, 1,0,0,0],
    lead:  [0,-1,2,4, -1,-1,2,-1, 4,-1,2,1, -1,0,-1,-1],
    swing: 0.015,
    bassStyle: 'electric',
    chordInst: 'accordion',
    leadInst: 'accordion',
  },
  // Authentic Merengue de Calle / Mambo (strong brass stabs on off-beats + tight tambora)
  mambo: {
    kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
    hat:   [1,0,1,1, 1,0,1,1, 1,0,1,1, 1,0,1,1],
    snare: [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,1,0,1],
    perc:  [1,0,0,1, 0,0,1,0, 0,0,1,0, 1,0,0,0],
    bass:  [1,0,0,0, 2,0,0,0, 1,0,0,0, 2,0,3,0],
    chord: [1,0,0,1, 0,0,0,0, 0,0,1,0, 0,0,0,0],
    lead:  [0,-1,-1,2, -1,-1,4,-1, -1,-1,2,-1, 4,-1,-1,-1],
    swing: 0.01,
    bassStyle: 'electric',
    chordInst: 'piano',
    leadInst: 'brass',
  },
  // Authentic Salsa (3-2 Son Clave + anticipated Tumbao bass + real syncopated Montuno!)
  salsa: {
    kick:  [1,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0],
    hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
    snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,1,0],
    perc:  [1,0,0,1, 0,0,1,0, 0,0,1,0, 1,0,0,0],
    bass:  [0,0,0,0, 0,0,2,0, 0,0,0,0, 1,0,0,0],
    chord: [1,0,0,2, 0,0,1,0, 0,2,0,0, 1,0,2,0],
    lead:  [0,-1,-1,2, -1,-1,4,-1, -1,-1,-1,-1, 2,-1,0,-1],
    swing: 0.025,
    bassStyle: 'upright',
    chordInst: 'piano',
    leadInst: 'brass',
  },
  // Authentic Classic Reggaetón 4/4 (kick on 1-2-3-4 + tresillo dembow snare)
  reggaeton: {
    kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
    hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
    snare: [0,0,0,1, 0,0,1,0, 0,0,0,1, 0,0,1,0],
    perc:  [0,1,0,0, 0,0,0,1, 0,1,0,0, 0,0,0,0],
    bass:  [1,0,0,0, 0,0,2,0, 1,0,0,0, 0,0,2,0],
    chord: [1,0,0,0, 0,0,0,0, 2,0,0,0, 0,0,0,0],
    lead:  [0,-1,-1,-1, -1,-1,2,-1, 4,-1,-1,-1, 2,-1,-1,-1],
    swing: 0.02,
    bassStyle: 'sub808',
    chordInst: 'piano',
    leadInst: 'guitar',
  },
  // Modern Trap / Drill (half-time snare on beat 3, rolling hats, heavy 808 glides)
  trap_drill: {
    kick:  [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
    hat:   [1,1,1,1, 1,0,1,1, 1,1,1,1, 1,0,1,1],
    snare: [0,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
    perc:  [0,0,1,0, 0,0,0,0, 0,0,0,1, 0,0,0,1],
    bass:  [1,0,0,0, 0,0,0,3, 0,0,1,0, 0,0,2,0],
    chord: [1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
    lead:  [0,-1,-1,-1, -1,-1,2,-1, -1,-1,-1,-1, 4,-1,-1,-1],
    swing: 0.01,
    bassStyle: 'sub808',
    chordInst: 'piano',
    leadInst: 'piano',
  },
  // Authentic Afrobeat / Amapiano pocket (log drum bounce + syncopated guitar)
  afrobeat: {
    kick:  [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
    hat:   [1,0,1,1, 1,0,1,0, 1,0,1,1, 1,0,1,0],
    snare: [0,0,0,1, 0,0,0,0, 0,0,0,1, 0,0,1,0],
    perc:  [1,0,0,1, 0,0,1,0, 0,0,1,0, 1,0,0,0],
    bass:  [1,0,0,2, 0,0,0,0, 0,0,3,0, 0,2,0,0],
    chord: [1,0,0,0, 0,0,2,0, 0,0,0,0, 2,0,0,0],
    lead:  [0,-1,-1,2, -1,-1,4,-1, -1,-1,2,-1, 1,-1,-1,-1],
    swing: 0.06,
    bassStyle: 'logdrum',
    chordInst: 'guitar',
    leadInst: 'guitar',
  },
  // Smooth Neo-Soul R&B / Jazz (swung pocket, warm Rhodes chords, sparse phrasing)
  rnb_jazz: {
    kick:  [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
    hat:   [1,0,1,0, 1,0,1,1, 1,0,1,0, 1,0,1,0],
    snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    perc:  [0,0,1,0, 0,0,0,0, 0,0,0,1, 0,0,0,0],
    bass:  [1,0,0,0, 0,0,2,0, 1,0,0,0, 0,0,2,0],
    chord: [1,0,0,0, 0,0,0,0, 2,0,0,0, 0,0,0,0],
    lead:  [0,-1,-1,-1, 4,-1,-1,-1, -1,-1,2,-1, -1,-1,1,-1],
    swing: 0.11,
    bassStyle: 'upright',
    chordInst: 'piano',
    leadInst: 'guitar',
  },
  // Clean Pop / Rock 4/4 anthem (kick 1 & 3, backbeat snare 2 & 4, driving 8th bass)
  pop_rock: {
    kick:  [1,0,0,0, 0,0,0,0, 1,0,1,0, 0,0,0,0],
    hat:   [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
    snare: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    perc:  [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
    bass:  [1,0,1,0, 1,0,2,0, 1,0,1,0, 2,0,1,0],
    chord: [1,0,0,0, 2,0,0,0, 1,0,0,0, 2,0,0,0],
    lead:  [0,-1,-1,-1, 2,-1,4,-1, -1,-1,-1,-1, 5,-1,4,-1],
    swing: 0,
    bassStyle: 'electric',
    chordInst: 'guitar',
    leadInst: 'piano',
  },
  // Cinematic Orchestral 4/4 (sparse brass swells & timpani, ZERO frantic piano notes)
  orchestral: {
    kick:  [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
    hat:   [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
    snare: [0,0,0,0, 0,0,0,0, 0,0,0,0, 1,0,0,0],
    perc:  [1,0,0,0, 0,0,0,0, 0,0,1,0, 0,0,0,0],
    bass:  [1,0,0,0, 0,0,0,0, 2,0,0,0, 0,0,0,0],
    chord: [1,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,0,0],
    lead:  [0,-1,-1,-1, -1,-1,-1,-1, 4,-1,-1,-1, -1,-1,-1,-1],
    swing: 0,
    bassStyle: 'upright',
    chordInst: 'brass',
    leadInst: 'brass',
  },
};

export interface RenderProBackingResult {
  wavPath: string;
  durationSec: number;
  verseStartSec: number;
  chorusStartSec: number;
  bridgeStartSec: number;
}

export function generateProBackingTrack48k(options: {
  outPath: string;
  bpm?: number;
  chords?: string[];
  preset?: ProSynthPreset;
  bars?: number;
}): RenderProBackingResult {
  const bpm = Math.min(185, Math.max(72, options.bpm || 126));
  const chords = options.chords && options.chords.length > 0 ? options.chords : ['Am', 'F', 'C', 'G'];
  const preset = options.preset || 'bachata';
  const groove = STYLE_GROOVES[preset] || STYLE_GROOVES.bachata;
  const bars = Math.max(12, Math.min(32, options.bars || 16));

  const beatDur = 60 / bpm;
  const stepDur = beatDur / 4;
  const barDur = stepDur * 16;
  const durationSec = bars * barDur + 1.2;
  const totalSamples = Math.ceil(durationSec * SAMPLE_RATE);

  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const totalSteps = bars * 16;
  for (let step = 0; step < totalSteps; step++) {
    const s = step % 16;
    const barIdx = Math.floor(step / 16);
    const swingOff = s % 2 === 1 ? stepDur * groove.swing : 0;
    const t = step * stepDur + swingOff;
    const startIdx = Math.floor(t * SAMPLE_RATE);
    const ch = parseChord(chords[barIdx % chords.length]);

    // Dynamic Full Song Sections:
    // Bars 0-1: Intro (musical melody + light percussion)
    // Bars 2-5: Verse 1 (full pocket bass + drums + backing chords)
    // Bars 6-9: Chorus Explosion (crash hit on Bar 6, fuller lead + brass/harmonic doubles)
    // Bars 10-13: Bridge / Verse 2 / Solo
    // Bars 14+: Final Chorus + Outro fade
    const isIntro = barIdx < 2;
    const isChorus = (barIdx >= 6 && barIdx <= 9) || barIdx >= 14;
    const isBridge = barIdx >= 10 && barIdx <= 13;

    // Crash cymbal accent at start of Verse (bar 2) & Chorus (bar 6, 14)
    if (s === 0 && (barIdx === 2 || barIdx === 6 || barIdx === 14)) {
      synthMetallicPerc(left, right, startIdx, 1.4, 0.22, -0.2, true);
    }

    // 1. Kick
    if (!isIntro && groove.kick[s]) {
      synthKickOr808(
        left,
        right,
        startIdx,
        midiToFreq(ch.rootBassMidi),
        preset === 'trap_drill' ? 0.34 : 0.24,
        isChorus ? 0.62 : 0.52,
        preset === 'dembow' || preset === 'trap_drill' || preset === 'reggaeton'
      );
    }

    // 2. Bassline
    const bassCode = groove.bass[s];
    if (!isIntro && bassCode > 0) {
      const m =
        bassCode === 1 ? ch.rootBassMidi : bassCode === 2 ? ch.fifthBassMidi : ch.rootBassMidi + 12;
      synthBassNote(
        left,
        right,
        startIdx,
        midiToFreq(m),
        stepDur * (preset === 'trap_drill' ? 2.8 : 1.75),
        isChorus ? 0.44 : 0.36,
        groove.bassStyle
      );
    }

    // 3. Güira / Shaker / Hat
    if (groove.hat[s] && (!isIntro || s % 4 === 0)) {
      synthMetallicPerc(
        left,
        right,
        startIdx,
        0.055,
        s % 4 === 0 ? 0.14 : 0.075,
        s % 2 === 0 ? -0.2 : 0.2,
        false
      );
    }

    // 4. Snare / Rimshot (plus drum fill at end of Bar 5 and Bar 13)
    const isTurnaroundFill = (barIdx === 5 || barIdx === 13) && s >= 12;
    if ((!isIntro && groove.snare[s]) || isTurnaroundFill) {
      synthSnareOrRim(
        left,
        right,
        startIdx,
        isTurnaroundFill ? 0.34 : isChorus ? 0.36 : 0.28,
        preset === 'trap_drill' || preset === 'pop_rock'
      );
    }

    // 5. Bongó / Tambora / Clave
    if (groove.perc[s]) {
      synthLatinPerc(
        left,
        right,
        startIdx,
        s % 4 === 1 || s % 4 === 3,
        isIntro ? 0.18 : 0.26,
        preset === 'salsa'
      );
    }

    // 6. Harmonic Chord Instrument (Physical Guitar / FM Piano / Musette Accordion / Brass)
    const chordCode = groove.chord[s];
    if (chordCode > 0) {
      const isArp = chordCode === 2;
      const chordMidis = isArp
        ? [ch.voicingMidis[s % ch.voicingMidis.length]]
        : ch.voicingMidis;
      const amp = isChorus ? 0.14 : 0.11;

      chordMidis.forEach((m, idx) => {
        const freq = midiToFreq(m);
        const pan = idx % 2 === 0 ? -0.35 : 0.35;
        const dur = isArp ? stepDur * 2.3 : stepDur * 3.4;

        if (groove.chordInst === 'guitar') {
          synthKarplusGuitar(left, right, startIdx, freq, dur, amp * 1.35, pan, 0.45);
        } else if (groove.chordInst === 'piano') {
          synthFMPiano(left, right, startIdx, freq, dur, amp * 0.95, pan, 1.8);
        } else {
          synthReedOrBrass(
            left,
            right,
            startIdx,
            freq,
            dur,
            amp * 0.72,
            pan,
            groove.chordInst === 'brass'
          );
        }
      });
    }

    // 7. Melodic Lead / Counter-Melody (Featured in Intro, Chorus, and Bridge Solo!)
    const melIdx = groove.lead[s];
    if (melIdx !== undefined && melIdx >= 0 && (isIntro || isChorus || isBridge || s % 4 === 0)) {
      const melMidi = ch.melodyMidis[(melIdx + barIdx) % ch.melodyMidis.length];
      const freq = midiToFreq(melMidi);
      const melAmp = isChorus ? 0.15 : isBridge ? 0.16 : 0.12;
      const melDur = stepDur * (preset === 'bachata' ? 2.2 : 1.5);

      if (groove.leadInst === 'guitar') {
        synthKarplusGuitar(left, right, startIdx, freq, melDur, melAmp * 1.4, 0.14, 0.52);
      } else if (groove.leadInst === 'piano') {
        synthFMPiano(left, right, startIdx, freq, melDur, melAmp, 0.14, 2.3);
      } else {
        synthReedOrBrass(
          left,
          right,
          startIdx,
          freq,
          melDur,
          melAmp * 0.78,
          0.14,
          groove.leadInst === 'brass'
        );
      }
    }
  }

  // Smooth ending fade over last 1.2s
  const fadeSamples = Math.floor(1.2 * SAMPLE_RATE);
  for (let i = Math.max(0, totalSamples - fadeSamples); i < totalSamples; i++) {
    const f = (totalSamples - i) / fadeSamples;
    left[i] *= f;
    right[i] *= f;
  }

  applyRoomReverbAndMaster(left, right);
  writeStereoWav48k(options.outPath, left, right);

  return {
    wavPath: options.outPath,
    durationSec,
    verseStartSec: 2 * barDur,
    chorusStartSec: 6 * barDur,
    bridgeStartSec: 10 * barDur,
  };
}

export type FusionVariant = 'original' | 'acustica' | 'bailable' | 'remix' | 'extended';

export interface RenderFusionStemsResult {
  mixWavPath: string;
  bassWavPath: string;
  percWavPath: string;
  harmonyWavPath: string;
  durationSec: number;
  verseStartSec: number;
  chorusStartSec: number;
  bridgeStartSec: number;
  waveform: number[];
}

export function extractWaveformPeaks(left: Float32Array, right: Float32Array, numBars = 64): number[] {
  const len = left.length;
  const blockSize = Math.max(1, Math.floor(len / numBars));
  const peaks: number[] = [];
  let globalMax = 0.001;

  for (let b = 0; b < numBars; b++) {
    const start = b * blockSize;
    const end = Math.min(len, start + blockSize);
    let maxVal = 0;
    for (let i = start; i < end; i += 16) {
      const v = Math.max(Math.abs(left[i]), Math.abs(right[i]));
      if (v > maxVal) maxVal = v;
    }
    if (maxVal > globalMax) globalMax = maxVal;
    peaks.push(maxVal);
  }
  return peaks.map((p) => Number(Math.max(0.08, Math.min(1, p / globalMax)).toFixed(3)));
}

/**
 * Multi-genre (up to 3 simultaneous genres) + Multi-Stem (Bass / Percussion / Harmony)
 * 48kHz Stereo Renderer supporting Original, Acústica, Bailable, Remix, and Extended arrangements.
 */
export function generateProFusionStems48k(options: {
  outMixPath: string;
  outBassPath: string;
  outPercPath: string;
  outHarmonyPath: string;
  bpm?: number;
  chords?: string[];
  presets?: ProSynthPreset[];
  variant?: FusionVariant;
  bars?: number;
  melodyContour?: number[];
}): RenderFusionStemsResult {
  const variant = options.variant || 'original';
  const baseBpm = Math.min(185, Math.max(68, options.bpm || 126));
  const bpm =
    variant === 'acustica'
      ? Math.max(68, Math.round(baseBpm * 0.92))
      : variant === 'bailable'
      ? Math.min(185, Math.round(baseBpm * 1.04))
      : baseBpm;

  const chords = options.chords && options.chords.length > 0 ? options.chords : ['Am', 'F', 'C', 'G'];
  const presetList: ProSynthPreset[] =
    options.presets && options.presets.length > 0 ? options.presets.slice(0, 3) : ['bachata'];
  const g1 = STYLE_GROOVES[presetList[0]] || STYLE_GROOVES.bachata;
  const g2 = STYLE_GROOVES[presetList[1] || presetList[0]] || g1;
  const g3 = STYLE_GROOVES[presetList[2] || presetList[1] || presetList[0]] || g2;

  const bars = Math.max(12, Math.min(40, variant === 'extended' ? Math.max(24, options.bars || 24) : options.bars || 16));
  const beatDur = 60 / bpm;
  const stepDur = beatDur / 4;
  const barDur = stepDur * 16;
  const durationSec = bars * barDur + 1.2;
  const totalSamples = Math.ceil(durationSec * SAMPLE_RATE);

  const bassL = new Float32Array(totalSamples);
  const bassR = new Float32Array(totalSamples);
  const percL = new Float32Array(totalSamples);
  const percR = new Float32Array(totalSamples);
  const harmL = new Float32Array(totalSamples);
  const harmR = new Float32Array(totalSamples);
  const mixL = new Float32Array(totalSamples);
  const mixR = new Float32Array(totalSamples);

  const totalSteps = bars * 16;
  const contour = Array.isArray(options.melodyContour) && options.melodyContour.length > 0 ? options.melodyContour : null;

  for (let step = 0; step < totalSteps; step++) {
    const s = step % 16;
    const barIdx = Math.floor(step / 16);
    const swingMix = (g1.swing + g2.swing) * 0.5;
    const swingOff = s % 2 === 1 ? stepDur * swingMix : 0;
    // Subtle human drummer/musician micro-timing feel (±6ms) and velocity accentuation
    const humanJitterSec = (Math.random() - 0.5) * 0.011;
    const velScale = s % 4 === 0 ? 1.07 : s % 2 === 0 ? 0.98 : 0.86 + Math.random() * 0.12;
    const t = Math.max(0, step * stepDur + swingOff + humanJitterSec);
    const startIdx = Math.floor(t * SAMPLE_RATE);
    const ch = parseChord(chords[barIdx % chords.length]);

    const isIntro = barIdx < 2;
    const isChorus = (barIdx >= 6 && barIdx <= 9) || (barIdx >= 14 && barIdx < bars - 2);
    const isBridge = barIdx >= 10 && barIdx <= 13;
    const isOutro = barIdx >= bars - 2;
    const isPhraseFill = (barIdx % 4 === 3 && s >= 12) || (barIdx === 5 && s >= 10);

    // Accent crash at Verse, Chorus, Bridge & Final drop entry
    if (s === 0 && (barIdx === 2 || barIdx === 6 || barIdx === 10 || barIdx === 14)) {
      synthMetallicPerc(percL, percR, startIdx, 1.45, variant === 'acustica' ? 0.12 : 0.24, -0.24, true);
    }

    // 1. Kick (fused genre 1 + genre 3 push in Bailable/Remix)
    const kickHit = g1.kick[s] || (variant === 'bailable' && g3.kick[s]);
    if (!isIntro && !isOutro && kickHit) {
      const kickAmp = (variant === 'acustica' ? 0.36 : variant === 'bailable' ? 0.72 : isChorus ? 0.64 : 0.54) * velScale;
      synthKickOr808(
        percL,
        percR,
        startIdx,
        midiToFreq(ch.rootBassMidi),
        presetList[0] === 'trap_drill' ? 0.34 : 0.24,
        kickAmp,
        variant !== 'acustica' && (presetList[0] === 'dembow' || presetList[0] === 'trap_drill' || variant === 'bailable')
      );
    }

    // 2. Bassline (tight dry sub-bass, upright/electric on Acústica)
    const bassCode = g1.bass[s] || (barIdx % 2 === 1 ? g2.bass[s] : 0);
    if (!isIntro && bassCode > 0) {
      const m = bassCode === 1 ? ch.rootBassMidi : bassCode === 2 ? ch.fifthBassMidi : ch.rootBassMidi + 12;
      const resolvedBassStyle = variant === 'acustica' ? 'upright' : variant === 'bailable' ? 'sub808' : g1.bassStyle;
      synthBassNote(
        bassL,
        bassR,
        startIdx,
        midiToFreq(m),
        stepDur * (variant === 'acustica' ? 2.25 : 1.8),
        (isChorus ? 0.52 : isOutro ? 0.32 : 0.42) * velScale,
        resolvedBassStyle
      );
    }

    // 3. Hats / Güira / Shakers (dynamic open-closed shimmer)
    if ((g1.hat[s] || (variant === 'bailable' && g2.hat[s])) && (!isIntro || s % 4 === 0)) {
      const isOpenAccent = s === 14 || (isChorus && s % 8 === 6);
      const hatAmp = (variant === 'acustica' ? 0.065 : variant === 'bailable' ? 0.17 : s % 4 === 0 ? 0.15 : 0.085) * velScale;
      synthMetallicPerc(percL, percR, startIdx, isOpenAccent ? 0.14 : 0.055, hatAmp, s % 2 === 0 ? -0.28 : 0.28, isOpenAccent);
    }

    // 4. Snare / Rimshot + Authentic 4-bar Turnaround Rolls
    const snareHit = g1.snare[s] || (presetList.length > 1 && g2.snare[s] && s % 8 === 4);
    if ((!isIntro && !isOutro && snareHit) || isPhraseFill) {
      const fillScale = isPhraseFill ? 0.55 + ((s - 10) / 6) * 0.45 : 1.0;
      synthSnareOrRim(
        percL,
        percR,
        startIdx,
        (isPhraseFill ? 0.34 : variant === 'acustica' ? 0.18 : isChorus ? 0.38 : 0.29) * velScale * fillScale,
        presetList[0] === 'trap_drill' || presetList[0] === 'pop_rock'
      );
    }

    // 5. Latin Bongó / Tambora / Clave (fused G2 + G3 with real panning)
    if (g1.perc[s] || g3.perc[s] || (isPhraseFill && s % 2 === 1)) {
      synthLatinPerc(
        percL,
        percR,
        startIdx,
        s % 4 === 1 || s % 4 === 3,
        (isIntro ? 0.17 : variant === 'bailable' ? 0.32 : 0.25) * velScale,
        presetList.includes('salsa')
      );
    }

    // 6. Harmonic Chords (strummed offset between voices for natural guitar/keys realism!)
    const chordCode = variant === 'acustica' ? (s % 2 === 0 ? 2 : 0) : g2.chord[s] || g1.chord[s];
    if (chordCode > 0) {
      const isArp = chordCode === 2 || variant === 'acustica';
      const chordMidis = isArp ? [ch.voicingMidis[s % ch.voicingMidis.length]] : ch.voicingMidis;
      const amp = (isChorus ? 0.155 : isOutro ? 0.09 : 0.115) * velScale;
      const chosenInst = variant === 'acustica' ? 'guitar' : g2.chordInst;

      chordMidis.forEach((m, idx) => {
        const freq = midiToFreq(m);
        const pan = idx % 2 === 0 ? -0.44 : 0.44;
        const strumOffset = Math.floor(idx * 0.009 * SAMPLE_RATE); // subtle human strum
        const dur = isArp ? stepDur * 2.5 : stepDur * 3.4;

        if (chosenInst === 'guitar') {
          synthKarplusGuitar(harmL, harmR, startIdx + strumOffset, freq, dur, amp * 1.42, pan, 0.47);
        } else if (chosenInst === 'piano') {
          synthFMPiano(harmL, harmR, startIdx + strumOffset, freq, dur, amp * 1.0, pan, 1.9);
        } else {
          synthReedOrBrass(harmL, harmR, startIdx + strumOffset, freq, dur, amp * 0.76, pan, chosenInst === 'brass');
        }
      });
    }

    // 6b. Chorus Stereo Brass / Warm String Lift on Bar Downbeat
    if (isChorus && s === 0 && variant !== 'acustica') {
      ch.voicingMidis.slice(0, 3).forEach((m, idx) => {
        synthReedOrBrass(
          harmL,
          harmR,
          startIdx,
          midiToFreq(m + 12),
          barDur * 0.88,
          0.075,
          idx === 0 ? -0.48 : idx === 1 ? 0 : 0.48,
          true
        );
      });
    }

    // 7. Melodic Lead / Tarareo Contour Guided Motif (uses G3 lead instrument in Chorus & Bridge!)
    const melIdx = g3.lead[s];
    if (melIdx !== undefined && melIdx >= 0 && (isIntro || isChorus || isBridge || s % 4 === 0)) {
      let noteSlot = (melIdx + barIdx) % ch.melodyMidis.length;
      if (contour) {
        const cVal = contour[step % contour.length];
        noteSlot = Math.max(0, Math.min(ch.melodyMidis.length - 1, Math.round(cVal * (ch.melodyMidis.length - 1))));
      }
      const melMidi = ch.melodyMidis[noteSlot];
      const freq = midiToFreq(melMidi);
      const melAmp = (isChorus ? 0.165 : isBridge ? 0.175 : 0.12) * velScale;
      const melDur = stepDur * (variant === 'acustica' ? 2.5 : 1.75);
      const leadInst = variant === 'acustica' ? 'guitar' : variant === 'bailable' && isChorus ? 'brass' : g3.leadInst;

      if (leadInst === 'guitar') {
        synthKarplusGuitar(harmL, harmR, startIdx, freq, melDur, melAmp * 1.45, 0.18, 0.54);
      } else if (leadInst === 'piano') {
        synthFMPiano(harmL, harmR, startIdx, freq, melDur, melAmp, 0.16, 2.4);
      } else {
        synthReedOrBrass(harmL, harmR, startIdx, freq, melDur, melAmp * 0.84, 0.16, leadInst === 'brass');
      }
    }
  }

  // Smooth ending fade & combine clean stereo stems into full backing mix
  const fadeSamples = Math.floor(1.4 * SAMPLE_RATE);
  for (let i = 0; i < totalSamples; i++) {
    const f = i > totalSamples - fadeSamples ? (totalSamples - i) / fadeSamples : 1;
    bassL[i] *= f;
    bassR[i] *= f;
    percL[i] *= f;
    percR[i] *= f;
    harmL[i] *= f;
    harmR[i] *= f;
    mixL[i] = bassL[i] * 0.92 + percL[i] * 0.96 + harmL[i] * 0.88;
    mixR[i] = bassR[i] * 0.92 + percR[i] * 0.96 + harmR[i] * 0.88;
  }

  // Bass stays punchy & dry (no reverb mud); percussion gets subtle tight room; harmony gets lush studio room
  applyRoomReverbAndMaster(bassL, bassR, { applyReverb: false, targetPeak: 0.88 });
  applyRoomReverbAndMaster(percL, percR, { applyReverb: true, wetMix: 0.45, targetPeak: 0.92 });
  applyRoomReverbAndMaster(harmL, harmR, { applyReverb: true, wetMix: 1.0, targetPeak: 0.88 });
  applyRoomReverbAndMaster(mixL, mixR, { applyReverb: true, wetMix: 0.35, targetPeak: 0.95 });

  writeStereoWav48k(options.outBassPath, bassL, bassR);
  writeStereoWav48k(options.outPercPath, percL, percR);
  writeStereoWav48k(options.outHarmonyPath, harmL, harmR);
  writeStereoWav48k(options.outMixPath, mixL, mixR);

  return {
    mixWavPath: options.outMixPath,
    bassWavPath: options.outBassPath,
    percWavPath: options.outPercPath,
    harmonyWavPath: options.outHarmonyPath,
    durationSec,
    verseStartSec: 2 * barDur,
    chorusStartSec: 6 * barDur,
    bridgeStartSec: 10 * barDur,
    waveform: extractWaveformPeaks(mixL, mixR, 64),
  };
}

