import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { FusionVariant, generateProFusionStems48k, ProSynthPreset } from './proMusicEngine';
import { synthesizeFullStructuredVocals } from './multiAiOrchestrator';

function runFfmpegAsync(args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    const proc = spawn('ffmpeg', args, { stdio: 'ignore' });
    proc.on('close', (code) => resolve(code === 0));
    proc.on('error', () => resolve(false));
  });
}

export interface MusicEngineConfigStatus {
  mode: 'external_api' | 'local_gpu_server' | 'basa_hybrid_dsp';
  endpointConfigured: boolean;
  label: string;
}

export function getMusicEngineStatus(): MusicEngineConfigStatus {
  const apiUrl = (process.env.MUSIC_ENGINE_API_URL || '').trim();
  const gpuUrl = (process.env.MUSIC_GPU_SERVER_URL || '').trim();
  if (apiUrl) {
    return {
      mode: 'external_api',
      endpointConfigured: true,
      label: 'External Music Engine API + -14 LUFS Mastering',
    };
  }
  if (gpuUrl) {
    return {
      mode: 'local_gpu_server',
      endpointConfigured: true,
      label: 'Local GPU Inference Server + -14 LUFS Mastering',
    };
  }
  return {
    mode: 'basa_hybrid_dsp',
    endpointConfigured: false,
    label: 'BASA 48kHz Multi-Stem Fusion Engine + -14 LUFS Mastering',
  };
}

export interface RenderedSongPackage {
  variant: FusionVariant;
  variantLabel: string;
  durationSec: number;
  bpm: number;
  musicalKey: string;
  lufsIntegrated: number;
  engineUsed: string;
  masterMp3Url: string;
  masterWavUrl: string;
  instrumentalUrl: string;
  vocalUrl: string;
  waveform: number[];
  stems: {
    stemType: 'lead_vocal' | 'backing_vocals' | 'bass' | 'percussion' | 'harmony';
    label: string;
    fileUrl: string;
    gainDb: number;
    pan: number;
  }[];
}

export interface VocalSynthesizerFn {
  (text: string, outPath: string, vocalStyleDesc: string, ttsLang: string, shortLang: string, voice?: string): Promise<boolean>;
}

function getVariantMeta(variant: FusionVariant): { label: string; bars: number } {
  switch (variant) {
    case 'acustica':
      return { label: 'Acústica', bars: 16 };
    case 'bailable':
      return { label: 'Bailable', bars: 18 };
    case 'remix':
      return { label: 'Remix Club', bars: 18 };
    case 'extended':
      return { label: 'Versión Extendida', bars: 24 };
    default:
      return { label: 'Original', bars: 16 };
  }
}

function mapVocalTypeToVoice(vocalType: string): { voice: string; pitchShiftRatio: number; isInstrumental: boolean } {
  const v = vocalType.toLowerCase();
  if (v.includes('instrumental') || v.includes('solo inst')) {
    return { voice: 'Fenrir', pitchShiftRatio: 1, isInstrumental: true };
  }
  if (v.includes('femenin') || v.includes('female')) {
    return { voice: 'Kore', pitchShiftRatio: 1.03, isInstrumental: false };
  }
  if (v.includes('infantil') || v.includes('child') || v.includes('kids')) {
    return { voice: 'Puck', pitchShiftRatio: 1.18, isInstrumental: false };
  }
  if (v.includes('coro') || v.includes('gospel') || v.includes('choir')) {
    return { voice: 'Aoede', pitchShiftRatio: 0.99, isInstrumental: false };
  }
  return { voice: 'Fenrir', pitchShiftRatio: 1.0, isInstrumental: false };
}

async function createSilentStemWav(outPath: string, durationSec: number) {
  await runFfmpegAsync([
    '-y',
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=48000:cl=stereo',
    '-t',
    String(Math.max(2, durationSec)),
    '-c:a',
    'pcm_s16le',
    outPath,
  ]);
}

async function tryExternalMusicEngine(params: {
  prompt: string;
  lyrics: string;
  genres: string[];
  bpm: number;
  musicalKey: string;
  durationSec: number;
  variant: FusionVariant;
  outPath: string;
}): Promise<boolean> {
  const endpoint = (process.env.MUSIC_ENGINE_API_URL || process.env.MUSIC_GPU_SERVER_URL || '').trim();
  if (!endpoint) return false;
  const apiKey = (process.env.MUSIC_ENGINE_API_KEY || '').trim();

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        prompt: params.prompt,
        lyrics: params.lyrics,
        genres: params.genres,
        bpm: params.bpm,
        musical_key: params.musicalKey,
        duration_sec: params.durationSec,
        variant: params.variant,
      }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!resp.ok) return false;

    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('audio/')) {
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.byteLength > 4096) {
        fs.writeFileSync(params.outPath, buf);
        return true;
      }
    } else {
      const json = (await resp.json()) as { audioUrl?: string; audioBase64?: string };
      if (json.audioBase64) {
        fs.writeFileSync(params.outPath, Buffer.from(json.audioBase64, 'base64'));
        return true;
      }
      if (json.audioUrl) {
        const dl = await fetch(json.audioUrl, { signal: AbortSignal.timeout(25_000) });
        if (dl.ok) {
          fs.writeFileSync(params.outPath, Buffer.from(await dl.arrayBuffer()));
          return true;
        }
      }
    }
  } catch {
    return false;
  }
  return false;
}

