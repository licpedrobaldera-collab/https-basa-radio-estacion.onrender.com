import fs from 'node:fs';
import path from 'node:path';

export type OmniSeriesCategory =
  | 'Drama'
  | 'Acción'
  | 'Karate'
  | 'Arte'
  | 'Ciencia y Tecnología'
  | 'NASA & Cosmos'
  | 'Mitos y Leyendas';

export const ALL_OMNI_CATEGORIES: OmniSeriesCategory[] = [
  'Drama',
  'Acción',
  'Karate',
  'Arte',
  'Ciencia y Tecnología',
  'NASA & Cosmos',
  'Mitos y Leyendas',
];

export interface OmniEvidenceItem {
  id: string;
  source: 'NASA Images' | 'NASA APOD' | 'Spaceflight News' | 'Wikipedia ES' | 'Tech Trends Live';
  category: OmniSeriesCategory;
  title: string;
  summary: string;
  imageUrl?: string;
  externalUrl?: string;
  dateHint?: string;
  collectedAt: string;
}

export interface OmniEpisodeScene {
  sceneNumber: number;
  title: string;
  location: string;
  visualPrompt: string;
  cameraAngle: string;
  moodColor: string;
  narration: string;
  dialogue: { speaker: string; line: string }[];
  durationSec: number;
}

export interface OmniEpisode {
  episodeNumber: number;
  title: string;
  duration: string;
  synopsis: string;
  nasaEvidenceHook: string;
  mythLegendElement: string;
  scenes: OmniEpisodeScene[];
}

export interface OmniSeriesRecord {
  id: string;
  title: string;
  subtitle: string;
  category: OmniSeriesCategory;
  logline: string;
  synopsis: string;
  mythLegendCore: string;
  nasaMissionHook: string;
  techInnovationNote: string;
  improvementMultiplier: number;
  editionVersion: number;
  posterUrl: string;
  backdropUrl: string;
  rating: string;
  year: number;
  cast: { id: string; name: string; role: string; photoUrl: string; traits?: string }[];
  episodes: OmniEpisode[];
  evidenceRefs: OmniEvidenceItem[];
  engineUsed: string;
  publishedToChannel: boolean;
  channelProdId: string;
  studioLine: 'A' | 'B';
  createdAt: string;
  updatedAt: string;
}

export interface OmniDaemonConfig {
  autoEnabled: boolean;
  intervalSec: number;
  focusCategory: OmniSeriesCategory | 'AUTO';
  autoPublishToChannel: boolean;
  autoUpgrade10x: boolean;
  studioLine: 'A' | 'B';
}

export interface OmniSeriesStateFile {
  config: OmniDaemonConfig;
  cycleCount: number;
  totalPublished: number;
  lastHarvestAt: string;
  lastSeriesAt: string;
  evidenceVault: OmniEvidenceItem[];
  seriesHistory: OmniSeriesRecord[];
}

const NASA_QUERY_BY_CATEGORY: Record<OmniSeriesCategory, string[]> = {
  'NASA & Cosmos': ['james webb nebula', 'mars perseverance rover', 'artemis moon launch', 'international space station earth'],
  'Ciencia y Tecnología': ['quantum laboratory nasa', 'robotics spacecraft engineering', 'solar array satellite'],
  Drama: ['earth horizon sunrise space', 'apollo mission control', 'astronaut cupola view'],
  Acción: ['rocket launch liftoff fire', 'fighter jet mach supersonic', 'comet asteroid impact'],
  Karate: ['earth night lights asia', 'sunrise mountains silhouette', 'high speed motion wind tunnel'],
  Arte: ['aurora borealis space', 'carina nebula cosmic cliffs', 'spiral galaxy colors'],
  'Mitos y Leyendas': ['total solar eclipse corona', 'mars ancient canyon', 'saturn rings mystery'],
};

