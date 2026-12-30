import fs from 'node:fs';
import path from 'node:path';

export interface NetflixTrendItem {
  id: string;
  title: string;
  platform: string;
  genres: string[];
  rating: number | null;
  language: string;
  premiered: string;
  summary: string;
  posterUrl: string;
  officialUrl: string;
  sourceTag: 'Streaming Hoy' | 'Top Netflix Radar';
  detectedAt: string;
}

export type AiCapabilityTag =
  | 'Video & Cine 8K'
  | 'Audio / Voz / Música IA'
  | 'LLM & Agentes'
  | 'Visión & VFX'
  | 'Ciencia & Razonamiento';

export interface AiFeatureDetection {
  id: string;
  source: 'HuggingFace Daily Papers' | 'HuggingFace Trending Models';
  capability: AiCapabilityTag;
  title: string;
  summary: string;
  metricLabel: string;
  externalUrl: string;
  detectedAt: string;
}

export interface SciEduItem {
  id: string;
  source: 'OpenAlex Ciencia & Edu' | 'Spaceflight News' | 'NASA Images';
  topic: 'Educación IA' | 'Astrofísica' | 'Ciencia & Tecnología';
  title: string;
  summary: string;
  dateHint: string;
  externalUrl: string;
  imageUrl?: string;
  detectedAt: string;
}

export interface BasaUpgradeMatrix {
  originalRefTitle: string;
  realismUpgrade: string;
  naturalDialogueUpgrade: string;
  cinematographyUpgrade: string;
  aiTechUpgrade: string;
  scienceEduUpgrade: string;
  soundUpgrade: string;
}

export interface BasaSeriesScene {
  sceneNumber: number;
  title: string;
  location: string;
  cameraAndLight: string;
  action: string;
  dialogue: { speaker: string; line: string; emotion: string }[];
  scienceEduCallout: string;
}

export interface BasaSeriesEpisode {
  episodeNumber: number;
  title: string;
  duration: string;
  synopsis: string;
  realisticHook: string;
  aiFeatureUsed: string;
  scenes: BasaSeriesScene[];
}

