import { spawnSync, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

export interface RenderSceneInput {
  clipType?: 'image' | 'video';
  imageUrl?: string;
  imageDataUrl?: string;
  videoUrl?: string;
  videoDataUrl?: string;
  trimStartSec?: number;
  trimEndSec?: number;
  motion?: 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'ken_burns' | 'static';
  transition?: 'fade' | 'slideleft' | 'wipeleft' | 'dissolve';
  caption?: string;
  badge?: string;
  durationSec?: number;
}

export interface RenderNarratedVideoInput {
  rootDir: string;
  title: string;
  subtitle?: string;
  aspect: '16:9' | '9:16';
  scenes: RenderSceneInput[];
  narrationAudioUrl?: string;
  narrationAudioDataUrl?: string;
  includeEmotionalMusic?: boolean;
  burnSubtitles?: boolean;
  closingQuote?: string;
}

const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_REG = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_SERIF = '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf';

function runFfmpeg(args: string[], label: string) {
  const res = spawnSync('ffmpeg', ['-y', ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf-8',
  });
  if (res.status !== 0) {
    throw new Error(`ffmpeg error (${label}): ${res.stderr.slice(-600)}`);
  }
}

function getMediaDurationSec(filePath: string): number {
  try {
    const out = execFileSync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ])
      .toString()
      .trim();
    const val = parseFloat(out);
    return Number.isFinite(val) && val > 0.5 ? val : 8;
  } catch {
    return 8;
  }
}

function getImageDimensions(filePath: string): { width: number; height: number } {
  try {
    const out = execFileSync('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height',
      '-of',
      'csv=s=x:p=0',
      filePath,
    ])
      .toString()
      .trim();
    const [w, h] = out.split('x').map((n) => parseInt(n, 10));
    return {
      width: Number.isFinite(w) && w > 0 ? w : 1280,
      height: Number.isFinite(h) && h > 0 ? h : 720,
    };
  } catch {
    return { width: 1280, height: 720 };
  }
}

function escText(str: string): string {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%');
}

function resolveWorkspacePath(rootDir: string, urlPath: string): string | null {
  if (!urlPath) return null;
  const clean = urlPath.split('?')[0].replace(/^\/+/, '');
  const candidates = [
    path.join(rootDir, 'public', clean),
    path.join(rootDir, clean),
  ];
  for (const c of candidates) {
    const resolved = path.resolve(c);
    if (resolved.startsWith(path.resolve(rootDir)) && fs.existsSync(resolved)) {
      return resolved;
    }
  }
  return null;
}

function writeDataUrlToFile(dataUrl: string, tmpDir: string, prefix: string): string | null {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const ext = mime.includes('png')
    ? 'png'
    : mime.includes('webp')
    ? 'webp'
    : mime.includes('wav')
    ? 'wav'
    : mime.includes('mp4') || mime.includes('m4a')
    ? 'mp4'
    : mime.includes('mpeg') || mime.includes('mp3')
    ? 'mp3'
    : mime.includes('webm')
    ? 'webm'
    : 'jpg';
  const out = path.join(tmpDir, `${prefix}.${ext}`);
  fs.writeFileSync(out, Buffer.from(match[2], 'base64'));
  return out;
}

