import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { generateAdaptiveCinemaScore48k, CinemaMood } from './epicOrchestraEngine';
import { LUT_COLOR_FILTERS } from './cinema8kRenderer';
import type { VocalSynthFn } from './multiAiOrchestrator';

export interface CameraRigSpec {
  camNumber: number;
  code: string;
  body: string;
  lens: string;
  role: string;
  motionLabel: string;
  defaultAngleNote: string;
}

export const EIGHT_CAMERA_RIGS: CameraRigSpec[] = [
  { camNumber: 1, code: 'CÁM 1', body: 'ARRI Alexa 35', lens: '24mm IMAX', role: 'Master Wide', motionLabel: 'Crane Ascendente', defaultAngleNote: 'Establece escala global del escenario con horizonte cinematográfico.' },
  { camNumber: 2, code: 'CÁM 2', body: 'RED V-Raptor 8K', lens: '35mm Anamórfico', role: 'Hero Dolly-In', motionLabel: 'Dolly-In Lento', defaultAngleNote: 'Acercamiento progresivo que incrementa tensión y foco emocional.' },
  { camNumber: 3, code: 'CÁM 3', body: 'Sony Venice 2', lens: '85mm f/1.4', role: 'Close-Up Emoción', motionLabel: 'Respiración Óptica', defaultAngleNote: 'Primer plano íntimo con bokeh profundo y luz práctica motivada.' },
  { camNumber: 4, code: 'CÁM 4', body: 'Blackmagic URSA 12K', lens: '50mm Prime', role: 'Tracking Izq→Der', motionLabel: 'Travelling Lateral', defaultAngleNote: 'Seguimiento lateral constante para dinamismo narrativo.' },
  { camNumber: 5, code: 'CÁM 5', body: 'ARRI Alexa Mini LF', lens: '65mm Cine', role: 'Contra-Plano Der→Izq', motionLabel: 'Over-the-Shoulder', defaultAngleNote: 'Contraplano de reacción dramática que profundiza el conflicto.' },
  { camNumber: 6, code: 'CÁM 6', body: 'DJI Inspire 3 8K', lens: '18mm Ultra-Wide', role: 'Drone Cenital', motionLabel: 'Drift Aéreo', defaultAngleNote: 'Plano aéreo envolvente que conecta personaje y territorio.' },
  { camNumber: 7, code: 'CÁM 7', body: 'Sony FX9 Cine', lens: '40mm Prime', role: 'Handheld Tensión', motionLabel: 'Pulso Documental', defaultAngleNote: 'Cámara en mano controlada para urgencia realista tipo thriller.' },
  { camNumber: 8, code: 'CÁM 8', body: 'IMAX 70mm Virtual', lens: '28mm Master', role: 'Hero Pull-Back', motionLabel: 'Pull-Back Épico', defaultAngleNote: 'Cierre monumental revelando la magnitud completa de la escena.' },
];

export interface EightCamShotRecord {
  camNumber: number;
  code: string;
  body: string;
  lens: string;
  role: string;
  motionLabel: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  shotTitle: string;
  narrationLine: string;
  speaker: string;
  searchKeywords: string;
  imageSource: string;
  thumbUrl?: string;
}

export interface EightCamProductionRecord {
  id: string;
  title: string;
  trendRef: string;
  premise: string;
  genre: string;
  mood: CinemaMood;
  masterProfile: 'streaming' | 'netflix_qc';
  targetLufs: number;
  durationSec: number;
  actualVideoDurationSec: number;
  shots: EightCamShotRecord[];
  uniqueImagesCount: number;
  spokenShotsCount: number;
  videoUrl: string;
  audioUrl: string;
  gridUrl: string;
  posterUrl: string;
  engineUsed: string;
  publishedToChannel: boolean;
  createdAt: string;
}

const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_REG = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf';
const USER_AGENT = 'Mozilla/5.0 (compatible; BASA-Studio-8Cam/11.0)';

