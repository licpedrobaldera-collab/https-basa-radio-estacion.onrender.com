import fs from 'node:fs';
import path from 'node:path';
import { pruneRadarMediaDir } from './sonyNetflix8kBuilder';
import { pruneEightCamMediaDir } from './eightCameraDirector';

export type FactoryMode = 'balanced' | 'series_focus' | 'cinema_8cam_focus';

export interface RankedChannelItem {
  rank: number;
  id: string;
  title: string;
  type: 'series' | 'movie' | string;
  duration: string;
  score: number;
  breakdown: string[];
  hasVideo: boolean;
  hasAudio: boolean;
  episodesCount: number;
  views: number;
  likes: number;
  featured: boolean;
}

export interface FactoryQueueItem {
  id: string;
  kind: 'serie_10x' | 'pelicula_8cam' | 'magnet_heal' | 'rank_refresh';
  title: string;
  status: 'completed' | 'recovered' | 'pending';
  note: string;
  time: string;
}

export interface Factory247Config {
  enabled: boolean;
  intervalSec: number;
  mode: FactoryMode;
  autoPruneDisk: boolean;
  autoPromoteTopRank: boolean;
}

export interface Factory247State {
  config: Factory247Config;
  startedAt: string;
  lastHeartbeatAt: string;
  lastCycleAt: string;
  nextCycleAt: string;
  lastCycleAction: string;
  lastCycleSummary: string;
  cyclesCompleted: number;
  totalSeriesPublished: number;
  totalMoviesPublished: number;
  totalHealsAndAbsorbs: number;
  totalRecoveredOffline: number;
  consecutiveErrors: number;
  dataDirMb: number;
  rankingTop10: RankedChannelItem[];
  history: FactoryQueueItem[];
}

export interface Factory247Hooks {
  getChannelProductions: () => any[];
  promoteTopRanked?: (productionId: string) => void;
  getLatestTrendTitle: () => string;
  runSeries10xCycle: () => Promise<{ id: string; title: string; published: boolean } | null>;
  runEightCamCycle: (trendTitle: string) => Promise<{ id: string; title: string; published: boolean } | null>;
  runMagnetHealCycle: () => Promise<{ onlineCount: number; heals: number; addedFree: number }>;
}

function getDirSizeBytes(dir: string): number {
  let total = 0;
  try {
    if (!fs.existsSync(dir)) return 0;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) total += getDirSizeBytes(full);
      else {
        try { total += fs.statSync(full).size; } catch { /* ignore */ }
      }
    }
  } catch {
    // ignore
  }
  return total;
}

function pruneFolderKeepNewest(dir: string, keepCount: number) {
  try {
    if (!fs.existsSync(dir)) return;
    const files = fs
      .readdirSync(dir)
      .map((name) => {
        const full = path.join(dir, name);
        try {
          const st = fs.statSync(full);
          return st.isFile() ? { name, full, mtime: st.mtimeMs } : null;
        } catch {
          return null;
        }
      })
      .filter((x): x is { name: string; full: string; mtime: number } => Boolean(x))
      .sort((a, b) => b.mtime - a.mtime);

    for (let i = keepCount; i < files.length; i++) {
      try { fs.unlinkSync(files[i].full); } catch { /* ignore */ }
    }
  } catch {
    // ignore
  }
}