async function downloadRemoteAsset(url: string, tmpDir: string, prefix: string): Promise<string | null> {
  try {
    if (!/^https?:\/\//i.test(url)) return null;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    const resp = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    const ext = ct.includes('png')
      ? 'png'
      : ct.includes('webp')
      ? 'webp'
      : ct.includes('mp4')
      ? 'mp4'
      : ct.includes('webm')
      ? 'webm'
      : 'jpg';
    const arr = Buffer.from(await resp.arrayBuffer());
    const out = path.join(tmpDir, `${prefix}.${ext}`);
    fs.writeFileSync(out, arr);
    return out;
  } catch {
    return null;
  }
}

function generateEmotionalBedWav(outPath: string, durationSec: number) {
  const sampleRate = 48000;
  const numSamples = Math.floor(durationSec * sampleRate);
  const left = new Float32Array(numSamples);
  const right = new Float32Array(numSamples);

  const chords = [
    { bass: 73.42, notes: [220.0, 261.63, 293.66, 329.63, 440.0] },
    { bass: 58.27, notes: [174.61, 220.0, 293.66, 349.23, 440.0] },
    { bass: 87.31, notes: [174.61, 220.0, 261.63, 329.63, 392.0] },
    { bass: 65.41, notes: [196.0, 261.63, 293.66, 392.0, 440.0] },
  ];

  const barDur = 4.0;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const barIdx = Math.floor(t / barDur) % chords.length;
    const barT = t % barDur;
    const chord = chords[barIdx];

    const barEnv = Math.sin((Math.PI * Math.min(barT, barDur)) / barDur);
    const smoothEnv = Math.pow(Math.max(0, barEnv), 0.45);
    const bassSig =
      0.24 * Math.sin(2 * Math.PI * chord.bass * t) +
      0.09 * Math.sin(2 * Math.PI * chord.bass * 2 * t);

    let padL = 0;
    let padR = 0;
    for (let n = 0; n < 3; n++) {
      const f = chord.notes[n];
      const tone = 0.06 * Math.sin(2 * Math.PI * f * t);
      padL += tone * (n % 2 === 0 ? 0.65 : 0.35);
      padR += tone * (n % 2 === 0 ? 0.35 : 0.65);
    }

    const masterIn = Math.min(1, t / 1.0);
    const masterOut = Math.min(1, Math.max(0, (durationSec - t) / 2.5));
    const env = masterIn * masterOut * smoothEnv;

    left[i] += (bassSig * 0.5 + padL) * env * 0.5;
    right[i] += (bassSig * 0.5 + padR) * env * 0.5;
  }

  const stepDur = 0.8;
  const pattern = [0, 2, 1, 3, 4];
  const totalSteps = Math.floor(durationSec / stepDur);
  for (let s = 0; s < totalSteps; s++) {
    const startT = s * stepDur;
    const chord = chords[Math.floor(startT / barDur) % chords.length];
    const freq = chord.notes[pattern[s % pattern.length]];
    const startIdx = Math.floor(startT * sampleRate);
    const noteLen = Math.floor(2.4 * sampleRate);
    const pan = 0.38 + (s % 5) * 0.06;
    const fadeOut = Math.min(1, Math.max(0, (durationSec - startT) / 2.5));

    for (let k = 0; k < noteLen && startIdx + k < numSamples; k++) {
      const nt = k / sampleRate;
      const env = Math.min(1, nt / 0.02) * Math.exp(-nt * 2.1) * 0.15 * fadeOut;
      const sig =
        (0.75 * Math.sin(2 * Math.PI * freq * nt) +
          0.2 * Math.sin(2 * Math.PI * freq * 2 * nt) * Math.exp(-nt * 4.5)) *
        env;
      left[startIdx + k] += sig * (1 - pan);
      right[startIdx + k] += sig * pan;
    }
  }

  const dataBytes = numSamples * 4;
  const buf = Buffer.alloc(44 + dataBytes);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataBytes, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataBytes, 40);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    buf.writeInt16LE(Math.round(Math.max(-0.98, Math.min(0.98, left[i])) * 32767), offset);
    buf.writeInt16LE(Math.round(Math.max(-0.98, Math.min(0.98, right[i])) * 32767), offset + 2);
    offset += 4;
  }
  fs.writeFileSync(outPath, buf);
}

