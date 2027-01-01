import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

export type MagnetCapability =
  | 'LLM/Guión'
  | 'Video/Cine'
  | 'Audio/Música'
  | 'Imagen'
  | 'Voz/TTS'
  | 'VFX/3D'
  | 'Agente/Auto'
  | 'Datos/Tendencias';

export interface FreeAiDiscovery {
  id: string;
  title: string;
  source: 'HF Daily Papers' | 'HF Trending Models' | 'GitHub Open-Source' | 'OpenAlex Free AI';
  capability: MagnetCapability;
  isFree: true;
  licenseOrAccess: string;
  score: number;
  summary: string;
  url: string;
  absorbedAsEngineId?: string;
  detectedAt: string;
}

export interface FreeProviderHealth {
  id: string;
  name: string;
  capability: MagnetCapability;
  endpointLabel: string;
  kind: 'free_api' | 'key_cascade' | 'local_engine';
  priority: number;
  status: 'online' | 'degraded' | 'offline' | 'pending';
  lastStatusCode: number | null;
  lastLatencyMs: number | null;
  successCount: number;
  failCount: number;
  lastError: string;
  lastCheckedAt: string;
  cooldownUntil: string | null;
}

export interface BasaCustomEngine {
  id: string;
  name: string;
  capability: MagnetCapability;
  mode: 'hybrid_free' | 'local_dsp' | 'auto_created';
  primaryProviderId: string;
  fallbackChain: string[];
  localGuarantee: string;
  inspiredByFreeSource: string;
  inspiredByUrl: string;
  version: number;
  health: 'ready' | 'healed' | 'synthesized';
  createdAt: string;
  updatedAt: string;
}

export interface MagnetRepairLog {
  id: string;
  time: string;
  action: string;
  detail: string;
  severity: 'info' | 'heal' | 'engine' | 'absorb';
}

export interface FreeAiMagnetConfig {
  autoAbsorbEnabled: boolean;
  autoHealEnabled: boolean;
  autoCreateEngines: boolean;
  intervalSec: number;
}

export interface FreeAiMagnetState {
  config: FreeAiMagnetConfig;
  lastAbsorbAt: string;
  lastProbeAt: string;
  totalAbsorbs: number;
  totalProbes: number;
  totalAutoHeals: number;
  totalEnginesCreated: number;
  discoveries: FreeAiDiscovery[];
  providers: FreeProviderHealth[];
  customEngines: BasaCustomEngine[];
  repairLogs: MagnetRepairLog[];
}

function detectCapability(text: string): MagnetCapability {
  const t = text.toLowerCase();
  if (/(video|veo|sora|mochi|wan|ltx|hunyuanvideo|i2v|t2v|cinema|frame|movie)/.test(t)) return 'Video/Cine';
  if (/(music|lyria|audio|sound|song|acestep|yue|stem|vocal|midi|bark|diffrhythm)/.test(t)) return 'Audio/Música';
  if (/(tts|speech|voice|kokoro|whisper|asr|cosyvoice|chatterbox|f5-tts|parler)/.test(t)) return 'Voz/TTS';
  if (/(image|flux|sdxl|diffusion|lora|upscal|photo|vision|imagen|kontext)/.test(t)) return 'Imagen';
  if (/(3d|gaussian|splat|nerf|blender|vfx|mesh|depth|tripo)/.test(t)) return 'VFX/3D';
  if (/(agent|workflow|mcp|autonomous|multi-agent|orchestr|tool-use|browser-use)/.test(t)) return 'Agente/Auto';
  return 'LLM/Guión';
}

async function fetchJsonTimeout(url: string, timeoutMs = 6500, headers?: Record<string, string>): Promise<any | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'BASA-Studio-FreeAIMagnet/11.0',
        Accept: 'application/json',
        ...(headers || {}),
      },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function probeHttp(
  url: string,
  timeoutMs = 5500,
  headers?: Record<string, string>
): Promise<{ ok: boolean; status: number | null; latencyMs: number; error: string }> {
  const t0 = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'GET',
      signal: ctrl.signal,
      headers: {
        'User-Agent': 'BASA-Studio-FreeAIMagnet/11.0',
        ...(headers || {}),
      },
    });
    const latencyMs = Date.now() - t0;
    // Drain small body safely so sockets close cleanly
    await res.arrayBuffer().catch(() => {});
    if (res.status >= 200 && res.status < 400) {
      return { ok: true, status: res.status, latencyMs, error: '' };
    }
    return {
      ok: false,
      status: res.status,
      latencyMs,
      error: res.status === 402 || res.status === 429 ? `Límite temporal (${res.status})` : `HTTP ${res.status}`,
    };
  } catch (err: any) {
    return {
      ok: false,
      status: null,
      latencyMs: Date.now() - t0,
      error: err?.name === 'AbortError' ? 'Timeout' : String(err?.message || 'Error de red').slice(0, 80),
    };
  } finally {
    clearTimeout(timer);
  }
}

