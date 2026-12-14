import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const ASSETS_DIR = path.join(ROOT, 'public', 'assets', 'aistudio');
const OUT_DIR = path.join(ROOT, 'public', 'media');
const TMP_DIR = path.join(ROOT, 'tmp_render');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

// Personajes & Escenas del Documental "El Lápiz Pesa Más Que El Pico"
const IMG_PEDRO_HEADSHOT = path.join(ASSETS_DIR, 'lic_pedro_baldera_bd36bbf0.jpeg'); // Actor Principal (Capítulo 1)
const IMG_PEDRO_MAYOR = path.join(ASSETS_DIR, '4-MAYOR_226dbb65.jpg'); // Retrato Mayor (Capítulo 1)
const IMG_BRICKS = path.join(ASSETS_DIR, '1-_12_A_OS_CARGANDO_LADRILLOS_f0e3ea17.jpg');
const IMG_PENCIL = path.join(ASSETS_DIR, '3-EN_LA_NOCHE_EL_LAPIZ_3d9294d8.jpg');
const IMG_MASU_REAL = path.join(ASSETS_DIR, 'Masu_y_Jhonelfri_33f19ff8.jpg'); // 2do Personaje: Masú
const IMG_MOTHER_SCENE = path.join(ASSETS_DIR, '2-CONSEJO_MADRE_6abd3218.jpg');
const IMG_DECIDES_1 = path.join(ASSETS_DIR, 'y_tu_que_decides__1__29929617.jpeg');
const IMG_DECIDES_GLOW = path.join(ASSETS_DIR, 'y_tu_que_decides__2__2e5cf85b.jpeg'); // Cierre Final
const VOICE_MP4 = path.join(ASSETS_DIR, 'AUDIO_1-2__2__fc8987f4.mp4');

const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_REG = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_SERIF = '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf';

function runFfmpeg(args, label) {
  console.log(`\n🎬 [${label}] Running ffmpeg...`);
  const res = spawnSync('ffmpeg', ['-y', ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    encoding: 'utf-8',
  });
  if (res.status !== 0) {
    console.error(res.stderr);
    throw new Error(`ffmpeg failed on ${label} (exit ${res.status})`);
  }
  console.log(`✅ [${label}] Complete.`);
}

