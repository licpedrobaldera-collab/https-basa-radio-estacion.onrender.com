import { SynthPreset } from '../types';

// Pro Mastering & Harmonically Coordinated 44.1kHz Stereo OfflineAudioContext Synthesizer
// Ensures kick, bass, percussion, chords, and melody lock strictly into rhythm, key, and clean frequency bands.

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
  return 440 * Math.pow(2, (midi - 69) / 12);
}

interface ParsedChord {
  rootBassMidi: number;
  fifthBassMidi: number;
  voicingMidis: number[]; // Tight mid-register voicing (C3–E4)
  melodyMidis: number[];  // Scale/chord tones in G4–G5 for zero clashing
}

function parseChordVoicing(chordName: string): ParsedChord {
  const clean = chordName.trim();
  const match = clean.match(/^([A-G][#b]?)(m(?!aj)|min|dim|maj7|m7|7)?/i);
  const rootToken = match?.[1] || 'A';
  const quality = (match?.[2] || '').toLowerCase();
  const semitone = NOTE_SEMITONE[rootToken] ?? 9; // default A

  const isMinor = quality === 'm' || quality === 'min' || quality === 'm7' || quality === 'dim';
  const isDom7 = quality === '7';
  const isMaj7 = quality === 'maj7';
  const isMin7 = quality === 'm7';

  // Bass octave around E1–Eb2 (MIDI 28..39 -> ~41 Hz..78 Hz, punchy & clean on phones/monitors)
  let bassMidi = 36 + semitone; // C2..B2
  if (bassMidi > 43) bassMidi -= 12; // keep between C2(36) and G#2(44) -> E1(28)..G2(43)
  if (bassMidi < 31) bassMidi += 12;
  const fifthBassMidi = bassMidi + 7 <= 47 ? bassMidi + 7 : bassMidi - 5;

  // Chord root in C3..B3 (MIDI 48..59)
  let chordRoot = 48 + semitone;
  if (chordRoot > 57) chordRoot -= 12; // smooth voice-leading register around F2–A3

  const thirdOffset = isMinor ? 3 : 4;
  const fifthOffset = quality === 'dim' ? 6 : 7;
  const rawNotes = [
    chordRoot,
    chordRoot + thirdOffset,
    chordRoot + fifthOffset,
  ];
  if (isMin7 || isDom7) rawNotes.push(chordRoot + 10);
  else if (isMaj7) rawNotes.push(chordRoot + 11);
  else rawNotes.push(chordRoot + 12);

  // Voice-leading normalization: fold notes gently into MIDI 50..67 (D3..G4)
  const voicingMidis = rawNotes.map((m) => {
    let n = m;
    while (n < 50) n += 12;
    while (n > 67) n -= 12;
    return n;
  });

  // Strict pentatonic/chord tones for lead melody (MIDI 64..79 -> E4..G5)
  const scaleIntervals = isMinor ? [0, 3, 5, 7, 10, 12, 15] : [0, 2, 4, 7, 9, 12, 14];
  const melRoot = 60 + semitone; // C4..B4
  const melodyMidis = scaleIntervals.map((iv) => {
    let n = melRoot + iv;
    while (n < 64) n += 12;
    while (n > 81) n -= 12;
    return n;
  });

  return { rootBassMidi: bassMidi, fifthBassMidi, voicingMidis, melodyMidis };
}

function encodeWav(audioBuffer: AudioBuffer): Blob {
  const numChannels = audioBuffer.numberOfChannels;
  const sampleRate = audioBuffer.sampleRate;
  const length = audioBuffer.length * numChannels * 2;
  const buffer = new ArrayBuffer(44 + length);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, length, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(audioBuffer.getChannelData(c));
  }

  let offset = 44;
  for (let i = 0; i < audioBuffer.length; i++) {
    for (let c = 0; c < numChannels; c++) {
      const sample = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

interface PresetArrangement {
  kick: number[];
  hat: number[];
  snare: number[];
  perc: number[];
  bassSteps: number[];   // 0=rest, 1=root, 2=fifth, 3=octave
  chordSteps: number[];  // 1=strum/stab, 2=arpeggio/soft
  leadSteps: number[];   // index or -1
  swing: number;         // 0..0.16 timing offset on odd 16ths
  chordTone: 'nylon' | 'accordion' | 'rhodes' | 'brass' | 'pad' | 'guitar';
  bassTone: 'sub808' | 'electric' | 'upright' | 'logdrum';
  leadTone: 'requinto' | 'synth' | 'flute' | 'strings';
}

const ARRANGEMENTS: Record<SynthPreset, PresetArrangement> = {
  dembow: {
    kick:      [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
    hat:       [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
    snare:     [0,0,0,1, 0,0,0,0, 0,0,0,1, 1,0,0,1],
    perc:      [0,0,1,0, 0,0,0,1, 0,0,1,0, 0,1,0,0],
    bassSteps: [1,0,0,0, 0,0,3,0, 0,0,1,0, 0,0,2,0],
    chordSteps:[1,0,0,0, 0,0,2,0, 0,0,1,0, 0,0,0,0],
    leadSteps: [0,-1,2,-1, 4,-1,1,-1, 0,-1,3,-1, 5,-1,2,-1],
    swing: 0.02,
    chordTone: 'pad',
    bassTone: 'sub808',
    leadTone: 'synth',
  },
  reggaeton: {
    kick:      [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
    hat:       [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,1],
    snare:     [0,0,0,1, 0,0,1,0, 0,0,0,1, 0,0,1,0],
    perc:      [0,1,0,0, 0,0,0,1, 0,1,0,0, 0,0,0,0],
    bassSteps: [1,0,0,1, 0,0,2,0, 1,0,0,1, 0,0,2,0],
    chordSteps:[1,0,0,2, 0,0,1,0, 0,0,2,0, 1,0,0,0],
    leadSteps: [0,-1,-1,2, -1,4,-1,-1, 3,-1,-1,1, -1,2,-1,0],
    swing: 0.02,
    chordTone: 'pad',
    bassTone: 'sub808',
    leadTone: 'synth',
  },
  bachata: {
    kick:      [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
    hat:       [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0], // crisp maracas / guira
    snare:     [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0], // gentle bongo accent
    perc:      [0,1,0,1, 1,0,1,1, 0,1,0,1, 1,0,1,1], // authentic bongo martillo
    bassSteps: [1,0,0,2, 0,0,1,0, 0,0,3,0, 1,0,2,0], // syncopated bachata bass
    chordSteps:[2,0,2,0, 2,0,2,0, 2,0,2,0, 2,0,2,0], // nylon chord arpeggio pulse
    leadSteps: [0,2,4,2, 5,4,2,0, 1,3,5,4, 2,4,6,4], // clean requinto melody
    swing: 0.03,
    chordTone: 'nylon',
    bassTone: 'electric',
    leadTone: 'requinto',
  },
  ripiao: {
    kick:      [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
    hat:       [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
    snare:     [0,0,1,0, 0,1,0,0, 0,0,1,0, 0,1,1,0],
    perc:      [1,0,1,1, 0,1,1,0, 1,0,1,1, 0,1,1,0],
    bassSteps: [1,0,0,2, 1,0,2,0, 1,0,0,2, 1,0,3,0],
    chordSteps:[1,0,2,0, 1,0,2,0, 1,0,2,0, 1,0,2,0],
    leadSteps: [0,1,2,4, 2,1,0,2, 4,5,4,2, 1,2,4,2],
    swing: 0.01,
    chordTone: 'accordion',
    bassTone: 'electric',
    leadTone: 'synth',
  },
  mambo: {
    kick:      [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
    hat:       [1,0,1,1, 1,0,1,1, 1,0,1,1, 1,0,1,1],
    snare:     [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,1,0,1],
    perc:      [1,0,0,1, 0,0,1,0, 0,0,1,0, 1,0,0,0],
    bassSteps: [1,0,2,0, 1,0,2,0, 1,0,2,0, 1,0,3,0],
    chordSteps:[1,0,0,1, 0,0,1,0, 0,1,0,0, 1,0,0,0],
    leadSteps: [0,-1,2,4, -1,4,2,-1, 0,2,4,5, -1,4,2,0],
    swing: 0.01,
    chordTone: 'brass',
    bassTone: 'electric',
    leadTone: 'synth',
  },
  salsa: {
    kick:      [1,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,1,0], // tumbadora low / bombo
    hat:       [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0], // cascara
    snare:     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,1,0], // timbale/slap
    perc:      [1,0,0,1, 0,0,1,0, 0,0,1,0, 1,0,0,0], // 3-2 clave!
    bassSteps: [0,0,0,2, 0,0,1,0, 0,0,0,2, 0,0,3,0], // classic tumbao bass
    chordSteps:[1,0,2,1, 0,2,1,0, 2,0,1,2, 0,1,0,2], // piano montuno!
    leadSteps: [0,-1,2,-1, 4,-1,5,-1, 4,-1,2,-1, 1,-1,0,-1],
    swing: 0.02,
    chordTone: 'brass',
    bassTone: 'upright',
    leadTone: 'synth',
  },
  trap_drill: {
    kick:      [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
    hat:       [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1], // crisp hi-hats
    snare:     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    perc:      [0,0,1,0, 0,0,0,0, 0,1,0,1, 0,0,0,1],
    bassSteps: [1,0,0,0, 0,0,0,3, 0,0,1,0, 0,0,2,0],
    chordSteps:[1,0,0,0, 0,0,0,0, 2,0,0,0, 0,0,0,0],
    leadSteps: [0,-1,-1,2, -1,-1,4,-1, 0,-1,-1,3, -1,5,-1,-1],
    swing: 0.01,
    chordTone: 'rhodes',
    bassTone: 'sub808',
    leadTone: 'flute',
  },
  afrobeat: {
    kick:      [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
    hat:       [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1], // shaker 16ths
    snare:     [0,0,0,1, 0,0,0,0, 0,0,0,1, 0,0,1,0], // crisp rimshot
    perc:      [1,0,0,1, 0,0,1,0, 0,0,1,0, 1,0,0,0], // wooden log-drum groove
    bassSteps: [1,0,0,2, 0,0,1,0, 0,0,3,0, 0,2,0,0],
    chordSteps:[1,0,0,2, 0,0,1,0, 0,0,2,0, 0,0,0,0],
    leadSteps: [0,-1,2,4, -1,2,-1,0, 1,-1,3,5, -1,4,2,-1],
    swing: 0.05,
    chordTone: 'guitar',
    bassTone: 'logdrum',
    leadTone: 'requinto',
  },
  rnb_jazz: {
    kick:      [1,0,0,0, 0,0,0,1, 0,0,1,0, 0,0,0,0],
    hat:       [1,0,1,0, 1,0,1,1, 1,0,1,0, 1,0,1,0],
    snare:     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    perc:      [0,0,1,0, 0,0,0,0, 0,0,0,1, 0,0,0,0],
    bassSteps: [1,0,0,0, 0,0,2,0, 1,0,0,3, 0,0,2,0],
    chordSteps:[1,0,0,0, 0,0,2,0, 1,0,0,0, 0,0,2,0],
    leadSteps: [0,-1,2,-1, 4,5,-1,2, -1,3,-1,1, 2,-1,4,-1],
    swing: 0.08,
    chordTone: 'rhodes',
    bassTone: 'upright',
    leadTone: 'flute',
  },
  pop_rock: {
    kick:      [1,0,0,0, 0,0,0,0, 1,0,1,0, 0,0,0,0],
    hat:       [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
    snare:     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0],
    perc:      [0,0,0,0, 0,0,0,0, 0,0,0,0, 0,0,1,0],
    bassSteps: [1,0,1,0, 1,0,2,0, 1,0,1,0, 3,0,2,0],
    chordSteps:[1,0,2,0, 1,0,2,0, 1,0,2,0, 1,0,2,0],
    leadSteps: [0,-1,2,-1, 4,-1,4,2, 0,-1,2,-1, 5,-1,4,-1],
    swing: 0,
    chordTone: 'guitar',
    bassTone: 'electric',
    leadTone: 'synth',
  },
  orchestral: {
    kick:      [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
    hat:       [0,0,0,0, 0,0,0,0, 0,0,0,0, 1,0,0,0],
    snare:     [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,1],
    perc:      [1,0,0,0, 0,0,1,0, 0,0,0,0, 0,0,0,0],
    bassSteps: [1,0,0,0, 0,0,0,0, 2,0,0,0, 0,0,0,0],
    chordSteps:[1,0,0,0, 0,0,0,0, 2,0,0,0, 0,0,0,0],
    leadSteps: [0,-1,-1,2, -1,-1,4,-1, 5,-1,-1,4, -1,-1,2,-1],
    swing: 0,
    chordTone: 'pad',
    bassTone: 'upright',
    leadTone: 'strings',
  },
};

export async function renderDominicanTrackWav(options: {
  bpm?: number;
  chords?: string[];
  preset?: SynthPreset;
  bars?: number;
}): Promise<{ blobUrl: string; durationSec: number }> {
  const bpm = Math.min(185, Math.max(72, options.bpm || 128));
  const chords = options.chords && options.chords.length > 0 ? options.chords : ['Am', 'F', 'C', 'G'];
  const preset = options.preset || 'dembow';
  const arr = ARRANGEMENTS[preset] || ARRANGEMENTS.dembow;
  const bars = options.bars || 8;

  const sampleRate = 48000; // Concert A=440Hz -> 48 kHz Studio Stereo Fidelity
  const beatDur = 60 / bpm;
  const stepDur = beatDur / 4; // 16th note
  const totalSteps = bars * 16;
  const durationSec = totalSteps * stepDur + 0.6; // smooth tail

  const OfflineCtx =
    window.OfflineAudioContext ||
    (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  const ctx = new OfflineCtx(2, Math.ceil(sampleRate * durationSec), sampleRate);

  // Studio Mastering Chain: Low/Drum/Music separation -> Master Compressor -> Output Gain
  const masterComp = ctx.createDynamicsCompressor();
  masterComp.threshold.value = -13;
  masterComp.knee.value = 16;
  masterComp.ratio.value = 3.8;
  masterComp.attack.value = 0.004;
  masterComp.release.value = 0.16;

  const masterGain = ctx.createGain();
  masterGain.gain.value = 0.88;
  masterComp.connect(masterGain);
  masterGain.connect(ctx.destination);

  // Low bus (kick + bass, clean mono anchor)
  const lowBus = ctx.createBiquadFilter();
  lowBus.type = 'lowpass';
  lowBus.frequency.value = 420;
  lowBus.connect(masterComp);

  // Music bus (high-pass above 170 Hz so chords & leads NEVER collide with kick/808 sub!)
  const musicBusHpf = ctx.createBiquadFilter();
  musicBusHpf.type = 'highpass';
  musicBusHpf.frequency.value = 175;
  musicBusHpf.connect(masterComp);

  // Pre-build noise buffer for crisp percussion
  const noiseBuf = ctx.createBuffer(1, Math.floor(sampleRate * 0.18), sampleRate);
  const noiseData = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  for (let step = 0; step < totalSteps; step++) {
    const s = step % 16;
    const barIdx = Math.floor(step / 16);
    const swingOffset = s % 2 === 1 ? stepDur * arr.swing : 0;
    const t = step * stepDur + swingOffset;

    const chord = parseChordVoicing(chords[barIdx % chords.length]);

    // 1. PUNCHY TUNED KICK
    if (arr.kick[s]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const clickFreq = preset === 'orchestral' ? 95 : preset === 'trap_drill' ? 125 : 145;
      const rootSub = midiToFreq(chord.rootBassMidi);
      const targetLow = Math.max(36, Math.min(54, rootSub));
      osc.frequency.setValueAtTime(clickFreq, t);
      osc.frequency.exponentialRampToValueAtTime(targetLow, t + 0.11);

      const dur = preset === 'trap_drill' ? 0.32 : 0.24;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.88, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(g);
      g.connect(lowBus);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    }

    // 2. TUNED BASSLINE / 808 / LOG DRUM / UPRIGHT (Tightly locked to Chord Root & Fifth!)
    const bassCode = arr.bassSteps[s];
    if (bassCode > 0) {
      const bassMidi =
        bassCode === 1
          ? chord.rootBassMidi
          : bassCode === 2
          ? chord.fifthBassMidi
          : chord.rootBassMidi + 12;
      const bassFreq = midiToFreq(bassMidi);

      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc.type = arr.bassTone === 'electric' || arr.bassTone === 'logdrum' ? 'triangle' : 'sine';
      sub.type = 'sine';
      osc.frequency.setValueAtTime(bassFreq, t);
      sub.frequency.setValueAtTime(bassFreq, t);

      if (arr.bassTone === 'logdrum') {
        osc.frequency.setValueAtTime(bassFreq * 1.8, t);
        osc.frequency.exponentialRampToValueAtTime(bassFreq, t + 0.055);
      }

      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(arr.bassTone === 'sub808' ? 220 : 380, t);

      const bassDur = stepDur * (preset === 'trap_drill' ? 3.2 : 1.75);
      const peak = arr.kick[s] ? 0.42 : 0.56; // subtle ducking when kick hits simultaneously
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.001, t + bassDur);

      osc.connect(filt);
      sub.connect(filt);
      filt.connect(g);
      g.connect(lowBus);
      osc.start(t);
      sub.start(t);
      osc.stop(t + bassDur + 0.02);
      sub.stop(t + bassDur + 0.02);
    }

    // 3. CRISP GÜIRA / SHAKER / HI-HAT
    if (arr.hat[s]) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = preset === 'bachata' || preset === 'afrobeat' ? 7200 : 6200;

      const pan = ctx.createStereoPanner();
      pan.pan.value = s % 2 === 0 ? -0.15 : 0.15;

      const g = ctx.createGain();
      const accent = s % 4 === 0 ? 0.18 : 0.085;
      const hatDur = preset === 'trap_drill' && s % 4 === 3 ? 0.075 : 0.045;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(accent, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.001, t + hatDur);

      src.connect(filter);
      filter.connect(g);
      g.connect(pan);
      pan.connect(masterComp);
      src.start(t);
      src.stop(t + hatDur + 0.01);
    }

    // 4. SNARE / CLAP / RIMSHOT
    if (arr.snare[s]) {
      const body = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(215, t);
      body.frequency.exponentialRampToValueAtTime(105, t + 0.07);
      bodyGain.gain.setValueAtTime(0.32, t);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
      body.connect(bodyGain);
      bodyGain.connect(masterComp);
      body.start(t);
      body.stop(t + 0.1);

      const snap = ctx.createBufferSource();
      snap.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2400;
      bp.Q.value = 1.2;
      const snapGain = ctx.createGain();
      snapGain.gain.setValueAtTime(0.26, t);
      snapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);
      snap.connect(bp);
      bp.connect(snapGain);
      snapGain.connect(masterComp);
      snap.start(t);
      snap.stop(t + 0.1);
    }

    // 5. PERCUSSION (Bongo Martillo / Tambora / Clave)
    if (arr.perc[s]) {
      const osc = ctx.createOscillator();
      const pan = ctx.createStereoPanner();
      const g = ctx.createGain();
      const highBongo = s % 4 === 1 || s % 4 === 3;
      osc.type = preset === 'salsa' ? 'sine' : 'triangle';
      const startHz = preset === 'salsa' ? 920 : highBongo ? 340 : 215;
      const endHz = preset === 'salsa' ? 880 : highBongo ? 235 : 135;
      osc.frequency.setValueAtTime(startHz, t);
      osc.frequency.exponentialRampToValueAtTime(endHz, t + 0.065);

      pan.pan.value = highBongo ? 0.28 : -0.24;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(preset === 'salsa' ? 0.16 : 0.26, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.095);

      osc.connect(g);
      g.connect(pan);
      pan.connect(masterComp);
      osc.start(t);
      osc.stop(t + 0.1);
    }

    // 6. HARMONIC CHORD ENSEMBLE (Voice-led, Filtered, Stereo Spread)
    const chordCode = arr.chordSteps[s];
    if (chordCode > 0) {
      const isSoftArp = chordCode === 2;
      const notesToPlay = isSoftArp
        ? [chord.voicingMidis[s % chord.voicingMidis.length]]
        : chord.voicingMidis;

      notesToPlay.forEach((midi, idx) => {
        const freq = midiToFreq(midi);
        const osc = ctx.createOscillator();
        const filt = ctx.createBiquadFilter();
        const pan = ctx.createStereoPanner();
        const g = ctx.createGain();

        osc.type =
          arr.chordTone === 'accordion' || arr.chordTone === 'brass'
            ? 'sawtooth'
            : arr.chordTone === 'rhodes'
            ? 'sine'
            : 'triangle';

        // Warm slight ensemble detune without going out of tune
        osc.frequency.setValueAtTime(freq, t);
        osc.detune.setValueAtTime((idx - 1) * 4, t);

        filt.type = 'lowpass';
        const cutoff =
          arr.chordTone === 'accordion'
            ? 1950
            : arr.chordTone === 'brass'
            ? 2300
            : arr.chordTone === 'rhodes'
            ? 1350
            : 1650;
        filt.frequency.setValueAtTime(cutoff, t);

        pan.pan.value = idx % 2 === 0 ? -0.32 : 0.32;

        const dur =
          arr.chordTone === 'pad' || preset === 'orchestral'
            ? stepDur * 7.5
            : isSoftArp
            ? stepDur * 2.2
            : stepDur * 3.0;
        const amp = isSoftArp ? 0.085 : 0.065;

        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(amp, t + (preset === 'orchestral' ? 0.08 : 0.012));
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);

        osc.connect(filt);
        filt.connect(g);
        g.connect(pan);
        pan.connect(musicBusHpf);
        osc.start(t);
        osc.stop(t + dur + 0.03);
      });
    }

    // 7. SCALE-QUANTIZED MELODIC LEAD / REQUINTO / FLUTE
    const melIdx = arr.leadSteps[s];
    if (melIdx !== undefined && melIdx >= 0) {
      const leadMidi = chord.melodyMidis[(melIdx + barIdx) % chord.melodyMidis.length];
      const leadFreq = midiToFreq(leadMidi);
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const pan = ctx.createStereoPanner();
      const g = ctx.createGain();

      osc.type =
        arr.leadTone === 'flute'
          ? 'sine'
          : arr.leadTone === 'strings'
          ? 'sawtooth'
          : 'triangle';
      osc.frequency.setValueAtTime(leadFreq, t);

      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(arr.leadTone === 'requinto' ? 3200 : 2500, t);
      filt.frequency.exponentialRampToValueAtTime(1100, t + stepDur * 1.9);

      pan.pan.value = 0.12;
      const melDur = stepDur * (preset === 'bachata' || preset === 'rnb_jazz' ? 1.9 : 1.45);
      const melAmp = preset === 'bachata' ? 0.095 : 0.075;

      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(melAmp, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + melDur);

      osc.connect(filt);
      filt.connect(g);
      g.connect(pan);
      pan.connect(musicBusHpf);
      osc.start(t);
      osc.stop(t + melDur + 0.02);
    }
  }

  const renderedBuffer = await ctx.startRendering();
  const wavBlob = encodeWav(renderedBuffer);
  const blobUrl = URL.createObjectURL(wavBlob);
  return { blobUrl, durationSec };
}