const WIKI_QUERY_BY_CATEGORY: Record<OmniSeriesCategory, string[]> = {
  Drama: ['historia universal drama humanidad', 'grandes descubrimientos humanos'],
  Acción: ['exploración espacial misiones extremas', 'historia de la aviación supersónica'],
  Karate: ['historia del karate Okinawa', 'artes marciales tradicionales filosofía'],
  Arte: ['historia del arte renacimiento', 'arquitectura monumental antigua'],
  'Ciencia y Tecnología': ['inteligencia artificial ciencia moderna', 'computación cuántica tecnología'],
  'NASA & Cosmos': ['Programa Artemisa NASA', 'Telescopio espacial James Webb'],
  'Mitos y Leyendas': ['mitología griega y romana leyendas', 'leyendas taínas República Dominicana'],
};

function stripHtml(input: string): string {
  return String(input || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#0?39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

async function fetchJsonSafe(url: string, timeoutMs = 6000, headers?: Record<string, string>): Promise<any | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const resp = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'BasaAudioVision-OmniNASA/11.0 (studio@basaaudio.com)',
        ...(headers || {}),
      },
    });
    clearTimeout(timer);
    if (!resp.ok) return null;
    return await resp.json();
  } catch {
    return null;
  }
}

export async function harvestOmniEvidenceAndTrends(
  category: OmniSeriesCategory
): Promise<OmniEvidenceItem[]> {
  const now = new Date().toISOString();
  const nasaQueries = NASA_QUERY_BY_CATEGORY[category] || NASA_QUERY_BY_CATEGORY['NASA & Cosmos'];
  const wikiQueries = WIKI_QUERY_BY_CATEGORY[category] || WIKI_QUERY_BY_CATEGORY['Mitos y Leyendas'];

  const nQuery = nasaQueries[Math.floor(Math.random() * nasaQueries.length)];
  const wQuery = wikiQueries[Math.floor(Math.random() * wikiQueries.length)];

  const [nasaImgJson, nasaApodJson, sfnJson, wikiJson, hnJson] = await Promise.all([
    fetchJsonSafe(
      `https://images-api.nasa.gov/search?q=${encodeURIComponent(nQuery)}&media_type=image&page_size=5`
    ),
    fetchJsonSafe('https://api.nasa.gov/planetary/apod?api_key=DEMO_KEY', 4500),
    fetchJsonSafe('https://api.spaceflightnewsapi.net/v4/articles/?limit=3', 4500),
    fetchJsonSafe(
      `https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(wQuery)}&format=json&srlimit=4`
    ),
    fetchJsonSafe('https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=4', 4500),
  ]);

  const items: OmniEvidenceItem[] = [];

  // 1. Real NASA Images & Mission Archive
  const nasaItems = Array.isArray(nasaImgJson?.collection?.items) ? nasaImgJson.collection.items : [];
  nasaItems.slice(0, 3).forEach((it: any, idx: number) => {
    const meta = it?.data?.[0];
    const imgHref = it?.links?.[0]?.href;
    if (!meta?.title) return;
    items.push({
      id: `nasa-${meta.nasa_id || Date.now() + idx}`,
      source: 'NASA Images',
      category,
      title: String(meta.title).slice(0, 120),
      summary: stripHtml(meta.description || meta.title).slice(0, 260),
      imageUrl: typeof imgHref === 'string' && imgHref.startsWith('http') ? imgHref : undefined,
      externalUrl: meta.nasa_id ? `https://images.nasa.gov/details/${encodeURIComponent(meta.nasa_id)}` : undefined,
      dateHint: meta.date_created ? String(meta.date_created).slice(0, 10) : undefined,
      collectedAt: now,
    });
  });

  // 2. Real NASA APOD (if DEMO_KEY not rate-limited)
  if (nasaApodJson?.title && nasaApodJson?.explanation) {
    items.push({
      id: `apod-${nasaApodJson.date || Date.now()}`,
      source: 'NASA APOD',
      category: 'NASA & Cosmos',
      title: String(nasaApodJson.title).slice(0, 120),
      summary: stripHtml(nasaApodJson.explanation).slice(0, 260),
      imageUrl:
        nasaApodJson.media_type === 'image' && typeof nasaApodJson.url === 'string'
          ? nasaApodJson.url
          : undefined,
      externalUrl: 'https://apod.nasa.gov/apod/astropix.html',
      dateHint: nasaApodJson.date,
      collectedAt: now,
    });
  }

  // 2b. Real-Time Spaceflight News API v4 (breaking NASA / orbital missions)
  const sfnItems = Array.isArray(sfnJson?.results) ? sfnJson.results : [];
  sfnItems.slice(0, 2).forEach((art: any) => {
    if (!art?.title) return;
    items.push({
      id: `sfn-${art.id || art.title}`,
      source: 'Spaceflight News',
      category: 'NASA & Cosmos',
      title: String(art.title).slice(0, 120),
      summary: stripHtml(art.summary || art.title).slice(0, 260),
      imageUrl: typeof art.image_url === 'string' && art.image_url.startsWith('http') ? art.image_url : undefined,
      externalUrl: typeof art.url === 'string' ? art.url : undefined,
      dateHint: art.published_at ? String(art.published_at).slice(0, 10) : undefined,
      collectedAt: now,
    });
  });

  // 3. Real Wikipedia ES Historical / Cultural / Myth / Karate / Art Evidence
  const wikiHits = Array.isArray(wikiJson?.query?.search) ? wikiJson.query.search : [];
  wikiHits.slice(0, 3).forEach((w: any) => {
    if (!w?.title) return;
    items.push({
      id: `wiki-${w.pageid || w.title}`,
      source: 'Wikipedia ES',
      category,
      title: String(w.title).slice(0, 120),
      summary: stripHtml(w.snippet || '').slice(0, 240) || `Referencia verificada sobre ${w.title}.`,
      externalUrl: `https://es.wikipedia.org/wiki/${encodeURIComponent(String(w.title).replace(/\s+/g, '_'))}`,
      collectedAt: now,
    });
  });

  // 4. Live Global Tech & Science Trends (Hacker News)
  const hnHits = Array.isArray(hnJson?.hits) ? hnJson.hits : [];
  hnHits.slice(0, 2).forEach((h: any) => {
    if (!h?.title) return;
    items.push({
      id: `hn-${h.objectID}`,
      source: 'Tech Trends Live',
      category: 'Ciencia y Tecnología',
      title: String(h.title).slice(0, 120),
      summary: `Tendencia tecnológica en vivo (${h.points || 0} pts · ${h.num_comments || 0} comentarios) para inspiración narrativa en tiempo real.`,
      externalUrl: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
      collectedAt: now,
    });
  });

  return items;
}

