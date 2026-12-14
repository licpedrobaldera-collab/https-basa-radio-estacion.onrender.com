// Browser-native OfflineAudioContext WAV Music Synthesizer for Suno & Gemini Music Studio

const NOTE_FREQ: Record<string, number> = {
  C: 130.81, 'C#': 138.59, Db: 138.59, D: 146.83, 'D#': 155.56, Eb: 155.56,
  E: 164.81, F: 174.61, 'F#': 185.00, Gb: 185.00, G: 196.00, 'G#': 207.65,
  Ab: 207.65, A: 220.00, 'A#': 233.08, Bb: 233.08, B: 246.94,
};

function getChordFrequencies(chordName: string): number[] {
  const clean = chordName.trim();
  const rootMatch = clean.match(/^([A-G][#b]?)(m)?/);
  const rootStr = rootMatch?.[1] || 'A';
  const isMinor = Boolean(rootMatch?.[2]);
  const root = NOTE_FREQ[rootStr] || 220;
  const third = root * Math.pow(2, (isMinor ? 3 : 4) / 12);
  const fifth = root * Math.pow(2, 7 / 12);
  return [root, third, fifth, root * 2];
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

  const channels = [];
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

export async function renderDominicanTrackWav(options: {
  bpm?: number;
  chords?: string[];
  preset?: 'dembow' | 'ripiao' | 'mambo' | 'bachata';
  bars?: number;
}): Promise<{ blobUrl: string; durationSec: number }> {
  const bpm = Math.min(175, Math.max(80, options.bpm || 128));
  const chords = options.chords && options.chords.length > 0 ? options.chords : ['Am', 'F', 'C', 'G'];
  const preset = options.preset || 'dembow';
  const bars = options.bars || 8;

  const sampleRate = 22050; // Crisp & fast rendering across Android, iOS, and Desktop
  const beatDur = 60 / bpm;
  const stepDur = beatDur / 4; // 16th note
  const totalSteps = bars * 16;
  const durationSec = totalSteps * stepDur;

  const OfflineCtx = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  const ctx = new OfflineCtx(2, Math.ceil(sampleRate * durationSec), sampleRate);

  const masterGain = ctx.createGain();
  masterGain.gain.value = 0.85;
  masterGain.connect(ctx.destination);

  // Pre-build noise buffer for guira & snare
  const noiseBuf = ctx.createBuffer(1, sampleRate * 0.1, sampleRate);
  const noiseData = noiseBuf.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  const patterns: Record<string, { kick: number[]; guira: number[]; snare: number[] }> = {
    dembow: {
      kick:  [1,0,0,0, 0,0,1,0, 0,0,1,0, 0,0,0,0],
      guira: [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
      snare: [0,0,0,1, 0,0,0,0, 0,0,0,1, 1,0,0,1],
    },
    ripiao: {
      kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
      guira: [1,1,1,1, 1,1,1,1, 1,1,1,1, 1,1,1,1],
      snare: [0,0,1,0, 0,1,0,0, 0,0,1,0, 0,1,1,0],
    },
    mambo: {
      kick:  [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0],
      guira: [1,0,1,1, 1,0,1,1, 1,0,1,1, 1,0,1,1],
      snare: [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,1,0,1],
    },
    bachata: {
      kick:  [1,0,0,0, 0,0,0,0, 1,0,0,0, 0,0,0,0],
      guira: [1,0,1,0, 1,0,1,0, 1,0,1,0, 1,0,1,0],
      snare: [0,0,0,0, 1,0,0,1, 0,0,0,0, 1,0,1,0],
    },
  };

  const pat = patterns[preset] || patterns.dembow;

  for (let step = 0; step < totalSteps; step++) {
    const t = step * stepDur;
    const s = step % 16;
    const barIdx = Math.floor(step / 16);
    const chordFreqs = getChordFrequencies(chords[barIdx % chords.length]);

    // 1. Kick / 808 Sub
    if (pat.kick[s]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(135, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
      g.gain.setValueAtTime(0.95, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.34);
    }

    // 2. Guira / Metallic rhythm
    if (pat.guira[s]) {
      const src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 5500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(s % 4 === 0 ? 0.22 : 0.1, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      src.connect(filter);
      filter.connect(g);
      g.connect(masterGain);
      src.start(t);
      src.stop(t + 0.05);
    }

    // 3. Tambora / Snare
    if (pat.snare[s]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, t);
      osc.frequency.exponentialRampToValueAtTime(95, t + 0.08);
      g.gain.setValueAtTime(0.45, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.1);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + 0.11);
    }

    // 4. Chord Pad / Guitar / Accordion Stab on beats
    if (s === 0 || s === 6 || s === 10) {
      chordFreqs.slice(0, 3).forEach((freq) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = preset === 'ripiao' ? 'sawtooth' : preset === 'bachata' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, t);

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = preset === 'ripiao' ? 2200 : 1400;

        g.gain.setValueAtTime(0.11, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 3.5);
        osc.connect(filter);
        filter.connect(g);
        g.connect(masterGain);
        osc.start(t);
        osc.stop(t + stepDur * 3.6);
      });
    }

    // 5. Melodic Lead Pluck
    if (s % 2 === 0 && (s === 0 || s === 4 || s === 8 || s === 12 || s === 14)) {
      const leadFreq = chordFreqs[(s + barIdx) % chordFreqs.length] * 2;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = preset === 'mambo' ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(leadFreq, t);
      g.gain.setValueAtTime(0.09, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 1.8);
      osc.connect(g);
      g.connect(masterGain);
      osc.start(t);
      osc.stop(t + stepDur * 2);
    }
  }

  const renderedBuffer = await ctx.startRendering();
  const wavBlob = encodeWav(renderedBuffer);
  const blobUrl = URL.createObjectURL(wavBlob);
  return { blobUrl, durationSec };
}
