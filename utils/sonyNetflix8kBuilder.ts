import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { generateProBackingTrack48k, ProSynthPreset } from './proMusicEngine';
import { LUT_COLOR_FILTERS } from './cinema8kRenderer';
import type { VocalSynthFn } from './multiAiOrchestrator';

const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf';

function runFfmpegAsync(args: string[], label: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn('ffmpeg', ['-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
    let errBuf = '';
    child.stderr?.on('data', (c: Buffer) => {
      errBuf += c.toString('utf-8');
      if (errBuf.length > 1800) errBuf = errBuf.slice(-1800);
    });
    child.on('error', () => resolve(false));
    child.on('close', (code) => {
      if (code !== 0) {
        console.warn(`[SonyNetflix8K ffmpeg ${label}] exit ${code}:`, errBuf.slice(-200));
      }
      setTimeout(() => resolve(code === 0), 8);
    });
  });
}

function wrapText(raw: string, maxCols = 36): string {
  const words = String(raw || '').replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxCols) {
      if (cur) lines.push(cur);
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 2).join('\n');
}

function pickCinemaPreset(genre: string): { preset: ProSynthPreset; bpm: number } {
  const g = String(genre || '').toLowerCase();
  if (/action|acción|sci-fi|thriller|horror|mystery/.test(g)) return { preset: 'orchestral', bpm: 108 };
  if (/music|urbano|dembow|reggaeton/.test(g)) return { preset: 'trap_drill', bpm: 128 };
  if (/romance|telenovela|drama|family/.test(g)) return { preset: 'rnb_jazz', bpm: 88 };
  if (/comedy|anime|animation|adventure/.test(g)) return { preset: 'pop_rock', bpm: 118 };
  return { preset: 'orchestral', bpm: 100 };
}