function buildDeterministicOmniSeries(params: {
  category: OmniSeriesCategory;
  customTopic?: string;
  evidence: OmniEvidenceItem[];
  cycleNum: number;
  studioLine: 'A' | 'B';
}): Omit<OmniSeriesRecord, 'id' | 'createdAt' | 'updatedAt' | 'publishedToChannel' | 'channelProdId'> {
  const { category, customTopic, evidence, cycleNum, studioLine } = params;
  const nasaRef = evidence.find(
    (e) => e.source === 'NASA Images' || e.source === 'NASA APOD' || e.source === 'Spaceflight News'
  );
  const wikiRef = evidence.find((e) => e.source === 'Wikipedia ES');
  const techRef = evidence.find((e) => e.source === 'Tech Trends Live');

  const safePoster =
    nasaRef?.imageUrl || '/src/assets/images/poster_el_forense_film_1796523355870.jpg';
  const safeBackdrop =
    nasaRef?.imageUrl || '/src/assets/images/basa_studio_console_1794460217001.jpg';

  const mythSeeds: Record<OmniSeriesCategory, string> = {
    Drama: 'El mito del Oráculo del Tiempo y el sacrificio de quienes defienden la verdad',
    Acción: 'La leyenda del Guardián del Horizonte Solar frente a una tormenta orbital',
    Karate: 'El pergamino perdido de los Siete Vientos de Okinawa fusionado con biomecánica espacial',
    Arte: 'La leyenda del Pincel Cósmico que pintó las constelaciones sobre la memoria humana',
    'Ciencia y Tecnología': 'La profecía de Prometeo reinterpretada como la chispa ética de la IA cuántica',
    'NASA & Cosmos': 'Las crónicas ancestrales de las estrellas conectadas con telemetría real de la NASA',
    'Mitos y Leyendas': 'Mitos taínos del cielo caribeño revelados bajo mapas reales del telescopio James Webb',
  };

  const titlesByCat: Record<OmniSeriesCategory, string[]> = {
    Drama: ['ECLIPSE DE ALMAS: EXPEDIENTE 10X', 'CRÓNICA DEL HORIZONTE HUMANO'],
    Acción: ['CÓDIGO ÓRBITA ROJA: OPERACIÓN 10X', 'IMPACTO SOBERANO EN LA ESTRATOSFERA'],
    Karate: ['DOJO ESTELAR: PUÑO DE NEBULOSA', 'EL SÉPTIMO KATA DEL COSMOS'],
    Arte: ['PINTORES DE GALAXIAS: OBRA 10X', 'ARQUITECTURA DE LUZ ETERNA'],
    'Ciencia y Tecnología': ['NEXUS CUÁNTICO: ARCHIVO NASA', 'SOBERANÍA IA: EL FUTURO EN VIVO'],
    'NASA & Cosmos': ['MISIÓN QUISQUEYA: HORIZONTE WEBB', 'EXPEDICIÓN ARTEMISA: EVIDENCIA REAL'],
    'Mitos y Leyendas': ['LEYENDAS DEL COSMOS: EVIDENCIA 10X', 'EL SECRETO DE LOS DIOSES ESTELARES'],
  };

  const pool = titlesByCat[category] || titlesByCat['NASA & Cosmos'];
  const baseTitle = customTopic?.trim()
    ? `${customTopic.trim().toUpperCase()} (${category.toUpperCase()})`
    : `${pool[cycleNum % pool.length]} · T${Math.max(1, cycleNum)}`;

  const nasaHook = nasaRef
    ? `Evidencia real ${nasaRef.source}: "${nasaRef.title}" — ${nasaRef.summary.slice(0, 140)}`
    : 'Datos orbitales y observación astronómica de alta precisión integrados en la narrativa.';

  const wikiHook = wikiRef
    ? `Referencia histórica/cultural (${wikiRef.source}): ${wikiRef.title} — ${wikiRef.summary.slice(0, 130)}`
    : 'Evidencia documental e investigación antropológica cruzada.';

  const techHook = techRef
    ? `Pulso tecnológico en vivo: "${techRef.title}"`
    : 'Arquitectura autónoma multi-IA 48kHz / 8K UHD en producción continua.';

  const mythCore = mythSeeds[category];

  const cast = [
    {
      id: `omni-cast-1-${cycleNum}`,
      name: 'Lic. Pedro Baldera',
      role: 'Director Científico / El Forense',
      photoUrl: '/src/assets/images/basa_studio_console_1794460217001.jpg',
      traits: 'Investigador implacable que conecta evidencia NASA con mitos y arte universal.',
    },
    {
      id: `omni-cast-2-${cycleNum}`,
      name: 'Dra. Elena Nova',
      role: 'Astrofísica & Estratega IA',
      photoUrl: safePoster,
      traits: 'Especialista en telescopios espaciales, datos reales y sistemas autónomos.',
    },
    {
      id: `omni-cast-3-${cycleNum}`,
      name: category === 'Karate' ? 'Sensei Kenji Morales' : 'Mateo Vega',
      role: category === 'Karate' ? 'Maestro de Kata & Acción' : 'Cronista de Leyendas',
      photoUrl: '/src/assets/images/cover_los_frailes_cine_1796523364222.jpg',
      traits: 'Guardián de la disciplina ancestral, la cultura y la fuerza humana.',
    },
  ];

  const makeEpisode = (epNum: number, epTitle: string, epSyn: string): OmniEpisode => ({
    episodeNumber: epNum,
    title: epTitle,
    duration: epNum === 3 ? '12:40' : '09:15',
    synopsis: epSyn,
    nasaEvidenceHook: nasaHook,
    mythLegendElement: mythCore,
    scenes: [
      {
        sceneNumber: 1,
        title: `Apertura Cósmica Ep. ${epNum}`,
        location: 'Centro de Control BASA · Señal NASA',
        visualPrompt: `8K IMAX cinematic opening inspired by ${nasaRef?.title || category}, volumetric teal and gold lighting, ultra realistic`,
        cameraAngle: 'Drone Orbital 8K -> Dolly In',
        moodColor: '#48e1eb',
        narration: `Evidencia verificada: ${nasaHook}. Hoy unimos la ciencia real con ${mythCore}.`,
        dialogue: [
          { speaker: 'Dra. Elena Nova', line: `La señal acaba de confirmar los datos de ${nasaRef?.title || 'la misión'}.` },
          { speaker: 'Lic. Pedro Baldera', line: `Si la ciencia y la leyenda coinciden, estamos frente a una serie histórica.` },
        ],
        durationSec: 12,
      },
      {
        sceneNumber: 2,
        title: `Clímax ${category} · Revelación`,
        location: category === 'Karate' ? 'Dojo Nocturno Bajo Nebulosa' : 'Galería / Laboratorio de Evidencia',
        visualPrompt: `Dramatic ${category} sequence blending ancient myth symbolism and futuristic technology, Hollywood lighting, 8K film frame`,
        cameraAngle: '35mm Anamórfico · Travelling Circular',
        moodColor: '#FFD700',
        narration: `${wikiHook}. ${techHook}.`,
        dialogue: [
          { speaker: cast[2].name, line: `Cada símbolo antiguo tenía una verdad esperando ser descifrada con inteligencia moderna.` },
        ],
        durationSec: 14,
      },
    ],
  });

  const episodes: OmniEpisode[] = [
    makeEpisode(
      1,
      `Episodio 1 · La Evidencia Imposible`,
      `Un hallazgo real en ${category} despierta una investigación sin precedentes respaldada por datos de ${nasaRef?.source || 'NASA'}.`
    ),
    makeEpisode(
      2,
      `Episodio 2 · Mitos, Código y Disciplina`,
      `El equipo cruza ${wikiRef?.title || 'archivos históricos'} con inteligencia artificial avanzada para descifrar el origen del mito.`
    ),
    makeEpisode(
      3,
      `Episodio 3 · Transmisión Mundial 10X`,
      `El enfrentamiento final revela cómo la ciencia, el arte y la tecnología reescriben el destino en vivo por Canal BASA TV.`
    ),
  ];

  return {
    title: baseTitle,
    subtitle: `Serie Autónoma 10X · ${category} + Evidencia NASA + Mitos & Leyendas`,
    category,
    logline: `${mythCore} se entrelaza con evidencia real de ${nasaRef?.title || 'la exploración espacial'} y tendencias globales.`,
    synopsis: `Superproducción de ${category} creada autónomamente por BASA AUDIO VISIÓN INTERNACIONAL. ${nasaHook} ${wikiHook} ${techHook}`,
    mythLegendCore: mythCore,
    nasaMissionHook: nasaHook,
    techInnovationNote: techHook,
    improvementMultiplier: 10,
    editionVersion: 1,
    posterUrl: safePoster,
    backdropUrl: safeBackdrop,
    rating: '10/10 · NASA OMNI 10X',
    year: 2026,
    cast,
    episodes,
    evidenceRefs: evidence.slice(0, 6),
    engineUsed: 'BASA Omni 10X Showrunner + Live NASA/Wikipedia/Tech APIs',
    studioLine,
  };
}

