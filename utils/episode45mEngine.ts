import fs from 'node:fs';
import path from 'node:path';
import type { VocalSynthFn } from './multiAiOrchestrator';

export type Ep45Mood =
  | 'epic_action'
  | 'suspense_tension'
  | 'emotional_drama'
  | 'scifi_mystery'
  | 'caribbean_warmth'
  | 'climax_finale';

export interface Episode45mCastMember {
  name: string;
  role: string;
  voiceName: 'Fenrir' | 'Aoede' | 'Puck' | 'Kore' | 'Charon' | 'Orus';
  photoUrl: string;
}

export interface Episode45mLine {
  index: number;
  speaker: string;
  voiceName: 'Fenrir' | 'Aoede' | 'Puck' | 'Kore' | 'Charon' | 'Orus';
  emotion: string;
  stageDirection: string;
  text: string;
  startOffsetSec: number;
  durationSec: number;
  avatarUrl?: string;
}

export interface Episode45mAct {
  actNumber: number;
  roman: string;
  title: string;
  summary: string;
  location: string;
  cameraNote: string;
  timeOfDay: string;
  mood: Ep45Mood;
  startSec: number;
  endSec: number;
  durationSec: number;
  visualUrl: string;
  lines: Episode45mLine[];
}

export interface Episode45mScript {
  seriesId: string;
  seriesTitle: string;
  genre: string;
  seal: string;
  director: string;
  episodeNumber: number;
  totalEpisodesInSeason: number;
  episodeTitle: string;
  logline: string;
  totalDurationSec: number; // 2700 (45:00)
  generatedAt: string;
  modelUsed: string;
  posterUrl: string;
  openingVideoUrl?: string;
  openingAudioUrl?: string;
  cast: Episode45mCastMember[];
  acts: Episode45mAct[];
}

const ROMANS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX'];
const ACT_DURATION_SEC = 300; // 5:00 min × 9 acts = 45:00 (2,700s)
const TOTAL_ACTS = 9;
const MAX_TTS_CACHE_FILES = 5; // Keeps disk lean (~1 MB max!)

const VOICE_POOL: Episode45mCastMember['voiceName'][] = [
  'Charon',
  'Aoede',
  'Fenrir',
  'Kore',
  'Puck',
  'Orus',
];