function writeSrt(outPath: string, cues: { start: number; end: number; text: string }[]) {
  const fmt = (s: number) => {
    const ms = Math.round((s % 1) * 1000);
    const totalSec = Math.floor(s);
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(
      2,
      '0'
    )},${String(ms).padStart(3, '0')}`;
  };
  const body = cues
    .map((c, idx) => `${idx + 1}\n${fmt(c.start)} --> ${fmt(c.end)}\n${c.text}\n`)
    .join('\n');
  fs.writeFileSync(outPath, body, 'utf-8');
}

function buildMotionZoompan(
  motion: RenderSceneInput['motion'],
  totalFrames: number,
  outW: number,
  outH: number,
  fps: number
): string {
  const step = (0.10 / Math.max(1, totalFrames)).toFixed(7);
  let zExpr = `min(zoom+${step},1.10)`;
  let xExpr = `iw/2-(iw/zoom/2)`;
  let yExpr = `ih/2-(ih/zoom/2)`;

  if (motion === 'static') {
    zExpr = '1.0';
  } else if (motion === 'zoom_out') {
    zExpr = `if(eq(on,0),1.12,max(zoom-${step},1.0))`;
  } else if (motion === 'pan_left') {
    zExpr = '1.12';
    xExpr = `(iw-iw/zoom)*(1-on/${totalFrames})`;
  } else if (motion === 'pan_right') {
    zExpr = '1.12';
    xExpr = `(iw-iw/zoom)*on/${totalFrames}`;
  } else if (motion === 'ken_burns') {
    zExpr = `min(zoom+${step},1.11)`;
    xExpr = `(iw-iw/zoom)*(0.25+0.5*on/${totalFrames})`;
  }

  return `zoompan=z='${zExpr}':x='${xExpr}':y='${yExpr}':d=${totalFrames}:s=${outW}x${outH}:fps=${fps}`;
}

export async function renderNarratedMp4(input: RenderNarratedVideoInput): Promise<{
  videoUrl: string;
  durationSec: number;
  fileName: string;
}> {
  const {
    rootDir,
    title,
    subtitle = 'BASA AUDIO VISUAL V11 ULTRA',
    aspect = '16:9',
    scenes = [],
    narrationAudioUrl,
    narrationAudioDataUrl,
    includeEmotionalMusic = true,
    burnSubtitles = true,
    closingQuote = '',
  } = input;

  const outDir = path.join(rootDir, 'public', 'media');
  fs.mkdirSync(outDir, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa-render-'));

  try {
    // 1. Resolve audio file (optional)
    let voicePath: string | null = null;
    if (narrationAudioDataUrl) {
      voicePath = writeDataUrlToFile(narrationAudioDataUrl, tmpDir, 'voice_input');
    } else if (narrationAudioUrl) {
      voicePath = resolveWorkspacePath(rootDir, narrationAudioUrl);
    }

    const activeScenes: RenderSceneInput[] = scenes.length
      ? scenes
      : [
          {
            clipType: 'image',
            imageUrl: '/src/assets/images/basa_studio_console_1794460217001.jpg',
            caption: subtitle,
            badge: 'ESTUDIO BASA V11',
            durationSec: 8,
            motion: 'ken_burns',
          },
        ];

    const clipDurations = activeScenes.map((sc) => {
      if (sc.clipType === 'video' && sc.trimEndSec !== undefined && sc.trimStartSec !== undefined) {
        return Math.max(2, Number(sc.trimEndSec) - Number(sc.trimStartSec));
      }
      return Math.max(2, Number(sc.durationSec) || 6);
    });

    const requestedSum = clipDurations.reduce((acc, d) => acc + d, 0);
    const voiceDur = voicePath ? getMediaDurationSec(voicePath) : 0;
    const xfade = activeScenes.length > 1 ? 0.5 : 0;

    // Distribute durations proportionally if voice dictates total length, or use exact timeline durations
    let effectiveDurs = [...clipDurations];
    let targetDur = Math.min(Math.max(requestedSum - (activeScenes.length - 1) * xfade, 4), 240);

    if (voiceDur > 1 && requestedSum > 0) {
      targetDur = Math.min(Math.max(voiceDur + 2.0, 6), 240);
      const scale = (targetDur + (activeScenes.length - 1) * xfade) / requestedSum;
      effectiveDurs = clipDurations.map((d) => Math.max(2, d * scale));
    }

    const W = aspect === '9:16' ? 720 : 1280;
    const H = aspect === '9:16' ? 1280 : 720;
    const fps = 30;

    // 2. Render each scene clip (supports both image + motion AND uploaded video + trim)
    const sceneClips: string[] = [];
    const srtCues: { start: number; end: number; text: string }[] = [];
    let cursorTime = 0;

    for (let i = 0; i < activeScenes.length; i++) {
      const sc = activeScenes[i];
      const clipDur = effectiveDurs[i];
      const clipOut = path.join(tmpDir, `clip_${i}.mp4`);
      const badgeText = (sc.badge || title).slice(0, 42);

      // Check if this slot is a video clip
      let videoInputPath: string | null = null;
      if (sc.clipType === 'video') {
        if (sc.videoDataUrl) {
          videoInputPath = writeDataUrlToFile(sc.videoDataUrl, tmpDir, `vid_${i}`);
        } else if (sc.videoUrl) {
          videoInputPath =
            resolveWorkspacePath(rootDir, sc.videoUrl) ||
            (await downloadRemoteAsset(sc.videoUrl, tmpDir, `vid_dl_${i}`));
        }
      }

      if (videoInputPath) {
        const trimStart = Math.max(0, Number(sc.trimStartSec) || 0);
        const trimDur = Math.max(2, clipDur);
        const vfVid =
          `[0:v]split=2[b][f];` +
          `[b]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=28,eq=brightness=-0.28,setsar=1[bg];` +
          `[f]scale=${W}:${H}:force_original_aspect_ratio=decrease,setsar=1[fg];` +
          `[bg][fg]overlay=(W-w)/2:(H-h)/2,` +
          `drawbox=x=0:y=${H - 88}:w=${W}:h=88:color=#070707@0.78:t=fill,` +
          `drawtext=fontfile=${FONT_BOLD}:text='${escText(badgeText)}':fontcolor=#FFD700:fontsize=${
            aspect === '9:16' ? 18 : 16
          }:x=28:y=18:shadowcolor=black@0.8:shadowx=1:shadowy=1`;

        runFfmpeg(
          [
            '-ss',
            String(trimStart),
            '-t',
            String(trimDur),
            '-i',
            videoInputPath,
            '-filter_complex',
            vfVid,
            '-r',
            String(fps),
            '-an',
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '20',
            '-pix_fmt',
            'yuv420p',
            clipOut,
          ],
          `video_clip_${i}`
        );
      } else {
        let imgPath: string | null = null;
        if (sc.imageDataUrl) {
          imgPath = writeDataUrlToFile(sc.imageDataUrl, tmpDir, `img_${i}`);
        } else if (sc.imageUrl) {
          imgPath =
            resolveWorkspacePath(rootDir, sc.imageUrl) ||
            (await downloadRemoteAsset(sc.imageUrl, tmpDir, `img_dl_${i}`));
        }
        if (!imgPath) {
          imgPath = resolveWorkspacePath(rootDir, '/src/assets/images/basa_studio_console_1794460217001.jpg')!;
        }

        const totalFrames = Math.max(30, Math.round(clipDur * fps));
        const { width: iw, height: ih } = getImageDimensions(imgPath);
        const isPortraitImg = ih > iw;
        const motionMode = sc.motion || 'ken_burns';

        let vf: string;
        if (aspect === '9:16') {
          if (isPortraitImg) {
            vf =
              `[0:v]hqdn3d=1.2:1.2:3:3,unsharp=5:5:0.4:3:3:0.0,split=2[b][f];` +
              `[b]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=32,eq=brightness=-0.30,setsar=1[bg];` +
              `[f]scale=1100:-2:flags=lanczos,${buildMotionZoompan(motionMode, totalFrames, 540, 770, fps)},setsar=1[fg];` +
              `[bg]drawbox=x=86:y=206:w=548:h=778:color=#FFD700@0.85:t=3[bg2];` +
              `[bg2][fg]overlay=90:210,` +
              `drawtext=fontfile=${FONT_BOLD}:text='${escText(badgeText)}':fontcolor=#FFD700:fontsize=20:x=(w-tw)/2:y=105,` +
              `drawtext=fontfile=${FONT_SERIF}:text='${escText(title.slice(0, 36))}':fontcolor=white:fontsize=28:x=(w-tw)/2:y=145,` +
              `drawtext=fontfile=${FONT_REG}:text='${escText(closingQuote || subtitle).slice(0, 48)}':fontcolor=#D4D4D8:fontsize=17:x=(w-tw)/2:y=1180`;
          } else {
            vf =
              `[0:v]hqdn3d=1.2:1.2:3:3,unsharp=5:5:0.4:3:3:0.0,split=2[b][f];` +
              `[b]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=32,eq=brightness=-0.30,setsar=1[bg];` +
              `[f]scale=1600:-2:flags=lanczos,${buildMotionZoompan(motionMode, totalFrames, 720, 404, fps)},setsar=1[fg];` +
              `[bg]drawbox=x=0:y=368:w=720:h=2:color=#FFD700@0.65:t=fill,drawbox=x=0:y=774:w=720:h=2:color=#FFD700@0.65:t=fill[bg2];` +
              `[bg2][fg]overlay=0:370,` +
              `drawtext=fontfile=${FONT_BOLD}:text='${escText(badgeText)}':fontcolor=#FFD700:fontsize=20:x=(w-tw)/2:y=105,` +
              `drawtext=fontfile=${FONT_SERIF}:text='${escText(title.slice(0, 36))}':fontcolor=white:fontsize=28:x=(w-tw)/2:y=145,` +
              `drawtext=fontfile=${FONT_REG}:text='${escText(closingQuote || subtitle).slice(0, 48)}':fontcolor=#D4D4D8:fontsize=17:x=(w-tw)/2:y=1180`;
          }
        } else {
          if (isPortraitImg) {
            vf =
              `[0:v]hqdn3d=1.2:1.2:3:3,unsharp=5:5:0.4:3:3:0.0,split=2[b][f];` +
              `[b]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=34,eq=brightness=-0.32,setsar=1[bg];` +
              `[f]scale=1000:-2:flags=lanczos,${buildMotionZoompan(motionMode, totalFrames, 356, 516, fps)},setsar=1[fg];` +
              `[bg]drawbox=x=110:y=66:w=368:h=528:color=#FFD700@0.85:t=3,drawbox=x=113:y=69:w=362:h=522:color=#0A0A0A@1:t=fill[bg2];` +
              `[bg2][fg]overlay=116:72,` +
              `drawbox=x=0:y=626:w=1280:h=94:color=#070707@0.92:t=fill,` +
              `drawbox=x=530:y=205:w=620:h=2:color=#FFD700@0.7:t=fill,` +
              `drawtext=fontfile=${FONT_BOLD}:text='${escText(badgeText)}':fontcolor=#FFD700:fontsize=22:x=530:y=160,` +
              `drawtext=fontfile=${FONT_SERIF}:text='${escText(title.slice(0, 38))}':fontcolor=white:fontsize=34:x=530:y=235,` +
              `drawtext=fontfile=${FONT_REG}:text='${escText(closingQuote || subtitle).slice(0, 56)}':fontcolor=#FFE566:fontsize=22:x=530:y=310`;
          } else {
            vf =
              `[0:v]hqdn3d=1.2:1.2:3:3,unsharp=5:5:0.4:3:3:0.0,split=2[b][f];` +
              `[b]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},gblur=sigma=30,eq=brightness=-0.28,setsar=1[bg];` +
              `[f]scale=2200:-2:flags=lanczos,${buildMotionZoompan(motionMode, totalFrames, 1280, 580, fps)},eq=contrast=1.04:saturation=1.06,setsar=1[fg];` +
              `[bg][fg]overlay=0:44,` +
              `drawbox=x=0:y=43:w=1280:h=2:color=#FFD700@0.55:t=fill,` +
              `drawbox=x=0:y=624:w=1280:h=2:color=#FFD700@0.55:t=fill,` +
              `drawbox=x=0:y=626:w=1280:h=94:color=#070707@0.92:t=fill,` +
              `drawtext=fontfile=${FONT_BOLD}:text='${escText(badgeText)}':fontcolor=#FFD700:fontsize=16:x=36:y=15,` +
              `drawtext=fontfile=${FONT_REG}:text='${escText(title.slice(0, 44))}':fontcolor=#E4E4E7:fontsize=15:x=w-tw-36:y=16`;
          }
        }

        runFfmpeg(
          [
            '-loop',
            '1',
            '-t',
            String(clipDur),
            '-i',
            imgPath,
            '-filter_complex',
            vf,
            '-t',
            String(clipDur),
            '-r',
            String(fps),
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '20',
            '-pix_fmt',
            'yuv420p',
            clipOut,
          ],
          `scene_${i}`
        );
      }

      sceneClips.push(clipOut);

      const visibleStep = i < activeScenes.length - 1 ? Math.max(1.2, clipDur - xfade) : clipDur;
      if (sc.caption) {
        srtCues.push({
          start: Math.max(0.1, cursorTime + 0.15),
          end: Math.max(cursorTime + 0.8, cursorTime + visibleStep - 0.12),
          text: sc.caption.trim(),
        });
      }
      cursorTime += visibleStep;
    }

    // 3. Concatenate with per-clip transition if > 1 clip
    let concatVideo = sceneClips[0];
    if (sceneClips.length > 1) {
      concatVideo = path.join(tmpDir, 'concat.mp4');
      const args: string[] = [];
      sceneClips.forEach((c) => args.push('-i', c));

      const chains: string[] = [];
      let prevLabel = '0:v';
      let offsetAccum = 0;
      for (let i = 1; i < sceneClips.length; i++) {
        offsetAccum += Math.max(1.2, effectiveDurs[i - 1] - xfade);
        const outLabel = i === sceneClips.length - 1 ? 'vout' : `v${i}`;
        const tr = activeScenes[i].transition || 'fade';
        chains.push(
          `[${prevLabel}][${i}:v]xfade=transition=${tr}:duration=${xfade}:offset=${offsetAccum.toFixed(3)}[${outLabel}]`
        );
        prevLabel = outLabel;
      }
      const totalRenderedDur = Math.max(4, cursorTime);
      args.push(
        '-filter_complex',
        chains.join(';'),
        '-map',
        '[vout]',
        '-t',
        String(totalRenderedDur),
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '20',
        '-pix_fmt',
        'yuv420p',
        concatVideo
      );
      runFfmpeg(args, 'concat_xfade');
      targetDur = totalRenderedDur;
    } else {
      targetDur = effectiveDurs[0];
    }

    // 4. Prepare audio track (voice + emotional music bed OR music bed alone)
    const finalAudio = path.join(tmpDir, 'final_audio.wav');
    const bedWav = path.join(tmpDir, 'bed.wav');
    if (includeEmotionalMusic || !voicePath) {
      generateEmotionalBedWav(bedWav, targetDur);
    }

    if (voicePath && includeEmotionalMusic) {
      runFfmpeg(
        [
          '-i',
          voicePath,
          '-i',
          bedWav,
          '-filter_complex',
          `[0:a]aformat=sample_rates=48000:channel_layouts=stereo,highpass=f=85,lowpass=f=11000,afftdn=nf=-25,` +
            `acompressor=threshold=-20dB:ratio=2.4:attack=12:release=180,apad=whole_dur=${targetDur},volume=1.35,` +
            `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[voice];` +
            `[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=0.38[music];` +
            `[voice]asplit=2[v1][v2];` +
            `[v2]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[v2sc];` +
            `[music][v2sc]sidechaincompress=threshold=0.025:ratio=5:attack=40:release=420[ducked];` +
            `[v1][ducked]amix=inputs=2:duration=longest:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=7[aout]`,
          '-map',
          '[aout]',
          '-t',
          String(targetDur),
          finalAudio,
        ],
        'audio_duck_mix'
      );
    } else if (voicePath) {
      runFfmpeg(
        [
          '-i',
          voicePath,
          '-filter_complex',
          `[0:a]aformat=sample_rates=48000:channel_layouts=stereo,highpass=f=85,afftdn=nf=-25,apad=whole_dur=${targetDur},loudnorm=I=-16:TP=-1.5:LRA=7[aout]`,
          '-map',
          '[aout]',
          '-t',
          String(targetDur),
          finalAudio,
        ],
        'audio_voice_only'
      );
    } else {
      fs.copyFileSync(bedWav, finalAudio);
    }

    // 5. Final mux + optional burned SRT subtitles
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 32);
    const fileName = `${slug || 'basa_narrado'}_${aspect.replace(':', 'x')}_${Date.now()}.mp4`;
    const finalMp4 = path.join(outDir, fileName);

    const finalArgs = ['-i', concatVideo, '-i', finalAudio];
    if (burnSubtitles && srtCues.length > 0) {
      const srtPath = path.join(tmpDir, 'subs.srt');
      writeSrt(srtPath, srtCues);
      const escapedSrt = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
      const style =
        aspect === '9:16'
          ? `FontName=DejaVu Sans,FontSize=12,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=1.5,Shadow=1,MarginV=48,Alignment=2`
          : `FontName=DejaVu Sans,FontSize=15,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H80000000,BorderStyle=1,Outline=1.5,Shadow=1,MarginV=12,Alignment=2`;
      finalArgs.push('-vf', `subtitles='${escapedSrt}':force_style='${style}'`);
    }

    finalArgs.push(
      '-c:v',
      'libx264',
      '-profile:v',
      'high',
      '-level',
      '4.1',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-movflags',
      '+faststart',
      '-shortest',
      finalMp4
    );

    runFfmpeg(finalArgs, 'final_mux');

    return {
      videoUrl: `/media/${fileName}`,
      durationSec: Math.round(targetDur),
      fileName,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