export function buildOmniSeriesBibleTxt(series: OmniSeriesRecord): string {
  const evText = series.evidenceRefs
    .map((e, i) => `  ${i + 1}. [${e.source}] ${e.title}\n     ${e.summary}\n     URL: ${e.externalUrl || 'N/A'}`)
    .join('\n');

  const epText = series.episodes
    .map(
      (ep) =>
        `\n--- EPISODIO ${ep.episodeNumber}: ${ep.title} (${ep.duration}) ---\n` +
        `Sinopsis: ${ep.synopsis}\n` +
        `Evidencia NASA: ${ep.nasaEvidenceHook}\n` +
        `Mito/Leyenda: ${ep.mythLegendElement}\n` +
        ep.scenes
          .map(
            (sc) =>
              `  Escena ${sc.sceneNumber} (${sc.location} · ${sc.cameraAngle}): ${sc.title}\n` +
              `    Visual: ${sc.visualPrompt}\n` +
              `    Narración: ${sc.narration}\n` +
              sc.dialogue.map((d) => `    ${d.speaker}: "${d.line}"`).join('\n')
          )
          .join('\n')
    )
    .join('\n');

  return `====================================================================
BIBLIA OFICIAL DE SERIE AUTÓNOMA 10X · NASA & OMNI IA
BASA AUDIO VISIÓN INTERNACIONAL · Lic. Pedro Baldera
====================================================================
TÍTULO: ${series.title}
CATEGORÍA: ${series.category} | EDICIÓN: v${series.editionVersion} (Mejora x${series.improvementMultiplier})
ESTUDIO / LÍNEA: ESTUDIO ${series.studioLine}
MOTOR: ${series.engineUsed}

LOGLINE:
${series.logline}

SINOPSIS:
${series.synopsis}

NÚCLEO DE MITOS Y LEYENDAS:
${series.mythLegendCore}

GANCHO CIENTÍFICO NASA:
${series.nasaMissionHook}

EVIDENCIAS REALES RECOLECTADAS (${series.evidenceRefs.length}):
${evText}

REPARTO PRINCIPAL:
${series.cast.map((c) => `- ${c.name} (${c.role}): ${c.traits || ''}`).join('\n')}

GUÍA DE EPISODIOS (${series.episodes.length}):
${epText}
====================================================================
`;
}