export function pruneRadarMediaDir(mediaDir: string, keepJobs = 2) {
  try {
    if (!fs.existsSync(mediaDir)) return;
    const files = fs
      .readdirSync(mediaDir)
      .map((name) => {
        const full = path.join(mediaDir, name);
        return { name, full, mtime: fs.statSync(full).mtimeMs };
      })
      .sort((a, b) => b.mtime - a.mtime);

    const keepPrefixes = new Set<string>();
    for (const f of files) {
      const m = f.name.match(/^(basa-nf10x-[^_]+)/);
      if (m && keepPrefixes.size < keepJobs) keepPrefixes.add(m[1]);
    }
    for (const f of files) {
      const m = f.name.match(/^(basa-nf10x-[^_]+)/);
      if (!m || !keepPrefixes.has(m[1])) {
        try {
          fs.unlinkSync(f.full);
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore
  }
}

export interface CinemaMasterAssetsResult {
  masterAudioUrl: string;
  trailerVideoUrl: string;
  poster8kUrl: string;
  export8kVideoUrl: string;
  posterDiskPath: string;
  hasNarrationVoice: boolean;
  audioDurationSec: number;
  audioPreset: string;
  agentsUsed: string[];
}

export async function buildCinemaMasterAssets(params: {
  mediaDir: string;
  rootDir: string;
  seriesId: string;
  title: string;
  formatKind: 'serie' | 'pelicula';
  genre: string;
  logline: string;
  dialogueSample: string;
  posterSourceHint?: string;
  synthesizeVocal: VocalSynthFn;
}): Promise<CinemaMasterAssetsResult> {
  fs.mkdirSync(params.mediaDir, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa-sony8k-'));
  const agentsUsed: string[] = [];

  try {
    const { preset, bpm } = pickCinemaPreset(params.genre);
    const clipSec = 16;
    const bars = Math.max(6, Math.ceil((clipSec * bpm) / 240));

    // 1. AGENTE COMPOSITOR 48kHz (Real Orchestral/Hybrid Soundtrack mastered to -14 LUFS)
    const rawScoreWav = path.join(tmpDir, 'score_48k.wav');
    const scoreRes = generateProBackingTrack48k({
      outPath: rawScoreWav,
      preset,
      bpm,
      bars,
    });
    agentsUsed.push(`Agente Compositor 48kHz (${preset} · ${bpm} BPM)`);

    // 2. AGENTE DOBLAJE & LOCUCIÓN IA (Natural Trailer Voiceover)
    const voiceRaw = path.join(tmpDir, 'trailer_voice.mp3');
    const narrationText = `${params.title}. ${params.logline} ${params.dialogueSample}`.replace(/\s+/g, ' ').trim().slice(0, 185);
    const voiced = await params
      .synthesizeVocal(
        narrationText,
        voiceRaw,
        'Warm cinematic Hollywood trailer narrator in Spanish, deep calm realistic tone',
        'es-US',
        'es',
        'Fenrir'
      )
      .catch(() => false);

    if (voiced && fs.existsSync(voiceRaw)) {
      agentsUsed.push('Agente Doblaje & Locución IA (Voz Natural)');
    }

    // Master Soundtrack + Voice with clean ducking -> -14 LUFS Stereo MP3 (compact 128k)
    const masterAudioFile = `${params.seriesId}_audio.mp3`;
    const masterAudioDisk = path.join(params.mediaDir, masterAudioFile);
    const audioOk =
      voiced && fs.existsSync(voiceRaw)
        ? await runFfmpegAsync(
            [
              '-i', rawScoreWav,
              '-i', voiceRaw,
              '-filter_complex',
              `[0:a]volume=0.46,lowpass=f=14000[bed];[1:a]aresample=48000,adelay=500|500,volume=1.18,acompressor=threshold=-16dB:ratio=3:attack=8:release=140[voc];[bed][voc]amix=inputs=2:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]`,
              '-map', '[out]',
              '-t', String(clipSec),
              '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '48000',
              masterAudioDisk,
            ],
            'master_audio_voiced'
          )
        : await runFfmpegAsync(
            [
              '-i', rawScoreWav,
              '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
              '-t', String(clipSec),
              '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '48000',
              masterAudioDisk,
            ],
            'master_audio_score'
          );

    if (audioOk) agentsUsed.push('Masterización IA EBU R128 (-14 LUFS / 48kHz)');

    // 3. AGENTE DIRECTOR DE FOTOGRAFÍA 8K (Bespoke Pollinations Flux Poster -> Local HD fallback)
    const posterFile = `${params.seriesId}_poster.jpg`;
    const posterDisk = path.join(params.mediaDir, posterFile);
    const rawPoster = path.join(tmpDir, 'raw_poster.jpg');
    let gotRemoteImg = false;
    try {
      const imgPrompt = encodeURIComponent(
        `Ultra realistic IMAX 8K movie poster keyframe, ${params.genre}, ${params.title}, cinematic teal and gold volumetric lighting, anamorphic lens flare, human emotion, no text, no watermark`
      );
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 7500);
      const resp = await fetch(
        `https://image.pollinations.ai/prompt/${imgPrompt}?width=768&height=432&nologo=true`,
        { signal: ctrl.signal, headers: { 'User-Agent': 'BasaAudioVision-8K/11' } }
      );
      clearTimeout(timer);
      if (resp.ok && (resp.headers.get('content-type') || '').includes('image')) {
        const buf = Buffer.from(await resp.arrayBuffer());
        if (buf.byteLength > 8000) {
          fs.writeFileSync(rawPoster, buf);
          gotRemoteImg = true;
          agentsUsed.push('Agente Arte 8K (Pollinations Flux Free)');
        }
      }
    } catch {
      gotRemoteImg = false;
    }

    const titleTxtFile = path.join(tmpDir, 'title.txt');
    const hdrTxtFile = path.join(tmpDir, 'hdr.txt');
    fs.writeFileSync(titleTxtFile, wrapText(params.title, 34), 'utf-8');
    fs.writeFileSync(
      hdrTxtFile,
      `BASA STUDIO ${params.formatKind === 'pelicula' ? 'PELÍCULA' : 'SERIE'} 8K ULTRA · SONY/NETFLIX+`,
      'utf-8'
    );

    const localFallback = path.join(
      params.rootDir,
      'src',
      'assets',
      'images',
      'poster_el_forense_film_1796523355870.jpg'
    );
    const imgSrc = gotRemoteImg ? rawPoster : fs.existsSync(localFallback) ? localFallback : '';
    const lut = LUT_COLOR_FILTERS['Hollywood Teal & Gold'];

    if (imgSrc) {
      await runFfmpegAsync(
        [
          '-loop', '1', '-i', imgSrc,
          '-frames:v', '1', '-q:v', '6',
          '-vf',
          `scale=768:432:force_original_aspect_ratio=increase,crop=768:432,${lut},drawbox=x=0:y=ih-108:w=iw:h=108:color=black@0.76:t=fill,drawtext=fontfile=${FONT_MONO}:textfile=${hdrTxtFile}:fontcolor=#48e1eb:fontsize=11:x=22:y=18,drawtext=fontfile=${FONT_BOLD}:textfile=${titleTxtFile}:fontcolor=#FFD700:fontsize=24:x=22:y=h-84`,
          posterDisk,
        ],
        'poster_grade'
      );
      if (!gotRemoteImg) agentsUsed.push('Agente Arte Local Teal & Gold');
    } else {
      await runFfmpegAsync(
        [
          '-f', 'lavfi', '-i', 'color=c=#090b0e:s=768x432:d=1',
          '-frames:v', '1', '-q:v', '6',
          '-vf',
          `drawtext=fontfile=${FONT_MONO}:textfile=${hdrTxtFile}:fontcolor=#48e1eb:fontsize=11:x=22:y=22,drawtext=fontfile=${FONT_BOLD}:textfile=${titleTxtFile}:fontcolor=#FFD700:fontsize=24:x=22:y=(h/2)-20`,
          posterDisk,
        ],
        'poster_fallback'
      );
    }

    // 4. AGENTE EDITOR MOTION TRAILER MP4 (compact 768x432 H.264 + AAC 48kHz -> scalable to 8K UHD on-demand)
    const videoFile = `${params.seriesId}_trailer.mp4`;
    const videoDisk = path.join(params.mediaDir, videoFile);
    const fps = 24;
    const totalFrames = clipSec * fps;
    let videoOk = false;

    if (fs.existsSync(posterDisk) && fs.existsSync(masterAudioDisk)) {
      videoOk = await runFfmpegAsync(
        [
          '-loop', '1', '-i', posterDisk,
          '-i', masterAudioDisk,
          '-t', String(clipSec),
          '-vf', `zoompan=zoom='min(zoom+0.0012,1.14)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=768x432:fps=${fps}`,
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac', '-b:a', '128k',
          '-shortest', '-movflags', '+faststart',
          videoDisk,
        ],
        'trailer_mp4'
      );
      if (videoOk) agentsUsed.push('Agente Editor Motion Trailer MP4 (Listo para Escalado 8K UHD)');
    }

    pruneRadarMediaDir(params.mediaDir, 2);

    return {
      masterAudioUrl: fs.existsSync(masterAudioDisk) ? `/netflix_radar_media/${masterAudioFile}` : '',
      trailerVideoUrl: videoOk && fs.existsSync(videoDisk) ? `/netflix_radar_media/${videoFile}` : '',
      poster8kUrl: `/api/netflix-radar/export/${encodeURIComponent(params.seriesId)}?format=image_8k`,
      export8kVideoUrl: `/api/netflix-radar/export/${encodeURIComponent(params.seriesId)}?format=mp4_8k`,
      posterDiskPath: fs.existsSync(posterDisk) ? `/netflix_radar_media/${posterFile}` : '',
      hasNarrationVoice: Boolean(voiced),
      audioDurationSec: Math.round(scoreRes.durationSec || clipSec),
      audioPreset: preset,
      agentsUsed,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function renderOnDemand8kImageJpg(sourceImgPath: string, outPath: string): Promise<boolean> {
  const lut = LUT_COLOR_FILTERS['Hollywood Teal & Gold'];
  return runFfmpegAsync(
    [
      '-i', sourceImgPath,
      '-vf', `scale=7680:4320:flags=lanczos,${lut}`,
      '-frames:v', '1',
      '-q:v', '4',
      outPath,
    ],
    'export_image_8k'
  );
}

export async function renderOnDemand8kTrailerMp4(sourceVideoOrImg: string, audioPath: string, isVideo: boolean, outPath: string): Promise<boolean> {
  const lut = LUT_COLOR_FILTERS['Hollywood Teal & Gold'];
  const args = isVideo
    ? [
        '-i', sourceVideoOrImg,
        '-t', '10',
        '-vf', `scale=7680:4320:flags=lanczos,${lut}`,
        '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k',
        '-movflags', '+faststart',
        outPath,
      ]
    : [
        '-loop', '1', '-i', sourceVideoOrImg,
        '-i', audioPath,
        '-t', '8',
        '-vf', `scale=7680:4320:flags=lanczos,${lut}`,
        '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k',
        '-shortest', '-movflags', '+faststart',
        outPath,
      ];
  return runFfmpegAsync(args, 'export_video_8k');
}