function defaultProviders(): FreeProviderHealth[] {
  return [
    {
      id: 'gemini_text_cascade',
      name: 'Gemini Text Cascade (Active API)',
      capability: 'LLM/Guión',
      endpointLabel: 'gemini-3.5-flash-lite → helium → 4-hydrogen',
      kind: 'key_cascade',
      priority: 1,
      status: 'pending',
      lastStatusCode: null,
      lastLatencyMs: null,
      successCount: 0,
      failCount: 0,
      lastError: '',
      lastCheckedAt: '',
      cooldownUntil: null,
    },
    {
      id: 'pollinations_llm',
      name: 'Pollinations Free LLM',
      capability: 'LLM/Guión',
      endpointLabel: 'text.pollinations.ai (zero-key)',
      kind: 'free_api',
      priority: 2,
      status: 'pending',
      lastStatusCode: null,
      lastLatencyMs: null,
      successCount: 0,
      failCount: 0,
      lastError: '',
      lastCheckedAt: '',
      cooldownUntil: null,
    },
    {
      id: 'openverse_photos',
      name: 'Openverse Wide Cinema Photos',
      capability: 'Imagen',
      endpointLabel: 'api.openverse.org/v1/images',
      kind: 'free_api',
      priority: 1,
      status: 'pending',
      lastStatusCode: null,
      lastLatencyMs: null,
      successCount: 0,
      failCount: 0,
      lastError: '',
      lastCheckedAt: '',
      cooldownUntil: null,
    },
    {
      id: 'wikipedia_media',
      name: 'Wikipedia PageImages HD',
      capability: 'Imagen',
      endpointLabel: 'en.wikipedia.org/w/api.php',
      kind: 'free_api',
      priority: 2,
      status: 'pending',
      lastStatusCode: null,
      lastLatencyMs: null,
      successCount: 0,
      failCount: 0,
      lastError: '',
      lastCheckedAt: '',
      cooldownUntil: null,
    },
    {
      id: 'nasa_media',
      name: 'NASA Open Imagery Archive',
      capability: 'Imagen',
      endpointLabel: 'images-api.nasa.gov/search',
      kind: 'free_api',
      priority: 3,
      status: 'pending',
      lastStatusCode: null,
      lastLatencyMs: null,
      successCount: 0,
      failCount: 0,
      lastError: '',
      lastCheckedAt: '',
      cooldownUntil: null,
    },
    {
      id: 'tvmaze_trends',
      name: 'TVmaze Global Series Radar',
      capability: 'Datos/Tendencias',
      endpointLabel: 'api.tvmaze.com/schedule',
      kind: 'free_api',
      priority: 1,
      status: 'pending',
      lastStatusCode: null,
      lastLatencyMs: null,
      successCount: 0,
      failCount: 0,
      lastError: '',
      lastCheckedAt: '',
      cooldownUntil: null,
    },
    {
      id: 'huggingface_hub',
      name: 'Hugging Face Daily Papers & Models',
      capability: 'Agente/Auto',
      endpointLabel: 'huggingface.co/api/daily_papers',
      kind: 'free_api',
      priority: 1,
      status: 'pending',
      lastStatusCode: null,
      lastLatencyMs: null,
      successCount: 0,
      failCount: 0,
      lastError: '',
      lastCheckedAt: '',
      cooldownUntil: null,
    },
    {
      id: 'ffmpeg_local_studio',
      name: 'BASA Local FFmpeg + DSP 48kHz Engine',
      capability: 'Video/Cine',
      endpointLabel: 'local: ffmpeg + proMusic + epicOrchestra',
      kind: 'local_engine',
      priority: 1,
      status: 'pending',
      lastStatusCode: null,
      lastLatencyMs: null,
      successCount: 0,
      failCount: 0,
      lastError: '',
      lastCheckedAt: '',
      cooldownUntil: null,
    },
  ];
}