export async function renderVariantPackage(params: {
  mediaDir: string;
  versionId: string;
  title: string;
  genres: string[];
  presets: ProSynthPreset[];
  variant: FusionVariant;
  bpm: number;
  musicalKey: string;
  targetDurationSec: number;
  vocalType: string;
  language: string;
  ttsLang: string;
  lyrics: string;
  prompt: string;
  melodyContour?: number[];
  synthesizeVocal: VocalSynthesizerFn;
}): Promise<RenderedSongPackage> {
  fs.mkdirSync(params.mediaDir, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yoelfri-render-'));
  const variantMeta = getVariantMeta(params.variant);
  const slug = `${params.versionId}_${params.variant}`;

  try {
    const bassWavPath = path.join(tmpDir, 'bass.wav');
    const percWavPath = path.join(tmpDir, 'perc.wav');
    const harmWavPath = path.join(tmpDir, 'harmony.wav');
    const instMixWavPath = path.join(tmpDir, 'inst_mix.wav');

    const barsFromDuration = Math.max(12, Math.min(36, Math.round((params.targetDurationSec * params.bpm) / 240)));
    const bars =
      params.variant === 'extended'
        ? Math.max(24, barsFromDuration + 6)
        : Math.max(variantMeta.bars, barsFromDuration);

    const dsp = generateProFusionStems48k({
      outMixPath: instMixWavPath,
      outBassPath: bassWavPath,
      outPercPath: percWavPath,
      outHarmonyPath: harmWavPath,
      bpm: params.bpm,
      presets: params.presets,
      variant: params.variant,
      bars,
      melodyContour: params.melodyContour,
    });

    // Yield to event loop so Express stays snappy after DSP synth
    await new Promise((r) => setTimeout(r, 15));

    const externalWavPath = path.join(tmpDir, 'external.wav');
    const usedExternal = await tryExternalMusicEngine({
      prompt: params.prompt,
      lyrics: params.lyrics,
      genres: params.genres,
      bpm: params.bpm,
      musicalKey: params.musicalKey,
      durationSec: dsp.durationSec,
      variant: params.variant,
      outPath: externalWavPath,
    });

    // Lightweight 96kbps MP3 stems keep disk footprint tiny (< 250 MB total limit); 24-bit WAV generated on demand
    const outBassMp3 = path.join(params.mediaDir, `${slug}_bass.mp3`);
    const outPercMp3 = path.join(params.mediaDir, `${slug}_perc.mp3`);
    const outHarmMp3 = path.join(params.mediaDir, `${slug}_harmony.mp3`);
    const outInstMp3 = path.join(params.mediaDir, `${slug}_inst.mp3`);
    const outLeadMp3 = path.join(params.mediaDir, `${slug}_lead_vocal.mp3`);
    const outChoirMp3 = path.join(params.mediaDir, `${slug}_choir.mp3`);
    const outMasterMp3 = path.join(params.mediaDir, `${slug}_master.mp3`);

    const sourceInst = usedExternal && fs.existsSync(externalWavPath) ? externalWavPath : instMixWavPath;

    await Promise.all([
      runFfmpegAsync(['-y', '-i', bassWavPath, '-c:a', 'libmp3lame', '-b:a', '96k', '-ar', '48000', outBassMp3]),
      runFfmpegAsync(['-y', '-i', percWavPath, '-c:a', 'libmp3lame', '-b:a', '96k', '-ar', '48000', outPercMp3]),
      runFfmpegAsync(['-y', '-i', harmWavPath, '-c:a', 'libmp3lame', '-b:a', '96k', '-ar', '48000', outHarmMp3]),
      runFfmpegAsync([
        '-y',
        '-i',
        sourceInst,
        '-af',
        'loudnorm=I=-14:TP=-1.0:LRA=7',
        '-c:a',
        'libmp3lame',
        '-b:a',
        '320k',
        '-ar',
        '48000',
        outInstMp3,
      ]),
    ]);

    const vocalCfg = mapVocalTypeToVoice(params.vocalType);
    let hasLeadVocals = false;
    const leadStemWav = path.join(tmpDir, 'lead_vocal_full.wav');
    const choirStemWav = path.join(tmpDir, 'choir_full.wav');

    if (!vocalCfg.isInstrumental && params.lyrics.trim()) {
      const multi = await synthesizeFullStructuredVocals({
        lyrics: params.lyrics,
        title: params.title,
        genre: params.genres.join(' + ') || 'Bachata Moderna',
        vocalType: params.vocalType,
        language: params.language,
        ttsLang: params.ttsLang,
        durationSec: dsp.durationSec,
        verseStartSec: dsp.verseStartSec,
        chorusStartSec: dsp.chorusStartSec,
        bridgeStartSec: dsp.bridgeStartSec,
        tmpDir,
        synthesizeVocal: params.synthesizeVocal,
      });

      if (multi.leadWavPath && fs.existsSync(multi.leadWavPath)) {
        fs.copyFileSync(multi.leadWavPath, leadStemWav);
        hasLeadVocals = true;
      }
    }

    if (!hasLeadVocals) {
      await Promise.all([
        createSilentStemWav(leadStemWav, dsp.durationSec),
        createSilentStemWav(choirStemWav, dsp.durationSec),
      ]);
    } else {
      await runFfmpegAsync([
        '-y',
        '-i',
        leadStemWav,
        '-af',
        'aecho=0.8:0.88:42|88:0.35|0.25,chorus=0.5:0.9:50|60:0.4|0.32:0.25|0.4:2|2.3,equalizer=f=1800:t=q:w=1.2:g=1.8,volume=0.82',
        '-c:a',
        'pcm_s16le',
        '-ar',
        '48000',
        choirStemWav,
      ]);
      if (!fs.existsSync(choirStemWav)) {
        await createSilentStemWav(choirStemWav, dsp.durationSec);
      }
    }

    await Promise.all([
      runFfmpegAsync(['-y', '-i', leadStemWav, '-c:a', 'libmp3lame', '-b:a', '96k', '-ar', '48000', outLeadMp3]),
      runFfmpegAsync(['-y', '-i', choirStemWav, '-c:a', 'libmp3lame', '-b:a', '96k', '-ar', '48000', outChoirMp3]),
    ]);

    if (hasLeadVocals) {
      await runFfmpegAsync([
        '-y',
        '-i',
        sourceInst,
        '-i',
        leadStemWav,
        '-i',
        choirStemWav,
        '-filter_complex',
        `[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[bg];` +
          `[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS,asplit=2[vlead][vsc];` +
          `[2:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS[ch];` +
          `[bg][vsc]sidechaincompress=threshold=0.025:ratio=3:attack=20:release=250[ducked];` +
          `[ducked][vlead][ch]amix=inputs=3:weights=1 1.45 0.45:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=7[m]`,
        '-map',
        '[m]',
        '-t',
        dsp.durationSec.toFixed(2),
        '-ac',
        '2',
        '-c:a',
        'libmp3lame',
        '-b:a',
        '320k',
        '-ar',
        '48000',
        outMasterMp3,
      ]);
    }

    if (!fs.existsSync(outMasterMp3)) {
      await runFfmpegAsync([
        '-y',
        '-i',
        sourceInst,
        '-af',
        'loudnorm=I=-14:TP=-1.0:LRA=7',
        '-c:a',
        'libmp3lame',
        '-b:a',
        '320k',
        '-ar',
        '48000',
        outMasterMp3,
      ]);
    }

    const engineUsed = usedExternal
      ? process.env.MUSIC_ENGINE_API_URL
        ? 'External API + -14 LUFS'
        : 'GPU Audio Server + -14 LUFS'
      : 'BASA 48kHz Multi-Stem Engine (-14 LUFS)';

    return {
      variant: params.variant,
      variantLabel: variantMeta.label,
      durationSec: Math.round(dsp.durationSec),
      bpm:
        params.variant === 'acustica'
          ? Math.round(params.bpm * 0.92)
          : params.variant === 'bailable'
          ? Math.round(params.bpm * 1.04)
          : params.bpm,
      musicalKey: params.musicalKey,
      lufsIntegrated: -14.0,
      engineUsed,
      masterMp3Url: `/yoelfri_media/${path.basename(outMasterMp3)}`,
      masterWavUrl: `/api/yoelfri/export/${params.versionId}?format=wav24`,
      instrumentalUrl: `/yoelfri_media/${path.basename(outInstMp3)}`,
      vocalUrl: `/yoelfri_media/${path.basename(outLeadMp3)}`,
      waveform: dsp.waveform,
      stems: [
        {
          stemType: 'lead_vocal',
          label: 'Voz principal',
          fileUrl: `/yoelfri_media/${path.basename(outLeadMp3)}`,
          gainDb: 1.5,
          pan: 0,
        },
        {
          stemType: 'backing_vocals',
          label: 'Coros',
          fileUrl: `/yoelfri_media/${path.basename(outChoirMp3)}`,
          gainDb: -2.0,
          pan: 0.08,
        },
        {
          stemType: 'bass',
          label: 'Bajo',
          fileUrl: `/yoelfri_media/${path.basename(outBassMp3)}`,
          gainDb: 0,
          pan: 0,
        },
        {
          stemType: 'percussion',
          label: 'Percusión',
          fileUrl: `/yoelfri_media/${path.basename(outPercMp3)}`,
          gainDb: 0,
          pan: -0.04,
        },
        {
          stemType: 'harmony',
          label: 'Armonía/Guitarras',
          fileUrl: `/yoelfri_media/${path.basename(outHarmMp3)}`,
          gainDb: -0.5,
          pan: 0.05,
        },
      ],
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