export class NasaOmniSeriesManager {
  private filePath: string;
  private state: OmniSeriesStateFile;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.filePath = path.join(dataDir, 'nasa_omni_series.json');
    this.state = this.load();
  }

  private load(): OmniSeriesStateFile {
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as OmniSeriesStateFile;
        if (parsed && Array.isArray(parsed.seriesHistory) && parsed.config) {
          return parsed;
        }
      }
    } catch {
      // default
    }
    return {
      config: {
        autoEnabled: true,
        intervalSec: 120,
        focusCategory: 'AUTO',
        autoPublishToChannel: true,
        autoUpgrade10x: true,
        studioLine: 'B',
      },
      cycleCount: 0,
      totalPublished: 0,
      lastHarvestAt: '',
      lastSeriesAt: '',
      evidenceVault: [],
      seriesHistory: [],
    };
  }

  private save() {
    try {
      this.state.evidenceVault = this.state.evidenceVault.slice(0, 60);
      this.state.seriesHistory = this.state.seriesHistory.slice(0, 35);
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf-8');
    } catch {
      // ignore disk errors
    }
  }

  public getState(): OmniSeriesStateFile {
    return this.state;
  }

  public getSeriesById(id: string): OmniSeriesRecord | undefined {
    return this.state.seriesHistory.find((s) => s.id === id);
  }

  public updateConfig(patch: Partial<OmniDaemonConfig>): OmniDaemonConfig {
    const nextInterval = Number(patch.intervalSec ?? this.state.config.intervalSec);
    this.state.config = {
      ...this.state.config,
      ...patch,
      intervalSec: Number.isFinite(nextInterval) ? Math.max(45, Math.min(600, nextInterval)) : 120,
    };
    this.save();
    return this.state.config;
  }

  public async harvest(category?: OmniSeriesCategory | 'AUTO'): Promise<OmniEvidenceItem[]> {
    const chosen: OmniSeriesCategory =
      category && category !== 'AUTO'
        ? category
        : ALL_OMNI_CATEGORIES[this.state.cycleCount % ALL_OMNI_CATEGORIES.length];

    const fresh = await harvestOmniEvidenceAndTrends(chosen);
    if (fresh.length > 0) {
      const existingIds = new Set(this.state.evidenceVault.map((e) => e.id));
      const uniqueNew = fresh.filter((item) => !existingIds.has(item.id));
      this.state.evidenceVault = [...uniqueNew, ...this.state.evidenceVault].slice(0, 60);
      this.state.lastHarvestAt = new Date().toISOString();
      this.save();
    }
    return fresh;
  }

  public async generateSeries10x(params: {
    category?: OmniSeriesCategory | 'AUTO';
    customTopic?: string;
    generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
    generateTextWithPollinations: (prompt: string, timeoutMs?: number) => Promise<string | null>;
  }): Promise<OmniSeriesRecord> {
    const chosenCat: OmniSeriesCategory =
      params.category && params.category !== 'AUTO'
        ? params.category
        : this.state.config.focusCategory !== 'AUTO'
        ? this.state.config.focusCategory
        : ALL_OMNI_CATEGORIES[this.state.cycleCount % ALL_OMNI_CATEGORIES.length];

    // 1. Always harvest fresh real NASA + Wikipedia + Tech Trends evidence!
    const freshEvidence = await this.harvest(chosenCat);
    const matchingEvidence =
      freshEvidence.length > 0
        ? freshEvidence
        : this.state.evidenceVault.filter((e) => e.category === chosenCat).slice(0, 6);
    const evidencePool =
      matchingEvidence.length > 0 ? matchingEvidence : this.state.evidenceVault.slice(0, 6);

    const draft = buildDeterministicOmniSeries({
      category: chosenCat,
      customTopic: params.customTopic,
      evidence: evidencePool,
      cycleNum: this.state.cycleCount + 1,
      studioLine: this.state.config.studioLine,
    });

    // 2. Enhance with Gemini Showrunner -> Pollinations Free LLM -> Zero-error local fallback
    let engineUsed = draft.engineUsed;
    let title = draft.title;
    let logline = draft.logline;
    let synopsis = draft.synopsis;
    let mythLegendCore = draft.mythLegendCore;
    let episodes = draft.episodes;

    const evidenceSummary = evidencePool
      .slice(0, 5)
      .map((e) => `[${e.source}] ${e.title}: ${e.summary.slice(0, 110)}`)
      .join('\n');

    const aiPrompt = `Eres Showrunner Supremo de Hollywood + Asesor Científico NASA + Historiador de Mitos y Leyendas.
Crea una serie ORIGINAL y 10x SUPERIOR para Canal BASA TV (Lic. Pedro Baldera).
Categoría: ${chosenCat}
Tema extra: ${params.customTopic || 'Tendencia global y ciencia'}
EVIDENCIAS REALES RECIENTES:
${evidenceSummary}

Responde SOLO JSON válido:
{
  "title": "TITULO EPICO EN MAYUSCULAS",
  "logline": "Frase gancho inolvidable",
  "synopsis": "Sinopsis cinematográfica conectando ciencia/NASA + mitos y leyendas + acción/drama",
  "mythLegendCore": "Mito o leyenda real integrada",
  "episodes": [
    { "episodeNumber": 1, "title": "Título Ep 1", "synopsis": "Sinopsis corta Ep 1" },
    { "episodeNumber": 2, "title": "Título Ep 2", "synopsis": "Sinopsis corta Ep 2" },
    { "episodeNumber": 3, "title": "Título Ep 3", "synopsis": "Sinopsis corta Ep 3" }
  ]
}`;

    const gem = await params.generateJsonWithGemini(aiPrompt, 7500).catch(() => null);
    if (gem && gem.title && gem.synopsis) {
      title = String(gem.title).toUpperCase().slice(0, 72);
      logline = String(gem.logline || logline);
      synopsis = String(gem.synopsis || synopsis);
      mythLegendCore = String(gem.mythLegendCore || mythLegendCore);
      if (Array.isArray(gem.episodes) && gem.episodes.length >= 2) {
        episodes = episodes.map((baseEp, i) => ({
          ...baseEp,
          title: String(gem.episodes[i]?.title || baseEp.title),
          synopsis: String(gem.episodes[i]?.synopsis || baseEp.synopsis),
        }));
      }
      engineUsed = 'Gemini Interactions API (3.5 Flash Lite / Helium) + Live NASA/Spaceflight/Wiki/Tech';
    } else {
      const pol = await params
        .generateTextWithPollinations(
          `Crea un título épico y una sinopsis breve en español para una serie de ${chosenCat} inspirada en NASA y mitos y leyendas (${evidencePool[0]?.title || chosenCat}). Formato: TITULO | SINOPSIS`,
          5500
        )
        .catch(() => null);
      if (pol && pol.includes('|')) {
        const [pTitle, ...rest] = pol.split('|');
        const cleanedTitle = pTitle.replace(/["*#]/g, '').trim().toUpperCase().slice(0, 72);
        const cleanedSyn = rest.join(' ').trim().slice(0, 380);
        if (cleanedTitle.length >= 5 && cleanedSyn.length >= 20) {
          title = cleanedTitle;
          synopsis = cleanedSyn;
          engineUsed = 'Pollinations Free LLM + Live NASA/Wikipedia/Tech APIs';
        }
      }
    }

    const now = new Date().toISOString();
    const id = `omni-series-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const record: OmniSeriesRecord = {
      ...draft,
      id,
      title,
      logline,
      synopsis,
      mythLegendCore,
      episodes,
      engineUsed,
      publishedToChannel: this.state.config.autoPublishToChannel,
      channelProdId: id,
      createdAt: now,
      updatedAt: now,
    };

    this.state.cycleCount += 1;
    this.state.totalPublished += record.publishedToChannel ? 1 : 0;
    this.state.lastSeriesAt = now;
    this.state.seriesHistory.unshift(record);
    this.save();

    return record;
  }

  public async upgradeSeries10x(id: string): Promise<OmniSeriesRecord | null> {
    const idx = this.state.seriesHistory.findIndex((s) => s.id === id);
    if (idx < 0) return null;
    const cur = this.state.seriesHistory[idx];

    const freshEv = await this.harvest(cur.category);
    const mergedEv = [...freshEv.slice(0, 3), ...cur.evidenceRefs].slice(0, 8);
    const nextEpNum = cur.episodes.length + 1;

    const newEp: OmniEpisode = {
      episodeNumber: nextEpNum,
      title: `Episodio ${nextEpNum} · Edición Especial 10X (${freshEv[0]?.source || 'NASA'})`,
      duration: '14:20',
      synopsis: `Ampliación x10 integrando nueva evidencia recolectada: "${freshEv[0]?.title || cur.title}".`,
      nasaEvidenceHook: freshEv[0]
        ? `${freshEv[0].source}: ${freshEv[0].title} — ${freshEv[0].summary.slice(0, 120)}`
        : cur.nasaMissionHook,
      mythLegendElement: cur.mythLegendCore,
      scenes: [
        {
          sceneNumber: 1,
          title: `Revelación Expandida 10X`,
          location: 'Observatorio Estelar BASA 8K',
          visualPrompt: `Enhanced 10x 8K IMAX cinematic climax inspired by ${freshEv[0]?.title || cur.category}, teal gold glow`,
          cameraAngle: 'IMAX 70mm Gran Angular',
          moodColor: '#FFD700',
          narration: `Actualización en vivo x${cur.improvementMultiplier * 2}: nueva evidencia verificada añade un giro decisivo.`,
          dialogue: [
            { speaker: 'Lic. Pedro Baldera', line: 'Cada vez que descubrimos nueva evidencia, la serie sube diez niveles más.' },
          ],
          durationSec: 16,
        },
      ],
    };

    const upgraded: OmniSeriesRecord = {
      ...cur,
      editionVersion: cur.editionVersion + 1,
      improvementMultiplier: cur.improvementMultiplier + 10,
      rating: `10/10 · OMNI X${cur.improvementMultiplier + 10}`,
      evidenceRefs: mergedEv,
      episodes: [...cur.episodes, newEp],
      updatedAt: new Date().toISOString(),
    };

    this.state.seriesHistory[idx] = upgraded;
    this.save();
    return upgraded;
  }
}