export interface BasaNetflixSeriesRecord {
  id: string;
  title: string;
  inspiredByTitle: string;
  inspiredByPlatform: string;
  genre: string;
  seal: 'BASA STUDIO ORIGINAL 10X';
  logline: string;
  synopsis: string;
  rating: string;
  editionVersion: number;
  improvementMultiplier: number;
  posterUrl: string;
  backdropUrl: string;
  director: string;
  engineUsed: string;
  upgradeMatrix: BasaUpgradeMatrix;
  aiFeaturesApplied: AiFeatureDetection[];
  sciEduRefsApplied: SciEduItem[];
  episodes: BasaSeriesEpisode[];
  cast: { name: string; role: string; profile: string }[];
  publishedToChannel: boolean;
  channelProdId: string;
  studioLine: 'A' | 'B';
  formatKind?: 'serie' | 'pelicula';
  masterAudioUrl?: string;
  trailerVideoUrl?: string;
  poster8kUrl?: string;
  export8kVideoUrl?: string;
  hasNarrationVoice?: boolean;
  audioDurationSec?: number;
  actualVideoDurationSec?: number;
  targetDurationSec?: number;
  scenesRenderedCount?: number;
  uniqueRealImagesCount?: number;
  dialogueLinesSpoken?: number;
  orchestraMoodsUsed?: string[];
  scenesTimeline?: {
    index: number;
    title: string;
    location: string;
    startSec: number;
    endSec: number;
    durationSec: number;
    mood: string;
    moodLabel: string;
    imageSource: string;
    dialogueLinesCount: number;
    speakers: string[];
  }[];
  audioPreset?: string;
  agentsUsed?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface RadarAutoUpdateLog {
  id: string;
  time: string;
  event: string;
  detail: string;
  counts?: string;
}

export interface NetflixRadarConfig {
  autoUpdateEnabled: boolean;
  intervalSec: number;
  autoProduce10x: boolean;
  autoPublishToChannel: boolean;
  studioLine: 'A' | 'B';
}

export interface NetflixRadarState {
  config: NetflixRadarConfig;
  lastScanAt: string;
  lastAutoUpdateDay: string;
  totalScans: number;
  totalSeriesCreated: number;
  totalUpgrades: number;
  netflixTrends: NetflixTrendItem[];
  aiFeatures: AiFeatureDetection[];
  sciEduItems: SciEduItem[];
  basaSeries: BasaNetflixSeriesRecord[];
  updateLogs: RadarAutoUpdateLog[];
}

const NETFLIX_SEARCH_SEEDS = [
  'stranger things',
  'black mirror',
  'squid game',
  'wednesday',
  'dark',
  'narcos',
  'the crown',
  'arcane',
  'the witcher',
  'money heist',
];

function stripHtml(raw: string): string {
  return String(raw || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJsonSafe(url: string, timeoutMs = 5500): Promise<any | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const resp = await fetch(url, {
      signal: ctrl.signal,
      headers: { 'User-Agent': 'BasaAudioVision-NetflixRadar/11.0' },
    });
    clearTimeout(timer);
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}

function classifyAiCapability(text: string): AiCapabilityTag {
  const t = text.toLowerCase();
  if (/video|diffusion|cinema|render|3d|world|denois|sora|veo|motion/.test(t)) return 'Video & Cine 8K';
  if (/audio|speech|asr|tts|voice|music|sound|sing/.test(t)) return 'Audio / Voz / Música IA';
  if (/vision|image|segment|depth|camera|optical/.test(t)) return 'Visión & VFX';
  if (/science|physics|bio|math|reason|proof|nasa/.test(t)) return 'Ciencia & Razonamiento';
  return 'LLM & Agentes';
}

export async function scanNetflixTrendsLive(): Promise<NetflixTrendItem[]> {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const seedA = NETFLIX_SEARCH_SEEDS[Math.floor(Math.random() * NETFLIX_SEARCH_SEEDS.length)];
  const seedB = NETFLIX_SEARCH_SEEDS[(NETFLIX_SEARCH_SEEDS.indexOf(seedA) + 3) % NETFLIX_SEARCH_SEEDS.length];

  const [webSched, searchA, searchB, page0] = await Promise.all([
    fetchJsonSafe(`https://api.tvmaze.com/schedule/web?date=${today}`, 5500),
    fetchJsonSafe(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(seedA)}`, 5000),
    fetchJsonSafe(`https://api.tvmaze.com/search/shows?q=${encodeURIComponent(seedB)}`, 5000),
    fetchJsonSafe('https://api.tvmaze.com/shows?page=0', 5500),
  ]);

  const seen = new Set<string>();
  const out: NetflixTrendItem[] = [];

  const pushShow = (show: any, sourceTag: NetflixTrendItem['sourceTag']) => {
    if (!show?.id || !show?.name) return;
    const key = String(show.id);
    if (seen.has(key)) return;
    seen.add(key);

    const netName = show.webChannel?.name || show.network?.name || 'Streaming Global';
    const poster = show.image?.original || show.image?.medium || '';
    if (!poster) return;

    out.push({
      id: `tvm-${show.id}`,
      title: String(show.name).slice(0, 90),
      platform: String(netName),
      genres: Array.isArray(show.genres) && show.genres.length > 0 ? show.genres.slice(0, 3) : ['Drama'],
      rating: typeof show.rating?.average === 'number' ? show.rating.average : null,
      language: String(show.language || 'English'),
      premiered: String(show.premiered || today).slice(0, 10),
      summary: stripHtml(show.summary || `${show.name} — serie de alto impacto en ${netName}.`).slice(0, 260),
      posterUrl: String(poster).replace(/^http:\/\//i, 'https://'),
      officialUrl: String(show.url || 'https://www.tvmaze.com'),
      sourceTag,
      detectedAt: now,
    });
  };

  // 1. Curated iconic Netflix search hits
  for (const list of [searchA, searchB]) {
    if (Array.isArray(list)) {
      list.slice(0, 4).forEach((entry: any) => {
        if (entry?.show) pushShow(entry.show, 'Top Netflix Radar');
      });
    }
  }

  // 2. Live streaming premieres today (prioritize Netflix / Max / Apple TV+ / Prime)
  if (Array.isArray(webSched)) {
    const preferred = webSched.filter((ep: any) => {
      const ch = String(ep?._embedded?.show?.webChannel?.name || '').toLowerCase();
      return /netflix|apple|max|prime|disney|hulu/.test(ch);
    });
    const fallbackSched = webSched.slice(0, 8);
    [...preferred, ...fallbackSched].slice(0, 10).forEach((ep: any) => {
      if (ep?._embedded?.show) pushShow(ep._embedded.show, 'Streaming Hoy');
    });
  }

  // 3. Top rated Netflix originals from catalog page 0
  if (Array.isArray(page0)) {
    const nf = page0.filter((sh: any) => {
      const ch = String(sh?.webChannel?.name || sh?.network?.name || '').toLowerCase();
      return ch.includes('netflix') || (sh?.rating?.average || 0) >= 8.4;
    });
    nf.slice(0, 6).forEach((sh: any) => pushShow(sh, 'Top Netflix Radar'));
  }

  // Sort Netflix first, then highest rating
  return out
    .sort((a, b) => {
      const aNf = a.platform.toLowerCase().includes('netflix') ? 1 : 0;
      const bNf = b.platform.toLowerCase().includes('netflix') ? 1 : 0;
      if (aNf !== bNf) return bNf - aNf;
      return (b.rating || 0) - (a.rating || 0);
    })
    .slice(0, 16);
}

export async function detectDailyAiFeaturesLive(): Promise<AiFeatureDetection[]> {
  const now = new Date().toISOString();
  const [papers, models] = await Promise.all([
    fetchJsonSafe('https://huggingface.co/api/daily_papers?limit=6', 5000),
    fetchJsonSafe('https://huggingface.co/api/models?sort=trendingScore&limit=6', 5000),
  ]);

  const out: AiFeatureDetection[] = [];

  if (Array.isArray(papers)) {
    papers.slice(0, 5).forEach((item: any, i: number) => {
      const pTitle = item?.title || item?.paper?.title;
      const pId = item?.paper?.id || `${Date.now()}_${i}`;
      const pSum = item?.summary || item?.paper?.summary || pTitle;
      if (!pTitle) return;
      out.push({
        id: `hfp-${pId}`,
        source: 'HuggingFace Daily Papers',
        capability: classifyAiCapability(`${pTitle} ${pSum}`),
        title: String(pTitle).slice(0, 120),
        summary: stripHtml(pSum).slice(0, 230),
        metricLabel: `${item?.numComments || 0} disc. · Nuevo hoy`,
        externalUrl: `https://huggingface.co/papers/${encodeURIComponent(String(pId))}`,
        detectedAt: now,
      });
    });
  }

  if (Array.isArray(models)) {
    models.slice(0, 5).forEach((m: any) => {
      if (!m?.id) return;
      const tag = String(m.pipeline_tag || 'multimodal-ai');
      out.push({
        id: `hfm-${m.id}`,
        source: 'HuggingFace Trending Models',
        capability: classifyAiCapability(`${m.id} ${tag}`),
        title: `${m.id} (${tag})`,
        summary: `Modelo abierto en tendencia con score ${m.trendingScore || 0} y ${m.likes || 0} likes; listo para integrar en el pipeline creativo.`,
        metricLabel: `Trend ${m.trendingScore || 0} · ${m.likes || 0} likes`,
        externalUrl: `https://huggingface.co/${encodeURIComponent(String(m.id)).replace(/%2F/g, '/')}`,
        detectedAt: now,
      });
    });
  }

  return out;
}

export async function scanSciEduMonitorsLive(): Promise<SciEduItem[]> {
  const now = new Date().toISOString();
  const [oaEdu, sfn, nasaImg] = await Promise.all([
    fetchJsonSafe(
      'https://api.openalex.org/works?search=artificial+intelligence+cinema+education&sort=publication_date:desc&per-page=4',
      5500
    ),
    fetchJsonSafe('https://api.spaceflightnewsapi.net/v4/articles/?limit=3', 4500),
    fetchJsonSafe(
      'https://images-api.nasa.gov/search?q=james+webb+discovery&media_type=image&page_size=3',
      4500
    ),
  ]);

  const out: SciEduItem[] = [];

  if (Array.isArray(oaEdu?.results)) {
    oaEdu.results.slice(0, 4).forEach((w: any, i: number) => {
      if (!w?.title) return;
      out.push({
        id: `oa-${String(w.id || i).split('/').pop()}`,
        source: 'OpenAlex Ciencia & Edu',
        topic: 'Educación IA',
        title: String(w.title).slice(0, 120),
        summary: `Publicación científica verificada (${w.publication_year || 2026}) en educación, IA y ciencia aplicada para rigor narrativo.`,
        dateHint: String(w.publication_date || w.publication_year || now.slice(0, 10)).slice(0, 10),
        externalUrl: String(w.doi || w.id || 'https://openalex.org'),
        detectedAt: now,
      });
    });
  }

  if (Array.isArray(sfn?.results)) {
    sfn.results.slice(0, 3).forEach((art: any) => {
      if (!art?.title) return;
      out.push({
        id: `sfne-${art.id}`,
        source: 'Spaceflight News',
        topic: 'Astrofísica',
        title: String(art.title).slice(0, 120),
        summary: stripHtml(art.summary || art.title).slice(0, 230),
        dateHint: String(art.published_at || now).slice(0, 10),
        externalUrl: String(art.url || 'https://spaceflightnewsapi.net'),
        imageUrl: typeof art.image_url === 'string' && art.image_url.startsWith('http') ? art.image_url : undefined,
        detectedAt: now,
      });
    });
  }

  const nItems = Array.isArray(nasaImg?.collection?.items) ? nasaImg.collection.items : [];
  nItems.slice(0, 2).forEach((it: any, idx: number) => {
    const meta = it?.data?.[0];
    const href = it?.links?.[0]?.href;
    if (!meta?.title) return;
    out.push({
      id: `nasae-${meta.nasa_id || idx}`,
      source: 'NASA Images',
      topic: 'Ciencia & Tecnología',
      title: String(meta.title).slice(0, 120),
      summary: stripHtml(meta.description || meta.title).slice(0, 220),
      dateHint: String(meta.date_created || now).slice(0, 10),
      externalUrl: meta.nasa_id ? `https://images.nasa.gov/details/${encodeURIComponent(meta.nasa_id)}` : 'https://images.nasa.gov',
      imageUrl: typeof href === 'string' && href.startsWith('http') ? href : undefined,
      detectedAt: now,
    });
  });

  return out;
}

export function buildBasaSeriesBibleTxt(s: BasaNetflixSeriesRecord): string {
  const aiTxt = s.aiFeaturesApplied
    .map((a, i) => `  ${i + 1}. [${a.capability}] ${a.title}\n     ${a.summary}\n     Link: ${a.externalUrl}`)
    .join('\n');
  const sciTxt = s.sciEduRefsApplied
    .map((r, i) => `  ${i + 1}. [${r.source}] ${r.title}\n     ${r.summary}\n     Link: ${r.externalUrl}`)
    .join('\n');
  const epTxt = s.episodes
    .map(
      (ep) =>
        `\n--- EPISODIO ${ep.episodeNumber}: ${ep.title} (${ep.duration}) ---\n` +
        `Sinopsis: ${ep.synopsis}\n` +
        `Gancho realista: ${ep.realisticHook}\n` +
        `Tecnología IA aplicada: ${ep.aiFeatureUsed}\n` +
        ep.scenes
          .map(
            (sc) =>
              `  Escena ${sc.sceneNumber}: ${sc.title} | ${sc.location}\n` +
              `    Cámara/Luz: ${sc.cameraAndLight}\n` +
              `    Acción: ${sc.action}\n` +
              `    Base Educativa/Científica: ${sc.scienceEduCallout}\n` +
              sc.dialogue.map((d) => `    ${d.speaker} (${d.emotion}): "${d.line}"`).join('\n')
          )
          .join('\n')
    )
    .join('\n');

  return `====================================================================
${s.seal} · BIBLIA DE PRODUCCIÓN 10X
Estudio: BASA AUDIO VISIÓN INTERNACIONAL | Director: ${s.director}
====================================================================
TÍTULO ORIGINAL BASA: ${s.title}
INSPIRADA/SUPERANDO TENDENCIA: ${s.inspiredByTitle} (${s.inspiredByPlatform})
GÉNERO: ${s.genre} | VERSIÓN: v${s.editionVersion} (Mejora x${s.improvementMultiplier})
MOTOR IA: ${s.engineUsed}

LOGLINE:
${s.logline}

SINOPSIS:
${s.synopsis}

MATRIZ DE MEJORA 10X VS REFERENCIA STREAMING:
- Realismo: ${s.upgradeMatrix.realismUpgrade}
- Diálogos naturales: ${s.upgradeMatrix.naturalDialogueUpgrade}
- Cinematografía: ${s.upgradeMatrix.cinematographyUpgrade}
- Tecnología IA: ${s.upgradeMatrix.aiTechUpgrade}
- Ciencia y Educación: ${s.upgradeMatrix.scienceEduUpgrade}
- Audio/Música: ${s.upgradeMatrix.soundUpgrade}

REPARTO PRINCIPAL:
${s.cast.map((c) => `- ${c.name} (${c.role}): ${c.profile}`).join('\n')}

NUEVAS FUNCIONES IA DETECTADAS APLICADAS (${s.aiFeaturesApplied.length}):
${aiTxt}

MONITORES EDUCATIVOS Y CIENTÍFICOS INTEGRADOS (${s.sciEduRefsApplied.length}):
${sciTxt}

GUÍA DE EPISODIOS Y GUIONES REALISTAS (${s.episodes.length}):
${epTxt}
====================================================================
`;
}

export class NetflixRadarManager {
  private filePath: string;
  private state: NetflixRadarState;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.filePath = path.join(dataDir, 'netflix_radar_basa.json');
    this.state = this.load();
  }

  private load(): NetflixRadarState {
    try {
      if (fs.existsSync(this.filePath)) {
        const p = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as NetflixRadarState;
        if (p && p.config && Array.isArray(p.basaSeries)) return p;
      }
    } catch {
      // fallback
    }
    return {
      config: {
        autoUpdateEnabled: true,
        intervalSec: 180,
        autoProduce10x: true,
        autoPublishToChannel: true,
        studioLine: 'B',
      },
      lastScanAt: '',
      lastAutoUpdateDay: '',
      totalScans: 0,
      totalSeriesCreated: 0,
      totalUpgrades: 0,
      netflixTrends: [],
      aiFeatures: [],
      sciEduItems: [],
      basaSeries: [],
      updateLogs: [],
    };
  }

  private save() {
    try {
      this.state.netflixTrends = this.state.netflixTrends.slice(0, 24);
      this.state.aiFeatures = this.state.aiFeatures.slice(0, 24);
      this.state.sciEduItems = this.state.sciEduItems.slice(0, 24);
      this.state.basaSeries = this.state.basaSeries.slice(0, 25);
      this.state.updateLogs = this.state.updateLogs.slice(0, 30);
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf-8');
    } catch {
      // ignore disk errors
    }
  }

  private logUpdate(event: string, detail: string, counts?: string) {
    this.state.updateLogs.unshift({
      id: `log-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      time: new Date().toISOString(),
      event,
      detail,
      counts,
    });
  }

  public getState(): NetflixRadarState {
    return this.state;
  }

  public getSeriesById(id: string): BasaNetflixSeriesRecord | undefined {
    return this.state.basaSeries.find((s) => s.id === id);
  }

  public updateConfig(patch: Partial<NetflixRadarConfig>): NetflixRadarConfig {
    const nextSec = Number(patch.intervalSec ?? this.state.config.intervalSec);
    this.state.config = {
      ...this.state.config,
      ...patch,
      intervalSec: Number.isFinite(nextSec) ? Math.max(60, Math.min(900, nextSec)) : 180,
    };
    this.logUpdate(
      'Configuración Auto-Actualización',
      `Auto-update: ${this.state.config.autoUpdateEnabled ? 'ON' : 'OFF'} · Intervalo: ${this.state.config.intervalSec}s`
    );
    this.save();
    return this.state.config;
  }

  public async scanAllMonitors(): Promise<{
    trends: NetflixTrendItem[];
    aiFeatures: AiFeatureDetection[];
    sciEdu: SciEduItem[];
  }> {
    const [trends, aiFeatures, sciEdu] = await Promise.all([
      scanNetflixTrendsLive(),
      detectDailyAiFeaturesLive(),
      scanSciEduMonitorsLive(),
    ]);

    const mergeUnique = <T extends { id: string }>(fresh: T[], existing: T[], cap: number): T[] => {
      const ids = new Set(fresh.map((x) => x.id));
      return [...fresh, ...existing.filter((x) => !ids.has(x.id))].slice(0, cap);
    };

    if (trends.length > 0) this.state.netflixTrends = mergeUnique(trends, this.state.netflixTrends, 24);
    if (aiFeatures.length > 0) this.state.aiFeatures = mergeUnique(aiFeatures, this.state.aiFeatures, 24);
    if (sciEdu.length > 0) this.state.sciEduItems = mergeUnique(sciEdu, this.state.sciEduItems, 24);

    const now = new Date().toISOString();
    this.state.lastScanAt = now;
    this.state.lastAutoUpdateDay = now.slice(0, 10);
    this.state.totalScans += 1;

    this.logUpdate(
      'Escaneo Integral Diario IA + Netflix + Ciencia',
      'Actualizados los 3 radares en vivo sin interrupción del canal.',
      `${trends.length} series · ${aiFeatures.length} funciones IA · ${sciEdu.length} ciencia/edu`
    );
    this.save();
    return { trends, aiFeatures, sciEdu };
  }

  public async reinventSeries10x(params: {
    trendId?: string;
    customPremise?: string;
    formatKind?: 'serie' | 'pelicula';
    generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
    generateTextWithPollinations: (prompt: string, timeoutMs?: number) => Promise<string | null>;
  }): Promise<BasaNetflixSeriesRecord> {
    if (this.state.netflixTrends.length === 0 || this.state.aiFeatures.length === 0) {
      await this.scanAllMonitors();
    }

    const refTrend =
      (params.trendId && this.state.netflixTrends.find((t) => t.id === params.trendId)) ||
      this.state.netflixTrends[this.state.totalSeriesCreated % Math.max(1, this.state.netflixTrends.length)] ||
      {
        id: 'ref-default',
        title: 'Drama Tecnológico Global',
        platform: 'Netflix',
        genres: ['Drama', 'Sci-Fi', 'Thriller'],
        rating: 8.5,
        language: 'English',
        premiered: '2026-01-01',
        summary: 'Serie de alto suspenso tecnológico y humano.',
        posterUrl: '/src/assets/images/poster_el_forense_film_1796523355870.jpg',
        officialUrl: 'https://www.tvmaze.com',
        sourceTag: 'Top Netflix Radar' as const,
        detectedAt: new Date().toISOString(),
      };

    const topAi = this.state.aiFeatures.slice(0, 3);
    const topSci = this.state.sciEduItems.slice(0, 3);

    const safeGenre = refTrend.genres.join(' / ') || 'Drama / Ciencia-Ficción';
    const baseTitle = params.customPremise?.trim()
      ? `${params.customPremise.trim().toUpperCase().slice(0, 48)} · BASA 10X`
      : `SEÑAL REAL: BEYOND ${refTrend.title.split(':')[0].toUpperCase().slice(0, 26)}`;

    const aiSummary = topAi.map((a) => `[${a.capability}] ${a.title}`).join('; ') || 'IA generativa 8K adaptativa';
    const sciSummary = topSci.map((s) => `[${s.source}] ${s.title}`).join('; ') || 'Investigación científica actual';

    let title = baseTitle;
    let logline = `Una versión original, profundamente humana y 10x más real que eleva la premisa de ${refTrend.title} con ciencia verificable e inteligencia artificial de última generación.`;
    let synopsis = `Bajo el sello BASA Studio (Lic. Pedro Baldera), esta serie original reinventa el suspenso de ${safeGenre} con diálogos naturales de calle y laboratorio, física y ciencia real (${topSci[0]?.title || 'investigación global'}), e innovaciones IA detectadas hoy (${topAi[0]?.title || 'pipeline VFX 8K'}).`;
    let engineUsed = 'BASA Studio 10X Showrunner + Live TVmaze/HF/OpenAlex/NASA';

    let episodes: BasaSeriesEpisode[] = [
      {
        episodeNumber: 1,
        title: 'Episodio 1 · Lo Que Nadie Quiso Ver',
        duration: '48 min',
        synopsis: `Una investigación real en Santo Domingo e instalaciones internacionales revela un patrón que supera toda ficción de ${refTrend.platform}.`,
        realisticHook: `Basado en un dilema real documentado en ${topSci[0]?.source || 'ciencia contemporánea'}.`,
        aiFeatureUsed: topAi[0]?.title || 'Denoising VFX 8K & Voz Natural Multi-Idioma',
        scenes: [
          {
            sceneNumber: 1,
            title: 'La Prueba en Silencio',
            location: 'Sala de Datos & Laboratorio BASA (Noche, Lluvia)',
            cameraAndLight: 'ARRI Alexa 65 · 35mm Anamórfico · Luz práctica fría/dorada sin filtro artificial',
            action: 'Cámara en mano sigue la respiración de Elena mientras descubre un error real en los datos del monitor.',
            dialogue: [
              { speaker: 'Dra. Elena Vidal', emotion: 'contenida, natural', line: 'Mira el registro de las tres y doce. Esto no es un fallo del modelo… alguien borró la mitad de la evidencia.' },
              { speaker: 'Lic. Pedro Baldera', emotion: 'firme, sereno', line: 'Entonces no corramos. Guardemos copia en tres líneas y que hable la prueba frente al mundo.' },
            ],
            scienceEduCallout: `Referencia educativa real: ${topSci[0]?.title || 'IA y análisis forense de datos'}.`,
          },
          {
            sceneNumber: 2,
            title: 'La Decisión Humana',
            location: 'Azotea sobre la ciudad al amanecer',
            cameraAndLight: '50mm Cine Prime · Hora azul natural · Profundidad de campo orgánica',
            action: 'Sin música exagerada: solo el viento urbano y un silencio tenso antes de tomar la decisión final.',
            dialogue: [
              { speaker: 'Mateo Cruz', emotion: 'honesto, cansado', line: 'Si publicamos esto hoy, nos cierran las puertas. Si callamos, se repite la historia.' },
              { speaker: 'Dra. Elena Vidal', emotion: 'decidida', line: 'La verdad siempre incomoda primero… pero es lo único que sobrevive diez años.' },
            ],
            scienceEduCallout: `IA detectada integrada hoy: ${topAi[0]?.capability || 'Video & Cine 8K'}.`,
          },
        ],
      },
      {
        episodeNumber: 2,
        title: 'Episodio 2 · Código de Carne y Hueso',
        duration: '52 min',
        synopsis: `El equipo demuestra en vivo cómo la tecnología más reciente sirve para educar y proteger la verdad sin perder la humanidad.`,
        realisticHook: `Giro basado en hallazgos de ${topSci[1]?.source || 'Spaceflight News / NASA'}.`,
        aiFeatureUsed: topAi[1]?.title || 'ASR / Audio Real 48kHz & Modelado Científico',
        scenes: [
          {
            sceneNumber: 1,
            title: 'La Demostración',
            location: 'Auditorio Científico & Centro de Transmisión Dual',
            cameraAndLight: 'Travelling lento 24mm IMAX · Reflejos reales de pantalla sobre rostros',
            action: 'Las pantallas sincronizan audio real, papers científicos y telemetría en vivo sin trucos.',
            dialogue: [
              { speaker: 'Lic. Pedro Baldera', emotion: 'inspirador, cercano', line: 'La diferencia no es tener la máquina más grande. Es hacer una historia que se sienta tan real que te cambie la mirada.' },
            ],
            scienceEduCallout: `Integración real: ${topSci[1]?.title || 'Datos orbitales y ciencia abierta'}.`,
          },
        ],
      },
      {
        episodeNumber: 3,
        title: 'Episodio 3 · Señal Abierta al Mundo',
        duration: '55 min',
        synopsis: `Final de temporada cinematográfico: transmisión simultánea en Línea A y Línea B que consolida un nuevo estándar audiovisual.`,
        realisticHook: 'Conclusión emocional honesta, memorable y con puerta abierta a Temporada 2.',
        aiFeatureUsed: topAi[2]?.title || 'Masterización 8K UHD + Audio -14 LUFS',
        scenes: [
          {
            sceneNumber: 1,
            title: 'La Emisión Imparable',
            location: 'Estudio Maestro BASA Internacional',
            cameraAndLight: 'Plano secuencia anamórfico · Contraluz dorado editorial',
            action: 'El conteo llega a cero y la audiencia global conecta en vivo con el estreno.',
            dialogue: [
              { speaker: 'Dra. Elena Vidal', emotion: 'aliviada, sonrisa real', line: 'No imitamos una serie famosa… la superamos haciendo algo nuestro y verdadero.' },
            ],
            scienceEduCallout: `Rigor técnico: ${topAi[2]?.metricLabel || 'Pipeline IA en tendencia diaria'}.`,
          },
        ],
      },
    ];

    const aiPrompt = `Eres Showrunner ganador del Emmy + Director de Cine 8K en BASA STUDIO (Lic. Pedro Baldera).
Analizas una serie tendencia (${refTrend.platform}): "${refTrend.title}" (${safeGenre}, rating ${refTrend.rating ?? 'N/A'}).
Sinopsis referencia: "${refTrend.summary.slice(0, 180)}"
Tema extra usuario: "${params.customPremise || 'Hacerla 10 veces más real, natural, educativa y cinematográfica'}"
NUEVAS FUNCIONES IA DETECTADAS HOY: ${aiSummary}
EVIDENCIA CIENTÍFICA/EDUCATIVA HOY: ${sciSummary}

Crea una serie ORIGINAL (legalmente distinta, no copia, con nombre propio) 10 VECES SUPERIOR: más humana, diálogos naturales (no robóticos), mayor realismo tecnológico, cinematográfico y educativo.
Devuelve SOLO JSON válido:
{
  "title": "TITULO ORIGINAL EN MAYUSCULAS",
  "logline": "frase gancho cinematográfica natural",
  "synopsis": "sinopsis realista, emocionante y educativa",
  "episodes": [
    { "episodeNumber": 1, "title": "Ep 1", "synopsis": "sinopsis Ep 1", "dialogueSample": "línea de diálogo ultra natural" },
    { "episodeNumber": 2, "title": "Ep 2", "synopsis": "sinopsis Ep 2", "dialogueSample": "línea de diálogo ultra natural" },
    { "episodeNumber": 3, "title": "Ep 3", "synopsis": "sinopsis Ep 3", "dialogueSample": "línea de diálogo ultra natural" }
  ]
}`;

    const gem = await params.generateJsonWithGemini(aiPrompt, 8500).catch(() => null);
    if (gem?.title && gem?.synopsis) {
      title = String(gem.title).toUpperCase().slice(0, 72);
      logline = String(gem.logline || logline);
      synopsis = String(gem.synopsis || synopsis);
      if (Array.isArray(gem.episodes) && gem.episodes.length >= 2) {
        episodes = episodes.map((baseEp, idx) => {
          const gEp = gem.episodes[idx];
          if (!gEp) return baseEp;
          const nextScenes = [...baseEp.scenes];
          if (gEp.dialogueSample && nextScenes[0]?.dialogue?.[0]) {
            nextScenes[0] = {
              ...nextScenes[0],
              dialogue: [
                { ...nextScenes[0].dialogue[0], line: String(gEp.dialogueSample).slice(0, 220) },
                ...nextScenes[0].dialogue.slice(1),
              ],
            };
          }
          return {
            ...baseEp,
            title: String(gEp.title || baseEp.title),
            synopsis: String(gEp.synopsis || baseEp.synopsis),
            scenes: nextScenes,
          };
        });
      }
      engineUsed = 'Gemini Interactions API (3.5 Flash Lite / Helium) + TVmaze + HF Daily AI + OpenAlex/NASA';
    } else {
      const pol = await params
        .generateTextWithPollinations(
          `Crea un título original y sinopsis realista en español para una serie original 10x mejor que "${refTrend.title}" con ciencia real e IA. Formato: TITULO | SINOPSIS`,
          5500
        )
        .catch(() => null);
      if (pol && pol.includes('|')) {
        const [pT, ...pR] = pol.split('|');
        const cT = pT.replace(/["*#]/g, '').trim().toUpperCase().slice(0, 72);
        const cS = pR.join(' ').trim().slice(0, 360);
        if (cT.length >= 5 && cS.length >= 20) {
          title = cT;
          synopsis = cS;
          engineUsed = 'Pollinations Free LLM + Live TVmaze/HF/OpenAlex/NASA';
        }
      }
    }

    const upgradeMatrix: BasaUpgradeMatrix = {
      originalRefTitle: `${refTrend.title} (${refTrend.platform})`,
      realismUpgrade: 'Conflictos humanos con consecuencias reales, psicología creíble y datos verificables (sin clichés).',
      naturalDialogueUpgrade: 'Subtexto, pausas, tono conversacional natural en español e inglés y emoción contenida.',
      cinematographyUpgrade: 'Óptica ARRI Alexa 65 / 35mm anamórfico virtual, luz práctica motivada y masterizado 8K UHD.',
      aiTechUpgrade: `Integra capacidades IA detectadas hoy: ${topAi.map((a) => a.capability).join(' + ') || 'Video 8K & Voz IA'}.`,
      scienceEduUpgrade: `Respaldado por fuentes reales: ${topSci.map((s) => s.source).join(' + ') || 'OpenAlex & NASA'}.`,
      soundUpgrade: 'Diseño sonoro 48kHz, música original por escena y masterización -14 LUFS sin ruido sintético.',
    };

    const now = new Date().toISOString();
    const id = `basa-nf10x-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const record: BasaNetflixSeriesRecord = {
      id,
      title,
      inspiredByTitle: refTrend.title,
      inspiredByPlatform: refTrend.platform,
      genre: safeGenre,
      seal: 'BASA STUDIO ORIGINAL 10X',
      logline,
      synopsis,
      rating: '10/10 · BASA STUDIO 10X',
      editionVersion: 1,
      improvementMultiplier: 10,
      posterUrl: topSci.find((s) => s.imageUrl)?.imageUrl || refTrend.posterUrl,
      backdropUrl: refTrend.posterUrl,
      director: 'Lic. Pedro Baldera · BASA Studio',
      engineUsed,
      upgradeMatrix,
      aiFeaturesApplied: topAi,
      sciEduRefsApplied: topSci,
      episodes,
      cast: [
        { name: 'Lic. Pedro Baldera', role: 'Showrunner / Director Forense', profile: 'Rigor investigativo, humanidad y visión tecnológica.' },
        { name: 'Dra. Elena Vidal', role: 'Protagonista / Científica IA', profile: 'Natural, brillante, escéptica ante el humo tecnológico.' },
        { name: 'Mateo Cruz', role: 'Productor de Campo & Estratega', profile: 'Conecta la calle real con la narrativa internacional.' },
      ],
      publishedToChannel: this.state.config.autoPublishToChannel,
      channelProdId: id,
      studioLine: this.state.config.studioLine,
      formatKind: params.formatKind === 'pelicula' ? 'pelicula' : 'serie',
      poster8kUrl: `/api/netflix-radar/export/${encodeURIComponent(id)}?format=image_8k`,
      export8kVideoUrl: `/api/netflix-radar/export/${encodeURIComponent(id)}?format=mp4_8k`,
      createdAt: now,
      updatedAt: now,
    };

    this.state.basaSeries.unshift(record);
    this.state.totalSeriesCreated += 1;
    this.logUpdate(
      `${record.formatKind === 'pelicula' ? 'Película' : 'Serie'} Original 10X Creada (BASA Studio)`,
      `"${record.title}" superando tendencia "${refTrend.title}" (${refTrend.platform}).`,
      `v1 · x10 · ${record.episodes.length} ${record.formatKind === 'pelicula' ? 'actos' : 'episodios'}`
    );
    this.save();
    return record;
  }

  public attachMediaAssets(
    id: string,
    assets: {
      masterAudioUrl?: string;
      trailerVideoUrl?: string;
      poster8kUrl?: string;
      export8kVideoUrl?: string;
      posterDiskPath?: string;
      hasNarrationVoice?: boolean;
      audioDurationSec?: number;
      actualVideoDurationSec?: number;
      targetDurationSec?: number;
      scenesRenderedCount?: number;
      uniqueRealImagesCount?: number;
      dialogueLinesSpoken?: number;
      orchestraMoodsUsed?: string[];
      scenesTimeline?: BasaNetflixSeriesRecord['scenesTimeline'];
      audioPreset?: string;
      agentsUsed?: string[];
    }
  ): BasaNetflixSeriesRecord | null {
    const idx = this.state.basaSeries.findIndex((s) => s.id === id);
    if (idx < 0) return null;
    const cur = this.state.basaSeries[idx];
    const updated: BasaNetflixSeriesRecord = {
      ...cur,
      masterAudioUrl: assets.masterAudioUrl || cur.masterAudioUrl,
      trailerVideoUrl: assets.trailerVideoUrl || cur.trailerVideoUrl,
      poster8kUrl: assets.poster8kUrl || cur.poster8kUrl,
      export8kVideoUrl: assets.export8kVideoUrl || cur.export8kVideoUrl,
      posterUrl: assets.posterDiskPath || cur.posterUrl,
      hasNarrationVoice: assets.hasNarrationVoice ?? cur.hasNarrationVoice,
      audioDurationSec: assets.audioDurationSec ?? cur.audioDurationSec,
      actualVideoDurationSec: assets.actualVideoDurationSec ?? cur.actualVideoDurationSec,
      targetDurationSec: assets.targetDurationSec ?? cur.targetDurationSec,
      scenesRenderedCount: assets.scenesRenderedCount ?? cur.scenesRenderedCount,
      uniqueRealImagesCount: assets.uniqueRealImagesCount ?? cur.uniqueRealImagesCount,
      dialogueLinesSpoken: assets.dialogueLinesSpoken ?? cur.dialogueLinesSpoken,
      orchestraMoodsUsed: assets.orchestraMoodsUsed ?? cur.orchestraMoodsUsed,
      scenesTimeline: assets.scenesTimeline ?? cur.scenesTimeline,
      audioPreset: assets.audioPreset || cur.audioPreset,
      agentsUsed: assets.agentsUsed || cur.agentsUsed,
      updatedAt: new Date().toISOString(),
    };
    this.state.basaSeries[idx] = updated;
    this.save();
    return updated;
  }

  public async upgradeExistingSeries10x(id: string): Promise<BasaNetflixSeriesRecord | null> {
    const idx = this.state.basaSeries.findIndex((s) => s.id === id);
    if (idx < 0) return null;
    const cur = this.state.basaSeries[idx];

    await this.scanAllMonitors();
    const newestAi = this.state.aiFeatures[0];
    const newestSci = this.state.sciEduItems[0];
    const nextEpNum = cur.episodes.length + 1;
    const nextMult = cur.improvementMultiplier + 10;

    const newEp: BasaSeriesEpisode = {
      episodeNumber: nextEpNum,
      title: `Episodio ${nextEpNum} · Actualización Diaria x${nextMult}`,
      duration: '54 min',
      synopsis: `Capítulo expandido automáticamente con la nueva capacidad IA "${newestAi?.title || 'Avance Diario IA'}" y evidencia "${newestSci?.title || 'Investigación Científica Actual'}".`,
      realisticHook: `Refleja los avances científicos y tecnológicos más recientes detectados el ${new Date().toISOString().slice(0, 10)}.`,
      aiFeatureUsed: newestAi?.title || 'Pipeline IA Auto-Actualizado',
      scenes: [
        {
          sceneNumber: 1,
          title: `Giro Tecnológico x${nextMult}`,
          location: 'Estudio Científico BASA · Sesión en Vivo',
          cameraAndLight: '65mm Gran Formato · Luz natural editorial y reflejos reales',
          action: 'El equipo incorpora la nueva herramienta detectada hoy y cambia el rumbo del caso frente a cámaras.',
          dialogue: [
            { speaker: 'Lic. Pedro Baldera', emotion: 'seguro, natural', line: `El mundo avanza cada día, y esta serie evoluciona con él en tiempo real.` },
          ],
          scienceEduCallout: newestSci ? `${newestSci.source}: ${newestSci.title}` : 'Evidencia científica actualizada.',
        },
      ],
    };

    const upgraded: BasaNetflixSeriesRecord = {
      ...cur,
      editionVersion: cur.editionVersion + 1,
      improvementMultiplier: nextMult,
      rating: `10/10 · BASA X${nextMult}`,
      episodes: [...cur.episodes, newEp],
      aiFeaturesApplied: newestAi ? [newestAi, ...cur.aiFeaturesApplied].slice(0, 5) : cur.aiFeaturesApplied,
      sciEduRefsApplied: newestSci ? [newestSci, ...cur.sciEduRefsApplied].slice(0, 5) : cur.sciEduRefsApplied,
      updatedAt: new Date().toISOString(),
    };

    this.state.basaSeries[idx] = upgraded;
    this.state.totalUpgrades += 1;
    this.logUpdate(
      `Serie Mejorada +10X (v${upgraded.editionVersion})`,
      `"${upgraded.title}" ahora en nivel x${nextMult} con lo último de IA y ciencia.`,
      `${upgraded.episodes.length} episodios`
    );
    this.save();
    return upgraded;
  }
}