function runFfmpegAsync(args: string[], label: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn('ffmpeg', ['-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
    let errBuf = '';
    child.stderr?.on('data', (d) => {
      errBuf += d.toString();
      if (errBuf.length > 1500) errBuf = errBuf.slice(-1500);
    });
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch { /* ignore */ }
      console.warn(`8Cam FFmpeg timeout (${label})`);
      resolve(false);
    }, 90000);
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        console.warn(`8Cam FFmpeg fail (${label}):`, errBuf.slice(-280));
      }
      resolve(code === 0);
    });
    child.on('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

function probeDurationSec(filePath: string): number {
  try {
    if (!fs.existsSync(filePath)) return 0;
    const r = spawnSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
      { encoding: 'utf8', timeout: 5000 }
    );
    const val = parseFloat((r.stdout || '').trim());
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function wrapText(text: string, maxChars = 64, maxLines = 2): string {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length <= maxChars) {
      cur = (cur + ' ' + w).trim();
    } else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines.join('\n');
}

function pickLut(mood: CinemaMood): string {
  if (mood === 'suspense_tension') return LUT_COLOR_FILTERS['Noir Dramático'];
  if (mood === 'caribbean_warmth') return LUT_COLOR_FILTERS['Telenovela Cálida'];
  if (mood === 'emotional_drama') return LUT_COLOR_FILTERS['Natural IMAX 70mm'];
  return LUT_COLOR_FILTERS['Hollywood Teal & Gold'];
}

async function downloadImg(url: string, outPath: string, timeoutMs = 8000): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': USER_AGENT, Accept: 'image/*' },
    });
    clearTimeout(t);
    if (!res.ok) return false;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('image') || ct.includes('svg')) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength < 12000) return false;
    fs.writeFileSync(outPath, buf);
    return true;
  } catch {
    return false;
  }
}

async function searchUniquePhotosForShot(query: string, usedUrls: Set<string>): Promise<{ url: string; source: string }[]> {
  const cleanQ = String(query || 'cinematic night city')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
  const out: { url: string; source: string }[] = [];

  const [wikiRes, nasaRes, ovRes] = await Promise.allSettled([
    (async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5500);
      const r = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanQ)}&gsrlimit=8&gsrnamespace=0&prop=pageimages&piprop=thumbnail&pithumbsize=1280&format=json`,
        { signal: ctrl.signal, headers: { 'User-Agent': USER_AGENT } }
      );
      clearTimeout(t);
      if (!r.ok) return [];
      const d: any = await r.json();
      return Object.values(d?.query?.pages || {})
        .map((p: any) => p?.thumbnail?.source)
        .filter((u: any) => typeof u === 'string' && !/flag_of_|coat_of_arms|map_of|\.svg/i.test(u))
        .map((u: string) => ({ url: u, source: 'Wikipedia Escenario Real' }));
    })(),
    (async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5500);
      const r = await fetch(
        `https://images-api.nasa.gov/search?q=${encodeURIComponent(cleanQ.split(' ').slice(0, 3).join(' '))}&media_type=image&page_size=8`,
        { signal: ctrl.signal, headers: { 'User-Agent': USER_AGENT } }
      );
      clearTimeout(t);
      if (!r.ok) return [];
      const d: any = await r.json();
      return (d?.collection?.items || [])
        .map((it: any) => it?.links?.[0]?.href)
        .filter((u: any) => typeof u === 'string' && u.startsWith('http'))
        .map((u: string) => ({ url: u, source: 'NASA Archivo HD' }));
    })(),
    (async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 4500);
      const r = await fetch(
        `https://api.openverse.org/v1/images/?q=${encodeURIComponent(cleanQ)}&aspect_ratio=wide&page_size=8`,
        { signal: ctrl.signal, headers: { 'User-Agent': USER_AGENT } }
      );
      clearTimeout(t);
      if (!r.ok) return [];
      const d: any = await r.json();
      return (d?.results || [])
        .filter((x: any) => x?.url && Number(x.width || 0) >= 640)
        .map((x: any) => ({ url: String(x.url), source: 'Openverse Foto HD' }));
    })(),
  ]);

  for (const res of [wikiRes, nasaRes, ovRes]) {
    if (res.status === 'fulfilled') {
      for (const c of res.value) {
        if (!usedUrls.has(c.url)) out.push(c);
      }
    }
  }
  return out;
}

export function pruneEightCamMediaDir(mediaDir: string, keepJobs = 1) {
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
      const m = f.name.match(/^(basa_8cam_\d+)/);
      if (m && keepPrefixes.size < keepJobs) keepPrefixes.add(m[1]);
    }
    for (const f of files) {
      const m = f.name.match(/^(basa_8cam_\d+)/);
      if (!m || !keepPrefixes.has(m[1])) {
        try { fs.unlinkSync(f.full); } catch { /* ignore */ }
      }
    }
  } catch {
    // ignore
  }
}

