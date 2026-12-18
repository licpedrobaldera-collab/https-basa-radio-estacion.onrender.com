import { SynthPreset } from '../types';

// Pro Calibrated Web Audio API Synthesizer & Sequencer for BASA V11 ULTRA

const KEY_PROGRESSIONS: Record<string, number[][]> = {
  Am: [[45, 57, 60, 64], [41, 53, 57, 60], [36, 48, 55, 60], [43, 55, 59, 62]], // Am - F - C - G
  Em: [[40, 52, 55, 59], [36, 48, 52, 55], [43, 55, 59, 62], [38, 50, 54, 57]], // Em - C - G - D
  Cm: [[36, 48, 55, 58], [44, 56, 60, 63], [39, 51, 55, 58], [43, 55, 59, 62]], // Cm - Ab - Eb - G
  Dm: [[38, 50, 53, 57], [46, 58, 62, 65], [36, 48, 52, 55], [45, 57, 61, 64]], // Dm - Bb - C - A
  'F#m': [[42, 54, 57, 61], [38, 50, 54, 57], [45, 57, 61, 64], [49, 56, 61, 64]], // F#m - D - A - E
  G:  [[43, 55, 59, 62], [38, 50, 54, 57], [40, 52, 55, 59], [36, 48, 52, 55]], // G - D - Em - C
};

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class DominicanAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private masterGain: GainNode | null = null;
  private isSequencerRunning = false;
  private timerId: number | null = null;
  private currentStep = 0;
  private barCounter = 0;
  private bpm = 128;
  private activePreset: SynthPreset = 'dembow';
  private harmonicAccompaniment = true;
  private activeKey = 'Am';
  private listeners: ((step: number) => void)[] = [];

  public pattern = {
    kick808: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
    guira:   [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    tambora: [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0],
    snare:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
  };

  private getAudioContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
    return this.ctx;
  }

  private getOutputBus(): AudioNode {
    const ctx = this.getAudioContext();
    if (!this.compressor) {
      this.compressor = ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 16;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.004;
      this.compressor.release.value = 0.16;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = 0.85;

      const analyser = this.getAnalyser();
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(analyser);
      analyser.connect(ctx.destination);
    }
    return this.compressor;
  }

  public getAnalyser(): AnalyserNode {
    const ctx = this.getAudioContext();
    if (!this.analyser) {
      this.analyser = ctx.createAnalyser();
      this.analyser.fftSize = 64;
    }
    return this.analyser;
  }

  public setHarmonicAccompaniment(enabled: boolean) {
    this.harmonicAccompaniment = enabled;
  }

  public setKey(key: string) {
    if (KEY_PROGRESSIONS[key]) {
      this.activeKey = key;
    }
  }

  public playKick(time?: number) {
    const ctx = this.getAudioContext();
    const out = this.getOutputBus();
    const t = time ?? ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.13);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.88, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);

    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.3);
  }

  public playGuira(time?: number, accent = false) {
    const ctx = this.getAudioContext();
    const out = this.getOutputBus();
    const t = time ?? ctx.currentTime;

    const bufferSize = Math.floor(ctx.sampleRate * 0.055);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6400, t);

    const gain = ctx.createGain();
    const volume = accent ? 0.26 : 0.12;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    noise.start(t);
    noise.stop(t + 0.05);
  }

  public playTambora(time?: number, highPitch = false) {
    const ctx = this.getAudioContext();
    const out = this.getOutputBus();
    const t = time ?? ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const startFreq = highPitch ? 320 : 205;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(highPitch ? 210 : 105, t + 0.09);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.42, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);

    osc.connect(gain);
    gain.connect(out);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  public playSnare(time?: number) {
    const ctx = this.getAudioContext();
    const out = this.getOutputBus();
    const t = time ?? ctx.currentTime;

    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, t);
    osc.frequency.exponentialRampToValueAtTime(105, t + 0.07);
    oscGain.gain.setValueAtTime(0.38, t);
    oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(oscGain);
    oscGain.connect(out);

    const bufferSize = Math.floor(ctx.sampleRate * 0.095);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, t);
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0.32, t);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);

    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(out);

    osc.start(t);
    osc.stop(t + 0.1);
    noise.start(t);
    noise.stop(t + 0.1);
  }

  private playHarmonicStep(step: number, bar: number) {
    if (!this.harmonicAccompaniment) return;
    const ctx = this.getAudioContext();
    const out = this.getOutputBus();
    const t = ctx.currentTime;
    const stepSec = 60 / this.bpm / 4;

    const prog = KEY_PROGRESSIONS[this.activeKey] || KEY_PROGRESSIONS.Am;
    const chord = prog[bar % prog.length]; // [bassMidi, n1, n2, n3]
    const bassMidi = chord[0];
    const triad = chord.slice(1);

    // Tuned Bass hits in rhythmic lock with preset
    const bassHit =
      step === 0 ||
      step === 6 ||
      step === 10 ||
      (this.activePreset === 'bachata' && (step === 3 || step === 14));

    if (bassHit) {
      const bassNote = step === 14 ? bassMidi + 7 : bassMidi;
      const osc = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = this.activePreset === 'bachata' || this.activePreset === 'afrobeat' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(midiToFreq(bassNote), t);
      lpf.type = 'lowpass';
      lpf.frequency.value = 260;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.34, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + stepSec * 2.1);
      osc.connect(lpf);
      lpf.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + stepSec * 2.2);
    }

    // Chord voicing / arpeggio
    if (this.activePreset === 'bachata' && step % 2 === 0) {
      const note = triad[(step / 2) % triad.length];
      const osc = ctx.createOscillator();
      const lpf = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(note + 12), t);
      lpf.type = 'lowpass';
      lpf.frequency.value = 2400;
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t + stepSec * 1.9);
      osc.connect(lpf);
      lpf.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + stepSec * 2);
    } else if (step === 0 || step === 6 || (this.activePreset === 'salsa' && (step === 2 || step === 10))) {
      triad.forEach((m) => {
        const osc = ctx.createOscillator();
        const filt = ctx.createBiquadFilter();
        const g = ctx.createGain();
        osc.type = this.activePreset === 'ripiao' || this.activePreset === 'mambo' ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(m), t);
        filt.type = 'lowpass';
        filt.frequency.value = 1650;
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.065, t + 0.012);
        g.gain.exponentialRampToValueAtTime(0.001, t + stepSec * 2.6);
        osc.connect(filt);
        filt.connect(g);
        g.connect(out);
        osc.start(t);
        osc.stop(t + stepSec * 2.7);
      });
    }
  }

  public startSequencer(bpm: number, onStep: (step: number) => void) {
    this.bpm = bpm;
    this.listeners = [onStep];
    if (this.isSequencerRunning) return;

    this.isSequencerRunning = true;
    const tick = () => {
      if (!this.isSequencerRunning) return;

      const step = this.currentStep;
      if (step === 0 && this.barCounter >= 0) {
        // bar transitions cleanly
      }
      if (this.pattern.kick808[step]) this.playKick();
      if (this.pattern.guira[step]) this.playGuira(undefined, step % 4 === 0);
      if (this.pattern.tambora[step]) this.playTambora(undefined, step % 2 === 1);
      if (this.pattern.snare[step]) this.playSnare();
      this.playHarmonicStep(step, this.barCounter);

      this.listeners.forEach((fn) => fn(step));
      this.currentStep = (this.currentStep + 1) % 16;
      if (this.currentStep === 0) this.barCounter += 1;

      const stepDurationMs = (60 / this.bpm / 4) * 1000;
      this.timerId = window.setTimeout(tick, stepDurationMs);
    };

    tick();
  }

  public stopSequencer() {
    this.isSequencerRunning = false;
    if (this.timerId !== null) {
      clearTimeout(this.timerId);
      this.timerId = null;
    }
    this.currentStep = 0;
    this.barCounter = 0;
  }

  public setBpm(newBpm: number) {
    this.bpm = newBpm;
  }

  public isRunning(): boolean {
    return this.isSequencerRunning;
  }

  public setPreset(type: SynthPreset): number {
    this.activePreset = type;
    if (type === 'dembow') {
      this.bpm = 128;
      this.pattern = {
        kick808: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
        guira:   [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        tambora: [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0],
        snare:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      };
    } else if (type === 'ripiao') {
      this.bpm = 148;
      this.pattern = {
        kick808: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        guira:   [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        tambora: [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1],
        snare:   [0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0],
      };
    } else if (type === 'mambo') {
      this.bpm = 138;
      this.pattern = {
        kick808: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        guira:   [1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1],
        tambora: [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0],
        snare:   [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1],
      };
    } else if (type === 'bachata') {
      this.bpm = 126;
      this.pattern = {
        kick808: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        guira:   [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
        tambora: [0, 1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1],
        snare:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
      };
    } else if (type === 'salsa') {
      this.bpm = 168;
      this.pattern = {
        kick808: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0],
        guira:   [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
        tambora: [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0],
        snare:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0],
      };
    } else if (type === 'reggaeton') {
      this.bpm = 96;
      this.pattern = {
        kick808: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0],
        guira:   [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 1],
        tambora: [0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0],
        snare:   [0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 1, 0],
      };
    } else if (type === 'trap_drill') {
      this.bpm = 140;
      this.pattern = {
        kick808: [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0],
        guira:   [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        tambora: [0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1],
        snare:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      };
    } else if (type === 'afrobeat') {
      this.bpm = 108;
      this.pattern = {
        kick808: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0],
        guira:   [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
        tambora: [1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 1, 0, 0, 0],
        snare:   [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0],
      };
    } else if (type === 'rnb_jazz') {
      this.bpm = 88;
      this.pattern = {
        kick808: [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0],
        guira:   [1, 0, 1, 0, 1, 0, 1, 1, 1, 0, 1, 0, 1, 0, 1, 0],
        tambora: [0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0],
        snare:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      };
    } else if (type === 'pop_rock') {
      this.bpm = 118;
      this.pattern = {
        kick808: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0],
        guira:   [1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0],
        tambora: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
        snare:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
      };
    } else {
      // orchestral
      this.bpm = 92;
      this.pattern = {
        kick808: [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0],
        guira:   [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
        tambora: [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        snare:   [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1],
      };
    }
    return this.bpm;
  }
}

export const audioEngine = new DominicanAudioEngine();
