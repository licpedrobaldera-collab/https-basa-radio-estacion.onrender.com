import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { CinemaCharacterRow, CinemaProjectRow, CinemaSceneRow } from './cinema8kDb';
import { generateProBackingTrack48k, ProSynthPreset } from './proMusicEngine';

const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_REG = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf';

export type VideoConnectorId = 'builtin_8k' | 'veo' | 'kling' | 'runway' | 'comfyui';

export interface VocalSynthCallback {
  (
    text: string,
    outPath: string,
    vocalStyleDesc: string,
    ttsLang: string,
    shortLang: string,
    voice?: string
  ): Promise<boolean>;
}

export const LUT_COLOR_FILTERS: Record<string, string> = {
  'Hollywood Teal & Gold':
    'eq=contrast=1.12:saturation=1.18:brightness=0.02,colorbalance=rs=-0.04:gs=0.02:bs=0.06:rh=0.08:gh=0.03:bh=-0.04',
  'Noir Dramático':
    'eq=contrast=1.28:saturation=0.25:brightness=-0.03,colorbalance=rs=-0.02:gs=-0.01:bs=0.05',
  'Anime Vibrante':
    'eq=contrast=1.14:saturation=1.40:brightness=0.04',
  'Telenovela Cálida':
    'eq=contrast=1.08:saturation=1.16:brightness=0.03,colorbalance=rs=0.07:gs=0.03:bs=-0.05',
  'Natural IMAX 70mm':
    'eq=contrast=1.08:saturation=1.06',
};

export function getConfiguredConnectors() {
  return [
    {
      id: 'builtin_8k' as VideoConnectorId,
      name: 'BASA Hollywood Render + Lanczos 8K (Integrado)',
      configured: true,
      mode: 'Siempre Activo · 48kHz Audio + FFmpeg H.264/UHD',
    },
    {
      id: 'veo' as VideoConnectorId,
      name: 'Google Veo 3.1 Connector',
      configured: Boolean(process.env.VEO_API_URL),
      mode: process.env.VEO_API_URL ? 'Conectado vía VEO_API_URL' : 'Modo Abierto (fallback motor integrado)',
    },
    {
      id: 'kling' as VideoConnectorId,
      name: 'Kling AI Video Connector',
      configured: Boolean(process.env.KLING_API_URL),
      mode: process.env.KLING_API_URL ? 'Conectado vía KLING_API_URL' : 'Modo Abierto (fallback motor integrado)',
    },
    {
      id: 'runway' as VideoConnectorId,
      name: 'Runway Gen-4 Connector',
      configured: Boolean(process.env.RUNWAY_API_URL),
      mode: process.env.RUNWAY_API_URL ? 'Conectado vía RUNWAY_API_URL' : 'Modo Abierto (fallback motor integrado)',
    },
    {
      id: 'comfyui' as VideoConnectorId,
      name: 'Servidor Local ComfyUI',
      configured: Boolean(process.env.COMFYUI_SERVER_URL),
      mode: process.env.COMFYUI_SERVER_URL ? 'Conectado vía COMFYUI_SERVER_URL' : 'Local Opcional (COMFYUI_SERVER_URL)',
    },
  ];
}

export function runFfmpegAsync(args: string[], label: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', ['-y', ...args], {
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    let stderr = '';
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf-8');
      if (stderr.length > 4000) stderr = stderr.slice(-4000);
    });
    child.on('error', (err) => reject(new Error(`ffmpeg spawn failed (${label}): ${err.message}`)));
    child.on('close', (code) => {
      if (code === 0) {
        setTimeout(resolve, 10);
      } else {
        reject(new Error(`ffmpeg exit ${code} (${label}): ${stderr.slice(-500)}`));
      }
    });
  });
}