const FALLBACK_ACT_TEMPLATES: {
  title: string;
  location: string;
  timeOfDay: string;
  cameraNote: string;
  mood: Ep45Mood;
}[] = [
  { title: 'Apertura en Silencio', location: 'Observatorio Costero · Santo Domingo', timeOfDay: '03:14 AM', cameraNote: 'ARRI Alexa 35 · Anamórfico 40mm · Dolly lento en contraluz azul', mood: 'scifi_mystery' },
  { title: 'La Primera Pista', location: 'Laboratorio Forense BASA · Los Frailes', timeOfDay: '06:40 AM', cameraNote: 'SONY Venice 2 · 65mm · Enfoque selectivo en monitores y rostros', mood: 'suspense_tension' },
  { title: 'El Pulso de la Ciudad', location: 'Malecón y Zona Colonial · RD', timeOfDay: '11:20 AM', cameraNote: 'RED V-Raptor 8K · Steadicam · Luz dorada caribeña natural', mood: 'caribbean_warmth' },
  { title: 'Código Oculto', location: 'Centro de Datos Subterráneo · Puerto Plata', timeOfDay: '02:05 PM', cameraNote: 'ARRI Alexa 35 · 28mm · Cámara en mano controlada, sombras duras', mood: 'suspense_tension' },
  { title: 'Fractura en el Equipo', location: 'Azotea del Estudio Central · Santo Domingo', timeOfDay: '06:55 PM', cameraNote: '85mm retratos íntimos · Bokeh cálido de lluvia y neón', mood: 'emotional_drama' },
  { title: 'Frecuencia Prohibida', location: 'Sala de Misión Orbital · Estación Caribe', timeOfDay: '09:12 PM', cameraNote: 'Grúa telescópica · Reflejos cyan/dorado · Mezcla Atmos 7.1.4', mood: 'scifi_mystery' },
  { title: 'Punto de No Retorno', location: 'Puerto de Haina · Nocturno', timeOfDay: '11:08 PM', cameraNote: 'Dron cine FPV + cámara baja 24fps · Alto contraste teal & amber', mood: 'epic_action' },
  { title: 'La Verdad en Vivo', location: 'Estudio Principal · Canal BASA', timeOfDay: '12:30 AM', cameraNote: 'Plano secuencia 360° · Iluminación dramática de escenario', mood: 'emotional_drama' },
  { title: 'Nuevo Horizonte', location: 'Costa Norte · Amanecer', timeOfDay: '05:48 AM', cameraNote: 'IMAX 70mm look · Toma aérea abriendo hacia el mar', mood: 'climax_finale' },
];

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function formatSrtTime(sec: number): string {
  const msTotal = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(msTotal / 3600000);
  const m = Math.floor((msTotal % 3600000) / 60000);
  const s = Math.floor((msTotal % 60000) / 1000);
  const ms = msTotal % 1000;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function pickVoiceForName(name: string, index: number): Episode45mCastMember['voiceName'] {
  const lower = String(name || '').toLowerCase();
  if (/lic\.|pedro|baldera|director|narrador/.test(lower)) return 'Charon';
  if (/elena|sofía|sofia|valeri|doctora|dra\.|maría|maria|ana|camila/.test(lower)) {
    return index % 2 === 0 ? 'Aoede' : 'Kore';
  }
  if (/zico|mateo|marcos|ramiro|carlos/.test(lower)) return index % 2 === 0 ? 'Fenrir' : 'Puck';
  return VOICE_POOL[index % VOICE_POOL.length];
}

function normalizeCastKey(name: string): string {
  return String(name || '')
    .toLowerCase()
    .replace(/lic\.|dra\.|dr\.|ing\.|aníbal|anibal/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeMood(val: any, fallback: Ep45Mood): Ep45Mood {
  const v = String(val || '').toLowerCase();
  if (v.includes('action') || v.includes('acción')) return 'epic_action';
  if (v.includes('susp') || v.includes('tens')) return 'suspense_tension';
  if (v.includes('drama') || v.includes('emo')) return 'emotional_drama';
  if (v.includes('sci') || v.includes('mist') || v.includes('orbit')) return 'scifi_mystery';
  if (v.includes('carib') || v.includes('warm') || v.includes('cál')) return 'caribbean_warmth';
  if (v.includes('clim') || v.includes('fin')) return 'climax_finale';
  return fallback;
}

export class Episode45mManager {
  private dataDir: string;
  private rootDir: string;
  private epDir: string;
  private ttsCacheDir: string;

  constructor(dataDir: string, rootDir: string) {
    this.dataDir = dataDir;
    this.rootDir = rootDir;
    this.epDir = path.join(dataDir, 'episodes_45m');
    this.ttsCacheDir = path.join(this.epDir, 'tts_cache');
    fs.mkdirSync(this.epDir, { recursive: true });
    fs.mkdirSync(this.ttsCacheDir, { recursive: true });
  }

  public getTtsCacheDir(): string {
    return this.ttsCacheDir;
  }

  private resolveExistingPublicUrl(url?: string): string | undefined {
    if (!url) return undefined;
    const clean = url.split('?')[0];
    if (clean.startsWith('/netflix_radar_media/')) {
      const f = path.join(this.dataDir, 'netflix_radar_media', path.basename(clean));
      return fs.existsSync(f) ? clean : undefined;
    }
    if (clean.startsWith('/eight_cam_media/')) {
      const f = path.join(this.dataDir, 'eight_cam_media', path.basename(clean));
      return fs.existsSync(f) ? clean : undefined;
    }
    if (clean.startsWith('/actor_media/')) {
      const f = path.join(this.dataDir, 'actor_media', path.basename(clean));
      return fs.existsSync(f) ? clean : undefined;
    }
    if (clean.startsWith('/assets/')) {
      const f = path.join(this.rootDir, 'public', clean.replace(/^\/+/, ''));
      return fs.existsSync(f) ? clean : undefined;
    }
    if (clean.startsWith('http://') || clean.startsWith('https://')) return clean;
    return undefined;
  }

  private getAvailableVisualPool(seriesPoster?: string): string[] {
    const pool: string[] = [];
    const safePoster = this.resolveExistingPublicUrl(seriesPoster);
    if (safePoster) pool.push(safePoster);

    try {
      const ecDir = path.join(this.dataDir, 'eight_cam_media');
      if (fs.existsSync(ecDir)) {
        for (const f of fs.readdirSync(ecDir)) {
          if (f.endsWith('_poster.jpg') || f.endsWith('_grid.jpg')) {
            pool.push(`/eight_cam_media/${f}`);
          }
        }
      }
    } catch { /* ignore */ }

    try {
      const nrDir = path.join(this.dataDir, 'netflix_radar_media');
      if (fs.existsSync(nrDir)) {
        for (const f of fs.readdirSync(nrDir)) {
          if (f.endsWith('_poster.jpg')) pool.push(`/netflix_radar_media/${f}`);
        }
      }
    } catch { /* ignore */ }

    const bundled = [
      '/assets/aistudio/1-_12_A_OS_CARGANDO_LADRILLOS_f0e3ea17.jpg',
      '/assets/aistudio/2-CONSEJO_MADRE_6abd3218.jpg',
      '/assets/aistudio/3-EN_LA_NOCHE_EL_LAPIZ_3d9294d8.jpg',
      '/assets/aistudio/4-MAYOR_226dbb65.jpg',
      '/assets/aistudio/y_tu_que_decides__1__29929617.jpeg',
      '/assets/aistudio/y_tu_que_decides__2__2e5cf85b.jpeg',
      '/assets/aistudio/y_tu_que_decides__3__f84f240b.jpeg',
      '/assets/aistudio/Masu_y_Jhonelfri_33f19ff8.jpg',
      '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
    ];
    for (const u of bundled) {
      if (this.resolveExistingPublicUrl(u)) pool.push(u);
    }

    return Array.from(new Set(pool));
  }

  private getFilePath(seriesId: string, episodeNumber = 1): string {
    const safe = String(seriesId).replace(/[^a-zA-Z0-9_-]/g, '_');
    const epNum = Math.max(1, Math.min(99, Math.floor(episodeNumber || 1)));
    return path.join(this.epDir, `${safe}_ep${epNum}_45m.json`);
  }

  public getEpisode(seriesId: string, episodeNumber = 1): Episode45mScript | null {
    const epNum = Math.max(1, Math.min(99, Math.floor(episodeNumber || 1)));
    const fp = this.getFilePath(seriesId, epNum);
    if (!fs.existsSync(fp)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(fp, 'utf-8')) as Episode45mScript;
      const meta = this.findSeriesMetadata(parsed.seriesId);
      parsed.episodeNumber = epNum;
      parsed.totalEpisodesInSeason = parsed.totalEpisodesInSeason || meta.totalEpisodes || 1;
      parsed.openingVideoUrl = epNum === 1 ? this.resolveExistingPublicUrl(parsed.openingVideoUrl) : undefined;
      parsed.openingAudioUrl = epNum === 1 ? this.resolveExistingPublicUrl(parsed.openingAudioUrl) : undefined;
      const validPool = this.getAvailableVisualPool(parsed.posterUrl);
      if (parsed.posterUrl && !this.resolveExistingPublicUrl(parsed.posterUrl) && validPool[0]) {
        parsed.posterUrl = validPool[0];
      }
      parsed.acts = (parsed.acts || []).map((a, i) => ({
        ...a,
        visualUrl:
          this.resolveExistingPublicUrl(a.visualUrl) ||
          validPool[(i + epNum - 1) % validPool.length] ||
          '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
      }));
      return parsed;
    } catch {
      return null;
    }
  }

  public getLatestEpisode(): Episode45mScript | null {
    try {
      const files = fs
        .readdirSync(this.epDir)
        .filter((f) => f.endsWith('_45m.json'))
        .map((name) => ({ name, mtime: fs.statSync(path.join(this.epDir, name)).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime);
      if (files.length === 0) return null;
      const raw = JSON.parse(fs.readFileSync(path.join(this.epDir, files[0].name), 'utf-8')) as Episode45mScript;
      return this.getEpisode(raw.seriesId, raw.episodeNumber || 1);
    } catch {
      return null;
    }
  }

  public listEpisodes(): {
    seriesId: string;
    seriesTitle: string;
    episodeNumber: number;
    episodeTitle: string;
    totalDurationSec: number;
    generatedAt: string;
  }[] {
    try {
      return fs
        .readdirSync(this.epDir)
        .filter((f) => f.endsWith('_45m.json'))
        .map((f) => {
          const j = JSON.parse(fs.readFileSync(path.join(this.epDir, f), 'utf-8')) as Episode45mScript;
          return {
            seriesId: j.seriesId,
            seriesTitle: j.seriesTitle,
            episodeNumber: j.episodeNumber || 1,
            episodeTitle: j.episodeTitle,
            totalDurationSec: j.totalDurationSec,
            generatedAt: j.generatedAt,
          };
        })
        .sort((a, b) => (a.seriesId === b.seriesId ? a.episodeNumber - b.episodeNumber : (b.generatedAt || '').localeCompare(a.generatedAt || '')));
    } catch {
      return [];
    }
  }

  public getSeasonOverview(seriesId: string) {
    const meta = this.findSeriesMetadata(seriesId);
    const total = Math.max(1, meta.totalEpisodes || 1);
    const episodes = [];
    let readyCount = 0;
    for (let n = 1; n <= total; n++) {
      const fp = this.getFilePath(meta.id, n);
      const ready = fs.existsSync(fp);
      if (ready) readyCount++;
      const srcEp = meta.rawEpisodes[n - 1];
      episodes.push({
        episodeNumber: n,
        title: srcEp?.title || `Episodio ${n}`,
        synopsis: srcEp?.synopsis || meta.logline,
        act: srcEp?.act || '',
        readyOnline: ready,
        durationSec: ACT_DURATION_SEC * TOTAL_ACTS,
      });
    }
    return {
      seriesId: meta.id,
      seriesTitle: meta.title,
      totalEpisodes: total,
      readyOnlineCount: readyCount,
      totalRuntimeMin: total * 45,
      episodes,
    };
  }

  private loadCustomActors(): Episode45mCastMember[] {
    try {
      const fp = path.join(this.dataDir, 'basa_custom_characters.json');
      if (!fs.existsSync(fp)) return [];
      const arr = JSON.parse(fs.readFileSync(fp, 'utf-8'));
      if (!Array.isArray(arr)) return [];
      return arr.slice(0, 6).map((a: any) => ({
        name: String(a.name || 'Actor BASA'),
        role: String(a.role || 'Elenco Principal'),
        voiceName: (VOICE_POOL.includes(a.voiceName) ? a.voiceName : 'Charon') as Episode45mCastMember['voiceName'],
        photoUrl: this.resolveExistingPublicUrl(a.posterUrl || a.mediaUrl) || '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
      }));
    } catch {
      return [];
    }
  }

  private findSeriesMetadata(seriesId?: string): {
    id: string;
    title: string;
    genre: string;
    seal: string;
    director: string;
    logline: string;
    synopsis: string;
    posterUrl: string;
    openingVideoUrl?: string;
    openingAudioUrl?: string;
    cast: { name: string; role: string; profile?: string }[];
    totalEpisodes: number;
    rawEpisodes: any[];
  } {
    let radar: any = null;
    try {
      const rp = path.join(this.dataDir, 'netflix_radar_basa.json');
      if (fs.existsSync(rp)) radar = JSON.parse(fs.readFileSync(rp, 'utf-8'));
    } catch { /* ignore */ }

    const list: any[] = radar?.basaSeries || [];
    const found = seriesId
      ? list.find((s) => s.id === seriesId || s.channelProdId === seriesId)
      : list[0];

    if (found) {
      const rawEps = Array.isArray(found.episodes) ? found.episodes : [];
      return {
        id: found.id,
        title: found.title || 'ÓRBITA CARIBE',
        genre: found.genre || 'Thriller Sci-Fi · Drama Humano',
        seal: found.seal || 'BASA STUDIO ORIGINAL OFICIAL',
        director: found.director || 'Lic. Pedro Baldera · BASA Studio',
        logline: found.logline || 'Cuando una señal imposible cruza el cielo del Caribe, solo un equipo forense se atreve a descubrir la verdad antes del apagón global.',
        synopsis: found.synopsis || 'En Santo Domingo y órbita baja terrestre, la investigación de una anomalía revela una conspiración que conecta historia, ciencia real y destino humano.',
        posterUrl: found.posterUrl || '',
        openingVideoUrl: this.resolveExistingPublicUrl(found.trailerVideoUrl),
        openingAudioUrl: this.resolveExistingPublicUrl(found.masterAudioUrl),
        cast: Array.isArray(found.cast) ? found.cast : [],
        totalEpisodes: Math.max(1, rawEps.length || 12),
        rawEpisodes: rawEps,
      };
    }

    return {
      id: seriesId || 'basa-orbita-caribe-ep1',
      title: 'ÓRBITA CARIBE',
      genre: 'Thriller Sci-Fi · Drama Humano',
      seal: 'BASA STUDIO ORIGINAL OFICIAL',
      director: 'Lic. Pedro Baldera · BASA Studio',
      logline: 'Una señal desconocida sobre el Caribe obliga a un equipo forense a correr contra el reloj antes de que se apague la memoria digital de toda una región.',
      synopsis: 'Capítulo inaugural de 45 minutos: ciencia real, humanidad dominicana y suspenso cinematográfico de alto calibre.',
      posterUrl: '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
      cast: [],
      totalEpisodes: 12,
      rawEpisodes: [],
    };
  }

  public async generateEpisodeFull45m(params: {
    seriesId?: string;
    episodeNumber?: number;
    force?: boolean;
    useAi?: boolean;
    generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
  }): Promise<Episode45mScript> {
    const meta = this.findSeriesMetadata(params.seriesId);
    const epNum = Math.max(1, Math.min(meta.totalEpisodes || 37, Math.floor(params.episodeNumber || 1)));
    const useAi = params.useAi !== false;

    if (!params.force) {
      const existing = this.getEpisode(meta.id, epNum);
      if (existing && existing.acts.length === TOTAL_ACTS) return existing;
    }

    const srcEp = meta.rawEpisodes[epNum - 1] || null;
    const customActors = this.loadCustomActors();
    const visualPool = this.getAvailableVisualPool(meta.posterUrl);
    const castMap = new Map<string, Episode45mCastMember>();

    // Smart deduplication so "Lic. Pedro Aníbal Baldera" & "Lic. Pedro Baldera" never duplicate
    for (const ca of customActors) {
      castMap.set(normalizeCastKey(ca.name), ca);
    }
    meta.cast.forEach((c, idx) => {
      const key = normalizeCastKey(c.name);
      if (!key || castMap.has(key)) return;
      castMap.set(key, {
        name: c.name,
        role: c.role || 'Elenco Principal',
        voiceName: pickVoiceForName(c.name, idx),
        photoUrl: visualPool[idx % visualPool.length] || '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
      });
    });

    if (castMap.size < 2) {
      castMap.set('pedro baldera', {
        name: 'Lic. Pedro Aníbal Baldera',
        role: 'Showrunner · Protagonista Forense',
        voiceName: 'Charon',
        photoUrl: '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
      });
      castMap.set('elena vidal', {
        name: 'Dra. Elena Vidal',
        role: 'Científica Principal · Especialista IA',
        voiceName: 'Aoede',
        photoUrl: '/assets/aistudio/2-CONSEJO_MADRE_6abd3218.jpg',
      });
    }

    const castList = Array.from(castMap.values()).slice(0, 7);
    const castSummary = castList.map((c) => `${c.name} (${c.role})`).join(', ');

    const findCastAvatar = (speaker: string): { voice: Episode45mCastMember['voiceName']; avatar?: string } => {
      const sl = normalizeCastKey(speaker);
      if (/narrador/i.test(speaker)) return { voice: 'Orus', avatar: '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg' };
      const exact = castList.find(
        (c) => normalizeCastKey(c.name).includes(sl.split(' ')[0]) || sl.includes(normalizeCastKey(c.name).split(' ')[0])
      );
      if (exact) return { voice: exact.voiceName, avatar: exact.photoUrl };
      return { voice: pickVoiceForName(speaker, 0), avatar: castList[0]?.photoUrl };
    };

    const batchRanges: [number, number][] = [
      [1, 3],
      [4, 6],
      [7, 9],
    ];

    let usedGemini = false;
    let episodeTitle = String(srcEp?.title || `Episodio ${epNum}: Señal en Curso`).slice(0, 90);
    const epSynopsis = String(srcEp?.synopsis || meta.synopsis);
    const epHook = String(srcEp?.realisticHook || 'La evidencia cambia el rumbo de la temporada.');
    const epActLabel = String(srcEp?.act || (epNum <= 3 ? 'Acto I' : epNum <= 6 ? 'Acto II' : epNum <= 9 ? 'Acto III' : 'Acto IV'));
    const actMap = new Map<number, any>();

    if (useAi) {
      await Promise.all(
        batchRanges.map(async ([startAct, endAct]) => {
          const prompt = `Eres guionista ganador de Emmy y Showrunner de BASA STUDIO (República Dominicana).
Escribe los ACTOS ${startAct} al ${endAct} (de 9 actos, 5 min c/u = 45:00 exactos) del CAPÍTULO ${epNum} de ${meta.totalEpisodes} de la serie "${meta.title}" (${meta.genre}).
Título del capítulo: "${episodeTitle}" (${epActLabel})
Sinopsis del capítulo: ${epSynopsis}
Gancho dramático: ${epHook}
Elenco OBLIGATORIO (usa nombres exactos + "Narrador"): ${castSummary}

Cada acto dura 5 min (300s) y tiene EXACTAMENTE 8 líneas cinematográficas potentes en español natural (alternando Narrador + diálogos reales entre personajes, tensión ascendente, cero relleno).

Devuelve SOLO JSON válido:
{
  "episodeTitle": "${episodeTitle}",
  "acts": [
    {
      "actNumber": ${startAct},
      "title": "Título del acto",
      "summary": "Resumen en 1-2 frases",
      "location": "Lugar específico y país",
      "timeOfDay": "Ej. 03:14 AM",
      "cameraNote": "Cámara, lente e iluminación",
      "mood": "scifi_mystery",
      "lines": [
        { "speaker": "Narrador", "emotion": "serena, intrigante", "stageDirection": "Plano cinematográfico", "text": "Línea dramática natural en español (20-36 palabras)." }
      ]
    }
  ]
}`;

          const res = await params.generateJsonWithGemini(prompt, 12000).catch(() => null);
          if (res && Array.isArray(res.acts) && res.acts.length > 0) {
            usedGemini = true;
            if (res.episodeTitle && startAct === 1) {
              episodeTitle = String(res.episodeTitle).slice(0, 90);
            }
            for (const a of res.acts) {
              const num = Number(a?.actNumber);
              if (num >= startAct && num <= endAct) actMap.set(num, a);
            }
          }
        })
      );
    }

    const acts: Episode45mAct[] = [];
    for (let n = 1; n <= TOTAL_ACTS; n++) {
      const tpl = FALLBACK_ACT_TEMPLATES[n - 1];
      const aiAct = actMap.get(n);
      const startSec = (n - 1) * ACT_DURATION_SEC;
      const endSec = n * ACT_DURATION_SEC;

      const rawLines: any[] =
        Array.isArray(aiAct?.lines) && aiAct.lines.length >= 4
          ? aiAct.lines.slice(0, 10)
          : this.buildFallbackActLines(meta.title, epNum, episodeTitle, epSynopsis, epHook, castList, n, tpl.location, tpl.title);

      const beatLen = Math.floor(ACT_DURATION_SEC / rawLines.length);
      const lines: Episode45mLine[] = rawLines.map((l, idx) => {
        const speaker = String(l?.speaker || (idx % 2 === 0 ? 'Narrador' : castList[idx % castList.length].name)).slice(0, 48);
        const av = findCastAvatar(speaker);
        const startOffsetSec = idx * beatLen;
        const durationSec = idx === rawLines.length - 1 ? ACT_DURATION_SEC - startOffsetSec : beatLen;
        return {
          index: idx,
          speaker,
          voiceName: av.voice,
          emotion: String(l?.emotion || 'cinematográfica natural').slice(0, 40),
          stageDirection: String(l?.stageDirection || tpl.cameraNote).slice(0, 120),
          text: String(l?.text || 'La señal no se detiene; cada segundo nos acerca a la verdad.').trim().slice(0, 320),
          startOffsetSec,
          durationSec,
          avatarUrl: av.avatar,
        };
      });

      acts.push({
        actNumber: n,
        roman: ROMANS[n - 1],
        title: String(aiAct?.title || tpl.title).slice(0, 80),
        summary: String(aiAct?.summary || `Cap. ${epNum} · Acto ${ROMANS[n - 1]}: ${epSynopsis.slice(0, 120)}`).slice(0, 220),
        location: String(aiAct?.location || tpl.location).slice(0, 90),
        cameraNote: String(aiAct?.cameraNote || tpl.cameraNote).slice(0, 120),
        timeOfDay: String(aiAct?.timeOfDay || tpl.timeOfDay).slice(0, 30),
        mood: normalizeMood(aiAct?.mood, tpl.mood),
        startSec,
        endSec,
        durationSec: ACT_DURATION_SEC,
        visualUrl: visualPool[(n - 1 + epNum - 1) % visualPool.length] || '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
        lines,
      });
    }

    const script: Episode45mScript = {
      seriesId: meta.id,
      seriesTitle: meta.title,
      genre: meta.genre,
      seal: meta.seal,
      director: meta.director,
      episodeNumber: epNum,
      totalEpisodesInSeason: meta.totalEpisodes,
      episodeTitle,
      logline: epSynopsis.slice(0, 240) || meta.logline,
      totalDurationSec: TOTAL_ACTS * ACT_DURATION_SEC,
      generatedAt: new Date().toISOString(),
      modelUsed: usedGemini ? 'Gemini 2.5 Showrunner + BASA Voices 48kHz' : 'BASA Dramatic Engine + Voices 48kHz',
      posterUrl: this.resolveExistingPublicUrl(meta.posterUrl) || visualPool[0] || '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
      openingVideoUrl: epNum === 1 ? meta.openingVideoUrl : undefined,
      openingAudioUrl: epNum === 1 ? meta.openingAudioUrl : undefined,
      cast: castList,
      acts,
    };

    fs.writeFileSync(this.getFilePath(meta.id, epNum), JSON.stringify(script, null, 2), 'utf-8');
    return script;
  }

  public async generateFullSeasonOnline(params: {
    seriesId?: string;
    maxEpisodes?: number;
    generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
  }) {
    const meta = this.findSeriesMetadata(params.seriesId);
    const count = Math.max(1, Math.min(meta.totalEpisodes || 12, params.maxEpisodes || meta.totalEpisodes || 12));
    const results: { episodeNumber: number; title: string; durationSec: number }[] = [];
    for (let ep = 1; ep <= count; ep++) {
      // Keep existing AI-written episodes; enrich Ep 1–2 with AI if missing, build rest reliably from each episode's real synopsis & hook!
      const existing = this.getEpisode(meta.id, ep);
      if (existing) {
        results.push({ episodeNumber: ep, title: existing.episodeTitle, durationSec: existing.totalDurationSec });
        continue;
      }
      const created = await this.generateEpisodeFull45m({
        seriesId: meta.id,
        episodeNumber: ep,
        useAi: ep <= 2,
        generateJsonWithGemini: params.generateJsonWithGemini,
      });
      results.push({ episodeNumber: ep, title: created.episodeTitle, durationSec: created.totalDurationSec });
    }
    return {
      seriesId: meta.id,
      seriesTitle: meta.title,
      generatedCount: results.length,
      totalRuntimeMin: results.length * 45,
      episodes: results,
    };
  }

  private buildFallbackActLines(
    seriesTitle: string,
    epNum: number,
    epTitle: string,
    epSynopsis: string,
    epHook: string,
    cast: Episode45mCastMember[],
    actNum: number,
    location: string,
    actTitle: string
  ) {
    const lead = cast[0]?.name || 'Lic. Pedro Aníbal Baldera';
    const coLead = cast[1]?.name || 'Dra. Elena Vidal';
    const third = cast[(epNum + actNum) % cast.length]?.name || lead;
    const shortSyn = epSynopsis.slice(0, 145).replace(/\s+\S*$/, '') || 'La investigación entra en una fase decisiva.';
    const shortHook = epHook.slice(0, 145).replace(/\s+\S*$/, '') || 'Nadie anticipó el verdadero precio de la verdad.';
    return [
      { speaker: 'Narrador', emotion: 'serena, envolvente', stageDirection: `Apertura de cámara en ${location}`, text: `Capítulo ${epNum}, Acto ${ROMANS[actNum - 1]}: ${actTitle}. En ${location}, la historia de ${seriesTitle} da un giro decisivo. ${shortSyn}.` },
      { speaker: lead, emotion: 'firme, analítica', stageDirection: 'Plano medio junto al monitor principal', text: `En "${epTitle}" no queda margen para improvisar. Cada pista confirmada nos obliga a sostener la cabeza fría y verificar el origen real.` },
      { speaker: coLead, emotion: 'intensa, alerta', stageDirection: 'Primer plano con reflejos azules en el rostro', text: `Los registros de este capítulo no coinciden con la versión oficial. Hay un patrón exacto que conecta lo ocurrido hoy con el archivo inicial.` },
      { speaker: 'Narrador', emotion: 'suspenso', stageDirection: 'Travelling lateral lento hacia la ventana', text: `El silencio en la sala pesa más que las alarmas. Afuera la ciudad sigue en marcha sin sospechar que los próximos minutos cambiarán el tablero.` },
      { speaker: third, emotion: 'urgente, decidida', stageDirection: 'Entra al cuadro sosteniendo una tableta cifrada', text: `Si retrasamos la decisión diez minutos más, perderemos la única ventana limpia para proteger al equipo y demostrar los hechos.` },
      { speaker: lead, emotion: 'serena, líder', stageDirection: 'Close-up cálido de determinación', text: `La evidencia siempre habla más fuerte que el miedo. Aseguren el respaldo completo y mantengan la línea abierta hacia la siguiente fase.` },
      { speaker: coLead, emotion: 'esperanzada, real', stageDirection: 'Mira a través del cristal hacia el horizonte', text: `${shortHook}. Por primera vez somos nosotros quienes marcamos el paso antes de que cierren la puerta.` },
      { speaker: 'Narrador', emotion: 'épica, cinematográfica', stageDirection: 'Corte progresivo hacia el siguiente acto', text: `Mientras avanza el reloj dentro del Capítulo ${epNum} de ${seriesTitle}, cada decisión nos empuja sin retorno al siguiente acto.` },
    ];
  }

  private pruneTtsCache() {
    try {
      const files = fs
        .readdirSync(this.ttsCacheDir)
        .filter((f) => f.endsWith('.mp3'))
        .map((name) => {
          const full = path.join(this.ttsCacheDir, name);
          return { name, full, mtime: fs.statSync(full).mtimeMs };
        })
        .sort((a, b) => b.mtime - a.mtime);
      for (let i = MAX_TTS_CACHE_FILES; i < files.length; i++) {
        try { fs.unlinkSync(files[i].full); } catch { /* ignore */ }
      }
    } catch { /* ignore */ }
  }

  public async getOrSynthesizeLineAudio(params: {
    seriesId: string;
    episodeNumber?: number;
    actNumber: number;
    lineIndex: number;
    synthesizeVocal: VocalSynthFn;
  }): Promise<string | null> {
    const epNum = Math.max(1, Math.min(99, Math.floor(params.episodeNumber || 1)));
    const ep = this.getEpisode(params.seriesId, epNum);
    if (!ep) return null;
    const act = ep.acts.find((a) => a.actNumber === params.actNumber);
    const line = act?.lines.find((l) => l.index === params.lineIndex);
    if (!line) return null;

    const safeId = String(ep.seriesId).replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `${safeId}_e${epNum}_a${params.actNumber}_l${params.lineIndex}.mp3`;
    const outPath = path.join(this.ttsCacheDir, fileName);

    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 800) {
      try {
        const now = new Date();
        fs.utimesSync(outPath, now, now);
      } catch { /* ignore */ }
      return outPath;
    }

    const ok = await params.synthesizeVocal(line.text, outPath, line.emotion, 'es-US', 'es', line.voiceName).catch(() => false);
    if (ok && fs.existsSync(outPath) && fs.statSync(outPath).size > 800) {
      this.pruneTtsCache();
      return outPath;
    }
    return null;
  }

  public buildSrt(ep: Episode45mScript): string {
    const blocks: string[] = [];
    let counter = 1;
    for (const act of ep.acts) {
      for (const l of act.lines) {
        const absStart = act.startSec + l.startOffsetSec;
        const absEnd = Math.min(act.endSec, absStart + Math.max(4, Math.min(18, l.durationSec - 1)));
        blocks.push(`${counter++}\n${formatSrtTime(absStart)} --> ${formatSrtTime(absEnd)}\n${l.speaker.toUpperCase()}: ${l.text}\n`);
      }
    }
    return blocks.join('\n');
  }

  public buildScreenplayTxt(ep: Episode45mScript): string {
    const out: string[] = [];
    out.push(`====================================================================`);
    out.push(`BASA STUDIO · GUIÓN OFICIAL CAPÍTULO ${ep.episodeNumber} FULL (45:00)`);
    out.push(`SERIE: ${ep.seriesTitle}`);
    out.push(`EPISODIO ${ep.episodeNumber}: ${ep.episodeTitle}`);
    out.push(`DIRECCIÓN: ${ep.director}`);
    out.push(`DURACIÓN: ${formatClock(ep.totalDurationSec)} (9 ACTOS × 5:00 MIN)`);
    out.push(`====================================================================\n`);
    out.push(`PREMISA: ${ep.logline}\n`);
    for (const act of ep.acts) {
      out.push(`--------------------------------------------------------------------`);
      out.push(`ACTO ${act.roman} — ${act.title.toUpperCase()} [${formatClock(act.startSec)} - ${formatClock(act.endSec)}]`);
      out.push(`LOCACIÓN: ${act.location} | HORA: ${act.timeOfDay}`);
      out.push(`CÁMARA: ${act.cameraNote}\n`);
      for (const l of act.lines) {
        out.push(`  [${formatClock(act.startSec + l.startOffsetSec)}] ${l.speaker.toUpperCase()} (${l.emotion}):`);
        out.push(`    (${l.stageDirection})`);
        out.push(`    "${l.text}"\n`);
      }
    }
    return out.join('\n');
  }
}