export function enforceDataMediaBudget(dataDir: string): number {
  try {
    // Keep strictly the newest complete master in each rotating media dir so 24/7 never overflows 250 MB
    pruneRadarMediaDir(path.join(dataDir, 'netflix_radar_media'), 1);
    pruneEightCamMediaDir(path.join(dataDir, 'eight_cam_media'), 1);
    pruneFolderKeepNewest(path.join(dataDir, 'runtime_media'), 1);

    const orchDir = path.join(dataDir, 'orchestrator_media');
    if (fs.existsSync(orchDir)) {
      const files = fs
        .readdirSync(orchDir)
        .map((name) => ({ name, full: path.join(orchDir, name), mtime: fs.statSync(path.join(orchDir, name)).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime);
      const keepPref = new Set<string>();
      for (const f of files) {
        const m = f.name.match(/^(mir_[^_]+_[^_]+)/);
        if (m && keepPref.size < 1) keepPref.add(m[1]);
      }
      for (const f of files) {
        const m = f.name.match(/^(mir_[^_]+_[^_]+)/);
        if (m && !keepPref.has(m[1])) {
          try { fs.unlinkSync(f.full); } catch { /* ignore */ }
        }
      }
    }
  } catch {
    // ignore
  }
  return Math.round((getDirSizeBytes(dataDir) / (1024 * 1024)) * 10) / 10;
}

export function computeChannelTop10(productions: any[]): RankedChannelItem[] {
  const scored = (productions || []).map((p) => {
    let score = 0;
    const breakdown: string[] = [];
    const hasVideo = Boolean(p?.videoUrl || p?.videoDataUrl);
    const hasAudio = Boolean(p?.audioUrl || p?.audioDataUrl);
    const epsCount = Array.isArray(p?.episodes) ? p.episodes.length : 0;
    const scenesCount = Array.isArray(p?.scenes) ? p.scenes.length : 0;
    const views = Number(p?.views || 0);
    const likes = Number(p?.likes || 0);

    if (hasVideo) { score += 26; breakdown.push('Video Real'); }
    if (hasAudio) { score += 14; breakdown.push('Audio 48kHz'); }
    if (epsCount >= 30) { score += 22; breakdown.push(`${epsCount} Caps`); }
    else if (epsCount >= 10) { score += 16; breakdown.push(`${epsCount} Caps`); }
    else if (epsCount >= 3) { score += 10; breakdown.push(`${epsCount} Caps`); }

    if (scenesCount >= 8 || /8\s*c[aá]m/i.test(`${p?.duration || ''} ${p?.genre || ''}`)) {
      score += 14;
      breakdown.push('8 Cámaras');
    } else if (scenesCount >= 3) {
      score += 8;
      breakdown.push(`${scenesCount} Escenas`);
    }

    if (/REAL|VERIFICAD|BASA/i.test(`${p?.duration || ''} ${p?.subtitle || ''}`)) {
      score += 9;
      breakdown.push('Tendencia 10X');
    }

    const engPts = Math.min(15, Math.round((views / 2500) + (likes / 800)));
    if (engPts > 0) {
      score += engPts;
      breakdown.push(`Audiencia +${engPts}`);
    }

    return {
      rank: 0,
      id: String(p?.id || ''),
      title: String(p?.title || 'Sin título'),
      type: String(p?.type || 'series'),
      duration: String(p?.duration || ''),
      score: Math.min(100, score),
      breakdown,
      hasVideo,
      hasAudio,
      episodesCount: epsCount,
      views,
      likes,
      featured: Boolean(p?.featured),
    };
  });

  return scored
    .sort((a, b) => b.score - a.score || b.views - a.views)
    .slice(0, 10)
    .map((item, i) => ({ ...item, rank: i + 1 }));
}

export class AlwaysOnFactory247Manager {
  private dataDir: string;
  private filePath: string;
  private state: Factory247State;
  private hooks: Factory247Hooks;
  private busy = false;
  private cycleStep = 0;

  constructor(dataDir: string, hooks: Factory247Hooks) {
    this.dataDir = dataDir;
    this.hooks = hooks;
    fs.mkdirSync(dataDir, { recursive: true });
    this.filePath = path.join(dataDir, 'factory_247_state.json');
    this.state = this.load();
    this.refreshRanking();
    this.state.lastHeartbeatAt = new Date().toISOString();
    this.save();
  }

  private load(): Factory247State {
    const now = new Date().toISOString();
    try {
      if (fs.existsSync(this.filePath)) {
        const parsed = JSON.parse(fs.readFileSync(this.filePath, 'utf-8')) as Factory247State;
        if (parsed && parsed.config && Array.isArray(parsed.history)) {
          return parsed;
        }
      }
    } catch {
      // reset clean
    }
    return {
      config: {
        enabled: true,
        intervalSec: 300,
        mode: 'balanced',
        autoPruneDisk: true,
        autoPromoteTopRank: true,
      },
      startedAt: now,
      lastHeartbeatAt: now,
      lastCycleAt: '',
      nextCycleAt: new Date(Date.now() + 300_000).toISOString(),
      lastCycleAction: 'Listo para operar 24/7',
      lastCycleSummary: 'Motores autónomos cargados y vigilando el canal en servidor.',
      cyclesCompleted: 0,
      totalSeriesPublished: 0,
      totalMoviesPublished: 0,
      totalHealsAndAbsorbs: 0,
      totalRecoveredOffline: 0,
      consecutiveErrors: 0,
      dataDirMb: 0,
      rankingTop10: [],
      history: [],
    };
  }

  private save() {
    try {
      this.state.history = this.state.history.slice(0, 30);
      fs.writeFileSync(this.filePath, JSON.stringify(this.state, null, 2), 'utf-8');
    } catch {
      // ignore disk errors
    }
  }

  private pushHistory(item: Omit<FactoryQueueItem, 'id' | 'time'>) {
    this.state.history.unshift({
      id: `f247-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      time: new Date().toISOString(),
      ...item,
    });
  }

  public isBusy(): boolean {
    return this.busy;
  }

  public getState(): Factory247State {
    this.state.lastHeartbeatAt = new Date().toISOString();
    this.state.dataDirMb = Math.round((getDirSizeBytes(this.dataDir) / (1024 * 1024)) * 10) / 10;
    return this.state;
  }

  public updateConfig(patch: Partial<Factory247Config>): Factory247Config {
    const iv = Number(patch.intervalSec ?? this.state.config.intervalSec);
    this.state.config = {
      ...this.state.config,
      ...patch,
      intervalSec: Number.isFinite(iv) ? Math.max(120, Math.min(1800, Math.round(iv))) : 300,
    };
    this.state.nextCycleAt = new Date(Date.now() + this.state.config.intervalSec * 1000).toISOString();
    this.pushHistory({
      kind: 'rank_refresh',
      title: 'Configuración 24/7 Actualizada',
      status: 'completed',
      note: `Estado: ${this.state.config.enabled ? 'ACTIVA 24/7' : 'EN PAUSA'} · Modo: ${this.state.config.mode} · Ciclo: ${this.state.config.intervalSec}s`,
    });
    this.save();
    return this.state.config;
  }

  public refreshRanking(): RankedChannelItem[] {
    const prods = this.hooks.getChannelProductions();
    this.state.rankingTop10 = computeChannelTop10(prods);
    if (this.state.config.autoPromoteTopRank && this.state.rankingTop10[0]?.id && this.hooks.promoteTopRanked) {
      // Only promote if none is currently featured
      const hasFeatured = prods.some((p) => p?.featured);
      if (!hasFeatured) this.hooks.promoteTopRanked(this.state.rankingTop10[0].id);
    }
    this.state.dataDirMb = Math.round((getDirSizeBytes(this.dataDir) / (1024 * 1024)) * 10) / 10;
    this.save();
    return this.state.rankingTop10;
  }

  public async runNextCycle(forceKind?: 'serie_10x' | 'pelicula_8cam' | 'magnet_heal'): Promise<{
    action: string;
    summary: string;
    recovered: boolean;
  }> {
    if (this.busy) {
      return { action: 'busy', summary: 'Ya hay un ciclo autónomo en curso.', recovered: false };
    }
    this.busy = true;
    const now = new Date().toISOString();
    this.state.lastHeartbeatAt = now;

    if (this.state.config.autoPruneDisk) {
      this.state.dataDirMb = enforceDataMediaBudget(this.dataDir);
    }

    let action: 'serie_10x' | 'pelicula_8cam' | 'magnet_heal';
    if (forceKind) {
      action = forceKind;
    } else if (this.state.config.mode === 'series_focus') {
      action = this.cycleStep % 3 === 2 ? 'magnet_heal' : 'serie_10x';
    } else if (this.state.config.mode === 'cinema_8cam_focus') {
      action = this.cycleStep % 3 === 2 ? 'magnet_heal' : 'pelicula_8cam';
    } else {
      const seq: ('magnet_heal' | 'serie_10x' | 'pelicula_8cam')[] = ['magnet_heal', 'serie_10x', 'pelicula_8cam'];
      action = seq[this.cycleStep % seq.length];
    }
    this.cycleStep += 1;

    let summary = '';
    let recovered = false;

    try {
      if (action === 'magnet_heal') {
        const res = await this.hooks.runMagnetHealCycle();
        this.state.totalHealsAndAbsorbs += 1;
        summary = `Auto-reparación & Esponja IA: ${res.onlineCount} proveedores online, ${res.heals} failovers, ${res.addedFree} hallazgos gratis.`;
        this.pushHistory({ kind: 'magnet_heal', title: 'Chequeo Online + Esponja IA', status: 'completed', note: summary });
      } else if (action === 'serie_10x') {
        const res = await this.hooks.runSeries10xCycle();
        if (res && res.title) {
          this.state.totalSeriesPublished += 1;
          summary = `Serie 10X producida y publicada en Canal TV: "${res.title}".`;
          this.pushHistory({ kind: 'serie_10x', title: res.title, status: 'completed', note: summary });
        } else {
          recovered = true;
          this.state.totalRecoveredOffline += 1;
          summary = 'Serie en cola de recuperación: estudio ocupado o red limitada; respaldo listo para próximo ciclo.';
          this.pushHistory({ kind: 'serie_10x', title: 'Recuperación Automática de Serie', status: 'recovered', note: summary });
        }
      } else {
        const trend = this.hooks.getLatestTrendTitle();
        const res = await this.hooks.runEightCamCycle(trend);
        if (res && res.title) {
          this.state.totalMoviesPublished += 1;
          summary = `Escena 8-Cámaras producida y publicada: "${res.title}" (tendencia: ${trend}).`;
          this.pushHistory({ kind: 'pelicula_8cam', title: res.title, status: 'completed', note: summary });
        } else {
          recovered = true;
          this.state.totalRecoveredOffline += 1;
          summary = 'Escena 8-Cámaras en cola de recuperación; se reintentará automáticamente en el siguiente latido.';
          this.pushHistory({ kind: 'pelicula_8cam', title: 'Recuperación Automática 8-Cámaras', status: 'recovered', note: summary });
        }
      }
      this.state.consecutiveErrors = 0;
    } catch (err: any) {
      recovered = true;
      this.state.consecutiveErrors += 1;
      this.state.totalRecoveredOffline += 1;
      summary = `Respaldo sin caída activado: ${String(err?.message || 'Error temporal').slice(0, 110)}`;
      this.pushHistory({ kind: action, title: 'Auto-Recuperación Sin Interrupción', status: 'recovered', note: summary });
    } finally {
      if (this.state.config.autoPruneDisk) {
        this.state.dataDirMb = enforceDataMediaBudget(this.dataDir);
      }
      this.refreshRanking();
      this.state.cyclesCompleted += 1;
      this.state.lastCycleAt = new Date().toISOString();
      this.state.nextCycleAt = new Date(Date.now() + this.state.config.intervalSec * 1000).toISOString();
      this.state.lastCycleAction = action;
      this.state.lastCycleSummary = summary;
      this.save();
      this.busy = false;
    }

    return { action, summary, recovered };
  }
}