function coreCustomEngines(): BasaCustomEngine[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'eng_basa_llm_router',
      name: 'Motor Guión & Showrunner Multi-IA',
      capability: 'LLM/Guión',
      mode: 'hybrid_free',
      primaryProviderId: 'gemini_text_cascade',
      fallbackChain: ['gemini_text_cascade', 'pollinations_llm', 'local_showrunner_rules'],
      localGuarantee: 'Estructura dramática Actos I–IV (37 capítulos) con plantillas BASA locales si caen las APIs.',
      inspiredByFreeSource: 'Gemini Interactions + Pollinations Free LLM',
      inspiredByUrl: 'https://huggingface.co/models',
      version: 1,
      health: 'ready',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'eng_basa_cinema_hd',
      name: 'Motor Cine Multi-Escena 24fps (H.264 + LUT)',
      capability: 'Video/Cine',
      mode: 'local_dsp',
      primaryProviderId: 'ffmpeg_local_studio',
      fallbackChain: ['ffmpeg_local_studio'],
      localGuarantee: 'Render local exacto 15s–300s (1280×720 24fps + subtítulos sincronizados + LUT 35mm).',
      inspiredByFreeSource: 'FFmpeg Open-Source Pipeline + BASA Sony/Netflix 8K Spec',
      inspiredByUrl: 'https://ffmpeg.org',
      version: 1,
      health: 'ready',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'eng_basa_music_compas',
      name: 'Motor Musical & Orquestal (2/4 · 4/4 · 3/4)',
      capability: 'Audio/Música',
      mode: 'local_dsp',
      primaryProviderId: 'ffmpeg_local_studio',
      fallbackChain: ['ffmpeg_local_studio'],
      localGuarantee: 'Tempo y compás bloqueado (Merengue 2/4, Bachata 4/4, Orquesta 3/4-4/4), EQ por instrumento y -14 / -27 LUFS QC.',
      inspiredByFreeSource: 'BASA Studio Official DSP + Abbey Road Bus Chain',
      inspiredByUrl: 'https://github.com/topics/audio-synthesis',
      version: 1,
      health: 'ready',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'eng_basa_photo_magnet',
      name: 'Motor Fotografía Real Única (Zero-Key)',
      capability: 'Imagen',
      mode: 'hybrid_free',
      primaryProviderId: 'openverse_photos',
      fallbackChain: ['openverse_photos', 'wikipedia_media', 'nasa_media'],
      localGuarantee: 'Deduplicación estricta + caché local garantizando 1 foto real única por escena.',
      inspiredByFreeSource: 'Openverse + Wikipedia PageImages + NASA Imagery',
      inspiredByUrl: 'https://api.openverse.org',
      version: 1,
      health: 'ready',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'eng_basa_voice_multi',
      name: 'Motor Voces Múltiples & Doblaje Escénico',
      capability: 'Voz/TTS',
      mode: 'hybrid_free',
      primaryProviderId: 'gemini_text_cascade',
      fallbackChain: ['gemini_text_cascade', 'ffmpeg_local_studio'],
      localGuarantee: 'Múltiples voces (Fenrir/Aoede/Puck/Kore) con fallback acústico/formantes diferenciados por personaje.',
      inspiredByFreeSource: 'Gemini 3.8 Flash Lite TTS + FFmpeg Formant Tuning',
      inspiredByUrl: 'https://huggingface.co/models?pipeline_tag=text-to-speech',
      version: 1,
      health: 'ready',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'eng_basa_radar_sponge',
      name: 'Motor Esponja Global (Tendencias + Ciencia + IA)',
      capability: 'Agente/Auto',
      mode: 'hybrid_free',
      primaryProviderId: 'huggingface_hub',
      fallbackChain: ['huggingface_hub', 'tvmaze_trends', 'nasa_media'],
      localGuarantee: 'Escaneo autónomo deduplicado con failover automático ante límites HTTP 402/429.',
      inspiredByFreeSource: 'HF Daily Papers + GitHub Open-Source + OpenAlex + TVmaze',
      inspiredByUrl: 'https://huggingface.co/papers',
      version: 1,
      health: 'ready',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export class FreeAiMagnetManager {
  private filePath: string;
  private state: FreeAiMagnetState;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.filePath = path.join(dataDir, 'free_ai_magnet_state.json');
    this.state = this.load();
  }

  private load(): FreeAiMagnetState {
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as FreeAiMagnetState;
        if (parsed && Array.isArray(parsed.providers) && Array.isArray(parsed.customEngines)) {
          // Ensure any newly introduced default providers exist
          const ids = new Set(parsed.providers.map((p) => p.id));
          for (const dp of defaultProviders()) {
            if (!ids.has(dp.id)) parsed.providers.push(dp);
          }
          return parsed;
        }
      }
    } catch {
      // reset clean
    }
    return {
      config: {
        autoAbsorbEnabled: true,
        autoHealEnabled: true,
        autoCreateEngines: true,
        intervalSec: 300,
      },
      lastAbsorbAt: '',
      lastProbeAt: '',
      totalAbsorbs: 0,
      totalProbes: 0,
      totalAutoHeals: 0,
      totalEnginesCreated: 6,
      discoveries: [],
      providers: defaultProviders(),
      customEngines: coreCustomEngines(),
      repairLogs: [],
    };
  }

  private save() {
    try {
      this.state.discoveries = this.state.discoveries.slice(0, 60);
      this.state.customEngines = this.state.customEngines.slice(0, 32);
      this.state.repairLogs = this.state.repairLogs.slice(0, 40);
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf-8');
    } catch {
      // ignore disk errors
    }
  }

  private log(action: string, detail: string, severity: MagnetRepairLog['severity'] = 'info') {
    this.state.repairLogs.unshift({
      id: `mag-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      time: new Date().toISOString(),
      action,
      detail,
      severity,
    });
  }

  public getState(): FreeAiMagnetState {
    return this.state;
  }

  public updateConfig(patch: Partial<FreeAiMagnetConfig>): FreeAiMagnetConfig {
    const iv = Number(patch.intervalSec ?? this.state.config.intervalSec);
    this.state.config = {
      ...this.state.config,
      ...patch,
      intervalSec: Number.isFinite(iv) ? Math.max(90, Math.min(3600, Math.round(iv))) : 300,
    };
    this.log(
      'Configuración Imán IA Actualizada',
      `Auto-Absorción: ${this.state.config.autoAbsorbEnabled ? 'ON' : 'OFF'} · Auto-Reparación: ${this.state.config.autoHealEnabled ? 'ON' : 'OFF'} · Intervalo: ${this.state.config.intervalSec}s`,
      'info'
    );
    this.save();
    return this.state.config;
  }

  public async absorbFreeAiOnline(): Promise<{ added: number; totalScanned: number; enginesSynthesized: number }> {
    const now = new Date().toISOString();
    const [hfPapers, hfModels, ghRepos, oaWorks] = await Promise.all([
      fetchJsonTimeout('https://huggingface.co/api/daily_papers', 6500),
      fetchJsonTimeout('https://huggingface.co/api/models?sort=trendingScore&limit=14&full=false', 6500),
      fetchJsonTimeout(
        'https://api.github.com/search/repositories?q=topic:artificial-intelligence+pushed:>2026-06-01&sort=stars&per_page=10',
        6500,
        { Accept: 'application/vnd.github+json' }
      ),
      fetchJsonTimeout(
        'https://api.openalex.org/works?search=open-source+generative+AI+video+audio&sort=publication_date:desc&per-page=8',
        6500
      ),
    ]);

    const fresh: FreeAiDiscovery[] = [];

    if (Array.isArray(hfPapers)) {
      for (const item of hfPapers.slice(0, 12)) {
        const paper = item?.paper || item;
        const id = paper?.id || item?.id;
        const title = String(paper?.title || item?.title || '').trim();
        if (!id || !title) continue;
        const summary = String(paper?.summary || item?.summary || 'Investigación abierta recién publicada en Hugging Face.').slice(0, 220);
        fresh.push({
          id: `hfp-${id}`,
          title: title.slice(0, 120),
          source: 'HF Daily Papers',
          capability: detectCapability(`${title} ${summary}`),
          isFree: true,
          licenseOrAccess: 'Gratis · Paper Abierto',
          score: Number(paper?.upvotes || item?.upvotes || 10) + 40,
          summary,
          url: `https://huggingface.co/papers/${encodeURIComponent(String(id))}`,
          detectedAt: now,
        });
      }
    }

    if (Array.isArray(hfModels)) {
      for (const m of hfModels.slice(0, 12)) {
        const id = String(m?.id || m?.modelId || '').trim();
        if (!id) continue;
        const tag = String(m?.pipeline_tag || m?.tags?.[0] || 'open-weights');
        const cap = detectCapability(`${id} ${tag} ${(m?.tags || []).slice(0, 5).join(' ')}`);
        fresh.push({
          id: `hfm-${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          title: id,
          source: 'HF Trending Models',
          capability: cap,
          isFree: true,
          licenseOrAccess: 'Gratis · Open Weights',
          score: Math.min(100, 35 + Math.round(Number(m?.likes || 0) / 10)),
          summary: `Modelo libre en tendencia (${tag}) · ${m?.downloads || 0} descargas.`,
          url: `https://huggingface.co/${id}`,
          detectedAt: now,
        });
      }
    }

    if (Array.isArray(ghRepos?.items)) {
      for (const r of ghRepos.items.slice(0, 8)) {
        const id = String(r?.full_name || r?.id || '').trim();
        if (!id) continue;
        const desc = String(r?.description || 'Repositorio abierto de IA en tendencia.');
        fresh.push({
          id: `gh-${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          title: id,
          source: 'GitHub Open-Source',
          capability: detectCapability(`${id} ${desc} ${(r?.topics || []).join(' ')}`),
          isFree: true,
          licenseOrAccess: r?.license?.spdx_id ? `Gratis · ${r.license.spdx_id}` : 'Gratis · Open Source',
          score: Math.min(100, 45 + Math.round(Number(r?.stargazers_count || 0) / 2500)),
          summary: `${desc.slice(0, 190)} (★ ${r?.stargazers_count || 0})`,
          url: String(r?.html_url || `https://github.com/${id}`),
          detectedAt: now,
        });
      }
    }

    if (Array.isArray(oaWorks?.results)) {
      for (const w of oaWorks.results.slice(0, 6)) {
        const wid = String(w?.id || '').split('/').pop() || '';
        const title = String(w?.title || '').trim();
        if (!wid || !title) continue;
        fresh.push({
          id: `oa-${wid}`,
          title: title.slice(0, 120),
          source: 'OpenAlex Free AI',
          capability: detectCapability(title),
          isFree: true,
          licenseOrAccess: 'Gratis · Ciencia Abierta',
          score: 30 + Math.min(40, Number(w?.cited_by_count || 0)),
          summary: `Publicación científica abierta (${w?.publication_year || '2026'}) · OpenAlex.`,
          url: String(w?.id || 'https://openalex.org'),
          detectedAt: now,
        });
      }
    }

    const existingIds = new Set(this.state.discoveries.map((d) => d.id));
    let added = 0;
    const merged: FreeAiDiscovery[] = [];
    for (const item of fresh) {
      if (!existingIds.has(item.id)) {
        added += 1;
        existingIds.add(item.id);
      }
      merged.push(item);
    }
    const freshIdSet = new Set(merged.map((m) => m.id));
    this.state.discoveries = [...merged, ...this.state.discoveries.filter((d) => !freshIdSet.has(d.id))]
      .sort((a, b) => b.score - a.score)
      .slice(0, 60);

    // Auto-synthesize a custom engine blueprint whenever a new high-scoring capability discovery arrives
    let enginesSynthesized = 0;
    if (this.state.config.autoCreateEngines) {
      const capsWithEngines = new Set(this.state.customEngines.map((e) => e.capability));
      for (const disc of this.state.discoveries.slice(0, 20)) {
        if (disc.absorbedAsEngineId) continue;
        if (!capsWithEngines.has(disc.capability) || (disc.score >= 70 && this.state.customEngines.length < 16)) {
          const eng = this.registerCustomEngineFromDiscovery(disc);
          disc.absorbedAsEngineId = eng.id;
          capsWithEngines.add(disc.capability);
          enginesSynthesized += 1;
        }
      }
    }

    this.state.lastAbsorbAt = now;
    this.state.totalAbsorbs += 1;
    this.log(
      'Esponja IA Gratis Actualizada',
      `Escaneados ${fresh.length} hallazgos gratis (${added} nuevos absorbidos, ${enginesSynthesized} motores creados/adoptados).`,
      added > 0 ? 'absorb' : 'info'
    );
    this.save();
    return { added, totalScanned: fresh.length, enginesSynthesized };
  }

  private registerCustomEngineFromDiscovery(disc: FreeAiDiscovery): BasaCustomEngine {
    const now = new Date().toISOString();
    const cleanName = disc.title.replace(/[/\\]/g, ' · ').slice(0, 48);
    const id = `eng_auto_${disc.capability.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()}_${Date.now() % 100000}`;
    const healthyForCap = this.state.providers
      .filter((p) => p.capability === disc.capability && p.status === 'online')
      .map((p) => p.id);
    const fallbackChain = Array.from(new Set([...healthyForCap, 'ffmpeg_local_studio', 'pollinations_llm']));
    const eng: BasaCustomEngine = {
      id,
      name: `Motor Auto · ${cleanName}`,
      capability: disc.capability,
      mode: 'auto_created',
      primaryProviderId: fallbackChain[0],
      fallbackChain,
      localGuarantee: `Receta absorbida de ${disc.source} (${disc.licenseOrAccess}) con respaldo local BASA garantizado.`,
      inspiredByFreeSource: `${disc.source}: ${disc.title}`,
      inspiredByUrl: disc.url,
      version: 1,
      health: 'synthesized',
      createdAt: now,
      updatedAt: now,
    };
    this.state.customEngines.unshift(eng);
    this.state.totalEnginesCreated += 1;
    this.log(
      'Nuevo Motor IA Auto-Creado',
      `Creado "${eng.name}" [${eng.capability}] desde ${disc.source}.`,
      'engine'
    );
    return eng;
  }

  public createCustomEngineManual(params: {
    name: string;
    capability: MagnetCapability;
    goal?: string;
  }): BasaCustomEngine {
    const now = new Date().toISOString();
    const safeName = String(params.name || 'Motor BASA Personalizado').trim().slice(0, 60);
    const cap: MagnetCapability = params.capability || 'Agente/Auto';
    const healthy = this.state.providers
      .filter((p) => p.status === 'online' && (p.capability === cap || p.kind === 'local_engine'))
      .map((p) => p.id);
    const fallbackChain = Array.from(new Set([...healthy, 'ffmpeg_local_studio', 'gemini_text_cascade', 'pollinations_llm']));
    const eng: BasaCustomEngine = {
      id: `eng_basa_custom_${Date.now()}`,
      name: safeName,
      capability: cap,
      mode: 'auto_created',
      primaryProviderId: fallbackChain[0],
      fallbackChain,
      localGuarantee: params.goal?.trim().slice(0, 200) || 'Motor propio BASA creado a medida con failover automático y respaldo local.',
      inspiredByFreeSource: 'BASA Studio Custom Engine Generator',
      inspiredByUrl: 'https://huggingface.co/models',
      version: 1,
      health: 'synthesized',
      createdAt: now,
      updatedAt: now,
    };
    this.state.customEngines.unshift(eng);
    this.state.totalEnginesCreated += 1;
    this.log('Motor Propio Creado', `"${eng.name}" (${eng.capability}) listo con ${fallbackChain.length} respaldos.`, 'engine');
    this.save();
    return eng;
  }

  public async runOnlineProbesAndAutoHeal(): Promise<{
    onlineCount: number;
    degradedCount: number;
    offlineCount: number;
    healsTriggered: number;
  }> {
    const now = new Date().toISOString();
    const probeMap: Record<string, () => Promise<{ ok: boolean; status: number | null; latencyMs: number; error: string }>> = {
      gemini_text_cascade: async () => {
        const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);
        return hasKey
          ? { ok: true, status: 200, latencyMs: 1, error: '' }
          : { ok: false, status: null, latencyMs: 1, error: 'GEMINI_API_KEY no detectada (failover a Pollinations)' };
      },
      pollinations_llm: () => probeHttp('https://text.pollinations.ai/openai/models', 5500),
      openverse_photos: () => probeHttp('https://api.openverse.org/v1/images/?q=cinema&aspect_ratio=wide&page_size=1', 6000),
      wikipedia_media: () => probeHttp('https://en.wikipedia.org/w/api.php?action=query&titles=Cinema&format=json', 5500),
      nasa_media: () => probeHttp('https://images-api.nasa.gov/search?q=earth&media_type=image&page_size=1', 6000),
      tvmaze_trends: () => probeHttp('https://api.tvmaze.com/shows/1', 5500),
      huggingface_hub: () => probeHttp('https://huggingface.co/api/daily_papers', 6000),
      ffmpeg_local_studio: async () => {
        const t0 = Date.now();
        const r = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8', timeout: 4000 });
        return r.status === 0
          ? { ok: true, status: 200, latencyMs: Date.now() - t0, error: '' }
          : { ok: false, status: null, latencyMs: Date.now() - t0, error: 'ffmpeg no encontrado' };
      },
    };

    let onlineCount = 0;
    let degradedCount = 0;
    let offlineCount = 0;
    let healsTriggered = 0;

    await Promise.all(
      this.state.providers.map(async (prov) => {
        const fn = probeMap[prov.id];
        if (!fn) return;
        const result = await fn();
        prov.lastCheckedAt = now;
        prov.lastStatusCode = result.status;
        prov.lastLatencyMs = result.latencyMs;

        if (result.ok) {
          prov.status = 'online';
          prov.successCount += 1;
          prov.lastError = '';
          prov.cooldownUntil = null;
          onlineCount += 1;
        } else {
          prov.failCount += 1;
          prov.lastError = result.error;
          const isRateLimit = result.status === 402 || result.status === 429;
          prov.status = isRateLimit ? 'degraded' : 'offline';
          prov.cooldownUntil = new Date(Date.now() + (isRateLimit ? 5 * 60_000 : 2 * 60_000)).toISOString();
          if (isRateLimit) degradedCount += 1;
          else offlineCount += 1;
        }
      })
    );

    // Self-healing failover: if any custom engine's primary provider isn't online, swap to the fastest healthy alternative
    if (this.state.config.autoHealEnabled) {
      const provById = new Map(this.state.providers.map((p) => [p.id, p]));
      for (const eng of this.state.customEngines) {
        const curPrimary = provById.get(eng.primaryProviderId);
        if (!curPrimary || curPrimary.status !== 'online') {
          const healthyAlt = eng.fallbackChain.find((cid) => provById.get(cid)?.status === 'online');
          if (healthyAlt && healthyAlt !== eng.primaryProviderId) {
            const oldName = curPrimary?.name || eng.primaryProviderId;
            eng.primaryProviderId = healthyAlt;
            eng.health = 'healed';
            eng.version += 1;
            eng.updatedAt = now;
            healsTriggered += 1;
            this.state.totalAutoHeals += 1;
            this.log(
              'Auto-Failover Aplicado',
              `Motor "${eng.name}": cambió de "${oldName}" a "${provById.get(healthyAlt)?.name || healthyAlt}" sin detener el estudio.`,
              'heal'
            );
          }
        } else if (eng.health === 'healed') {
          eng.health = 'ready';
          eng.updatedAt = now;
        }
      }
    }

    this.state.lastProbeAt = now;
    this.state.totalProbes += 1;
    this.log(
      'Prueba Online Completa',
      `${onlineCount} en línea · ${degradedCount} limitados · ${offlineCount} caídos · ${healsTriggered} auto-reparaciones.`,
      healsTriggered > 0 ? 'heal' : 'info'
    );
    this.save();
    return { onlineCount, degradedCount, offlineCount, healsTriggered };
  }

  public getBestProviderFor(capability: MagnetCapability) {
    const candidates = this.state.providers
      .filter((p) => p.capability === capability)
      .sort((a, b) => {
        const rank = (s: FreeProviderHealth['status']) => (s === 'online' ? 0 : s === 'pending' ? 1 : s === 'degraded' ? 2 : 3);
        const rDiff = rank(a.status) - rank(b.status);
        if (rDiff !== 0) return rDiff;
        return a.priority - b.priority;
      });
    const best = candidates[0] || this.state.providers.find((p) => p.id === 'ffmpeg_local_studio') || this.state.providers[0];
    const engine = this.state.customEngines.find((e) => e.capability === capability) || this.state.customEngines[0];
    return { capability, bestProvider: best, backupChain: candidates.slice(1), engine };
  }
}
