import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { FusionVariant, generateProFusionStems48k, ProSynthPreset } from './proMusicEngine';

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
      const cleanLines = params.lyrics
        .replace(/\[[^\]]+\]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const mid = Math.min(200, Math.floor(cleanLines.length / 2));
      const verseText = cleanLines.slice(0, mid || 160).trim() || params.title;
      const chorusText = cleanLines.slice(mid, mid + 200).trim() || verseText;

      const v1Path = path.join(tmpDir, 'v1.wav');
      const v2Path = path.join(tmpDir, 'v2.wav');
      const styleDesc = `Rhythmic musical singing (${params.genres.join(' + ')}) with ${params.vocalType} delivery in ${params.language}`;

      const [ok1, ok2] = await Promise.all([
        params.synthesizeVocal(verseText, v1Path, styleDesc, params.ttsLang, params.language, vocalCfg.voice),
        params.synthesizeVocal(chorusText, v2Path, `${styleDesc}, powerful chorus`, params.ttsLang, params.language, vocalCfg.voice),
      ]);

      const activeParts: { file: string; delayMs: number }[] = [];
      if (ok1) activeParts.push({ file: v1Path, delayMs: Math.round(dsp.verseStartSec * 1000) });
      if (ok2) activeParts.push({ file: v2Path, delayMs: Math.round(dsp.chorusStartSec * 1000) });

      if (activeParts.length > 0) {
        hasLeadVocals = true;
        const ffArgs: string[] = ['-y', '-f', 'lavfi', '-i', `anullsrc=r=48000:cl=stereo`];
        activeParts.forEach((p) => ffArgs.push('-i', p.file));

        const pitchFilter =
          Math.abs(vocalCfg.pitchShiftRatio - 1) > 0.01
            ? `asetrate=48000*${vocalCfg.pitchShiftRatio.toFixed(2)},aresample=48000,atempo=${(1 / vocalCfg.pitchShiftRatio).toFixed(3)},`
            : '';

        const chains = activeParts
          .map(
            (p, idx) =>
              `[${idx + 1}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,` +
              `${pitchFilter}highpass=f=90,equalizer=f=3000:t=q:w=1.4:g=2.5,` +
              `acompressor=threshold=-16dB:ratio=3:attack=8:release=140,adelay=${p.delayMs}|${p.delayMs}[vp${idx}]`
          )
          .join(';');

        const inputs = `[0:a]atrim=duration=${dsp.durationSec.toFixed(2)}[sil];${activeParts
          .map((_, i) => `[vp${i}]`)
          .join('')}`;
        const okLead = await runFfmpegAsync([
          ...ffArgs,
          '-filter_complex',
          `${chains};${inputs}[sil]amix=inputs=${activeParts.length + 1}:duration=last:normalize=0[leadout]`,
          '-map',
          '[leadout]',
          '-t',
          dsp.durationSec.toFixed(2),
          '-c:a',
          'pcm_s16le',
          '-ar',
          '48000',
          leadStemWav,
        ]);
        if (!okLead || !fs.existsSync(leadStemWav)) {
          hasLeadVocals = false;
        }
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
        `[1:a]asplit=2[vlead][vsc];` +
          `[0:a][vsc]sidechaincompress=threshold=0.025:ratio=3:attack=20:release=250[ducked];` +
          `[ducked][vlead][2:a]amix=inputs=3:weights=1 1.45 0.45:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=7[m]`,
        '-map',
        '[m]',
        '-t',
        dsp.durationSec.toFixed(2),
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