function getStylePalette(visualStyle: string): { bg: string; accent: string; subAccent: string } {
  const s = visualStyle.toLowerCase();
  if (s.includes('anime')) return { bg: '#0c1024', accent: '#48e1eb', subAccent: '#ff4f9a' };
  if (s.includes('pixar') || s.includes('3d')) return { bg: '#0e1726', accent: '#fbbf24', subAccent: '#38bdf8' };
  if (s.includes('cartoon') || s.includes('clásico')) return { bg: '#161124', accent: '#f97316', subAccent: '#22d3ee' };
  if (s.includes('telenovela')) return { bg: '#1c1016', accent: '#f59e0b', subAccent: '#fda4af' };
  return { bg: '#090b0e', accent: '#FFD700', subAccent: '#48e1eb' };
}

function resolveRefImageOnDisk(rootDir: string, mediaDir: string, urlOrPath?: string): string | null {
  if (!urlOrPath) return null;
  const clean = urlOrPath.split('?')[0];
  if (clean.startsWith('/cinema8k_media/')) {
    const p = path.join(mediaDir, path.basename(clean));
    if (fs.existsSync(p)) return p;
  }
  const rel = clean.replace(/^\/+/, '');
  const candidates = [
    path.join(rootDir, 'public', rel),
    path.join(rootDir, rel),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function pickMusicPreset(mood: string): ProSynthPreset {
  const m = mood.toLowerCase();
  if (m.includes('dembow') || m.includes('urbano')) return 'dembow';
  if (m.includes('bolero') || m.includes('bachata') || m.includes('piano')) return 'bachata';
  if (m.includes('aventura') || m.includes('mambo') || m.includes('alegre')) return 'pop_rock';
  if (m.includes('tensión') || m.includes('noir') || m.includes('suspenso')) return 'trap_drill';
  return 'orchestral';
}

function wrapText(text: string, maxCols = 48): string {
  const words = String(text || '').trim().split(/\s+/);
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
  return lines.slice(0, 3).join('\n');
}

export async function generateStoryboardFramePng(params: {
  rootDir: string;
  mediaDir: string;
  project: CinemaProjectRow;
  scene: CinemaSceneRow;
  speakerChar?: CinemaCharacterRow | null;
}): Promise<string> {
  const { rootDir, mediaDir, project, scene, speakerChar } = params;
  const isVertical = project.aspectRatio === '9:16';
  const width = isVertical ? 540 : 960;
  const height = isVertical ? 960 : 540;
  const palette = getStylePalette(project.visualStyle);

  const stamp = `${project.id}_${scene.id}_${Date.now()}`;
  const outFilename = `sb_${stamp}.jpg`;
  const outDiskPath = path.join(mediaDir, outFilename);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa8k-sb-'));
  try {
    const headerTxt = path.join(tmpDir, 'hdr.txt');
    const techTxt = path.join(tmpDir, 'tech.txt');
    const promptTxt = path.join(tmpDir, 'prompt.txt');
    const dlgTxt = path.join(tmpDir, 'dlg.txt');

    fs.writeFileSync(
      headerTxt,
      `BASA HOLLYWOOD ULTRA 8K · CAP ${scene.chapterNum} TOMA ${scene.shotOrder} · ${project.formatType.toUpperCase()}`,
      'utf-8'
    );
    fs.writeFileSync(
      techTxt,
      `${scene.cameraLens} · ${scene.cameraMove} · ${scene.lighting}\n${scene.location} · Style: ${project.visualStyle} · Seed: ${speakerChar?.seedLock || 777100}`,
      'utf-8'
    );
    fs.writeFileSync(promptTxt, wrapText(scene.visualPrompt || scene.title, isVertical ? 34 : 58), 'utf-8');
    fs.writeFileSync(
      dlgTxt,
      wrapText(`${scene.speakerName.toUpperCase()}: "${scene.dialogue || '...'}"`, isVertical ? 34 : 56),
      'utf-8'
    );

    const refImage =
      resolveRefImageOnDisk(rootDir, mediaDir, speakerChar?.refImagePath) ||
      resolveRefImageOnDisk(rootDir, mediaDir, '/src/assets/images/poster_el_forense_film_1796523355870.jpg');

    const lutFilter = LUT_COLOR_FILTERS[project.lutProfile] || LUT_COLOR_FILTERS['Hollywood Teal & Gold'];
    const args: string[] = [];

    if (refImage) {
      args.push('-loop', '1', '-i', refImage);
    } else {
      args.push('-f', 'lavfi', '-i', `color=c=${palette.bg}:s=${width}x${height}:d=1`);
    }

    const baseScaleFilter = refImage
      ? `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},${lutFilter},eq=brightness=-0.12`
      : `format=yuv420p,${lutFilter}`;

    const filterChain = [
      baseScaleFilter,
      `drawbox=x=0:y=0:w=iw:h=52:color=black@0.78:t=fill`,
      `drawbox=x=0:y=ih-135:w=iw:h=135:color=black@0.82:t=fill`,
      `drawbox=x=18:y=16:w=iw-36:h=ih-32:color=${palette.accent}@0.55:t=2`,
      `drawtext=fontfile=${FONT_MONO}:textfile=${headerTxt}:fontcolor=${palette.accent}:fontsize=14:x=28:y=20`,
      `drawtext=fontfile=${FONT_REG}:textfile=${techTxt}:fontcolor=${palette.subAccent}:fontsize=13:x=28:y=62`,
      `drawtext=fontfile=${FONT_BOLD}:textfile=${promptTxt}:fontcolor=white:fontsize=${isVertical ? 18 : 22}:x=28:y=(h/2)-40:box=1:boxcolor=black@0.55:boxborderw=10`,
      `drawtext=fontfile=${FONT_BOLD}:textfile=${dlgTxt}:fontcolor=${palette.accent}:fontsize=16:x=28:y=h-108`,
    ].join(',');

    args.push('-frames:v', '1', '-q:v', '6', '-vf', filterChain, outDiskPath);
    await runFfmpegAsync(args, 'storyboard_jpg');

    return `/cinema8k_media/${outFilename}`;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function tryExternalVideoConnector(params: {
  connector: VideoConnectorId;
  prompt: string;
  durationSec: number;
  aspectRatio: '16:9' | '9:16';
  outMp4Path: string;
}): Promise<boolean> {
  const { connector, prompt, durationSec, aspectRatio, outMp4Path } = params;
  let endpoint = '';
  let token = '';
  if (connector === 'veo') {
    endpoint = process.env.VEO_API_URL || '';
    token = process.env.VEO_API_KEY || '';
  } else if (connector === 'kling') {
    endpoint = process.env.KLING_API_URL || '';
    token = process.env.KLING_API_KEY || '';
  } else if (connector === 'runway') {
    endpoint = process.env.RUNWAY_API_URL || '';
    token = process.env.RUNWAY_API_KEY || '';
  } else if (connector === 'comfyui') {
    endpoint = process.env.COMFYUI_SERVER_URL || '';
  }
  if (!endpoint) return false;

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15_000);
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ prompt, durationSec, aspectRatio }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!resp.ok) return false;
    const cType = resp.headers.get('content-type') || '';
    if (cType.includes('video/')) {
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.byteLength > 10_000) {
        fs.writeFileSync(outMp4Path, buf);
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

export async function renderSceneClipMp4(params: {
  rootDir: string;
  mediaDir: string;
  project: CinemaProjectRow;
  scene: CinemaSceneRow;
  speakerChar?: CinemaCharacterRow | null;
  connector?: VideoConnectorId;
  synthesizeVocal?: VocalSynthCallback;
}): Promise<{ storyboardUrl: string; clipUrl: string; audioUrl: string; engineUsed: string }> {
  const {
    rootDir,
    mediaDir,
    project,
    scene,
    speakerChar,
    connector = 'builtin_8k',
    synthesizeVocal,
  } = params;

  const durationSec = Math.max(3, Math.min(12, Number(scene.durationSec) || 4));
  const fps = 24;
  const isVertical = project.aspectRatio === '9:16';
  const width = isVertical ? 432 : 768;
  const height = isVertical ? 768 : 432;
  const palette = getStylePalette(project.visualStyle);

  // 1. Always refresh storyboard PNG
  const storyboardUrl = await generateStoryboardFramePng({
    rootDir,
    mediaDir,
    project,
    scene,
    speakerChar,
  });
  const sbDiskPath = path.join(mediaDir, path.basename(storyboardUrl));

  const stamp = `${project.id}_${scene.id}_${Date.now()}`;
  const audioFilename = `aud_${stamp}.mp3`;
  const audioDiskPath = path.join(mediaDir, audioFilename);
  const clipFilename = `clip_${stamp}.mp4`;
  const clipDiskPath = path.join(mediaDir, clipFilename);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa8k-clip-'));
  let engineUsed = 'BASA Hollywood Built-In 8K Engine';

  try {
    // 2. Synthesize Incidental Music Bed + Optional Dialogue Dubbing
    const musicWavPath = path.join(tmpDir, 'music.wav');
    const vocalWavPath = path.join(tmpDir, 'vocal.wav');
    const preset = pickMusicPreset(scene.musicMood);

    const bpm = preset === 'dembow' ? 126 : preset === 'bachata' ? 124 : 96;
    const bars = Math.max(2, Math.ceil((durationSec * bpm) / 240));
    generateProBackingTrack48k({
      outPath: musicWavPath,
      preset,
      bpm,
      bars,
    });

    let hasVocal = false;
    if (synthesizeVocal && scene.dialogue.trim()) {
      const lang = (project.dubbingLanguage || 'es').slice(0, 2).toLowerCase();
      const ttsLang = lang === 'en' ? 'en-US' : lang === 'fr' ? 'fr-FR' : lang === 'pt' ? 'pt-BR' : 'es-ES';
      const voice =
        speakerChar?.voiceProfile?.toLowerCase().includes('femen') ||
        speakerChar?.voiceProfile?.toLowerCase().includes('sopran')
          ? 'Aoede'
          : 'Fenrir';
      hasVocal = await synthesizeVocal(
        scene.dialogue.trim().slice(0, 180),
        vocalWavPath,
        `${scene.vocalEmotion} cinematic acting`,
        ttsLang,
        lang,
        voice
      ).catch(() => false);
    }

    if (hasVocal && fs.existsSync(vocalWavPath)) {
      await runFfmpegAsync(
        [
          '-i',
          musicWavPath,
          '-i',
          vocalWavPath,
          '-filter_complex',
          `[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS,volume=0.35,apad[bg];[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS,volume=1.35,apad[v];[bg][v]amix=inputs=2:duration=first:normalize=0,atrim=0:${durationSec},loudnorm=I=-14:TP=-1.5:LRA=11[out]`,
          '-map',
          '[out]',
          '-ar',
          '48000',
          '-ac',
          '2',
          '-b:a',
          '192k',
          audioDiskPath,
        ],
        'scene_audio_mix'
      );
    } else {
      await runFfmpegAsync(
        [
          '-i',
          musicWavPath,
          '-af',
          `atrim=0:${durationSec},loudnorm=I=-14:TP=-1.5:LRA=11`,
          '-ar',
          '48000',
          '-ac',
          '2',
          '-b:a',
          '192k',
          audioDiskPath,
        ],
        'scene_audio_music'
      );
    }

    // 3. Check Optional External Video Connector
    const rawExternalMp4 = path.join(tmpDir, 'external.mp4');
    const externalOk =
      connector !== 'builtin_8k'
        ? await tryExternalVideoConnector({
            connector,
            prompt: `${project.visualStyle}, ${scene.cameraLens}, ${scene.cameraMove}, ${scene.visualPrompt}`,
            durationSec,
            aspectRatio: project.aspectRatio,
            outMp4Path: rawExternalMp4,
          })
        : false;

    if (externalOk && fs.existsSync(rawExternalMp4)) {
      engineUsed = `External Connector (${connector.toUpperCase()}) + 48kHz Audio Master`;
      await runFfmpegAsync(
        [
          '-i',
          rawExternalMp4,
          '-i',
          audioDiskPath,
          '-map',
          '0:v:0',
          '-map',
          '1:a:0',
          '-vf',
          `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '23',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '160k',
          '-t',
          String(durationSec),
          '-movflags',
          '+faststart',
          clipDiskPath,
        ],
        'scene_ext_mux'
      );
    } else {
      // Built-in Hollywood Motion Render (zoompan + LUT + LipSync HUD + Subtitles)
      const badgeTxt = path.join(tmpDir, 'badge.txt');
      fs.writeFileSync(
        badgeTxt,
        `REC 8K MASTER · ${scene.cameraMove.toUpperCase()} · LIP-SYNC: ${speakerChar?.name || scene.speakerName}`,
        'utf-8'
      );

      const moveLower = scene.cameraMove.toLowerCase();
      const totalFrames = Math.max(48, Math.round(durationSec * fps));
      let zoomExpr = `zoom='min(zoom+0.0018,1.18)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'`;
      if (moveLower.includes('pan') || moveLower.includes('travelling')) {
        zoomExpr = `zoom='1.14':x='min((on/${totalFrames})*(iw-iw/zoom),iw-iw/zoom)':y='ih/2-(ih/zoom/2)'`;
      } else if (moveLower.includes('drone') || moveLower.includes('orbit')) {
        zoomExpr = `zoom='1.16-0.001*on':x='(iw-iw/zoom)/2+sin(on*0.08)*18':y='(ih-ih/zoom)/2'`;
      }

      const vf = [
        `zoompan=${zoomExpr}:d=${totalFrames}:s=${width}x${height}:fps=${fps}`,
        `drawtext=fontfile=${FONT_MONO}:textfile=${badgeTxt}:fontcolor=${palette.subAccent}:fontsize=12:x=24:y=h-26:box=1:boxcolor=black@0.65:boxborderw=4`,
      ].join(',');

      await runFfmpegAsync(
        [
          '-loop',
          '1',
          '-i',
          sbDiskPath,
          '-i',
          audioDiskPath,
          '-vf',
          vf,
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-crf',
          '25',
          '-pix_fmt',
          'yuv420p',
          '-c:a',
          'aac',
          '-b:a',
          '128k',
          '-shortest',
          '-movflags',
          '+faststart',
          clipDiskPath,
        ],
        'scene_clip_render'
      );
    }

    return {
      storyboardUrl,
      clipUrl: `/cinema8k_media/${clipFilename}`,
      audioUrl: `/cinema8k_media/${audioFilename}`,
      engineUsed,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function assembleProjectTimelineMp4(params: {
  mediaDir: string;
  project: CinemaProjectRow;
  scenes: CinemaSceneRow[];
  quality: 'mp4' | 'mp4_4k' | 'mp4_8k';
}): Promise<{ outPath: string; tmpDirToCleanup: string; filename: string }> {
  const { mediaDir, project, scenes, quality } = params;
  const clipFiles = scenes
    .map((s) => (s.clipPath ? path.join(mediaDir, path.basename(s.clipPath)) : ''))
    .filter((p) => p && fs.existsSync(p));

  if (clipFiles.length === 0) {
    throw new Error('No hay tomas renderizadas todavía. Renderiza al menos 1 toma para exportar la película.');
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa8k-export-'));
  const concatListPath = path.join(tmpDir, 'concat.txt');
  const lines = clipFiles.map((f) => `file '${f.replace(/'/g, "'\\''")}'`);
  fs.writeFileSync(concatListPath, lines.join('\n'), 'utf-8');

  const isVertical = project.aspectRatio === '9:16';
  let targetW = isVertical ? 720 : 1280;
  let targetH = isVertical ? 1280 : 720;
  let suffix = 'HD';
  if (quality === 'mp4_4k') {
    targetW = isVertical ? 2160 : 3840;
    targetH = isVertical ? 3840 : 2160;
    suffix = '4K_UHD';
  } else if (quality === 'mp4_8k') {
    targetW = isVertical ? 4320 : 7680;
    targetH = isVertical ? 7680 : 4320;
    suffix = '8K_UHD_7680x4320';
  }

  const safeTitle = (project.title || 'BASA_PRODUCCION')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 36);
  const filename = `${safeTitle}_${suffix}.mp4`;
  const outPath = path.join(tmpDir, filename);

  const mergedTmp = path.join(tmpDir, 'merged_base.mp4');
  await runFfmpegAsync(
    [
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatListPath,
      '-c',
      'copy',
      mergedTmp,
    ],
    'concat_timeline'
  );

  // Upscale cleanly using Lanczos (4K/8K on-demand into os.tmpdir so zero bloat in workspace)
  const lutFilter = LUT_COLOR_FILTERS[project.lutProfile] || LUT_COLOR_FILTERS['Hollywood Teal & Gold'];
  await runFfmpegAsync(
    [
      '-i',
      mergedTmp,
      '-vf',
      `scale=${targetW}:${targetH}:flags=lanczos,${lutFilter}`,
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      quality === 'mp4_8k' ? '26' : '22',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      outPath,
    ],
    `export_${suffix}`
  );

  return { outPath, tmpDirToCleanup: tmpDir, filename };
}

function fmtSrtTime(totalSec: number): string {
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = Math.floor(totalSec % 60);
  const ms = Math.round((totalSec - Math.floor(totalSec)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function buildProjectSrt(scenes: CinemaSceneRow[]): string {
  let cursor = 0;
  return scenes
    .map((s, idx) => {
      const dur = Math.max(2, Number(s.durationSec) || 4);
      const start = fmtSrtTime(cursor);
      const end = fmtSrtTime(cursor + dur);
      cursor += dur;
      return `${idx + 1}\n${start} --> ${end}\n[${s.speakerName}] ${s.dialogue || s.title}\n`;
    })
    .join('\n');
}

export function buildProjectScriptTxt(
  project: CinemaProjectRow,
  characters: CinemaCharacterRow[],
  scenes: CinemaSceneRow[]
): string {
  const charLines = characters
    .map(
      (c) =>
        `- ${c.name} (${c.role}) | SeedLock: ${c.seedLock}\n  Rasgos: ${c.appearance}\n  Vestuario: ${c.wardrobe}\n  Voz: ${c.voiceProfile}`
    )
    .join('\n');

  const sceneLines = scenes
    .map(
      (s) =>
        `\n[CAP ${s.chapterNum} · TOMA ${s.shotOrder}] ${s.title.toUpperCase()} (${s.durationSec}s)\n` +
        `LOCACIÓN: ${s.location} | ÓPTICA: ${s.cameraLens} | MOVIMIENTO: ${s.cameraMove}\n` +
        `ILUMINACIÓN: ${s.lighting} | VFX: ${s.environmentFx}\n` +
        `MÚSICA: ${s.musicMood} | FOLEY: ${s.foleyFx}\n` +
        `PROMPT VISUAL: ${s.visualPrompt}\n` +
        `${s.speakerName.toUpperCase()} (${s.vocalEmotion}): "${s.dialogue}"\n`
    )
    .join('\n--------------------------------------------------\n');

  return `====================================================================
GUION TÉCNICO OFICIAL Y BIBLIA DE PRODUCCIÓN 8K
BASA AUDIO VISIÓN INTERNACIONAL · ESTUDIO CINEMATOGRÁFICO
PROYECTO: ${project.title}
FORMATO: ${project.formatType} | ESTILO: ${project.visualStyle}
FORMATO ASPECTO: ${project.aspectRatio} | RESOLUCIÓN: ${project.targetResolution} (${project.fps} FPS)
LUT COLOR: ${project.lutProfile} | IDIOMA DOBLAJE: ${project.dubbingLanguage.toUpperCase()}
LÍNEA DE PRODUCCIÓN ASIGNADA: ESTUDIO ${project.studioLine}
====================================================================

SINOPSIS GENERAL:
${project.synopsis}

BIBLIA DE REPARTO (CHARACTER LOCK):
${charLines}

DESGLOSE PLANO POR PLANO (${scenes.length} TOMAS):
${sceneLines}
====================================================================
© 2026 Lic. Pedro Baldera · El Forense de la Música — BASA AUDIO VISIÓN INTERNACIONAL.
`;
}