function generateEmotionalBedWav(outPath, durationSec) {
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
      0.26 * Math.sin(2 * Math.PI * chord.bass * t) +
      0.11 * Math.sin(2 * Math.PI * chord.bass * 2 * t);

    let padL = 0;
    let padR = 0;
    for (let n = 0; n < 3; n++) {
      const f = chord.notes[n];
      const detune = n === 1 ? 1.0018 : n === 2 ? 0.9984 : 1.0;
      const tone = 0.065 * Math.sin(2 * Math.PI * f * detune * t);
      padL += tone * (n % 2 === 0 ? 0.65 : 0.35);
      padR += tone * (n % 2 === 0 ? 0.35 : 0.65);
    }

    const masterIn = Math.min(1, t / 1.2);
    const masterOut = Math.min(1, Math.max(0, (durationSec - t) / 3.0));
    const masterEnv = masterIn * masterOut * smoothEnv;

    left[i] += (bassSig * 0.5 + padL) * masterEnv * 0.55;
    right[i] += (bassSig * 0.5 + padR) * masterEnv * 0.55;
  }

  const stepDur = 0.8;
  const pattern = [0, 2, 1, 3, 4];
  const totalSteps = Math.floor(durationSec / stepDur);

  for (let s = 0; s < totalSteps; s++) {
    const startT = s * stepDur;
    const barIdx = Math.floor(startT / barDur) % chords.length;
    const chord = chords[barIdx];
    const freq = chord.notes[pattern[s % pattern.length]];
    const startIdx = Math.floor(startT * sampleRate);
    const noteLen = Math.floor(2.6 * sampleRate);
    const pan = 0.38 + (s % 5) * 0.06;

    const masterOutAtStart = Math.min(1, Math.max(0, (durationSec - startT) / 3.0));
    const ampScale = 0.16 * masterOutAtStart;

    for (let k = 0; k < noteLen && startIdx + k < numSamples; k++) {
      const nt = k / sampleRate;
      const attack = Math.min(1, nt / 0.022);
      const decay = Math.exp(-nt * 2.1);
      const env = attack * decay * ampScale;

      const sig =
        (0.75 * Math.sin(2 * Math.PI * freq * nt) +
          0.2 * Math.sin(2 * Math.PI * freq * 2 * nt) * Math.exp(-nt * 4.5) +
          0.05 * Math.sin(2 * Math.PI * freq * 3 * nt) * Math.exp(-nt * 7.0)) *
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
    const l = Math.max(-0.98, Math.min(0.98, left[i]));
    const r = Math.max(-0.98, Math.min(0.98, right[i]));
    buf.writeInt16LE(Math.round(l * 32767), offset);
    buf.writeInt16LE(Math.round(r * 32767), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(outPath, buf);
  console.log(`🎹 Generated emotional soundtrack WAV: ${outPath} (${durationSec}s)`);
}

function writeSrt(outPath, cues) {
  const fmt = (s) => {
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

function escText(str) {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%');
}

function renderCard16x9(outClip, durSec, { overtitle, mainTitle, sub1, sub2 }) {
  const filter =
    `color=c=#08080A:s=1280x720:r=30:d=${durSec},` +
    `drawbox=x=180:y=185:w=920:h=2:color=#FFD700@0.6:t=fill,` +
    `drawbox=x=180:y=515:w=920:h=2:color=#FFD700@0.6:t=fill,` +
    `drawtext=fontfile=${FONT_BOLD}:text='${escText(overtitle)}':fontcolor=#FFD700:fontsize=20:x=(w-tw)/2:y=215,` +
    `drawtext=fontfile=${FONT_SERIF}:text='${escText(mainTitle)}':fontcolor=white:fontsize=46:x=(w-tw)/2:y=275,` +
    `drawtext=fontfile=${FONT_REG}:text='${escText(sub1)}':fontcolor=#E4E4E7:fontsize=24:x=(w-tw)/2:y=365,` +
    `drawtext=fontfile=${FONT_BOLD}:text='${escText(sub2)}':fontcolor=#FFE566:fontsize=24:x=(w-tw)/2:y=425`;

  runFfmpeg(
    [
      '-f',
      'lavfi',
      '-i',
      filter,
      '-t',
      String(durSec),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      outClip,
    ],
    path.basename(outClip)
  );
}

/**
 * CAPÍTULO 1: Actor Principal — Lic. Pedro Aníbal Baldera Rondón (Foto Formal + Foto Mayor juntas al inicio, NO al final)
 */
function renderChapter1PedroCast16x9(headshotPath, mayorPath, outClip, durSec) {
  const fps = 30;
  const totalFrames = Math.round(durSec * fps);
  const zoomStep = (0.06 / totalFrames).toFixed(7);

  // Dark obsidian cinema background + studio headshot portrait (left) + historical Mayor portrait (center-left) + editorial bio panel (right)
  const filter =
    `color=c=#0A0A0C:s=1280x720:r=${fps}:d=${durSec}[base];` +
    `[0:v]hqdn3d=1.0:1.0:2:2,unsharp=5:5:0.45:3:3:0.0,scale=1000:-2:flags=lanczos,` +
    `zoompan=z='min(zoom+${zoomStep},1.06)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=340x340:fps=${fps},setsar=1[head];` +
    `[1:v]hqdn3d=1.2:1.2:3:3,unsharp=5:5:0.45:3:3:0.0,scale=800:-2:flags=lanczos,` +
    `zoompan=z='min(zoom+${zoomStep},1.06)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=270x392:fps=${fps},setsar=1[mayor];` +
    `[base]drawbox=x=56:y=118:w=348:h=348:color=#FFD700@0.85:t=2,` +
    `drawbox=x=426:y=92:w=278:h=400:color=#FFD700@0.65:t=2,` +
    `drawbox=x=0:y=626:w=1280:h=94:color=#070707@0.95:t=fill,` +
    `drawbox=x=0:y=624:w=1280:h=2:color=#FFD700@0.55:t=fill[bg0];` +
    `[bg0][head]overlay=60:122[bg1];` +
    `[bg1][mayor]overlay=430:96,` +
    `drawtext=fontfile=${FONT_BOLD}:text='CAPÍTULO I · ACTOR PRINCIPAL':fontcolor=#FFD700:fontsize=18:x=752:y=130,` +
    `drawbox=x=752:y=162:w=468:h=2:color=#FFD700@0.75:t=fill,` +
    `drawtext=fontfile=${FONT_SERIF}:text='Lic. Pedro Aníbal':fontcolor=white:fontsize=38:x=752:y=190,` +
    `drawtext=fontfile=${FONT_SERIF}:text='Baldera Rondón':fontcolor=white:fontsize=38:x=752:y=238,` +
    `drawtext=fontfile=${FONT_REG}:text='Pimentel, Prov. Duarte · Santo Domingo':fontcolor=#D4D4D8:fontsize=20:x=752:y=302,` +
    `drawtext=fontfile=${FONT_REG}:text='Protagonista & Narrador Original':fontcolor=#A1A1AA:fontsize=18:x=752:y=336,` +
    `drawtext=fontfile=${FONT_BOLD}:text='«Por el día, el pico.':fontcolor=#FFE566:fontsize=23:x=752:y=402,` +
    `drawtext=fontfile=${FONT_BOLD}:text='Por la noche, el lápiz.»':fontcolor=#FFE566:fontsize=23:x=752:y=436`;

  runFfmpeg(
    [
      '-loop',
      '1',
      '-t',
      String(durSec),
      '-i',
      headshotPath,
      '-loop',
      '1',
      '-t',
      String(durSec),
      '-i',
      mayorPath,
      '-filter_complex',
      filter,
      '-t',
      String(durSec),
      '-r',
      String(fps),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      outClip,
    ],
    path.basename(outClip)
  );
}

function renderWideScene16x9(imgPath, outClip, durSec, options = {}) {
  const {
    cropBottomPx = 0,
    zoomStart = 1.0,
    zoomEnd = 1.09,
    panMode = 'center',
    badge = '',
    titleLine = '',
  } = options;

  const fps = 30;
  const totalFrames = Math.round(durSec * fps);
  const cropFilter = cropBottomPx > 0 ? `crop=iw:ih-${cropBottomPx}:0:0,` : '';
  const zoomStep = ((zoomEnd - zoomStart) / totalFrames).toFixed(7);

  let xExpr = `iw/2-(iw/zoom/2)`;
  if (panMode === 'left-to-right') {
    xExpr = `(iw-iw/zoom)*on/${totalFrames}`;
  } else if (panMode === 'right-to-left') {
    xExpr = `(iw-iw/zoom)*(1-on/${totalFrames})`;
  }

  const kbFilter =
    `[0:v]${cropFilter}hqdn3d=1.2:1.2:3:3,unsharp=5:5:0.45:3:3:0.0,` +
    `split=2[bgsrc][fgsrc];` +
    `[bgsrc]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,gblur=sigma=32,eq=brightness=-0.28:saturation=0.85,setsar=1[bg];` +
    `[fgsrc]scale=2560:-2:flags=lanczos,` +
    `zoompan=z='if(eq(on,0),${zoomStart},min(zoom+${zoomStep},${Math.max(zoomStart, zoomEnd)}))':` +
    `x='${xExpr}':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1280x580:fps=${fps},` +
    `eq=contrast=1.05:saturation=1.08,setsar=1[fg];` +
    `[bg][fg]overlay=0:44,` +
    `drawbox=x=0:y=43:w=1280:h=2:color=#FFD700@0.55:t=fill,` +
    `drawbox=x=0:y=624:w=1280:h=2:color=#FFD700@0.55:t=fill,` +
    `drawbox=x=0:y=626:w=1280:h=94:color=#070707@0.92:t=fill` +
    (badge
      ? `,drawtext=fontfile=${FONT_BOLD}:text='${escText(badge)}':fontcolor=#FFD700:fontsize=16:x=36:y=15:shadowcolor=black@0.8:shadowx=1:shadowy=1`
      : '') +
    (titleLine
      ? `,drawtext=fontfile=${FONT_REG}:text='${escText(titleLine)}':fontcolor=#E4E4E7:fontsize=15:x=w-tw-36:y=16:shadowcolor=black@0.8:shadowx=1:shadowy=1`
      : '');

  runFfmpeg(
    [
      '-loop',
      '1',
      '-t',
      String(durSec),
      '-i',
      imgPath,
      '-filter_complex',
      kbFilter,
      '-t',
      String(durSec),
      '-r',
      String(fps),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      outClip,
    ],
    path.basename(outClip)
  );
}

/**
 * 2DO PERSONAJE: Masú (Foto real de Masú + Escena dramática consejo de madre)
 */
function renderMasuDualScene16x9(masuRealPath, motherScenePath, outClip, durSec) {
  const fps = 30;
  const totalFrames = Math.round(durSec * fps);
  const zoomStep = (0.06 / totalFrames).toFixed(7);

  const filter =
    `[1:v]crop=iw:ih-24:0:0,hqdn3d=1.2:1.2:3:3,unsharp=5:5:0.45:3:3:0.0,split=2[bgsrc][scenesrc];` +
    `[bgsrc]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,gblur=sigma=34,eq=brightness=-0.34:saturation=0.8,setsar=1[bg];` +
    `[0:v]hqdn3d=1.2:1.2:3:3,unsharp=5:5:0.45:3:3:0.0,scale=900:-2:flags=lanczos,` +
    `zoompan=z='min(zoom+${zoomStep},1.06)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=360x480:fps=${fps},setsar=1[masu];` +
    `[scenesrc]scale=1800:-2:flags=lanczos,` +
    `zoompan=z='min(zoom+${zoomStep},1.07)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=760x390:fps=${fps},eq=contrast=1.05:saturation=1.06,setsar=1[scene];` +
    `[bg]drawbox=x=52:y=92:w=368:h=488:color=#FFD700@0.88:t=3,` +
    `drawbox=x=446:y=114:w=770:h=400:color=#FFD700@0.55:t=2,` +
    `drawbox=x=0:y=624:w=1280:h=2:color=#FFD700@0.55:t=fill,` +
    `drawbox=x=0:y=626:w=1280:h=94:color=#070707@0.94:t=fill[bgframed];` +
    `[bgframed][masu]overlay=56:96[b1];` +
    `[b1][scene]overlay=450:118,` +
    `drawtext=fontfile=${FONT_BOLD}:text='2DO PERSONAJE · MASÚ (MADRE Y GUÍA)':fontcolor=#FFD700:fontsize=18:x=56:y=38,` +
    `drawtext=fontfile=${FONT_SERIF}:text='«Estudie, mijo, no suelte el lápiz.»':fontcolor=white:fontsize=28:x=450:y=538,` +
    `drawtext=fontfile=${FONT_REG}:text='Hogar Familiar · Pimentel, RD':fontcolor=#D4D4D8:fontsize=16:x=w-tw-56:y=40`;

  runFfmpeg(
    [
      '-loop',
      '1',
      '-t',
      String(durSec),
      '-i',
      masuRealPath,
      '-loop',
      '1',
      '-t',
      String(durSec),
      '-i',
      motherScenePath,
      '-filter_complex',
      filter,
      '-t',
      String(durSec),
      '-r',
      String(fps),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      outClip,
    ],
    path.basename(outClip)
  );
}

/**
 * CIERRE FINAL: Portada "¿TÚ QUÉ DECIDES? ¿EL PICO O EL LÁPIZ?" con el lápiz dorado encendido
 */
function renderDecidesPosterScene16x9(posterPath, outClip, durSec, mode = 'choice') {
  const fps = 30;
  const totalFrames = Math.round(durSec * fps);
  const zoomStep = (0.06 / totalFrames).toFixed(7);

  const badge = mode === 'glow' ? 'GRAN CIERRE · DECISIÓN Y LEGADO' : 'DEL CEMENTERIO A LOS LIBROS';
  const line1 = mode === 'glow' ? '¿TÚ QUÉ DECIDES?' : 'EL DESTINO NO ES HERENCIA';
  const line2 = mode === 'glow' ? '¿EL PICO O EL LÁPIZ?' : 'ES DECISIÓN PROPIA';
  const quote =
    mode === 'glow'
      ? '«Yo cargaba ladrillos. Hoy cargo libros.»'
      : '«No heredé un futuro distinto, lo escribí.»';
  const author = 'Lic. Pedro Aníbal Baldera Rondón';

  const filter =
    `[0:v]hqdn3d=1.0:1.0:2:2,unsharp=5:5:0.45:3:3:0.0,split=2[bgsrc][fgsrc];` +
    `[bgsrc]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,gblur=sigma=32,eq=brightness=-0.32:saturation=0.95,setsar=1[bg];` +
    `[fgsrc]scale=1000:-2:flags=lanczos,` +
    `zoompan=z='min(zoom+${zoomStep},1.06)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=350x540:fps=${fps},setsar=1[fg];` +
    `[bg]drawbox=x=814:y=42:w=358:h=548:color=#FFD700@0.88:t=2,` +
    `drawbox=x=0:y=624:w=1280:h=2:color=#FFD700@0.55:t=fill,` +
    `drawbox=x=0:y=626:w=1280:h=94:color=#070707@0.94:t=fill[bgf];` +
    `[bgf][fg]overlay=818:46,` +
    `drawtext=fontfile=${FONT_BOLD}:text='${escText(badge)}':fontcolor=#FFD700:fontsize=18:x=84:y=130,` +
    `drawbox=x=84:y=164:w=650:h=2:color=#FFD700@0.7:t=fill,` +
    `drawtext=fontfile=${FONT_SERIF}:text='${escText(line1)}':fontcolor=white:fontsize=48:x=84:y=205,` +
    `drawtext=fontfile=${FONT_SERIF}:text='${escText(line2)}':fontcolor=#FFD700:fontsize=46:x=84:y=270,` +
    `drawtext=fontfile=${FONT_BOLD}:text='${escText(quote)}':fontcolor=#FFE566:fontsize=25:x=84:y=380,` +
    `drawtext=fontfile=${FONT_REG}:text='${escText(author)}':fontcolor=#D4D4D8:fontsize=20:x=84:y=440`;

  runFfmpeg(
    [
      '-loop',
      '1',
      '-t',
      String(durSec),
      '-i',
      posterPath,
      '-filter_complex',
      filter,
      '-t',
      String(durSec),
      '-r',
      String(fps),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      outClip,
    ],
    path.basename(outClip)
  );
}

// ============================================================
// BUILD 16:9 FULL DOCUMENTARY (~86.8s)
// Capítulo 1 = Actor Principal Pedro (headshot + Mayor)
// Capítulos 2-4 = Ladrillos -> Lápiz nocturno
// Capítulo 5 = 2do Personaje Masú (foto real Masú + consejo madre)
// Final = "¿Tú qué decides?" + Lápiz Dorado Iluminado
// ============================================================
async function buildFull16x9() {
  const totalAudioDur = 86.8;
  const bedWav = path.join(TMP_DIR, 'bed_86s.wav');
  generateEmotionalBedWav(bedWav, totalAudioDur);

  const mixedAudio = path.join(TMP_DIR, 'full_mix_86s.wav');
  runFfmpeg(
    [
      '-i',
      VOICE_MP4,
      '-i',
      bedWav,
      '-filter_complex',
      `[0:a]aformat=sample_rates=48000:channel_layouts=stereo,` +
        `highpass=f=85,lowpass=f=11000,afftdn=nf=-25,` +
        `acompressor=threshold=-20dB:ratio=2.4:attack=12:release=180,` +
        `apad=whole_dur=${totalAudioDur},volume=1.35,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[voice];` +
        `[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=0.38[music];` +
        `[voice]asplit=2[v1][v2];` +
        `[v2]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[v2sc];` +
        `[music][v2sc]sidechaincompress=threshold=0.025:ratio=5:attack=40:release=420[ducked];` +
        `[v1][ducked]amix=inputs=2:duration=longest:normalize=0,` +
        `loudnorm=I=-16:TP=-1.5:LRA=7,afade=t=out:st=83.8:d=3.0[aout]`,
      '-map',
      '[aout]',
      '-t',
      String(totalAudioDur),
      '-ar',
      '48000',
      '-ac',
      '2',
      mixedAudio,
    ],
    'audio_mix_16x9'
  );

  // Timings with XF=0.7s overlap:
  // C0 (Intro Card): 0.0 -> 2.4s (next offset 1.7)
  // C1 (Capítulo 1 - Pedro Actor Principal + Mayor): 1.7 -> 8.3s (dur 6.6 -> next offset 7.6)
  // C2 (Bricks establishing): 7.6 -> 28.0s (dur 20.4 -> next offset 27.3)
  // C3 (Bricks push-in): 27.3 -> 44.0s (dur 16.7 -> next offset 43.3)
  // C4 (Pencil at night): 43.3 -> 54.5s (dur 11.2 -> next offset 53.8)
  // C5 (2do Personaje Masú + Consejo): 53.8 -> 62.2s (dur 8.4 -> next offset 61.5)
  // C6 (¿Tú qué decides? 1 - No heredé un futuro distinto): 61.5 -> 74.9s (dur 13.4 -> next offset 74.2)
  // C7 (GRAN FINAL: Lápiz Dorado Iluminado ¿El pico o el lápiz?): 74.2 -> 86.8s (dur 12.6)
  // Total = 74.2 + 12.6 = 86.8s!
  const XF = 0.7;
  const c0 = path.join(TMP_DIR, 'c0_intro.mp4');
  const c1 = path.join(TMP_DIR, 'c1_pedro_cap1.mp4');
  const c2 = path.join(TMP_DIR, 'c2_bricks_wide.mp4');
  const c3 = path.join(TMP_DIR, 'c3_bricks_close.mp4');
  const c4 = path.join(TMP_DIR, 'c4_pencil.mp4');
  const c5 = path.join(TMP_DIR, 'c5_masu.mp4');
  const c6 = path.join(TMP_DIR, 'c6_decides1.mp4');
  const c7 = path.join(TMP_DIR, 'c7_decides_glow_final.mp4');

  renderCard16x9(c0, 2.4, {
    overtitle: 'HISTORIA REAL · PIMENTEL, REPÚBLICA DOMINICANA',
    mainTitle: 'EL LÁPIZ PESA MÁS QUE EL PICO',
    sub1: 'Actor Principal: Lic. Pedro Baldera · 2do Personaje: Masú',
    sub2: '«El destino no es herencia, es decisión.»',
  });

  renderChapter1PedroCast16x9(IMG_PEDRO_HEADSHOT, IMG_PEDRO_MAYOR, c1, 6.6);

  renderWideScene16x9(IMG_BRICKS, c2, 20.4, {
    zoomStart: 1.0,
    zoomEnd: 1.08,
    panMode: 'center',
    badge: 'CAPÍTULO II · LOS 12 AÑOS',
    titleLine: 'De Pimentel a Matuán · Ladrillos y cemento',
  });

  renderWideScene16x9(IMG_BRICKS, c3, 16.7, {
    zoomStart: 1.12,
    zoomEnd: 1.24,
    panMode: 'left-to-right',
    badge: 'EL PUNTO DE QUIEBRE',
    titleLine: '«Yo no quiero construir tumbas»',
  });

  renderWideScene16x9(IMG_PENCIL, c4, 11.2, {
    cropBottomPx: 10,
    zoomStart: 1.0,
    zoomEnd: 1.1,
    panMode: 'right-to-left',
    badge: 'CAPÍTULO III · LA DECISIÓN',
    titleLine: 'Por el día el pico · Por la noche el lápiz',
  });

  renderMasuDualScene16x9(IMG_MASU_REAL, IMG_MOTHER_SCENE, c5, 8.4);

  renderDecidesPosterScene16x9(IMG_DECIDES_1, c6, 13.4, 'choice');

  renderDecidesPosterScene16x9(IMG_DECIDES_GLOW, c7, 12.6, 'glow');

  const silentConcat = path.join(TMP_DIR, 'video_xfade_16x9.mp4');
  runFfmpeg(
    [
      '-i',
      c0,
      '-i',
      c1,
      '-i',
      c2,
      '-i',
      c3,
      '-i',
      c4,
      '-i',
      c5,
      '-i',
      c6,
      '-i',
      c7,
      '-filter_complex',
      `[0:v][1:v]xfade=transition=fade:duration=${XF}:offset=1.7[v1];` +
        `[v1][2:v]xfade=transition=fade:duration=${XF}:offset=7.6[v2];` +
        `[v2][3:v]xfade=transition=fade:duration=${XF}:offset=27.3[v3];` +
        `[v3][4:v]xfade=transition=fade:duration=${XF}:offset=43.3[v4];` +
        `[v4][5:v]xfade=transition=fade:duration=${XF}:offset=53.8[v5];` +
        `[v5][6:v]xfade=transition=fade:duration=${XF}:offset=61.5[v6];` +
        `[v6][7:v]xfade=transition=fade:duration=${XF}:offset=74.2[vout]`,
      '-map',
      '[vout]',
      '-t',
      String(totalAudioDur),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      silentConcat,
    ],
    'xfade_16x9'
  );

  const srtPath = path.join(TMP_DIR, 'subs_16x9.srt');
  writeSrt(srtPath, [
    { start: 1.3, end: 4.9, text: 'Soy Pedro Aníbal Baldera Rondón, vivo en Santo Domingo' },
    { start: 5.3, end: 7.8, text: 'y nací en Pimentel, provincia Duarte.' },
    { start: 8.0, end: 12.1, text: 'A los 12 años cargaba ladrillos y cemento...' },
    { start: 12.5, end: 17.5, text: 'y salía hacia Matuán desde Pimentel.' },
    { start: 18.6, end: 22.4, text: 'Camino al cementerio nos paramos,' },
    { start: 23.1, end: 27.1, text: 'con las herramientas al hombro y las manos encalladas.' },
    { start: 27.6, end: 31.3, text: 'Lo que más recuerdo es salir de ese cementerio' },
    { start: 31.5, end: 35.6, text: 'con esas manos blancas llenas de cal...' },
    { start: 36.1, end: 40.4, text: 'y luego continuar trabajando y pensar:' },
    { start: 40.8, end: 43.2, text: '«Yo no quiero construir tumbas.»' },
    { start: 43.8, end: 48.6, text: 'Eso es lo que escribí en «El lápiz pesa más que el pico».' },
    { start: 48.9, end: 53.5, text: 'El pico me enseñó a resistir, y el lápiz a trascender.' },
    { start: 54.3, end: 57.2, text: 'Siguiendo el consejo de mi madre Masú:' },
    { start: 57.5, end: 61.3, text: '«Estudie, mijo, no suelte el lápiz.»' },
    { start: 61.6, end: 65.9, text: 'Si sientes que tu origen marcó tu destino, recuerda' },
    { start: 66.2, end: 69.9, text: 'que el destino no es herencia, es decisión.' },
    { start: 70.1, end: 74.8, text: 'Y yo no heredé un futuro distinto, lo escribí.' },
    { start: 74.9, end: 78.5, text: 'Y si conversamos del libro te preguntaría:' },
    { start: 78.7, end: 82.4, text: '¿Tú qué decides: el pico o el lápiz?' },
  ]);

  const final16x9 = path.join(OUT_DIR, 'el_lapiz_pesa_mas_que_el_pico_16x9.mp4');
  const escapedSrt = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
  runFfmpeg(
    [
      '-i',
      silentConcat,
      '-i',
      mixedAudio,
      '-vf',
      `subtitles='${escapedSrt}':force_style='FontName=DejaVu Sans,FontSize=15,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BackColour=&H80000000,BorderStyle=1,Outline=1.5,Shadow=1,MarginV=12,Alignment=2'`,
      '-c:v',
      'libx264',
      '-profile:v',
      'high',
      '-level',
      '4.1',
      '-preset',
      'medium',
      '-crf',
      '18',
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
      final16x9,
    ],
    'final_16x9_mp4'
  );
}

// ============================================================
// BUILD 9:16 VERTICAL SHORTS / REELS (30s)
// Finale closes with glowing golden pencil cover (y_tu_que_decides__2)
// ============================================================
function renderVerticalScene9x16(imgPath, outClip, durSec, options = {}) {
  const { cropBottomPx = 0, zoomStart = 1.0, zoomEnd = 1.1, isFullPoster = false, captionTop = 'MI MOTIVACIÓN' } =
    options;
  const fps = 30;
  const totalFrames = Math.round(durSec * fps);
  const cropFilter = cropBottomPx > 0 ? `crop=iw:ih-${cropBottomPx}:0:0,` : '';
  const zoomStep = ((zoomEnd - zoomStart) / totalFrames).toFixed(7);

  let filter;
  if (isFullPoster) {
    filter =
      `[0:v]hqdn3d=1.0:1.0:2:2,unsharp=5:5:0.45:3:3:0.0,` +
      `scale=1440:-2:flags=lanczos,` +
      `zoompan=z='min(zoom+${zoomStep},${zoomEnd})':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=720x1110:fps=${fps},setsar=1[poster];` +
      `color=c=#081024:s=720x1280:r=${fps}:d=${durSec},` +
      `drawbox=x=0:y=1120:w=720:h=160:color=#070709@0.95:t=fill[bg];` +
      `[bg][poster]overlay=0:10`;
  } else {
    filter =
      `[0:v]${cropFilter}hqdn3d=1.2:1.2:3:3,unsharp=5:5:0.45:3:3:0.0,split=2[bgsrc][fgsrc];` +
      `[bgsrc]scale=720:1280:force_original_aspect_ratio=increase,crop=720:1280,gblur=sigma=32,eq=brightness=-0.30:saturation=0.8,setsar=1[bg];` +
      `[fgsrc]scale=1800:-2:flags=lanczos,zoompan=z='min(zoom+${zoomStep},${zoomEnd})':x='(iw-iw/zoom)*0.5':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=720x400:fps=${fps},eq=contrast=1.05:saturation=1.06,setsar=1[fg];` +
      `[bg]drawbox=x=0:y=368:w=720:h=2:color=#FFD700@0.65:t=fill,` +
      `drawbox=x=0:y=770:w=720:h=2:color=#FFD700@0.65:t=fill[bg2];` +
      `[bg2][fg]overlay=0:370,` +
      `drawtext=fontfile=${FONT_BOLD}:text='${escText(captionTop)}':fontcolor=#FFD700:fontsize=22:x=(w-tw)/2:y=115,` +
      `drawtext=fontfile=${FONT_SERIF}:text='EL LÁPIZ PESA MÁS QUE EL PICO':fontcolor=white:fontsize=30:x=(w-tw)/2:y=155,` +
      `drawtext=fontfile=${FONT_REG}:text='«Por el día, el pico. Por la noche, el lápiz.»':fontcolor=#E4E4E7:fontsize=20:x=(w-tw)/2:y=220,` +
      `drawtext=fontfile=${FONT_REG}:text='Lic. Pedro Aníbal Baldera Rondón · Pimentel, RD':fontcolor=#A1A1AA:fontsize=16:x=(w-tw)/2:y=1175`;
  }

  runFfmpeg(
    [
      '-loop',
      '1',
      '-t',
      String(durSec),
      '-i',
      imgPath,
      '-filter_complex',
      filter,
      '-t',
      String(durSec),
      '-r',
      String(fps),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      outClip,
    ],
    path.basename(outClip)
  );
}

async function buildReel9x16() {
  const totalDur = 30.0;
  const bedWav = path.join(TMP_DIR, 'bed_30s.wav');
  generateEmotionalBedWav(bedWav, totalDur);

  const voiceSlice = path.join(TMP_DIR, 'reel_voice.wav');
  runFfmpeg(
    [
      '-i',
      VOICE_MP4,
      '-filter_complex',
      `[0:a]atrim=start=27.60:end=53.35,asetpts=PTS-STARTPTS[s1];` +
        `[0:a]atrim=start=78.72:end=82.26,asetpts=PTS-STARTPTS[s2];` +
        `[s1][s2]acrossfade=d=0.35:c1=tri:c2=tri,` +
        `aformat=sample_rates=48000:channel_layouts=stereo,` +
        `highpass=f=85,lowpass=f=11000,afftdn=nf=-25,` +
        `acompressor=threshold=-20dB:ratio=2.4:attack=12:release=180,` +
        `apad=whole_dur=${totalDur},volume=1.35[vout]`,
      '-map',
      '[vout]',
      '-t',
      String(totalDur),
      voiceSlice,
    ],
    'reel_voice_slice'
  );

  const mixedReelAudio = path.join(TMP_DIR, 'reel_mix_30s.wav');
  runFfmpeg(
    [
      '-i',
      voiceSlice,
      '-i',
      bedWav,
      '-filter_complex',
      `[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asplit=2[v1][v2];` +
        `[v2]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[v2sc];` +
        `[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,volume=0.40[music];` +
        `[music][v2sc]sidechaincompress=threshold=0.025:ratio=5:attack=40:release=400[ducked];` +
        `[v1][ducked]amix=inputs=2:duration=longest:normalize=0,` +
        `loudnorm=I=-16:TP=-1.5:LRA=7,afade=t=out:st=28.0:d=2.0[aout]`,
      '-map',
      '[aout]',
      '-t',
      String(totalDur),
      '-ar',
      '48000',
      '-ac',
      '2',
      mixedReelAudio,
    ],
    'reel_audio_mix'
  );

  const XF = 0.6;
  const r1 = path.join(TMP_DIR, 'r1_bricks.mp4');
  const r2 = path.join(TMP_DIR, 'r2_pencil.mp4');
  const r3 = path.join(TMP_DIR, 'r3_decides_glow.mp4');

  renderVerticalScene9x16(IMG_BRICKS, r1, 16.4, {
    zoomStart: 1.0,
    zoomEnd: 1.12,
    captionTop: 'VIDEO 1 · MI MOTIVACIÓN',
  });
  renderVerticalScene9x16(IMG_PENCIL, r2, 10.2, {
    cropBottomPx: 10,
    zoomStart: 1.0,
    zoomEnd: 1.1,
    captionTop: 'EL PICO VS. EL LÁPIZ',
  });
  renderVerticalScene9x16(IMG_DECIDES_GLOW, r3, 4.6, {
    isFullPoster: true,
    zoomStart: 1.0,
    zoomEnd: 1.05,
  });

  const reelSilent = path.join(TMP_DIR, 'reel_silent.mp4');
  runFfmpeg(
    [
      '-i',
      r1,
      '-i',
      r2,
      '-i',
      r3,
      '-filter_complex',
      `[0:v][1:v]xfade=transition=fade:duration=${XF}:offset=15.8[v1];` +
        `[v1][2:v]xfade=transition=fade:duration=${XF}:offset=25.4[vout]`,
      '-map',
      '[vout]',
      '-t',
      String(totalDur),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      reelSilent,
    ],
    'reel_xfade_9x16'
  );

  const srtReel = path.join(TMP_DIR, 'subs_reel.srt');
  writeSrt(srtReel, [
    { start: 0.1, end: 3.6, text: 'Lo que más recuerdo es salir\nde ese cementerio' },
    { start: 3.8, end: 7.9, text: 'con esas manos blancas\nllenas de cal...' },
    { start: 8.3, end: 12.7, text: 'y luego continuar trabajando\ny pensar:' },
    { start: 13.0, end: 15.6, text: '«Yo no quiero construir tumbas.»' },
    { start: 16.0, end: 20.8, text: 'Eso es lo que escribí en\n«El lápiz pesa más que el pico».' },
    { start: 21.1, end: 25.3, text: 'El pico me enseñó a resistir,\ny el lápiz a trascender.' },
    { start: 25.5, end: 29.2, text: '¿Tú qué decides:\nel pico o el lápiz?' },
  ]);

  const finalReel = path.join(OUT_DIR, 'el_lapiz_video1_motivacion_9x16.mp4');
  const escapedSrt = srtReel.replace(/\\/g, '/').replace(/:/g, '\\:');
  runFfmpeg(
    [
      '-i',
      reelSilent,
      '-i',
      mixedReelAudio,
      '-vf',
      `subtitles='${escapedSrt}':force_style='FontName=DejaVu Sans,FontSize=12,Bold=1,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=1,Outline=1.5,Shadow=1,MarginV=48,Alignment=2'`,
      '-c:v',
      'libx264',
      '-profile:v',
      'high',
      '-level',
      '4.1',
      '-preset',
      'medium',
      '-crf',
      '18',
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
      finalReel,
    ],
    'final_reel_9x16_mp4'
  );
}

async function main() {
  await buildFull16x9();
  await buildReel9x16();

  runFfmpeg(
    [
      '-ss',
      '00:00:05',
      '-i',
      path.join(OUT_DIR, 'el_lapiz_pesa_mas_que_el_pico_16x9.mp4'),
      '-frames:v',
      '1',
      path.join(TMP_DIR, 'check_cap1_05s.jpg'),
    ],
    'preview_cap1_05s'
  );
  runFfmpeg(
    [
      '-ss',
      '00:00:58',
      '-i',
      path.join(OUT_DIR, 'el_lapiz_pesa_mas_que_el_pico_16x9.mp4'),
      '-frames:v',
      '1',
      path.join(TMP_DIR, 'check_masu_58s.jpg'),
    ],
    'preview_masu_58s'
  );
  runFfmpeg(
    [
      '-ss',
      '00:01:21',
      '-i',
      path.join(OUT_DIR, 'el_lapiz_pesa_mas_que_el_pico_16x9.mp4'),
      '-frames:v',
      '1',
      path.join(TMP_DIR, 'check_final_81s.jpg'),
    ],
    'preview_final_81s'
  );
  runFfmpeg(
    [
      '-ss',
      '00:00:27',
      '-i',
      path.join(OUT_DIR, 'el_lapiz_video1_motivacion_9x16.mp4'),
      '-frames:v',
      '1',
      path.join(TMP_DIR, 'check_reel_27s.jpg'),
    ],
    'preview_reel_27s'
  );

  const info1 = execFileSync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration,size:stream=codec_name,width,height,pix_fmt',
    '-of',
    'compact',
    path.join(OUT_DIR, 'el_lapiz_pesa_mas_que_el_pico_16x9.mp4'),
  ]).toString();

  const info2 = execFileSync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration,size:stream=codec_name,width,height,pix_fmt',
    '-of',
    'compact',
    path.join(OUT_DIR, 'el_lapiz_video1_motivacion_9x16.mp4'),
  ]).toString();

  console.log('\n📊 16:9 Documental Master:\n' + info1);
  console.log('\n📊 9:16 Motivación Reel:\n' + info2);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
