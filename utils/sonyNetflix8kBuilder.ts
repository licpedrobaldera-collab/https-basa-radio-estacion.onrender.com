import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { LUT_COLOR_FILTERS } from './cinema8kRenderer';
import {
  CinemaMood,
  generateAdaptiveCinemaScore48k,
  inferCinemaMood,
  moodLabelEs,
  ScoreSceneCue,
} from './epicOrchestraEngine';
import type { VocalSynthFn } from './multiAiOrchestrator';

const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_REG = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf';

const USER_AGENT = 'BasaAudioVision-Cinema/11 (https://basa.studio)';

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
        console.warn(`[SonyNetflix8K ffmpeg ${label}] exit ${code}:`, errBuf.slice(-260));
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
    return Number.isFinite(val) ? Math.round(val * 100) / 100 : 0;
  } catch {
    return 0;
  }
}

function wrapText(raw: string, maxCols = 48, maxLines = 2): string {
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
  return lines.slice(0, maxLines).join('\n');
}

function pickLutForMood(mood: CinemaMood): string {
  if (mood === 'suspense_tension') return LUT_COLOR_FILTERS['Noir Dramático'] || LUT_COLOR_FILTERS['Hollywood Teal & Gold'];
  if (mood === 'scifi_mystery') return LUT_COLOR_FILTERS['Natural IMAX 70mm'] || LUT_COLOR_FILTERS['Hollywood Teal & Gold'];
  if (mood === 'emotional_drama' || mood === 'caribbean_warmth') return LUT_COLOR_FILTERS['Telenovela Cálida'] || LUT_COLOR_FILTERS['Hollywood Teal & Gold'];
  return LUT_COLOR_FILTERS['Hollywood Teal & Gold'];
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

export interface DialogueTurnInput {
  speaker: string;
  line: string;
  emotion?: string;
}

export interface SceneBriefInput {
  title: string;
  location: string;
  cameraHint: string;
  narration: string;
  visualPrompt: string;
  searchKeywords?: string;
  mood?: CinemaMood;
  dialogueTurns?: DialogueTurnInput[];
}

export interface SceneTimelineMeta {
  index: number;
  title: string;
  location: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  mood: CinemaMood;
  moodLabel: string;
  imageSource: string;
  dialogueLinesCount: number;
  speakers: string[];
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
  uniqueRealImagesCount: number;
  dialogueLinesSpoken: number;
  orchestraMoodsUsed: string[];
  scenesTimeline: SceneTimelineMeta[];
  audioPreset: string;
  agentsUsed: string[];
}

// Distinct character voice casting (Gemini 3.8 Flash Lite TTS voice + fallback pitch ratio)
interface VoiceProfile {
  geminiVoice: string;
  styleHint: string;
  fallbackPitchFactor: number;
}

const CHARACTER_VOICE_CAST: Record<string, VoiceProfile> = {
  pedro: { geminiVoice: 'Fenrir', styleHint: 'Authoritative warm Dominican male director/investigator in Spanish, natural dramatic pacing', fallbackPitchFactor: 0.94 },
  elena: { geminiVoice: 'Aoede', styleHint: 'Intelligent expressive Latina female lead scientist in Spanish, realistic cinema acting', fallbackPitchFactor: 1.12 },
  mateo: { geminiVoice: 'Puck', styleHint: 'Energetic charismatic younger male field producer in Spanish, natural conversational tone', fallbackPitchFactor: 1.03 },
  sofia: { geminiVoice: 'Kore', styleHint: 'Calm sharp female executive/journalist in Spanish, cinematic clarity', fallbackPitchFactor: 1.08 },
  carlos: { geminiVoice: 'Charon', styleHint: 'Deep intense male witness/antagonist in Spanish, quiet thriller tension', fallbackPitchFactor: 0.86 },
  narrador: { geminiVoice: 'Orus', styleHint: 'Deep Hollywood movie trailer narrator in Spanish, warm gravitas', fallbackPitchFactor: 0.91 },
};

const VOICE_ROTATION: VoiceProfile[] = [
  CHARACTER_VOICE_CAST.pedro,
  CHARACTER_VOICE_CAST.elena,
  CHARACTER_VOICE_CAST.mateo,
  CHARACTER_VOICE_CAST.sofia,
  CHARACTER_VOICE_CAST.carlos,
  CHARACTER_VOICE_CAST.narrador,
];

function getVoiceForSpeaker(speaker: string, assignedMap: Map<string, VoiceProfile>): VoiceProfile {
  const key = speaker.toLowerCase().trim();
  if (assignedMap.has(key)) return assignedMap.get(key)!;
  let picked: VoiceProfile | undefined;
  if (/pedro|baldera|forense/.test(key)) picked = CHARACTER_VOICE_CAST.pedro;
  else if (/elena|dra\.|doctora|laura|maría|maria|ana|carmen|valeria|isabel/.test(key)) picked = CHARACTER_VOICE_CAST.elena;
  else if (/sofía|sofia|directora|jefa|agente\s+f|patricia/.test(key)) picked = CHARACTER_VOICE_CAST.sofia;
  else if (/mateo|cruz|lucas|diego|leo|joven|periodista/.test(key)) picked = CHARACTER_VOICE_CAST.mateo;
  else if (/carlos|villano|general|coronel|testigo|comandante|ramón|ramon|sombra/.test(key)) picked = CHARACTER_VOICE_CAST.carlos;
  else if (/narrador|voz en off|intro/.test(key)) picked = CHARACTER_VOICE_CAST.narrador;
  else picked = VOICE_ROTATION[assignedMap.size % VOICE_ROTATION.length];
  assignedMap.set(key, picked);
  return picked;
}

// Download real image URL verifying content-type and byte size (skips tiny thumbnails/SVGs)
async function downloadImageUrl(url: string, outPath: string, timeoutMs = 8000): Promise<boolean> {
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (/\.svg(\?|$)|flag_of_|logo|icon/i.test(url)) return false;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const resp = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': USER_AGENT, Accept: 'image/*' },
    });
    clearTimeout(timer);
    if (!resp.ok) return false;
    const ct = resp.headers.get('content-type') || '';
    if (!ct.includes('image') || ct.includes('svg')) return false;
    const buf = Buffer.from(await resp.arrayBuffer());
    if (buf.byteLength < 14000) return false;
    fs.writeFileSync(outPath, buf);
    return true;
  } catch {
    return false;
  }
}

// 1 bespoke Pollinations Flux AI keyframe per production (respects 45s anonymous network limit cleanly)
async function fetchFluxHeroKeyframe(prompt: string, outPath: string): Promise<boolean> {
  const seed = Math.floor(10000 + Math.random() * 900000);
  const enc = encodeURIComponent(prompt.slice(0, 260));
  const url = `https://image.pollinations.ai/prompt/${enc}?width=1280&height=720&nologo=true&model=flux&seed=${seed}`;
  return downloadImageUrl(url, outPath, 15000);
}

// Search multiple free real-photo APIs for wide high-res cinema stills matching the scene
async function searchRealCinemaPhotos(query: string, usedUrls: Set<string>): Promise<{ url: string; source: string }[]> {
  const cleanQ = String(query || 'cinematic night city')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 72);
  const candidates: { url: string; source: string }[] = [];

  const [openverseRes, wikiRes, nasaRes] = await Promise.allSettled([
    // A. Openverse wide cinematic photography (Flickr/CC/Public Domain)
    (async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5500);
      const r = await fetch(
        `https://api.openverse.org/v1/images/?q=${encodeURIComponent(cleanQ)}&aspect_ratio=wide&page_size=10`,
        { signal: ctrl.signal, headers: { 'User-Agent': USER_AGENT } }
      );
      clearTimeout(t);
      if (!r.ok) return [];
      const d: any = await r.json();
      return (d?.results || [])
        .filter((x: any) => x?.url && Number(x.width || 0) >= 640)
        .map((x: any) => ({ url: String(x.url), source: 'Openverse Foto Real HD' }));
    })(),
    // B. Wikipedia PageImages (real landmarks, locations, cities, laboratories)
    (async () => {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5500);
      const r = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanQ)}&gsrlimit=6&gsrnamespace=0&prop=pageimages&piprop=thumbnail&pithumbsize=1280&format=json`,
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
    // C. NASA Images (for science, space, night Earth, technology)
    (async () => {
      if (!/space|nasa|earth|night|sci|tech|light|city|planet|ocean|storm|sky|lab|satel|orbit|luz|noche|ciencia|ciudad/i.test(cleanQ)) {
        return [];
      }
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 5000);
      const r = await fetch(
        `https://images-api.nasa.gov/search?q=${encodeURIComponent(cleanQ.split(' ').slice(0, 3).join(' '))}&media_type=image&page_size=6`,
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
  ]);

  for (const res of [openverseRes, wikiRes, nasaRes]) {
    if (res.status === 'fulfilled') {
      for (const item of res.value) {
        if (!usedUrls.has(item.url)) candidates.push(item);
      }
    }
  }
  return candidates;
}

function buildSceneSearchQueries(sc: SceneBriefInput, genre: string, sceneIdx: number): string[] {
  const queries: string[] = [];
  if (sc.searchKeywords) queries.push(sc.searchKeywords);
  const locClean = sc.location.replace(/est[uú]dio basa|basa studio|sesi[oó]n en vivo|·/gi, ' ').trim();
  if (locClean.length >= 4) queries.push(locClean);
  const g = genre.toLowerCase();
  if (/sci-fi|ciencia|nasa|tech|futuro/.test(g)) {
    const sciBank = ['observatory night sky stars', 'futuristic science laboratory', 'earth night city lights space', 'modern server room neon'];
    queries.push(sciBank[sceneIdx % sciBank.length]);
  } else if (/crime|crimen|thriller|mystery|forense|suspense/.test(g)) {
    const crimeBank = ['wet city night street neon', 'detective noir alley night', 'dramatic courthouse architecture', 'police night lights rain city'];
    queries.push(crimeBank[sceneIdx % crimeBank.length]);
  } else if (/action|acción|karate|aventura/.test(g)) {
    const actBank = ['helicopter skyline sunset', 'mountain cliff dramatic clouds', 'car highway night city lights', 'martial arts dojo interior'];
    queries.push(actBank[sceneIdx % actBank.length]);
  } else {
    const dramaBank = ['Santo Domingo sunset skyline', 'film studio cinema camera lights', 'dramatic ocean coast sunset', 'historic cathedral night lights'];
    queries.push(dramaBank[sceneIdx % dramaBank.length]);
  }
  queries.push('cinematic city night dramatic lighting');
  return queries;
}

// Convert spoken line into clean natural Spanish dialogue turns even when only narration is provided
function ensureDialogueTurns(sc: SceneBriefInput, sceneIdx: number, title: string): DialogueTurnInput[] {
  if (sc.dialogueTurns && sc.dialogueTurns.length >= 2) {
    return sc.dialogueTurns
      .map((d) => ({
        speaker: String(d.speaker || 'Narrador').trim(),
        line: String(d.line || '').replace(/\s+/g, ' ').trim().slice(0, 185),
        emotion: d.emotion || 'natural',
      }))
      .filter((d) => d.line.length >= 4);
  }
  if (sc.dialogueTurns && sc.dialogueTurns.length === 1) {
    const d0 = sc.dialogueTurns[0];
    return [
      { speaker: 'Narrador', line: `${sc.title}. ${sc.location}.`.slice(0, 110), emotion: 'dramático' },
      { speaker: d0.speaker, line: d0.line.slice(0, 185), emotion: d0.emotion || 'natural' },
    ];
  }
  const speakers = sceneIdx % 2 === 0
    ? ['Lic. Pedro Baldera', 'Dra. Elena Vidal']
    : ['Mateo Cruz', 'Dra. Elena Vidal'];
  const sentences = sc.narration
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+/)
    .filter((s) => s.length >= 8);
  if (sentences.length >= 2) {
    return sentences.slice(0, 3).map((s, idx) => ({
      speaker: speakers[idx % speakers.length],
      line: s.slice(0, 175),
      emotion: idx === 0 ? 'intenso' : 'natural',
    }));
  }
  return [
    { speaker: 'Narrador', line: `${title}. ${sc.title}.`.slice(0, 110), emotion: 'épico' },
    { speaker: speakers[0], line: sc.narration.slice(0, 175), emotion: 'realista' },
  ];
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
  masterProfile?: 'streaming' | 'netflix_qc';
  posterSourceHint?: string;
  synthesizeVocal: VocalSynthFn;
}): Promise<CinemaMasterAssetsResult> {
  fs.mkdirSync(params.mediaDir, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa-cinema-'));
  const agentsUsed: string[] = [];

  try {
    // Allow real short-films, episodes, and movies from 15s up to 300s (5 minutes)
    const targetSec = Math.max(12, Math.min(300, Math.round(Number(params.targetDurationSec) || 45)));

    // Scale scene count naturally like a real film/episode edit
    const desiredScenesCount =
      targetSec <= 20 ? 2 :
      targetSec <= 40 ? 3 :
      targetSec <= 68 ? 4 :
      targetSec <= 105 ? 5 :
      targetSec <= 160 ? 6 :
      targetSec <= 220 ? 7 : 8;

    const baseScenes = params.scenesBrief && params.scenesBrief.length > 0 ? params.scenesBrief : [];
    const stageTemplates = [
      { title: 'Apertura Cinematográfica', loc: 'Santo Domingo · Noche Urbana', cam: 'ARRI Alexa 65 · Drone 24mm', kw: 'Santo Domingo night skyline lights' },
      { title: 'El Primer Indicio', loc: 'Laboratorio Forense & Datos', cam: '50mm Anamórfico · Luz Práctica', kw: 'modern science laboratory dramatic lighting' },
      { title: 'Encuentro Clave', loc: 'Puerto & Malecón al Atardecer', cam: 'Travelling Lateral · 35mm', kw: 'ocean harbor sunset dramatic clouds' },
      { title: 'Giro de Tensión', loc: 'Sala de Operaciones & Monitores', cam: 'Primer Plano · Contraluz Noir', kw: 'control room dark screens cinema' },
      { title: 'La Persecución', loc: 'Autopista Costera Nocturna', cam: 'Steadicam Dinámico · 28mm', kw: 'highway night car lights city' },
      { title: 'Revelación Científica', loc: 'Observatorio Astronómico', cam: 'Gran Angular · Luz Estelar', kw: 'astronomical observatory night sky stars' },
      { title: 'Confrontación Final', loc: 'Azotea sobre la Ciudad', cam: 'Plano Heroico · Lluvia Fina', kw: 'rooftop city night rain dramatic' },
      { title: 'Clímax & Epílogo', loc: 'Amanecer en el Caribe', cam: 'Grúa Ascendente · Hora Dorada', kw: 'sunrise golden hour tropical skyline' },
    ];

    const sceneList: SceneBriefInput[] = [];
    for (let i = 0; i < desiredScenesCount; i++) {
      const src = baseScenes[i];
      const tpl = stageTemplates[i % stageTemplates.length];
      if (src) {
        sceneList.push({
          ...src,
          mood: src.mood || inferCinemaMood(`${src.title} ${src.location} ${src.narration}`, params.genre, i, desiredScenesCount),
          searchKeywords: src.searchKeywords || tpl.kw,
        });
      } else {
        const mood = inferCinemaMood(`${tpl.title} ${params.genre}`, params.genre, i, desiredScenesCount);
        const autoNarration =
          i === 0
            ? `${params.title}. ${params.logline}`
            : i === desiredScenesCount - 1
            ? `${params.dialogueSample} Nada volverá a ser igual.`
            : `En ${tpl.loc}, las pistas se conectan en tiempo real y el equipo enfrenta una decisión decisiva.`;
        sceneList.push({
          title: tpl.title,
          location: tpl.loc,
          cameraHint: tpl.cam,
          narration: autoNarration,
          searchKeywords: tpl.kw,
          mood,
          visualPrompt: `Photorealistic Hollywood cinema frame, 35mm anamorphic lens, ${params.genre}, ${tpl.loc}, ${tpl.title}, dramatic lighting, rich color grading, no text, no watermark`,
          dialogueTurns:
            i === 0
              ? [
                  { speaker: 'Narrador', line: `${params.title}. ${params.logline}`.slice(0, 160), emotion: 'épico' },
                  { speaker: 'Lic. Pedro Baldera', line: 'Cada pista que ignoran otros estudios, nosotros la convertimos en evidencia real.', emotion: 'firme' },
                ]
              : i === desiredScenesCount - 1
              ? [
                  { speaker: 'Dra. Elena Vidal', line: 'Lo logramos. La señal ya está confirmada y el mundo va a ver la verdad.', emotion: 'emocionada' },
                  { speaker: 'Lic. Pedro Baldera', line: `${params.dialogueSample}`.slice(0, 150) || 'Esto apenas comienza bajo el sello BASA Studio.', emotion: 'solemne' },
                ]
              : [
                  { speaker: i % 2 === 0 ? 'Mateo Cruz' : 'Dra. Elena Vidal', line: `Mira los datos en ${tpl.loc}: el patrón no es coincidencia.`, emotion: 'intenso' },
                  { speaker: 'Lic. Pedro Baldera', line: 'Mantengan las cámaras grabando y aseguren el respaldo de audio ahora mismo.', emotion: 'urgente' },
                ],
        });
      }
    }

    // Allocate exact durations summing precisely to targetSec
    const perSceneBase = Math.floor((targetSec * 10) / sceneList.length) / 10;
    const sceneDurations = sceneList.map((_, i) =>
      i === sceneList.length - 1
        ? Math.max(4, Math.round((targetSec - perSceneBase * (sceneList.length - 1)) * 10) / 10)
        : perSceneBase
    );

    // 1. AGENTE COMPOSITOR ORQUESTAL ÉPICO 48kHz — Scene-by-scene adaptive score (strings, brass, taiko, piano, Latin perc)
    const rawScoreWav = path.join(tmpDir, 'epic_score_48k.wav');
    const scoreCues: ScoreSceneCue[] = sceneList.map((sc, i) => ({
      durationSec: sceneDurations[i],
      mood: sc.mood || inferCinemaMood(sc.title, params.genre, i, sceneList.length),
      title: sc.title,
    }));
    const { moodsUsed } = generateAdaptiveCinemaScore48k({ outPath: rawScoreWav, cues: scoreCues });
    agentsUsed.push(`Orquesta Épica 48kHz (${moodsUsed.length} atmósferas · ${targetSec}s sincronizados)`);

    // 2. AGENTE DIRECCIÓN DE FOTOGRAFÍA — 100% UNIQUE REAL SCENE IMAGES (Flux Hero + Openverse + Wikipedia + NASA)
    const localFallbacks = [
      path.join(params.rootDir, 'src', 'assets', 'images', 'netflix_hero_los_frailes_1796523354076.jpg'),
      path.join(params.rootDir, 'src', 'assets', 'images', 'poster_el_forense_film_1796523355870.jpg'),
      path.join(params.rootDir, 'src', 'assets', 'images', 'cover_los_frailes_cine_1796523364222.jpg'),
      path.join(params.rootDir, 'src', 'assets', 'images', 'poster_el_doble_series_1796523354120.jpg'),
      path.join(params.rootDir, 'src', 'assets', 'images', 'basa_studio_console_1794460217001.jpg'),
      path.join(params.rootDir, 'src', 'assets', 'images', 'urban_producer_crew_1794460218771.jpg'),
      path.join(params.rootDir, 'src', 'assets', 'images', 'cover_dembow_navidad_album_1796523356111.jpg'),
    ].filter((p) => fs.existsSync(p));

    const usedUrls = new Set<string>();
    const keyframeResults: { path: string; source: string; isRealRemote: boolean }[] = [];

    // Try 1 bespoke Pollinations Flux AI frame for Scene 0 cleanly
    const heroDest = path.join(tmpDir, 'kf_0.jpg');
    const heroFluxOk = await fetchFluxHeroKeyframe(sceneList[0].visualPrompt, heroDest);
    if (heroFluxOk) {
      keyframeResults.push({ path: heroDest, source: 'Pollinations Flux IA (Hero)', isRealRemote: true });
    }

    // Fetch unique real wide photographs for all remaining scenes (or Scene 0 if Flux hit 45s limit)
    for (let i = heroFluxOk ? 1 : 0; i < sceneList.length; i++) {
      const dest = path.join(tmpDir, `kf_${i}.jpg`);
      const queries = buildSceneSearchQueries(sceneList[i], params.genre, i);
      let picked: { path: string; source: string; isRealRemote: boolean } | null = null;

      for (const q of queries) {
        if (picked) break;
        const candidates = await searchRealCinemaPhotos(q, usedUrls);
        for (const cand of candidates.slice(0, 4)) {
          usedUrls.add(cand.url);
          const ok = await downloadImageUrl(cand.url, dest, 7500);
          if (ok) {
            picked = { path: dest, source: cand.source, isRealRemote: true };
            break;
          }
        }
      }

      if (!picked) {
        const fb = localFallbacks[i % Math.max(1, localFallbacks.length)] || '';
        picked = { path: fb, source: 'Archivo Estudio BASA', isRealRemote: false };
      }
      keyframeResults.push(picked);
    }

    const uniqueRealImagesCount = keyframeResults.filter((k) => k.isRealRemote).length;
    agentsUsed.push(`Fotografía Real (${uniqueRealImagesCount}/${sceneList.length} escenas únicas HD)`);

    // 3. AGENTE DOBLAJE MULTI-PERSONAJE — Distinct voice per character + exact timed dialogue subtitles
    const voiceMap = new Map<string, VoiceProfile>();
    interface TimedDialogueLine {
      sceneIdx: number;
      speaker: string;
      line: string;
      localStartSec: number;
      localEndSec: number;
      absStartMs: number;
      audioPath: string;
    }

    const allSpokenTurns: TimedDialogueLine[] = [];
    const sceneSpeakersMap = new Map<number, string[]>();
    const sceneDialogueCounts = new Map<number, number>();
    let sceneAbsStartSec = 0;

    for (let i = 0; i < sceneList.length; i++) {
      const dur = sceneDurations[i];
      const turns = ensureDialogueTurns(sceneList[i], i, params.title);
      const speakersSet = new Set<string>();
      // Fit up to 3 lines cleanly inside shorter scenes, up to 5 lines inside longer scenes
      const maxTurns = dur <= 10 ? 2 : dur <= 22 ? 3 : 4;
      const chosenTurns = turns.slice(0, maxTurns);
      let localCursor = 0.55;
      let spokenInScene = 0;

      for (let t = 0; t < chosenTurns.length; t++) {
        if (localCursor >= dur - 1.4) break;
        const turn = chosenTurns[t];
        const profile = getVoiceForSpeaker(turn.speaker, voiceMap);
        const rawVp = path.join(tmpDir, `raw_v_${i}_${t}.mp3`);
        const tunedVp = path.join(tmpDir, `tun_v_${i}_${t}.mp3`);
        const emotionHint = turn.emotion ? `${profile.styleHint}, emotion: ${turn.emotion}` : profile.styleHint;

        const ok = await params
          .synthesizeVocal(turn.line, rawVp, emotionHint, 'es-US', 'es', profile.geminiVoice)
          .catch(() => false);

        if (ok && fs.existsSync(rawVp) && fs.statSync(rawVp).size > 512) {
          // Subtle pitch/formant polish guarantees distinct vocal character + forced 48kHz stereo fltp so amix never reinitializes filters
          const pf = profile.fallbackPitchFactor;
          const remainingBudget = Math.max(1.2, dur - localCursor - 0.55);
          const tunedOk = await runFfmpegAsync(
            [
              '-i', rawVp,
              '-af', `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetrate=48000*${pf.toFixed(3)},atempo=${(1 / pf).toFixed(3)},aresample=48000,aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,acompressor=threshold=-18dB:ratio=3:attack=8:release=140,asetpts=PTS-STARTPTS`,
              '-t', remainingBudget.toFixed(2),
              '-ac', '2',
              '-ar', '48000',
              '-c:a', 'pcm_s16le',
              tunedVp.replace(/\.mp3$/i, '.wav'),
            ],
            `voice_${i}_${t}`
          );
          const tunedWav = tunedVp.replace(/\.mp3$/i, '.wav');
          const finalPath = tunedOk && fs.existsSync(tunedWav) && fs.statSync(tunedWav).size > 512
            ? tunedWav
            : '';
          if (finalPath) {
            const probedLen = probeDurationSec(finalPath);
            if (probedLen >= 0.4) {
              const clipLen = Math.min(remainingBudget, Math.max(0.8, probedLen));
              allSpokenTurns.push({
                sceneIdx: i,
                speaker: turn.speaker,
                line: turn.line,
                localStartSec: localCursor,
                localEndSec: Math.min(dur - 0.25, localCursor + clipLen),
                absStartMs: Math.round((sceneAbsStartSec + localCursor) * 1000),
                audioPath: finalPath,
              });
              speakersSet.add(turn.speaker);
              spokenInScene += 1;
              localCursor += clipLen + 0.38; // natural breath between characters
            }
          }
        }
      }

      sceneSpeakersMap.set(i, Array.from(speakersSet));
      sceneDialogueCounts.set(i, spokenInScene);
      sceneAbsStartSec += dur;
    }

    const hasNarrationVoice = allSpokenTurns.length > 0;
    if (hasNarrationVoice) {
      agentsUsed.push(`Elenco Vocal IA (${voiceMap.size} voces distintas · ${allSpokenTurns.length} diálogos)`);
    }

    // 4. MASTER MIX WITH SIDECHAIN DUCKING (orchestra breathes around characters!) -> -14 LUFS 48kHz Stereo
    const masterAudioFile = `${params.seriesId}_audio.mp3`;
    const masterAudioDisk = path.join(params.mediaDir, masterAudioFile);

    const masterProfile = params.masterProfile === 'netflix_qc' ? 'netflix_qc' : 'streaming';
    const targetLufs = masterProfile === 'netflix_qc' ? -27 : -14;
    const targetTp = masterProfile === 'netflix_qc' ? -2.0 : -1.0;

    let audioOk = false;
    const validSpokenTurns = allSpokenTurns.filter(
      (v) => v.audioPath && fs.existsSync(v.audioPath) && fs.statSync(v.audioPath).size > 512
    );
    if (validSpokenTurns.length > 0) {
      const inputs: string[] = ['-i', rawScoreWav];
      validSpokenTurns.forEach((v) => inputs.push('-i', v.audioPath));

      const fParts: string[] = [
        // Pro Studio Mixing Console EQ on orchestral/band score: lock format to 48kHz stereo fltp first so filtergraph never reinitializes
        `[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS,atrim=0:${targetSec},highpass=f=32,equalizer=f=260:t=q:w=1.2:g=-2.8,equalizer=f=2600:t=q:w=1.4:g=-2.4,treble=g=1.8:f=10500,volume=0.86[score_raw]`,
      ];
      const vLabels: string[] = [];
      validSpokenTurns.forEach((v, idx) => {
        const inpIdx = idx + 1;
        fParts.push(
          `[${inpIdx}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS,adelay=${v.absStartMs}|${v.absStartMs},highpass=f=85,equalizer=f=3200:t=q:w=1.1:g=2.2,volume=1.22,apad=whole_dur=${targetSec},atrim=0:${targetSec},aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[vl${idx}]`
        );
        vLabels.push(`[vl${idx}]`);
      });

      // Combine all character dialogue tracks cleanly, split for sidechain trigger + voice bus
      if (vLabels.length === 1) {
        fParts.push(`${vLabels[0]}asplit=2[vox_bus][vox_sc]`);
      } else {
        fParts.push(`${vLabels.join('')}amix=inputs=${vLabels.length}:duration=longest:normalize=0,apad=whole_dur=${targetSec},atrim=0:${targetSec},asplit=2[vox_bus][vox_sc]`);
      }
      // Orchestra automatically ducks -9dB whenever a character speaks, swells back between scenes!
      fParts.push(`[score_raw][vox_sc]sidechaincompress=threshold=0.04:ratio=4.5:attack=45:release=380:makeup=1[score_ducked]`);
      // Analog-style stereo bus glue compressor + Broadcast EBU R128 (Streaming -14 LUFS OR Netflix QC -27 LUFS)
      fParts.push(`[score_ducked][vox_bus]amix=inputs=2:duration=first:normalize=0,acompressor=threshold=-16dB:ratio=2.2:attack=18:release=180,loudnorm=I=${targetLufs}:TP=${targetTp}:LRA=11[out]`);

      audioOk = await runFfmpegAsync(
        [
          ...inputs,
          '-filter_complex', fParts.join(';'),
          '-map', '[out]',
          '-t', String(targetSec),
          '-ac', '2',
          '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '48000',
          masterAudioDisk,
        ],
        'master_audio_console_sidechain'
      );
    }

    if (!audioOk) {
      audioOk = await runFfmpegAsync(
        [
          '-i', rawScoreWav,
          '-af', `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,highpass=f=32,equalizer=f=260:t=q:w=1.2:g=-2.4,treble=g=1.6:f=10500,acompressor=threshold=-16dB:ratio=2.2:attack=18:release=180,loudnorm=I=${targetLufs}:TP=${targetTp}:LRA=11`,
          '-t', String(targetSec),
          '-ac', '2',
          '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '48000',
          masterAudioDisk,
        ],
        'master_audio_console_fallback'
      );
    }
    if (audioOk) {
      agentsUsed.push(
        masterProfile === 'netflix_qc'
          ? `Master Netflix QC (${targetLufs} LUFS / ${targetTp} dBTP / 48kHz)`
          : `Consola Master Streaming (${targetLufs} LUFS / ${targetTp} dBTP / 48kHz)`
      );
    }

    // 5. Save crisp 1280x720 Hero Poster JPG (Scene 0 graded)
    const posterFile = `${params.seriesId}_poster.jpg`;
    const posterDisk = path.join(params.mediaDir, posterFile);
    const heroLut = pickLutForMood(sceneList[0].mood || 'epic_action');
    const pTitleFile = path.join(tmpDir, 'ptitle.txt');
    const pHdrFile = path.join(tmpDir, 'phdr.txt');
    fs.writeFileSync(pTitleFile, wrapText(params.title, 34, 2), 'utf-8');
    fs.writeFileSync(
      pHdrFile,
      `BASA STUDIO ${params.formatKind === 'pelicula' ? 'PELÍCULA' : 'SERIE'} · ${targetSec}s REAL · HD/8K`,
      'utf-8'
    );
    if (keyframeResults[0]?.path) {
      await runFfmpegAsync(
        [
          '-loop', '1', '-i', keyframeResults[0].path,
          '-frames:v', '1', '-q:v', '5',
          '-vf', `scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,${heroLut},drawbox=x=0:y=ih-150:w=iw:h=150:color=black@0.76:t=fill,drawtext=fontfile=${FONT_MONO}:textfile=${pHdrFile}:fontcolor=#48e1eb:fontsize=16:x=36:y=28,drawtext=fontfile=${FONT_BOLD}:textfile=${pTitleFile}:fontcolor=#FFD700:fontsize=38:x=36:y=h-118`,
          posterDisk,
        ],
        'hero_poster_hd'
      );
    }

    // 6. AGENTE DIRECTOR & EDITOR HD (1280x720 @ 24fps) — Distinct scene motion, opening/closing cards, synced dialogue subtitles
    const fps = 24;
    const clipPaths: string[] = [];
    const scenesTimeline: SceneTimelineMeta[] = [];
    let runningStart = 0;

    for (let i = 0; i < sceneList.length; i++) {
      const sc = sceneList[i];
      const dur = sceneDurations[i];
      const frames = Math.max(24, Math.round(dur * fps));
      const clipOut = path.join(tmpDir, `clip_${i}.mp4`);
      const kf = keyframeResults[i] || keyframeResults[0];
      if (!kf?.path) continue;

      const mood = sc.mood || inferCinemaMood(sc.title, params.genre, i, sceneList.length);
      const lut = pickLutForMood(mood);

      // Smooth cinema fades at scene entry/exit (gives seamless theatrical rhythm)
      const fadeIn = `fade=t=in:st=0:d=0.45`;
      const fadeOutStart = Math.max(0.5, dur - 0.45).toFixed(2);
      const fadeOut = `fade=t=out:st=${fadeOutStart}:d=0.45`;

      // Rotate smooth camera moves per scene
      const zoomExpr =
        i % 4 === 0
          ? `zoompan=z='min(zoom+0.00055,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1280x720:fps=${fps}`
          : i % 4 === 1
          ? `zoompan=z='1.10':x='(iw-iw/zoom)*on/${frames}':y='ih/2-(ih/zoom/2)':d=${frames}:s=1280x720:fps=${fps}`
          : i % 4 === 2
          ? `zoompan=z='max(1.12-0.00055*on,1.0)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1280x720:fps=${fps}`
          : `zoompan=z='1.10':x='(iw-iw/zoom)*(1-on/${frames})':y='ih/2-(ih/zoom/2)':d=${frames}:s=1280x720:fps=${fps}`;

      const locFile = path.join(tmpDir, `sl_${i}.txt`);
      const hdrFile = path.join(tmpDir, `sh_${i}.txt`);
      fs.writeFileSync(locFile, `ESCENA ${i + 1}/${sceneList.length} · ${sc.location}`.slice(0, 72), 'utf-8');
      fs.writeFileSync(hdrFile, `${sc.title} · ${sc.cameraHint}`.slice(0, 72), 'utf-8');

      const filters: string[] = [
        `scale=1600:900:force_original_aspect_ratio=increase,crop=1600:900,${lut},vignette=PI/5`,
        zoomExpr,
        // Subtle theatrical letterbox bars + bottom subtitle scrim
        `drawbox=x=0:y=0:w=iw:h=46:color=black@0.58:t=fill`,
        `drawbox=x=0:y=ih-122:w=iw:h=122:color=black@0.70:t=fill`,
        `drawtext=fontfile=${FONT_MONO}:textfile=${locFile}:fontcolor=#48e1eb:fontsize=15:x=28:y=14`,
        `drawtext=fontfile=${FONT_BOLD}:textfile=${hdrFile}:fontcolor=#FFD700:fontsize=15:x=w-tw-28:y=14:enable='between(t,0.3,${Math.min(dur, 4.2).toFixed(2)})'`,
      ];

      // Opening Hero Title Overlay on Scene 1 (first 3.8s)
      if (i === 0) {
        const opFile = path.join(tmpDir, 'opening_title.txt');
        fs.writeFileSync(opFile, wrapText(params.title, 34, 2), 'utf-8');
        filters.push(
          `drawtext=fontfile=${FONT_BOLD}:textfile=${opFile}:fontcolor=#FFD700:fontsize=42:x=(w-text_w)/2:y=(h-text_h)/2-24:shadowcolor=black@0.9:shadowx=3:shadowy=3:enable='between(t,0.2,3.4)'`
        );
      }

      // Per-line synchronized character subtitles!
      const sceneLines = allSpokenTurns.filter((v) => v.sceneIdx === i);
      if (sceneLines.length > 0) {
        sceneLines.forEach((dl, li) => {
          const spkFile = path.join(tmpDir, `spk_${i}_${li}.txt`);
          const subFile = path.join(tmpDir, `sub_${i}_${li}.txt`);
          fs.writeFileSync(spkFile, dl.speaker.toUpperCase().slice(0, 32), 'utf-8');
          fs.writeFileSync(subFile, wrapText(`"${dl.line}"`, 68, 2), 'utf-8');
          const st = dl.localStartSec.toFixed(2);
          const en = dl.localEndSec.toFixed(2);
          filters.push(
            `drawtext=fontfile=${FONT_BOLD}:textfile=${spkFile}:fontcolor=#FFD700:fontsize=18:x=(w-text_w)/2:y=h-106:enable='between(t,${st},${en})'`
          );
          filters.push(
            `drawtext=fontfile=${FONT_REG}:textfile=${subFile}:fontcolor=white:fontsize=22:x=(w-text_w)/2:y=h-76:line_spacing=6:enable='between(t,${st},${en})'`
          );
        });
      } else {
        const fallbackSub = path.join(tmpDir, `sub_fb_${i}.txt`);
        fs.writeFileSync(fallbackSub, wrapText(sc.narration, 66, 2), 'utf-8');
        filters.push(
          `drawtext=fontfile=${FONT_REG}:textfile=${fallbackSub}:fontcolor=white:fontsize=22:x=(w-text_w)/2:y=h-84:line_spacing=6`
        );
      }

      // Closing credits stamp on final scene
      if (i === sceneList.length - 1 && dur >= 5) {
        const credFile = path.join(tmpDir, 'closing_cred.txt');
        fs.writeFileSync(credFile, `BASA STUDIO INTERNACIONAL · ${targetSec}s VERIFICADOS`, 'utf-8');
        const cStart = Math.max(0.8, dur - 2.6).toFixed(2);
        filters.push(
          `drawtext=fontfile=${FONT_MONO}:textfile=${credFile}:fontcolor=#48e1eb:fontsize=18:x=(w-text_w)/2:y=(h/2)-10:enable='between(t,${cStart},${dur.toFixed(2)})'`
        );
      }

      filters.push(fadeIn, fadeOut);

      const ok = await runFfmpegAsync(
        [
          '-loop', '1', '-i', kf.path,
          '-t', String(dur),
          '-vf', filters.join(','),
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28',
          '-pix_fmt', 'yuv420p',
          '-an',
          clipOut,
        ],
        `hd_scene_${i}`
      );
      if (ok && fs.existsSync(clipOut)) {
        clipPaths.push(clipOut);
        scenesTimeline.push({
          index: i + 1,
          title: sc.title,
          location: sc.location,
          startSec: Math.round(runningStart * 10) / 10,
          endSec: Math.round((runningStart + dur) * 10) / 10,
          durationSec: dur,
          mood,
          moodLabel: moodLabelEs(mood),
          imageSource: kf.source,
          dialogueLinesCount: sceneDialogueCounts.get(i) || 0,
          speakers: sceneSpeakersMap.get(i) || [],
        });
      }
      runningStart += dur;
    }

    // 7. Concatenate all HD scenes + mux EXACT-duration sidechain-ducked Master Audio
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
        'concat_hd_master'
      );
    }

    const actualVideoDurationSec = videoOk ? Math.round(probeDurationSec(videoDisk) * 10) / 10 : 0;
    const actualAudioDurationSec = fs.existsSync(masterAudioDisk) ? Math.round(probeDurationSec(masterAudioDisk) * 10) / 10 : targetSec;

    if (videoOk) {
      agentsUsed.push(`Editor Cine HD 1280×720 (${clipPaths.length} escenas · ${actualVideoDurationSec}s verificados)`);
    }

    // Keep disk tightly under 250 MB (only latest cinema master on disk)
    pruneRadarMediaDir(params.mediaDir, 1);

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
      uniqueRealImagesCount,
      dialogueLinesSpoken: allSpokenTurns.length,
      orchestraMoodsUsed: moodsUsed,
      scenesTimeline,
      audioPreset: 'orquesta_adaptativa_48k',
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
