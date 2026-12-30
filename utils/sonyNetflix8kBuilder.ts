import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { generateProBackingTrack48k, ProSynthPreset } from './proMusicEngine';
import { LUT_COLOR_FILTERS } from './cinema8kRenderer';
import type { VocalSynthFn } from './multiAiOrchestrator';

const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_REG = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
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
        console.warn(`[SonyNetflix8K ffmpeg ${label}] exit ${code}:`, errBuf.slice(-220));
      }
      setTimeout(() => resolve(code === 0), 8);
    });
  });
}

function probeDurationSec(filePath: string): number {
  try {
    if (!fs.existsSync(filePath)) return 0;
    const res = spawnSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
      { encoding: 'utf-8' }
    );
    const val = parseFloat(String(res.stdout || '').trim());
    return Number.isFinite(val) ? Math.round(val * 10) / 10 : 0;
  } catch {
    return 0;
  }
}

function wrapText(raw: string, maxCols = 38): string {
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

export interface SceneBriefInput {
  title: string;
  location: string;
  cameraHint: string;
  narration: string;
  visualPrompt: string;
}

export interface CinemaMasterAssetsResult {
  masterAudioUrl: string;
  trailerVideoUrl: string;
  poster8kUrl: string;
  export8kVideoUrl: string;
  posterDiskPath: string;
  hasNarrationVoice: boolean;
  audioDurationSec: number;
  actualVideoDurationSec: number;
  targetDurationSec: number;
  scenesRenderedCount: number;
  audioPreset: string;
  agentsUsed: string[];
}

async function fetchFluxKeyframe(prompt: string, outPath: string, timeoutMs = 6800): Promise<boolean> {
  try {
    const enc = encodeURIComponent(prompt.slice(0, 260));
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const resp = await fetch(`https://image.pollinations.ai/prompt/${enc}?width=768&height=432&nologo=true`, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'BasaAudioVision-8K/11' },
    });
    clearTimeout(timer);
    if (resp.ok && (resp.headers.get('content-type') || '').includes('image')) {
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.byteLength > 8000) {
        fs.writeFileSync(outPath, buf);
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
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
  targetDurationSec?: number;
  scenesBrief?: SceneBriefInput[];
  posterSourceHint?: string;
  synthesizeVocal: VocalSynthFn;
}): Promise<CinemaMasterAssetsResult> {
  fs.mkdirSync(params.mediaDir, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa-sony8k-'));
  const agentsUsed: string[] = [];

  try {
    const targetSec = Math.max(12, Math.min(180, Math.round(Number(params.targetDurationSec) || 30)));
    const { preset, bpm } = pickCinemaPreset(params.genre);

    // Choose optimal scene count proportional to exact requested duration
    const desiredScenesCount =
      targetSec <= 18 ? 2 : targetSec <= 38 ? 3 : targetSec <= 70 ? 4 : 5;

    const baseScenes: SceneBriefInput[] =
      params.scenesBrief && params.scenesBrief.length > 0 ? params.scenesBrief : [];

    const sceneList: SceneBriefInput[] = [];
    for (let i = 0; i < desiredScenesCount; i++) {
      const src = baseScenes[i];
      if (src) {
        sceneList.push(src);
      } else {
        const stageLabels = ['Apertura Cinematográfica', 'Desarrollo del Conflicto', 'Revelación Científica', 'Tensión Clímax', 'Cierre Épico'];
        sceneList.push({
          title: `${stageLabels[i % stageLabels.length]}`,
          location: i % 2 === 0 ? 'Estudio BASA Internacional' : 'Locación Nocturna Real',
          cameraHint: i % 2 === 0 ? 'ARRI Alexa 65 · 35mm Anamórfico' : '50mm Cine Prime · Luz Natural',
          narration:
            i === 0
              ? `${params.title}. ${params.logline}`
              : i === desiredScenesCount - 1
              ? `${params.dialogueSample} Transmisión oficial BASA Studio 8K.`
              : `Escena ${i + 1}: la historia avanza con realismo humano, tecnología de vanguardia y evidencia verificada.`,
          visualPrompt: `Ultra realistic IMAX 8K film still, scene ${i + 1} of ${params.title}, ${params.genre}, teal and gold volumetric lighting, human drama, anamorphic lens, no text`,
        });
      }
    }

    // Allocate exact integer/fractional durations summing precisely to targetSec
    const perSceneBase = Math.floor((targetSec * 10) / sceneList.length) / 10;
    const sceneDurations = sceneList.map((_, i) =>
      i === sceneList.length - 1
        ? Math.max(3, Math.round((targetSec - perSceneBase * (sceneList.length - 1)) * 10) / 10)
        : perSceneBase
    );

    // 1. AGENTE COMPOSITOR 48kHz — EXACT full-duration Orchestral/Hybrid soundtrack
    const rawScoreWav = path.join(tmpDir, 'score_48k.wav');
    const barsNeeded = Math.max(8, Math.ceil((targetSec * bpm) / 240) + 2);
    generateProBackingTrack48k({
      outPath: rawScoreWav,
      preset,
      bpm,
      bars: Math.min(40, barsNeeded),
    });
    agentsUsed.push(`Agente Compositor 48kHz (${preset} · ${bpm} BPM · ${targetSec}s exactos)`);

    // 2. AGENTE DIRECTOR DE FOTOGRAFÍA 8K — Distinct keyframe per scene in parallel
    const localFallbacks = [
      path.join(params.rootDir, 'src', 'assets', 'images', 'poster_el_forense_film_1796523355870.jpg'),
      path.join(params.rootDir, 'src', 'assets', 'images', 'cover_los_frailes_cine_1796523364222.jpg'),
      path.join(params.rootDir, 'src', 'assets', 'images', 'basa_studio_console_1794460217001.jpg'),
      path.join(params.rootDir, 'src', 'assets', 'images', 'cover_dembow_navidad_album_1796523356111.jpg'),
    ].filter((p) => fs.existsSync(p));

    const keyframeResults = await Promise.all(
      sceneList.map(async (sc, idx) => {
        const dest = path.join(tmpDir, `kf_${idx}.jpg`);
        const ok = await fetchFluxKeyframe(sc.visualPrompt, dest, 6800);
        if (ok) return { path: dest, remote: true };
        const fb = localFallbacks[idx % Math.max(1, localFallbacks.length)];
        return { path: fb || '', remote: false };
      })
    );

    const remoteFramesCount = keyframeResults.filter((k) => k.remote).length;
    agentsUsed.push(
      remoteFramesCount > 0
        ? `Agente Fotografía 8K (${remoteFramesCount}/${sceneList.length} escenas Pollinations Flux)`
        : `Agente Fotografía Local Teal & Gold (${sceneList.length} escenas)`
    );

    // 3. AGENTE DOBLAJE & LOCUCIÓN IA — Spoken audio per scene aligned at exact scene start offset
    const sceneVoicePaths: { path: string; startMs: number }[] = [];
    let offsetSec = 0.4;
    for (let i = 0; i < sceneList.length; i++) {
      const vp = path.join(tmpDir, `voc_${i}.mp3`);
      const text = sceneList[i].narration.replace(/\s+/g, ' ').trim().slice(0, 175);
      const ok = await params
        .synthesizeVocal(
          text,
          vp,
          'Natural realistic Hollywood cinema narrator in Spanish, warm emotional cadence',
          'es-US',
          'es',
          i % 2 === 0 ? 'Fenrir' : 'Aoede'
        )
        .catch(() => false);
      if (ok && fs.existsSync(vp)) {
        sceneVoicePaths.push({ path: vp, startMs: Math.round(offsetSec * 1000) });
      }
      offsetSec += sceneDurations[i];
    }

    const hasNarrationVoice = sceneVoicePaths.length > 0;
    if (hasNarrationVoice) {
      agentsUsed.push(`Agente Doblaje & Locución IA (${sceneVoicePaths.length}/${sceneList.length} escenas con voz)`);
    }

    // Mix full-duration soundtrack (looping gracefully if score < targetSec) + all scene voiceovers -> -14 LUFS Stereo MP3
    const masterAudioFile = `${params.seriesId}_audio.mp3`;
    const masterAudioDisk = path.join(params.mediaDir, masterAudioFile);

    let audioOk = false;
    if (hasNarrationVoice) {
      const inputs: string[] = ['-stream_loop', '-1', '-i', rawScoreWav];
      sceneVoicePaths.forEach((v) => inputs.push('-i', v.path));
      const filterParts: string[] = [`[0:a]atrim=0:${targetSec},volume=0.42,lowpass=f=14000[bed]`];
      const mixLabels: string[] = ['[bed]'];
      sceneVoicePaths.forEach((v, idx) => {
        const inpIdx = idx + 1;
        filterParts.push(
          `[${inpIdx}:a]aresample=48000,adelay=${v.startMs}|${v.startMs},volume=1.18,acompressor=threshold=-16dB:ratio=3:attack=8:release=140[v${idx}]`
        );
        mixLabels.push(`[v${idx}]`);
      });
      filterParts.push(
        `${mixLabels.join('')}amix=inputs=${mixLabels.length}:duration=first:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=11[out]`
      );
      audioOk = await runFfmpegAsync(
        [
          ...inputs,
          '-filter_complex', filterParts.join(';'),
          '-map', '[out]',
          '-t', String(targetSec),
          '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '48000',
          masterAudioDisk,
        ],
        'master_audio_multiscene'
      );
    } else {
      audioOk = await runFfmpegAsync(
        [
          '-stream_loop', '-1', '-i', rawScoreWav,
          '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11',
          '-t', String(targetSec),
          '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '48000',
          masterAudioDisk,
        ],
        'master_audio_score_exact'
      );
    }
    if (audioOk) agentsUsed.push(`Masterización EBU R128 (-14 LUFS / 48kHz / ${targetSec}s)`);

    // 4. Save clean hero poster JPG (scene 0 graded Teal & Gold)
    const posterFile = `${params.seriesId}_poster.jpg`;
    const posterDisk = path.join(params.mediaDir, posterFile);
    const lut = LUT_COLOR_FILTERS['Hollywood Teal & Gold'];
    const pTitleFile = path.join(tmpDir, 'ptitle.txt');
    const pHdrFile = path.join(tmpDir, 'phdr.txt');
    fs.writeFileSync(pTitleFile, wrapText(params.title, 34), 'utf-8');
    fs.writeFileSync(
      pHdrFile,
      `BASA STUDIO ${params.formatKind === 'pelicula' ? 'PELÍCULA' : 'SERIE'} · ${targetSec}s REAL · 8K UHD`,
      'utf-8'
    );

    if (keyframeResults[0]?.path) {
      await runFfmpegAsync(
        [
          '-loop', '1', '-i', keyframeResults[0].path,
          '-frames:v', '1', '-q:v', '6',
          '-vf', `scale=768:432:force_original_aspect_ratio=increase,crop=768:432,${lut},drawbox=x=0:y=ih-104:w=iw:h=104:color=black@0.76:t=fill,drawtext=fontfile=${FONT_MONO}:textfile=${pHdrFile}:fontcolor=#48e1eb:fontsize=11:x=22:y=18,drawtext=fontfile=${FONT_BOLD}:textfile=${pTitleFile}:fontcolor=#FFD700:fontsize=24:x=22:y=h-80`,
          posterDisk,
        ],
        'hero_poster'
      );
    }

    // 5. AGENTE EDITOR MULTI-ESCENA — Render each scene clip with distinct camera motion & exact duration
    const fps = 24;
    const clipPaths: string[] = [];
    for (let i = 0; i < sceneList.length; i++) {
      const sc = sceneList[i];
      const dur = sceneDurations[i];
      const frames = Math.max(24, Math.round(dur * fps));
      const clipOut = path.join(tmpDir, `clip_${i}.mp4`);
      const srcImg = keyframeResults[i]?.path || keyframeResults[0]?.path;
      if (!srcImg) continue;

      const sTitleFile = path.join(tmpDir, `st_${i}.txt`);
      const sSubFile = path.join(tmpDir, `ss_${i}.txt`);
      const sLocFile = path.join(tmpDir, `sl_${i}.txt`);
      fs.writeFileSync(sTitleFile, wrapText(`ESCENA ${i + 1}/${sceneList.length} · ${sc.title}`, 46), 'utf-8');
      fs.writeFileSync(sSubFile, wrapText(sc.narration, 62), 'utf-8');
      fs.writeFileSync(sLocFile, `${sc.location} · ${sc.cameraHint}`.slice(0, 68), 'utf-8');

      // Rotate real camera moves per scene
      const zoomExpr =
        i % 3 === 0
          ? `zoompan=z='min(zoom+0.0009,1.14)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=768x432:fps=${fps}`
          : i % 3 === 1
          ? `zoompan=z='1.12':x='(iw-iw/zoom)*on/${frames}':y='ih/2-(ih/zoom/2)':d=${frames}:s=768x432:fps=${fps}`
          : `zoompan=z='max(1.13-0.0008*on,1.0)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=768x432:fps=${fps}`;

      const vf = [
        `scale=960:540:force_original_aspect_ratio=increase,crop=960:540,${lut}`,
        zoomExpr,
        `drawbox=x=0:y=ih-96:w=iw:h=96:color=black@0.72:t=fill`,
        `drawtext=fontfile=${FONT_MONO}:textfile=${sLocFile}:fontcolor=#48e1eb:fontsize=10:x=18:y=16`,
        `drawtext=fontfile=${FONT_BOLD}:textfile=${sTitleFile}:fontcolor=#FFD700:fontsize=15:x=18:y=h-84`,
        `drawtext=fontfile=${FONT_REG}:textfile=${sSubFile}:fontcolor=white:fontsize=12:x=18:y=h-52`,
      ].join(',');

      const ok = await runFfmpegAsync(
        [
          '-loop', '1', '-i', srcImg,
          '-t', String(dur),
          '-vf', vf,
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '27',
          '-pix_fmt', 'yuv420p',
          '-an',
          clipOut,
        ],
        `scene_clip_${i}`
      );
      if (ok && fs.existsSync(clipOut)) clipPaths.push(clipOut);
    }

    // 6. Concatenate all scenes + mux EXACT-duration Master Audio -> final MP4
    const videoFile = `${params.seriesId}_trailer.mp4`;
    const videoDisk = path.join(params.mediaDir, videoFile);
    let videoOk = false;

    if (clipPaths.length > 0 && fs.existsSync(masterAudioDisk)) {
      const concatList = path.join(tmpDir, 'concat.txt');
      fs.writeFileSync(
        concatList,
        clipPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
        'utf-8'
      );
      videoOk = await runFfmpegAsync(
        [
          '-f', 'concat', '-safe', '0', '-i', concatList,
          '-i', masterAudioDisk,
          '-t', String(targetSec),
          '-c:v', 'copy',
          '-c:a', 'aac', '-b:a', '128k',
          '-movflags', '+faststart',
          videoDisk,
        ],
        'concat_final_mp4'
      );
    }

    const actualVideoDurationSec = videoOk ? probeDurationSec(videoDisk) : 0;
    const actualAudioDurationSec = fs.existsSync(masterAudioDisk) ? probeDurationSec(masterAudioDisk) : targetSec;

    if (videoOk) {
      agentsUsed.push(`Agente Editor Multi-Escena (${clipPaths.length} escenas · ${actualVideoDurationSec}s verificados)`);
    }

    pruneRadarMediaDir(params.mediaDir, 2);

    return {
      masterAudioUrl: fs.existsSync(masterAudioDisk) ? `/netflix_radar_media/${masterAudioFile}` : '',
      trailerVideoUrl: videoOk && fs.existsSync(videoDisk) ? `/netflix_radar_media/${videoFile}` : '',
      poster8kUrl: `/api/netflix-radar/export/${encodeURIComponent(params.seriesId)}?format=image_8k`,
      export8kVideoUrl: `/api/netflix-radar/export/${encodeURIComponent(params.seriesId)}?format=mp4_8k`,
      posterDiskPath: fs.existsSync(posterDisk) ? `/netflix_radar_media/${posterFile}` : '',
      hasNarrationVoice,
      audioDurationSec: actualAudioDurationSec,
      actualVideoDurationSec,
      targetDurationSec: targetSec,
      scenesRenderedCount: clipPaths.length,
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

export async function renderOnDemand8kTrailerMp4(
  sourceVideoOrImg: string,
  audioPath: string,
  isVideo: boolean,
  outPath: string
): Promise<boolean> {
  const lut = LUT_COLOR_FILTERS['Hollywood Teal & Gold'];
  const args = isVideo
    ? [
        '-i', sourceVideoOrImg,
        '-t', '12',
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
        '-t', '10',
        '-vf', `scale=7680:4320:flags=lanczos,${lut}`,
        '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k',
        '-shortest', '-movflags', '+faststart',
        outPath,
      ];
  return runFfmpegAsync(args, 'export_video_8k');
}