export class EightCameraDirectorManager {
  private filePath: string;
  private mediaDir: string;
  private rootDir: string;
  private records: EightCamProductionRecord[] = [];

  constructor(dataDir: string, rootDir: string) {
    this.rootDir = rootDir;
    fs.mkdirSync(dataDir, { recursive: true });
    this.mediaDir = path.join(dataDir, 'eight_cam_media');
    fs.mkdirSync(this.mediaDir, { recursive: true });
    this.filePath = path.join(dataDir, 'eight_cam_scenes.json');
    this.records = this.load();
  }

  public getMediaDir(): string {
    return this.mediaDir;
  }

  public getRecords(): EightCamProductionRecord[] {
    return this.records;
  }

  private load(): EightCamProductionRecord[] {
    try {
      if (fs.existsSync(this.filePath)) {
        const p = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
        if (Array.isArray(p)) return p;
      }
    } catch {
      // ignore
    }
    return [];
  }

  private save() {
    try {
      this.records = this.records.slice(0, 12);
      fs.writeFileSync(this.filePath, JSON.stringify(this.records, null, 2), 'utf-8');
    } catch {
      // ignore
    }
  }

  public async produceEightCameraScene(params: {
    premise: string;
    trendRef?: string;
    genre?: string;
    mood?: CinemaMood;
    durationSec?: number;
    masterProfile?: 'streaming' | 'netflix_qc';
    generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
    synthesizeVocal: VocalSynthFn;
  }): Promise<EightCamProductionRecord> {
    const id = `basa_8cam_${Date.now()}`;
    const totalDur = Math.max(24, Math.min(64, Math.round(Number(params.durationSec) || 32)));
    const shotDur = Math.round((totalDur / 8) * 100) / 100;
    const mood: CinemaMood = params.mood || 'epic_action';
    const masterProfile: 'streaming' | 'netflix_qc' = params.masterProfile === 'netflix_qc' ? 'netflix_qc' : 'streaming';
    const targetLufs = masterProfile === 'netflix_qc' ? -27 : -14;
    const targetTp = masterProfile === 'netflix_qc' ? -2.0 : -1.0;
    const genre = (params.genre || 'Thriller / Ciencia-Ficción').slice(0, 60);
    const trendRef = (params.trendRef || 'Tendencia Global Sony/Netflix').slice(0, 80);
    const cleanPremise = (params.premise || 'Un hallazgo científico bajo lluvia nocturna cambia el destino del planeta').trim();

    let title = `ESCENA 8C · ${cleanPremise.toUpperCase().slice(0, 40)}`;
    let engineUsed = 'BASA 8-Camera Director + Multi-Source Real Media + FFmpeg 48kHz';

    let shotPlans = EIGHT_CAMERA_RIGS.map((rig, i) => ({
      camNumber: rig.camNumber,
      shotTitle: `${rig.role} · Toma ${i + 1}`,
      speaker: i % 3 === 0 ? 'Narrador BASA' : i % 2 === 0 ? 'Dra. Elena Vidal' : 'Lic. Pedro Baldera',
      narrationLine: [
        `La lluvia cae sobre el horizonte mientras la señal despierta.`,
        `Nadie imaginaba que el código llevaría hasta aquí.`,
        `En su mirada se decide el futuro de millones.`,
        `Cada segundo cuenta entre la sombra y la verdad.`,
        `Al otro lado, alguien observa en absoluto silencio.`,
        `Desde las alturas, la ciudad entera parece contener el aliento.`,
        `No hay vuelta atrás cuando la evidencia sale a la luz.`,
        `Así comienza la historia que cambiará el cine global.`,
      ][i],
      searchKeywords: [
        'futuristic city night skyline',
        'cinema rain street neon lights',
        'science laboratory dark dramatic',
        'observatory stars night sky',
        'earth night space nasa lights',
        'aerial night highway city',
        'concert stage dramatic spotlight',
        'ocean storm sunset horizon',
      ][i],
    }));

    const aiPrompt = `Eres Director de Fotografía 8-Cámaras y Showrunner estilo Sony Pictures / Netflix en BASA STUDIO (Lic. Pedro Baldera).
Recrea e imagina una ESCENA NARRADA cinematográfica de altísimo impacto inspirada en:
Premisa: "${cleanPremise}"
Tendencia de referencia: "${trendRef}" (${genre})

Diseña EXACTAMENTE 8 tomas consecutivas (una por cada cámara profesional: 1 Master Wide, 2 Hero Dolly-In, 3 Close-Up, 4 Tracking Lateral, 5 Contraplano, 6 Drone Aéreo, 7 Handheld Tensión, 8 Pull-Back Épico).
Cada toma debe tener una línea corta narrada (máximo 14 palabras) y palabras clave EN INGLÉS concretas para buscar una fotografía real distinta de esa escena.
Devuelve SOLO JSON válido:
{
  "title": "TITULO EPICO EN MAYUSCULAS (máx 44 chars)",
  "shots": [
    {
      "camNumber": 1,
      "shotTitle": "Nombre corto de la toma",
      "speaker": "Narrador BASA",
      "narrationLine": "Frase dramática corta para narrar en español (máx 14 palabras)",
      "searchKeywords": "2-4 english words concrete photo query"
    }
  ]
}`;

    const gem = await params.generateJsonWithGemini(aiPrompt, 11000).catch(() => null);
    if (gem?.title && Array.isArray(gem?.shots) && gem.shots.length >= 6) {
      title = String(gem.title).toUpperCase().replace(/["*#]/g, '').trim().slice(0, 56);
      engineUsed = 'Gemini Interactions API (Director 8-Cámaras) + Real Photo Archive + FFmpeg 48kHz';
      shotPlans = EIGHT_CAMERA_RIGS.map((rig, i) => {
        const g = gem.shots.find((s: any) => Number(s?.camNumber) === rig.camNumber) || gem.shots[i];
        return {
          camNumber: rig.camNumber,
          shotTitle: String(g?.shotTitle || shotPlans[i].shotTitle).trim().slice(0, 46),
          speaker: String(g?.speaker || shotPlans[i].speaker).trim().slice(0, 28),
          narrationLine: String(g?.narrationLine || shotPlans[i].narrationLine).trim().slice(0, 120),
          searchKeywords: String(g?.searchKeywords || shotPlans[i].searchKeywords).trim().slice(0, 48),
        };
      });
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), `basa-8cam-`));
    try {
      // 1. Gather 8 UNIQUE real photography frames (fallback rotation to bundled images if network drops)
      const bundledFallbacks = [
        path.join(this.rootDir, 'src/assets/images/basa_studio_console_1794460217001.jpg'),
        path.join(this.rootDir, 'src/assets/images/poster_el_forense_film_1796523355870.jpg'),
        path.join(this.rootDir, 'src/assets/images/poster_la_noche_de_los_tigueres_1796523370000.jpg'),
      ].filter((p) => fs.existsSync(p));

      const usedUrls = new Set<string>();
      const shotImages: { path: string; source: string }[] = [];
      let uniqueImagesCount = 0;

      for (let i = 0; i < 8; i++) {
        const outImg = path.join(tmpDir, `cam_src_${i + 1}.jpg`);
        const queries = [shotPlans[i].searchKeywords, ['night city cinema', 'space galaxy stars', 'dramatic ocean sky', 'laboratory technology', 'mountain sunrise mist', 'neon street rain', 'concert lighting stage', 'bridge night reflection'][i]];
        let gotPath = '';
        let gotSource = 'BASA Archivo Estudio';
        for (const q of queries) {
          const candidates = await searchUniquePhotosForShot(q, usedUrls);
          for (const c of candidates.slice(0, 4)) {
            if (usedUrls.has(c.url)) continue;
            const ok = await downloadImg(c.url, outImg, 7000);
            if (ok) {
              usedUrls.add(c.url);
              gotPath = outImg;
              gotSource = c.source;
              uniqueImagesCount += 1;
              break;
            }
          }
          if (gotPath) break;
        }
        if (!gotPath && bundledFallbacks.length > 0) {
          gotPath = bundledFallbacks[i % bundledFallbacks.length];
        }
        shotImages.push({ path: gotPath, source: gotSource });
      }

      // 2. Generate adaptive orchestral score WAV at 48kHz stereo with evolving 8-shot dramatic arc
      const rawScoreWav = path.join(tmpDir, 'score_8cam.wav');
      generateAdaptiveCinemaScore48k({
        outPath: rawScoreWav,
        cues: [
          { durationSec: shotDur * 2, mood, title: 'Establecimiento' },
          { durationSec: shotDur * 3, mood: mood === 'emotional_drama' ? 'emotional_drama' : 'suspense_tension', title: 'Desarrollo' },
          { durationSec: shotDur * 3, mood: mood === 'caribbean_warmth' ? 'caribbean_warmth' : 'climax_finale', title: 'Clímax 8-Cámaras' },
        ],
      });

      // 3. Synthesize short narrated voice per shot & lock strictly to 48kHz stereo PCM WAV (zero FFmpeg filter reinit!)
      const voiceSpecs: { shotIdx: number; startMs: number; wavPath: string; localStart: number; localEnd: number }[] = [];
      const voiceProfiles = ['Fenrir', 'Aoede', 'Charon', 'Kore'];
      for (let i = 0; i < 8; i++) {
        const rawVp = path.join(tmpDir, `vraw_${i}.mp3`);
        const wavVp = path.join(tmpDir, `vwav_${i}.wav`);
        const line = shotPlans[i].narrationLine;
        const voiceName = voiceProfiles[i % voiceProfiles.length];
        const ok = await params.synthesizeVocal(line, rawVp, 'cinematic trailer narration', 'es-US', 'es', voiceName).catch(() => false);
        if (ok && fs.existsSync(rawVp) && fs.statSync(rawVp).size > 512) {
          const maxLen = Math.max(1.2, shotDur - 0.35);
          const convOk = await runFfmpegAsync(
            [
              '-i', rawVp,
              '-af', `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,acompressor=threshold=-18dB:ratio=3:attack=8:release=140,asetpts=PTS-STARTPTS`,
              '-t', maxLen.toFixed(2),
              '-ac', '2',
              '-ar', '48000',
              '-c:a', 'pcm_s16le',
              wavVp,
            ],
            `8cam_voice_${i}`
          );
          if (convOk && fs.existsSync(wavVp) && fs.statSync(wavVp).size > 512) {
            const clipLen = Math.min(maxLen, Math.max(0.7, probeDurationSec(wavVp)));
            const startSec = i * shotDur + 0.2;
            voiceSpecs.push({
              shotIdx: i,
              startMs: Math.round(startSec * 1000),
              wavPath: wavVp,
              localStart: 0.2,
              localEnd: Math.min(shotDur - 0.1, 0.2 + clipLen),
            });
          }
        }
      }

      // 4. Master audio mix with strict 48kHz stereo fltp normalization + sidechain ducking
      const masterAudioFile = `${id}_audio.mp3`;
      const masterAudioDisk = path.join(this.mediaDir, masterAudioFile);
      let audioOk = false;

      if (voiceSpecs.length > 0) {
        const inputs = ['-i', rawScoreWav];
        voiceSpecs.forEach((vs) => inputs.push('-i', vs.wavPath));
        const fParts: string[] = [
          `[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS,atrim=0:${totalDur},highpass=f=32,equalizer=f=260:t=q:w=1.2:g=-2.8,equalizer=f=2600:t=q:w=1.4:g=-2.2,volume=0.88[score]`,
        ];
        const vLabels: string[] = [];
        voiceSpecs.forEach((vs, idx) => {
          fParts.push(
            `[${idx + 1}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS,adelay=${vs.startMs}|${vs.startMs},highpass=f=85,equalizer=f=3200:t=q:w=1.1:g=2.4,volume=1.25,apad=whole_dur=${totalDur},atrim=0:${totalDur},aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[vl${idx}]`
          );
          vLabels.push(`[vl${idx}]`);
        });
        if (vLabels.length === 1) {
          fParts.push(`${vLabels[0]}asplit=2[vox][vsc]`);
        } else {
          fParts.push(`${vLabels.join('')}amix=inputs=${vLabels.length}:duration=longest:normalize=0,apad=whole_dur=${totalDur},atrim=0:${totalDur},asplit=2[vox][vsc]`);
        }
        fParts.push(`[score][vsc]sidechaincompress=threshold=0.04:ratio=4.5:attack=40:release=340:makeup=1[dk]`);
        fParts.push(`[dk][vox]amix=inputs=2:duration=first:normalize=0,acompressor=threshold=-16dB:ratio=2.2:attack=18:release=180,loudnorm=I=${targetLufs}:TP=${targetTp}:LRA=11[out]`);

        audioOk = await runFfmpegAsync(
          [...inputs, '-filter_complex', fParts.join(';'), '-map', '[out]', '-t', String(totalDur), '-ac', '2', '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '48000', masterAudioDisk],
          '8cam_master_mix'
        );
      }

      if (!audioOk) {
        audioOk = await runFfmpegAsync(
          [
            '-i', rawScoreWav,
            '-af', `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,highpass=f=32,loudnorm=I=${targetLufs}:TP=${targetTp}:LRA=11`,
            '-t', String(totalDur), '-ac', '2', '-c:a', 'libmp3lame', '-b:a', '128k', '-ar', '48000', masterAudioDisk,
          ],
          '8cam_master_fallback'
        );
      }

      // 5. Render 8 DISTINCT camera motion clips (1280x720 @ 24fps) + 8 crisp camera thumbnails for 4x2 switcher grid
      const fps = 24;
      const lut = pickLut(mood);
      const clipPaths: string[] = [];
      const gridInputs: string[] = [];
      const shotRecords: EightCamShotRecord[] = [];

      for (let i = 0; i < 8; i++) {
        const rig = EIGHT_CAMERA_RIGS[i];
        const plan = shotPlans[i];
        const src = shotImages[i]?.path;
        if (!src || !fs.existsSync(src)) continue;

        const frames = Math.max(24, Math.round(shotDur * fps));
        // Distinct real motion profile for EVERY camera 1..8!
        const motionExprs = [
          `zoompan=z='min(1.0+0.0007*on,1.12)':x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*(1-on/${frames})':d=${frames}:s=1280x720:fps=${fps}`, // 1 Crane Up
          `zoompan=z='min(1.0+0.0011*on,1.18)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1280x720:fps=${fps}`,             // 2 Dolly In
          `zoompan=z='1.22+0.02*sin(on/18)':x='iw/2-(iw/zoom/2)':y='ih*0.36-(ih/zoom/2)':d=${frames}:s=1280x720:fps=${fps}`,             // 3 Close-Up Breathe
          `zoompan=z='1.14':x='(iw-iw/zoom)*on/${frames}':y='ih/2-(ih/zoom/2)':d=${frames}:s=1280x720:fps=${fps}`,                      // 4 Track L->R
          `zoompan=z='1.14':x='(iw-iw/zoom)*(1-on/${frames})':y='ih/2-(ih/zoom/2)':d=${frames}:s=1280x720:fps=${fps}`,                  // 5 Counter R->L
          `zoompan=z='max(1.20-0.0009*on,1.04)':x='iw/2-(iw/zoom/2)':y='(ih-ih/zoom)*on/${frames}':d=${frames}:s=1280x720:fps=${fps}`,  // 6 Drone Drift
          `zoompan=z='1.12':x='(iw-iw/zoom)/2+8*sin(on/5)':y='(ih-ih/zoom)/2+5*cos(on/4)':d=${frames}:s=1280x720:fps=${fps}`,           // 7 Handheld
          `zoompan=z='max(1.18-0.0011*on,1.0)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1280x720:fps=${fps}`,            // 8 Pull-Back
        ];

        const badgeFile = path.join(tmpDir, `cam_b_${i}.txt`);
        const shotFile = path.join(tmpDir, `cam_s_${i}.txt`);
        const subFile = path.join(tmpDir, `cam_sub_${i}.txt`);
        fs.writeFileSync(badgeFile, `● ${rig.code}/8 · ${rig.body} · ${rig.lens}`, 'utf-8');
        fs.writeFileSync(shotFile, `${plan.shotTitle} (${rig.motionLabel})`, 'utf-8');
        fs.writeFileSync(subFile, wrapText(`${plan.speaker.toUpperCase()}: "${plan.narrationLine}"`, 64, 2), 'utf-8');

        const clipOut = path.join(tmpDir, `cam_clip_${i}.mp4`);
        const vFilters = [
          `scale=1600:900:force_original_aspect_ratio=increase,crop=1600:900,${lut},vignette=PI/5`,
          motionExprs[i],
          `drawbox=x=0:y=0:w=iw:h=44:color=black@0.65:t=fill`,
          `drawbox=x=0:y=ih-108:w=iw:h=108:color=black@0.72:t=fill`,
          `drawtext=fontfile=${FONT_MONO}:textfile=${badgeFile}:fontcolor=#48e1eb:fontsize=15:x=24:y=14`,
          `drawtext=fontfile=${FONT_BOLD}:textfile=${shotFile}:fontcolor=#FFD700:fontsize=14:x=w-tw-24:y=14`,
          `drawtext=fontfile=${FONT_REG}:textfile=${subFile}:fontcolor=white:fontsize=20:x=(w-text_w)/2:y=h-76:line_spacing=5`,
          `fade=t=in:st=0:d=0.22`,
          `fade=t=out:st=${Math.max(0.4, shotDur - 0.22).toFixed(2)}:d=0.22`,
        ];

        const okClip = await runFfmpegAsync(
          [
            '-loop', '1', '-i', src,
            '-t', shotDur.toFixed(2),
            '-vf', vFilters.join(','),
            '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '29',
            '-pix_fmt', 'yuv420p', '-an', clipOut,
          ],
          `8cam_clip_${i}`
        );

        // Compact 480x270 thumbnail for 4x2 broadcast switcher grid
        const thumbOut = path.join(tmpDir, `cam_th_${i}.jpg`);
        await runFfmpegAsync(
          [
            '-loop', '1', '-i', src, '-frames:v', '1', '-q:v', '6',
            '-vf', `scale=480:270:force_original_aspect_ratio=increase,crop=480:270,${lut},drawbox=x=0:y=0:w=iw:h=28:color=black@0.72:t=fill,drawtext=fontfile=${FONT_MONO}:textfile=${badgeFile}:fontcolor=#FFD700:fontsize=12:x=10:y=8`,
            thumbOut,
          ],
          `8cam_thumb_${i}`
        );
        if (fs.existsSync(thumbOut)) gridInputs.push(thumbOut);

        if (okClip && fs.existsSync(clipOut)) {
          clipPaths.push(clipOut);
        }

        shotRecords.push({
          camNumber: rig.camNumber,
          code: rig.code,
          body: rig.body,
          lens: rig.lens,
          role: rig.role,
          motionLabel: rig.motionLabel,
          startSec: Math.round(i * shotDur * 10) / 10,
          endSec: Math.round((i + 1) * shotDur * 10) / 10,
          durationSec: shotDur,
          shotTitle: plan.shotTitle,
          narrationLine: plan.narrationLine,
          speaker: plan.speaker,
          searchKeywords: plan.searchKeywords,
          imageSource: shotImages[i]?.source || 'BASA Estudio',
        });
      }

      // 6. Build real 4x2 Broadcast Multi-Cam Grid JPG (all 8 cameras simultaneously!)
      const gridFile = `${id}_grid.jpg`;
      const gridDisk = path.join(this.mediaDir, gridFile);
      if (gridInputs.length === 8) {
        const gArgs: string[] = [];
        gridInputs.forEach((p) => gArgs.push('-i', p));
        gArgs.push(
          '-filter_complex',
          `[0:v][1:v][2:v][3:v]hstack=inputs=4[top];[4:v][5:v][6:v][7:v]hstack=inputs=4[bot];[top][bot]vstack=inputs=2[out]`,
          '-map', '[out]', '-frames:v', '1', '-q:v', '5', gridDisk
        );
        await runFfmpegAsync(gArgs, '8cam_multiview_grid');
      }

      // 7. Save hero poster JPG (Camera 1 graded)
      const posterFile = `${id}_poster.jpg`;
      const posterDisk = path.join(this.mediaDir, posterFile);
      const pFile = path.join(tmpDir, 'ptitle.txt');
      fs.writeFileSync(pFile, wrapText(title, 34, 2), 'utf-8');
      if (shotImages[0]?.path && fs.existsSync(shotImages[0].path)) {
        await runFfmpegAsync(
          [
            '-loop', '1', '-i', shotImages[0].path, '-frames:v', '1', '-q:v', '6',
            '-vf', `scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,${lut},drawbox=x=0:y=ih-130:w=iw:h=130:color=black@0.78:t=fill,drawtext=fontfile=${FONT_BOLD}:textfile=${pFile}:fontcolor=#FFD700:fontsize=36:x=32:y=h-100`,
            posterDisk,
          ],
          '8cam_poster'
        );
      }

      // 8. Concatenate all 8 camera clips + mux exact-duration 48kHz audio
      const videoFile = `${id}_video.mp4`;
      const videoDisk = path.join(this.mediaDir, videoFile);
      let videoOk = false;
      if (clipPaths.length > 0 && fs.existsSync(masterAudioDisk)) {
        const listPath = path.join(tmpDir, 'concat8.txt');
        fs.writeFileSync(listPath, clipPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'), 'utf-8');
        videoOk = await runFfmpegAsync(
          [
            '-f', 'concat', '-safe', '0', '-i', listPath,
            '-i', masterAudioDisk,
            '-t', String(totalDur),
            '-c:v', 'copy',
            '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2',
            '-movflags', '+faststart',
            videoDisk,
          ],
          '8cam_concat_final'
        );
      }

      const actualVideoDurationSec = videoOk ? Math.round(probeDurationSec(videoDisk) * 10) / 10 : 0;

      // Disk guard: keep only 1 full 8-camera production set on disk (~2-3 MB)
      pruneEightCamMediaDir(this.mediaDir, 1);

      const rec: EightCamProductionRecord = {
        id,
        title,
        trendRef,
        premise: cleanPremise,
        genre,
        mood,
        masterProfile,
        targetLufs,
        durationSec: totalDur,
        actualVideoDurationSec,
        shots: shotRecords,
        uniqueImagesCount,
        spokenShotsCount: voiceSpecs.length,
        videoUrl: videoOk && fs.existsSync(videoDisk) ? `/eight_cam_media/${videoFile}` : '',
        audioUrl: fs.existsSync(masterAudioDisk) ? `/eight_cam_media/${masterAudioFile}` : '',
        gridUrl: fs.existsSync(gridDisk) ? `/eight_cam_media/${gridFile}` : '',
        posterUrl: fs.existsSync(posterDisk) ? `/eight_cam_media/${posterFile}` : '',
        engineUsed,
        publishedToChannel: false,
        createdAt: new Date().toISOString(),
      };

      this.records.unshift(rec);
      this.save();
      return rec;
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  }

  public markPublished(id: string) {
    const rec = this.records.find((r) => r.id === id);
    if (rec) {
      rec.publishedToChannel = true;
      this.save();
    }
  }
}
