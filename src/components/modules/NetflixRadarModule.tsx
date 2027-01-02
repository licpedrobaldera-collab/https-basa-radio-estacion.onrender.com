import React, { useCallback, useEffect, useState } from 'react';
import {
  Clapperboard,
  Sparkles,
  RefreshCw,
  Cpu,
  FlaskConical,
  Download,
  ExternalLink,
  Award,
  Play,
  Pause,
  CheckCircle2,
  Tv,
  Zap,
  Clock,
  BookOpen,
  Sliders,
} from 'lucide-react';
import { BasaStandardPanel } from './BasaStandardPanel';
import { FreeAiMagnetPanel } from './FreeAiMagnetPanel';
import { EightCameraStudioPanel } from './EightCameraStudioPanel';
import { Factory247Panel } from './Factory247Panel';
import { CharacterActorsPanel } from './CharacterActorsPanel';
import { Episode45mPlayer } from '../Episode45mPlayer';
import { Camera, Trophy, Users, Smartphone } from 'lucide-react';

interface NetflixTrendItem {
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
  country?: string;
}

interface AiFeatureDetection {
  id: string;
  source: 'HuggingFace Daily Papers' | 'HuggingFace Trending Models';
  capability: string;
  title: string;
  summary: string;
  metricLabel: string;
  externalUrl: string;
  detectedAt: string;
}

interface SciEduItem {
  id: string;
  source: 'OpenAlex Ciencia & Edu' | 'Spaceflight News' | 'NASA Images';
  topic: string;
  title: string;
  summary: string;
  dateHint: string;
  externalUrl: string;
  imageUrl?: string;
}

interface BasaSeriesScene {
  sceneNumber: number;
  title: string;
  location: string;
  cameraAndLight: string;
  action: string;
  dialogue: { speaker: string; line: string; emotion: string }[];
  scienceEduCallout: string;
}

interface BasaSeriesEpisode {
  episodeNumber: number;
  title: string;
  duration: string;
  synopsis: string;
  realisticHook: string;
  aiFeatureUsed: string;
  act?: string;
  tensionLevel?: number;
  musicCue?: string;
  keyCharacters?: string[];
  scenes: BasaSeriesScene[];
}

interface BasaNetflixSeriesRecord {
  id: string;
  title: string;
  inspiredByTitle: string;
  inspiredByPlatform: string;
  genre: string;
  seal: string;
  logline: string;
  synopsis: string;
  rating: string;
  editionVersion: number;
  improvementMultiplier: number;
  posterUrl: string;
  director: string;
  engineUsed: string;
  upgradeMatrix: {
    originalRefTitle: string;
    realismUpgrade: string;
    naturalDialogueUpgrade: string;
    cinematographyUpgrade: string;
    aiTechUpgrade: string;
    scienceEduUpgrade: string;
    soundUpgrade: string;
  };
  aiFeaturesApplied: AiFeatureDetection[];
  sciEduRefsApplied: SciEduItem[];
  episodes: BasaSeriesEpisode[];
  cast: { name: string; role: string; profile: string }[];
  publishedToChannel: boolean;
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

interface RadarUpdateLog {
  id: string;
  time: string;
  event: string;
  detail: string;
  counts?: string;
}

interface RadarConfig {
  autoUpdateEnabled: boolean;
  intervalSec: number;
  autoProduce10x: boolean;
  autoPublishToChannel: boolean;
  studioLine: 'A' | 'B';
}

type InnerTab = 'radar' | 'ai' | 'sciedu' | 'series' | 'standard' | 'magnet' | 'eightcam' | 'factory247' | 'actors' | 'ep45';

export const NetflixRadarModule: React.FC<{
  onNotify?: (msg: string) => void;
  onSeriesPublished?: () => void;
}> = ({ onNotify, onSeriesPublished }) => {
  const [innerTab, setInnerTab] = useState<InnerTab>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('admin') === '1' && sp.get('watch')) return 'series';
    }
    return 'radar';
  });
  const [config, setConfig] = useState<RadarConfig>({
    autoUpdateEnabled: true,
    intervalSec: 180,
    autoProduce10x: true,
    autoPublishToChannel: true,
    studioLine: 'B',
  });
  const [trends, setTrends] = useState<NetflixTrendItem[]>([]);
  const [aiFeatures, setAiFeatures] = useState<AiFeatureDetection[]>([]);
  const [sciEdu, setSciEdu] = useState<SciEduItem[]>([]);
  const [basaSeries, setBasaSeries] = useState<BasaNetflixSeriesRecord[]>([]);
  const [logs, setLogs] = useState<RadarUpdateLog[]>([]);
  const [lastScanAt, setLastScanAt] = useState('');
  const [totalScans, setTotalScans] = useState(0);
  const [totalSeriesCreated, setTotalSeriesCreated] = useState(0);

  const [selectedSeriesId, setSelectedSeriesId] = useState(() => {
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('watch') || '';
    }
    return '';
  });
  const [customPremise, setCustomPremise] = useState('');
  const [formatKind, setFormatKind] = useState<'serie' | 'pelicula'>('serie');
  const [targetDurationSec, setTargetDurationSec] = useState<number>(45);
  const [episodeCount, setEpisodeCount] = useState<number>(37);
  const [masterProfile, setMasterProfile] = useState<'streaming' | 'netflix_qc'>('streaming');
  const [actFilter, setActFilter] = useState<string>('ALL');
  const [busyScan, setBusyScan] = useState(false);
  const [busyReinventId, setBusyReinventId] = useState<string | null>(null);
  const [busyUpgradeId, setBusyUpgradeId] = useState<string | null>(null);

  const applyState = useCallback((data: any) => {
    if (data.config) setConfig(data.config);
    setTrends(data.netflixTrends || []);
    setAiFeatures(data.aiFeatures || []);
    setSciEdu(data.sciEduItems || []);
    const list: BasaNetflixSeriesRecord[] = data.basaSeries || [];
    setBasaSeries(list);
    if (list.length > 0) {
      setSelectedSeriesId((prev) => (prev && list.some((s) => s.id === prev) ? prev : list[0].id));
    }
    setLogs(data.updateLogs || []);
    setLastScanAt(data.lastScanAt || '');
    setTotalScans(data.totalScans || 0);
    setTotalSeriesCreated(data.totalSeriesCreated || 0);
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/netflix-radar/status');
      const data = await res.json();
      if (data.success) applyState(data);
    } catch {
      // silent retry on next poll
    }
  }, [applyState]);

  useEffect(() => {
    loadStatus();
    const timer = setInterval(loadStatus, 18000);
    return () => clearInterval(timer);
  }, [loadStatus]);

  const handleScanAll = async () => {
    setBusyScan(true);
    try {
      const res = await fetch('/api/netflix-radar/scan', { method: 'POST' });
      const data = await res.json();
      if (data.success && data.state) {
        applyState(data.state);
        onNotify?.(
          `✓ Radares actualizados: ${data.scannedCounts.trends} series, ${data.scannedCounts.aiFeatures} funciones IA, ${data.scannedCounts.sciEdu} ciencia/edu`
        );
      }
    } catch {
      onNotify?.('No se pudo completar el escaneo en vivo');
    } finally {
      setBusyScan(false);
    }
  };

  const handleReinvent = async (trendId?: string, label?: string) => {
    setBusyReinventId(trendId || 'custom');
    try {
      const res = await fetch('/api/netflix-radar/reinvent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          trendId,
          formatKind,
          targetDurationSec,
          episodeCount: formatKind === 'pelicula' ? 3 : episodeCount,
          masterProfile,
          customPremise: trendId ? '' : customPremise,
        }),
      });
      const data = await res.json();
      if (data.success && data.series) {
        applyState(data.state);
        setSelectedSeriesId(data.series.id);
        setInnerTab('series');
        setCustomPremise('');
        onSeriesPublished?.();
        const durLabel = data.series.actualVideoDurationSec
          ? ` (${data.series.actualVideoDurationSec}s reales · ${data.series.scenesRenderedCount || 1} escenas)`
          : '';
        onNotify?.(`★ Obra BASA 10X publicada: "${data.series.title}"${durLabel}${label ? ` (superando ${label})` : ''}`);
      } else {
        onNotify?.(data.error || 'No se pudo generar la serie 10X');
      }
    } catch {
      onNotify?.('Error conectando con el motor 10X');
    } finally {
      setBusyReinventId(null);
    }
  };

  const handleUpgrade = async (id: string) => {
    setBusyUpgradeId(id);
    try {
      const res = await fetch(`/api/netflix-radar/upgrade/${encodeURIComponent(id)}`, { method: 'POST' });
      const data = await res.json();
      if (data.success && data.series) {
        applyState(data.state);
        onSeriesPublished?.();
        onNotify?.(`✓ Serie mejorada a v${data.series.editionVersion} (x${data.series.improvementMultiplier})`);
      }
    } catch {
      onNotify?.('No se pudo aplicar mejora +10X');
    } finally {
      setBusyUpgradeId(null);
    }
  };

  const handleToggleConfig = async (patch: Partial<RadarConfig>) => {
    try {
      const res = await fetch('/api/netflix-radar/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (data.success) {
        setConfig(data.config);
        if (data.updateLogs) setLogs(data.updateLogs);
        onNotify?.(`Auto-Actualización: ${data.config.autoUpdateEnabled ? 'ACTIVA 24/7' : 'EN PAUSA'}`);
      }
    } catch {
      // ignore
    }
  };

  const activeSeries = basaSeries.find((s) => s.id === selectedSeriesId) || basaSeries[0];

  return (
    <div className="space-y-5 text-slate-100">
      {/* Header Banner */}
      <section className="rounded-2xl border border-[#E50914]/35 bg-gradient-to-br from-[#160608] via-[#0d1117] to-[#0a0c10] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className="px-2 py-0.5 rounded bg-[#E50914] text-white font-black tracking-wide">
                NETFLIX RADAR
              </span>
              <span className="px-2 py-0.5 rounded bg-[#FFD700]/15 text-[#FFD700] border border-[#FFD700]/40 font-bold">
                SELLO BASA STUDIO 10X
              </span>
              <span className="px-2 py-0.5 rounded bg-[#48e1eb]/15 text-[#48e1eb] border border-[#48e1eb]/40 font-bold">
                AUTO-ACTUALIZACIÓN DIARIA {config.autoUpdateEnabled ? 'ON' : 'OFF'}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white font-display">
              Monitor de Series Netflix & Reinvención IA 10X
            </h1>
            <p className="text-xs sm:text-sm text-zinc-300 max-w-3xl">
              Detecta series en tendencia, nuevas funciones de IA diarias y avances científicos/educativos reales para crear versiones originales <strong className="text-[#FFD700]">10 veces más humanas, naturales y cinematográficas</strong> directo a Canal BASA TV.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              onClick={() => handleToggleConfig({ autoUpdateEnabled: !config.autoUpdateEnabled })}
              className={`px-3 py-2 rounded-lg text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                config.autoUpdateEnabled
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-zinc-900 text-zinc-300 border-zinc-700'
              }`}
            >
              {config.autoUpdateEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{config.autoUpdateEnabled ? 'Auto-Update ON' : 'Auto-Update OFF'}</span>
            </button>

            <button
              onClick={handleScanAll}
              disabled={busyScan}
              className="px-3 py-2 rounded-lg text-xs font-bold bg-[#0d1112] text-[#48e1eb] border border-[#48e1eb]/50 hover:bg-[#48e1eb]/15 flex items-center gap-1.5 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyScan ? 'animate-spin' : ''}`} />
              <span>{busyScan ? 'Escaneando...' : 'Escanear Todo Ahora'}</span>
            </button>

            <button
              onClick={() => handleReinvent()}
              disabled={Boolean(busyReinventId)}
              className="px-3.5 py-2 rounded-lg text-xs font-black bg-[#FFD700] text-black hover:bg-[#FFE566] flex items-center gap-1.5 disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{busyReinventId === 'custom' ? 'Creando 10X...' : 'Crear Serie 10X'}</span>
            </button>
          </div>
        </div>

        {/* Live KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-white/10">
          <div className="bg-black/45 rounded-xl p-3 border border-white/10">
            <div className="text-[11px] text-zinc-400">Series Monitoreadas</div>
            <div className="text-lg font-black text-white">{trends.length}</div>
            <div className="text-[10px] font-mono text-[#E50914]">TVmaze / Streaming Live</div>
          </div>
          <div className="bg-black/45 rounded-xl p-3 border border-white/10">
            <div className="text-[11px] text-zinc-400">Nuevas Funciones IA</div>
            <div className="text-lg font-black text-[#48e1eb]">{aiFeatures.length}</div>
            <div className="text-[10px] font-mono text-zinc-400">HF Daily Papers & Models</div>
          </div>
          <div className="bg-black/45 rounded-xl p-3 border border-white/10">
            <div className="text-[11px] text-zinc-400">Fuentes Edu & Ciencia</div>
            <div className="text-lg font-black text-emerald-300">{sciEdu.length}</div>
            <div className="text-[10px] font-mono text-zinc-400">OpenAlex · NASA · SFN</div>
          </div>
          <div className="bg-black/45 rounded-xl p-3 border border-white/10">
            <div className="text-[11px] text-zinc-400">Originales BASA 10X</div>
            <div className="text-lg font-black text-[#FFD700]">{totalSeriesCreated}</div>
            <div className="text-[10px] font-mono text-zinc-400">
              {totalScans} escaneos {lastScanAt ? `· ${new Date(lastScanAt).toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit' })}` : ''}
            </div>
          </div>
        </div>

        {/* Custom Premise Creator */}
        <div className="mt-4 flex flex-col sm:flex-row gap-2">
          <select
            value={formatKind}
            onChange={(e) => setFormatKind(e.target.value as 'serie' | 'pelicula')}
            className="bg-black/70 border border-[#FFD700]/40 rounded-lg px-3 py-2 text-xs font-bold text-[#FFD700] outline-none"
          >
            <option value="serie">Serie 8K</option>
            <option value="pelicula">Película 8K</option>
          </select>
          {formatKind === 'serie' && (
            <select
              value={episodeCount}
              onChange={(e) => setEpisodeCount(Number(e.target.value))}
              title="Cantidad de capítulos de la temporada"
              className="bg-black/70 border border-amber-400/45 rounded-lg px-3 py-2 text-xs font-bold text-amber-300 outline-none"
            >
              <option value={3}>3 Capítulos</option>
              <option value={12}>12 Capítulos</option>
              <option value={24}>24 Capítulos</option>
              <option value={37}>37 Capítulos (Full)</option>
            </select>
          )}
          <select
            value={targetDurationSec}
            onChange={(e) => setTargetDurationSec(Number(e.target.value))}
            title="Duración exacta verificada con ffprobe"
            className="bg-black/70 border border-[#48e1eb]/45 rounded-lg px-3 py-2 text-xs font-bold text-[#48e1eb] outline-none"
          >
            <option value={15}>15s (2 escenas)</option>
            <option value={30}>30s (3 escenas)</option>
            <option value={45}>45s (4 escenas)</option>
            <option value={60}>60s · 1 min (4 escenas)</option>
            <option value={90}>90s · 1.5 min (5 escenas)</option>
            <option value={120}>120s · 2 min (6 escenas)</option>
            <option value={180}>180s · 3 min (7 escenas)</option>
            <option value={240}>240s · 4 min (8 escenas)</option>
            <option value={300}>300s · 5 min Full (8 escenas)</option>
          </select>
          <select
            value={masterProfile}
            onChange={(e) => setMasterProfile(e.target.value as 'streaming' | 'netflix_qc')}
            title="Perfil de mastering y sonoridad"
            className="bg-black/70 border border-emerald-400/40 rounded-lg px-3 py-2 text-xs font-bold text-emerald-300 outline-none"
          >
            <option value="streaming">Master -14 LUFS</option>
            <option value="netflix_qc">Netflix QC -27 LUFS</option>
          </select>
          <input
            value={customPremise}
            onChange={(e) => setCustomPremise(e.target.value)}
            placeholder="O escribe tu premisa original para superarla 10X con escenas reales, voz y audio 48kHz..."
            className="flex-1 bg-black/60 border border-white/15 rounded-lg px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#FFD700] outline-none"
          />
          <button
            onClick={() => handleReinvent()}
            disabled={Boolean(busyReinventId)}
            className="px-4 py-2 rounded-lg text-xs font-bold bg-[#E50914] text-white hover:bg-[#ff1c28] whitespace-nowrap disabled:opacity-60"
          >
            Producir {formatKind === 'pelicula' ? 'Película' : `Serie (${episodeCount} Caps)`} · {targetDurationSec}s REAL
          </button>
        </div>
      </section>

      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'radar' as InnerTab, label: `Radar Netflix (${trends.length})`, icon: Clapperboard },
          { id: 'ai' as InnerTab, label: `Detector IA Diario (${aiFeatures.length})`, icon: Cpu },
          { id: 'sciedu' as InnerTab, label: `Ciencia & Educación (${sciEdu.length})`, icon: FlaskConical },
          { id: 'series' as InnerTab, label: `Series BASA 10X (${basaSeries.length})`, icon: Award },
          { id: 'standard' as InnerTab, label: 'Estándar Pro BASA (2/4 · 4/4 · QC)', icon: Sliders },
          { id: 'ep45' as InnerTab, label: 'Serie Full Online (45m/Cap)', icon: Smartphone },
          { id: 'eightcam' as InnerTab, label: '8 Cámaras Cine IA', icon: Camera },
          { id: 'actors' as InnerTab, label: 'Personajes IA (Voz/Foto/Video)', icon: Users },
          { id: 'factory247' as InnerTab, label: 'Fábrica 24/7 & Ranking', icon: Trophy },
          { id: 'magnet' as InnerTab, label: 'Imán IA Gratis & Auto-Motores', icon: Zap },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = innerTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setInnerTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-colors ${
                active
                  ? 'bg-[#FFD700] text-black border-[#FFD700]'
                  : 'bg-[#0f1318] text-zinc-300 border-white/10 hover:border-white/25 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: NETFLIX & STREAMING TRENDS */}
      {innerTab === 'radar' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {trends.map((item) => (
            <article
              key={item.id}
              className="rounded-xl overflow-hidden bg-[#0f1318] border border-white/10 hover:border-[#E50914]/60 transition-all flex flex-col"
            >
              <div className="relative aspect-[16/10] bg-black overflow-hidden">
                <img
                  src={item.posterUrl}
                  alt={item.title}
                  className="w-full h-full object-cover object-top"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
                <div className="absolute top-2 left-2 flex items-center gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black ${
                      item.platform.toLowerCase().includes('netflix')
                        ? 'bg-[#E50914] text-white'
                        : 'bg-zinc-900/90 text-[#48e1eb] border border-[#48e1eb]/40'
                    }`}
                  >
                    {item.platform}
                  </span>
                  {item.country && (
                    <span className="px-1.5 py-0.5 rounded bg-black/80 text-zinc-200 border border-white/15 text-[9px] font-mono font-bold">
                      {item.country}
                    </span>
                  )}
                </div>
                {item.rating !== null && (
                  <span className="absolute top-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[#FFD700] text-[10px] font-mono font-bold">
                    ★ {item.rating.toFixed(1)}
                  </span>
                )}
                <div className="absolute bottom-2 left-2.5 right-2.5">
                  <h3 className="text-sm font-black text-white leading-tight line-clamp-1">{item.title}</h3>
                  <div className="text-[10px] text-zinc-300 font-mono">{item.genres.join(' · ')}</div>
                </div>
              </div>
              <div className="p-3 flex-1 flex flex-col justify-between gap-3">
                <p className="text-[11px] text-zinc-300 line-clamp-3 leading-relaxed">{item.summary}</p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleReinvent(item.id, item.title)}
                    disabled={Boolean(busyReinventId)}
                    className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#FFD700] text-black text-[11px] font-black hover:bg-[#FFE566] disabled:opacity-60 flex items-center justify-center gap-1"
                  >
                    <Zap className="w-3 h-3" />
                    <span>{busyReinventId === item.id ? 'Superando...' : 'Superar 10X'}</span>
                  </button>
                  <a
                    href={item.officialUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="p-1.5 rounded-lg bg-zinc-900 text-zinc-300 hover:text-white border border-white/10"
                    title="Ver ficha pública"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* TAB 2: DAILY AI FEATURE DETECTOR */}
      {innerTab === 'ai' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {aiFeatures.map((feat) => (
            <div
              key={feat.id}
              className="rounded-xl p-4 bg-[#0f1318] border border-white/10 hover:border-[#48e1eb]/50 transition-colors flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                <span className="px-2 py-0.5 rounded bg-[#48e1eb]/15 text-[#48e1eb] border border-[#48e1eb]/30 font-bold">
                  {feat.capability}
                </span>
                <span className="text-zinc-400">{feat.source}</span>
              </div>
              <h3 className="text-sm font-bold text-white leading-snug">{feat.title}</h3>
              <p className="text-xs text-zinc-300 leading-relaxed">{feat.summary}</p>
              <div className="flex items-center justify-between pt-1 text-[11px]">
                <span className="font-mono text-emerald-300">{feat.metricLabel}</span>
                <a
                  href={feat.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#48e1eb] hover:underline flex items-center gap-1"
                >
                  <span>Ver avance</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: SCIENCE & EDUCATION MONITOR */}
      {innerTab === 'sciedu' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {sciEdu.map((item) => (
            <div
              key={item.id}
              className="rounded-xl p-4 bg-[#0f1318] border border-white/10 hover:border-emerald-400/50 transition-colors flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                  {item.source}
                </span>
                <span className="text-zinc-400">{item.dateHint}</span>
              </div>
              <h3 className="text-sm font-bold text-white leading-snug">{item.title}</h3>
              <p className="text-xs text-zinc-300 leading-relaxed">{item.summary}</p>
              <div className="flex items-center justify-between pt-1 text-[11px]">
                <span className="text-zinc-400 flex items-center gap-1">
                  <BookOpen className="w-3 h-3 text-emerald-300" />
                  <span>{item.topic}</span>
                </span>
                <a
                  href={item.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-emerald-300 hover:underline flex items-center gap-1"
                >
                  <span>Fuente real</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 4: BASA STUDIO 10X SERIES + UPGRADE MATRIX + AUTO-UPDATE LOG */}
      {innerTab === 'series' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left list */}
          <div className="lg:col-span-4 space-y-2.5">
            {basaSeries.map((s) => {
              const active = activeSeries?.id === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setSelectedSeriesId(s.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors ${
                    active
                      ? 'bg-[#1a1507] border-[#FFD700]/70'
                      : 'bg-[#0f1318] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between text-[10px] font-mono mb-1">
                    <span className="text-[#FFD700] font-bold">v{s.editionVersion} · X{s.improvementMultiplier}</span>
                    <span className="text-zinc-400">vs {s.inspiredByPlatform}</span>
                  </div>
                  <div className="text-xs font-black text-white leading-snug">{s.title}</div>
                  <div className="text-[10px] text-zinc-400 mt-1 line-clamp-1">
                    Supera a: {s.inspiredByTitle} · {s.episodes.length} eps
                  </div>
                </button>
              );
            })}

            {/* Auto-update system log */}
            <div className="rounded-xl bg-[#0b0e12] border border-white/10 p-3 mt-4">
              <div className="text-[11px] font-bold text-[#48e1eb] flex items-center gap-1.5 mb-2">
                <Clock className="w-3.5 h-3.5" />
                <span>Auto-Actualización Diaria ({logs.length})</span>
              </div>
              <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                {logs.slice(0, 10).map((lg) => (
                  <div key={lg.id} className="text-[10px] border-l-2 border-[#48e1eb]/40 pl-2">
                    <div className="font-bold text-zinc-200">{lg.event}</div>
                    <div className="text-zinc-400">{lg.detail}</div>
                    {lg.counts && <div className="text-emerald-300 font-mono">{lg.counts}</div>}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right detail */}
          <div className="lg:col-span-8">
            {activeSeries ? (
              <div className="rounded-2xl bg-[#0f1318] border border-[#FFD700]/30 overflow-hidden">
                <div className="p-5 bg-gradient-to-r from-[#1b1606] to-[#0d1117] border-b border-white/10">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono mb-1.5">
                        <span className="px-2 py-0.5 rounded bg-[#FFD700] text-black font-black">{activeSeries.seal}</span>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" /> Canal BASA TV
                        </span>
                        <span className="text-zinc-400 flex items-center gap-1">
                          <Tv className="w-3 h-3 text-[#48e1eb]" /> Línea {activeSeries.studioLine}
                        </span>
                      </div>
                      <h2 className="text-lg sm:text-xl font-black text-white font-display">{activeSeries.title}</h2>
                      <p className="text-xs text-[#FFD700] italic mt-0.5">{activeSeries.logline}</p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => handleUpgrade(activeSeries.id)}
                        disabled={busyUpgradeId === activeSeries.id}
                        className="px-3 py-1.5 rounded-lg bg-[#48e1eb] text-black text-xs font-black hover:bg-[#7af0f8] flex items-center gap-1 disabled:opacity-60"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        <span>{busyUpgradeId === activeSeries.id ? 'Mejorando...' : '+10X Actualizar Hoy'}</span>
                      </button>
                      <a
                        href={`/api/netflix-radar/export/${encodeURIComponent(activeSeries.id)}?format=txt`}
                        className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-white/15 text-xs font-bold text-white hover:bg-zinc-800 flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Biblia .TXT</span>
                      </a>
                      <a
                        href={`/api/netflix-radar/export/${encodeURIComponent(activeSeries.id)}?format=json`}
                        className="px-3 py-1.5 rounded-lg bg-zinc-900 border border-white/15 text-xs font-bold text-[#FFD700] hover:bg-zinc-800 flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>.JSON</span>
                      </a>
                    </div>
                  </div>
                  <p className="text-xs text-zinc-300 mt-3 leading-relaxed">{activeSeries.synopsis}</p>
                  <div className="text-[10px] font-mono text-zinc-400 mt-2">
                    Motor: {activeSeries.engineUsed} · Supera referencia: {activeSeries.upgradeMatrix.originalRefTitle}
                  </div>
                </div>

                {/* 10X Upgrade Matrix + Live 8K Trailer & 48kHz Master Audio */}
                <div className="p-5 space-y-4">
                  {(activeSeries.trailerVideoUrl || activeSeries.masterAudioUrl) && (
                    <div className="rounded-xl bg-black/65 border border-[#48e1eb]/30 p-3.5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-black text-[#48e1eb] uppercase tracking-wider">
                            Película / Episodio Real HD 1280×720 · Orquesta Épica 48kHz
                          </span>
                          {(activeSeries.actualVideoDurationSec || activeSeries.targetDurationSec) && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-mono font-bold">
                              ✓ {activeSeries.actualVideoDurationSec ?? activeSeries.targetDurationSec}s reales
                              {activeSeries.scenesRenderedCount ? ` · ${activeSeries.scenesRenderedCount} escenas` : ''}
                            </span>
                          )}
                          {typeof activeSeries.uniqueRealImagesCount === 'number' && (
                            <span className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40 text-[10px] font-mono font-bold">
                              {activeSeries.uniqueRealImagesCount}/{activeSeries.scenesRenderedCount || activeSeries.uniqueRealImagesCount} fotos reales
                            </span>
                          )}
                          {typeof activeSeries.dialogueLinesSpoken === 'number' && activeSeries.dialogueLinesSpoken > 0 && (
                            <span className="px-2 py-0.5 rounded bg-[#FFD700]/20 text-[#FFD700] border border-[#FFD700]/40 text-[10px] font-mono font-bold">
                              {activeSeries.dialogueLinesSpoken} diálogos con voces
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {activeSeries.masterAudioUrl && (
                            <a
                              href={`/api/netflix-radar/export/${encodeURIComponent(activeSeries.id)}?format=audio`}
                              className="px-2.5 py-1 rounded bg-[#48e1eb] text-black text-[10px] font-black"
                            >
                              Audio .MP3 48kHz
                            </a>
                          )}
                          {activeSeries.trailerVideoUrl && (
                            <a
                              href={`/api/netflix-radar/export/${encodeURIComponent(activeSeries.id)}?format=mp4`}
                              className="px-2.5 py-1 rounded bg-zinc-800 text-white text-[10px] font-bold"
                            >
                              Video .MP4 HD
                            </a>
                          )}
                          <a
                            href={activeSeries.poster8kUrl || `/api/netflix-radar/export/${encodeURIComponent(activeSeries.id)}?format=image_8k`}
                            className="px-2.5 py-1 rounded bg-[#FFD700]/20 text-[#FFD700] border border-[#FFD700]/40 text-[10px] font-bold"
                          >
                            Imagen 8K UHD
                          </a>
                          <a
                            href={activeSeries.export8kVideoUrl || `/api/netflix-radar/export/${encodeURIComponent(activeSeries.id)}?format=mp4_8k`}
                            className="px-2.5 py-1 rounded bg-[#FFD700] text-black text-[10px] font-black"
                          >
                            Video 8K (7680×4320)
                          </a>
                        </div>
                      </div>

                      {activeSeries.trailerVideoUrl && (
                        <video
                          key={activeSeries.trailerVideoUrl}
                          src={activeSeries.trailerVideoUrl}
                          poster={activeSeries.posterUrl}
                          controls
                          className="w-full rounded-lg bg-black max-h-80 object-contain border border-white/10"
                        />
                      )}

                      {activeSeries.masterAudioUrl && (
                        <audio
                          key={activeSeries.masterAudioUrl}
                          src={activeSeries.masterAudioUrl}
                          controls
                          className="w-full h-9"
                        />
                      )}

                      {Array.isArray(activeSeries.scenesTimeline) && activeSeries.scenesTimeline.length > 0 && (
                        <div className="space-y-1.5 pt-1">
                          <div className="text-[10px] font-black text-[#FFD700] uppercase tracking-wider">
                            Línea de Tiempo Real por Escena (Imágenes · Orquesta · Elenco Vocal)
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            {activeSeries.scenesTimeline.map((st) => (
                              <div key={st.index} className="rounded-lg bg-black/60 border border-white/10 p-2.5 text-[10px] space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-black text-white truncate">
                                    Escena {st.index}: {st.title}
                                  </span>
                                  <span className="font-mono text-[#48e1eb] shrink-0">
                                    {st.startSec}s–{st.endSec}s
                                  </span>
                                </div>
                                <div className="text-zinc-300 truncate">{st.location}</div>
                                <div className="text-emerald-300 font-mono truncate">♪ {st.moodLabel}</div>
                                <div className="flex flex-wrap items-center justify-between gap-1 text-zinc-400">
                                  <span className="truncate">📷 {st.imageSource}</span>
                                  <span className="text-[#FFD700] font-bold shrink-0">
                                    {st.dialogueLinesCount} líneas{st.speakers.length > 0 ? ` (${st.speakers.slice(0, 2).join(', ')})` : ''}
                                  </span>
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {Array.isArray(activeSeries.agentsUsed) && activeSeries.agentsUsed.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {activeSeries.agentsUsed.map((ag, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px] font-mono"
                            >
                              ✓ {ag}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div>
                    <h3 className="text-xs font-black text-[#FFD700] uppercase tracking-wider mb-2">
                      Matriz de Superación 10X vs {activeSeries.inspiredByTitle}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                      {[
                        ['Realismo Humano', activeSeries.upgradeMatrix.realismUpgrade],
                        ['Diálogos Naturales', activeSeries.upgradeMatrix.naturalDialogueUpgrade],
                        ['Cinematografía 8K', activeSeries.upgradeMatrix.cinematographyUpgrade],
                        ['Tecnología IA Hoy', activeSeries.upgradeMatrix.aiTechUpgrade],
                        ['Base Ciencia & Edu', activeSeries.upgradeMatrix.scienceEduUpgrade],
                        ['Audio 48kHz / -14 LUFS', activeSeries.upgradeMatrix.soundUpgrade],
                      ].map(([label, desc]) => (
                        <div key={label} className="bg-black/40 border border-white/10 rounded-lg p-2.5">
                          <div className="font-bold text-[#48e1eb]">{label}</div>
                          <div className="text-zinc-300 mt-0.5 leading-snug">{desc}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Dynamic AI Cast */}
                  {activeSeries.cast?.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="text-xs font-black text-white uppercase tracking-wider">
                        Elenco Principal Creado con IA ({activeSeries.cast.length})
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {activeSeries.cast.map((c, ci) => (
                          <div key={ci} className="rounded-xl bg-black/45 border border-white/10 p-2.5 space-y-0.5">
                            <div className="text-[11px] font-black text-[#FFD700]">{c.name}</div>
                            <div className="text-[10px] font-semibold text-[#48e1eb]">{c.role}</div>
                            <div className="text-[10px] text-zinc-400 leading-snug">{c.profile}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Episodes & Realistic Dialogue */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-xs font-black text-white uppercase tracking-wider">
                        Episodios & Escenas con Diálogo Natural ({activeSeries.episodes.length})
                      </h3>
                      {activeSeries.episodes.some((ep) => ep.act) && (
                        <div className="flex flex-wrap gap-1">
                          {['ALL', 'Acto I', 'Acto II', 'Acto III', 'Acto IV'].map((label) => (
                            <button
                              key={label}
                              onClick={() => setActFilter(label)}
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border transition ${
                                actFilter === label
                                  ? 'bg-[#FFD700] text-black border-[#FFD700]'
                                  : 'bg-black/50 text-zinc-300 border-white/15 hover:border-[#FFD700]/40'
                              }`}
                            >
                              {label === 'ALL' ? `Todos (${activeSeries.episodes.length})` : label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {activeSeries.episodes
                      .filter((ep) => actFilter === 'ALL' || (ep.act && ep.act.startsWith(actFilter)))
                      .map((ep) => (
                        <div key={ep.episodeNumber} className="rounded-xl bg-black/45 border border-white/10 p-3.5 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-xs font-black text-white">
                              {ep.title} <span className="text-zinc-400 font-normal">· {ep.duration}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              {ep.act && (
                                <span className="text-[10px] font-bold text-[#FFD700]">{ep.act}</span>
                              )}
                              {ep.tensionLevel && (
                                <span className="text-[10px] font-mono text-rose-300">Tensión {ep.tensionLevel}/10</span>
                              )}
                              <span className="text-[10px] font-mono text-[#48e1eb]">{ep.aiFeatureUsed}</span>
                            </div>
                          </div>
                          {(ep.keyCharacters?.length || ep.musicCue) && (
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10px] font-mono text-zinc-400">
                              {ep.keyCharacters?.length ? (
                                <span>Personajes: <span className="text-zinc-200">{ep.keyCharacters.join(' · ')}</span></span>
                              ) : null}
                              {ep.musicCue ? (
                                <span>Música BASA: <span className="text-emerald-300">{ep.musicCue}</span></span>
                              ) : null}
                            </div>
                          )}
                          <p className="text-[11px] text-zinc-300">{ep.synopsis}</p>
                          {ep.scenes.map((sc) => (
                            <div key={sc.sceneNumber} className="border-t border-white/10 pt-2 mt-2 space-y-1">
                              <div className="text-[11px] font-bold text-[#FFD700]">
                                Escena {sc.sceneNumber}: {sc.title} — <span className="text-zinc-400 font-normal">{sc.location}</span>
                              </div>
                              <div className="text-[10px] font-mono text-zinc-400">{sc.cameraAndLight}</div>
                              {sc.dialogue.map((d, di) => (
                                <div key={di} className="text-[11px] text-zinc-200 pl-2 border-l-2 border-[#FFD700]/40">
                                  <span className="font-bold text-white">{d.speaker}</span>{' '}
                                  <span className="text-zinc-400 text-[10px]">({d.emotion})</span>: “{d.line}”
                                </div>
                              ))}
                              <div className="text-[10px] text-emerald-300 font-mono">{sc.scienceEduCallout}</div>
                            </div>
                          ))}
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-zinc-400 text-xs">
                Presiona “Crear Serie 10X” o elige una serie del Radar Netflix para generar una versión superior bajo BASA Studio.
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: OFFICIAL BASA STUDIO STANDARD (TEMPO/COMPÁS, PRO TOOLS/LOGIC/MIDI, MIXING CHAIN, NETFLIX QC) */}
      {innerTab === 'standard' && <BasaStandardPanel onNotify={onNotify} />}

      {/* TAB 6: FREE AI MAGNET & SPONGE ENGINE (AUTO-ABSORB, ONLINE PROBES, AUTO-FAILOVER, CUSTOM ENGINES) */}
      {innerTab === 'magnet' && <FreeAiMagnetPanel onNotify={onNotify} />}

      {/* TAB 7: 8-CAMERA SONY/NETFLIX NARRATED SCENE STUDIO */}
      {innerTab === 'eightcam' && (
        <EightCameraStudioPanel
          trendTitles={trends.map((t) => t.title)}
          onNotify={onNotify}
          onPublished={onSeriesPublished}
        />
      )}

      {/* TAB 8: ALWAYS-ON 24/7 AUTONOMOUS FACTORY & TOP 10 RANKING */}
      {innerTab === 'factory247' && (
        <Factory247Panel
          onNotify={onNotify}
          onChannelUpdated={onSeriesPublished}
        />
      )}
      {/* TAB 9: CUSTOM SPEAKING AI CHARACTERS (VOICE / TEXT / PHOTO / VIDEO) */}
      {innerTab === 'actors' && (
        <CharacterActorsPanel
          seriesList={basaSeries.map((s) => ({ id: s.id, title: s.title }))}
          onNotify={onNotify}
          onUpdated={() => {
            loadStatus();
            onSeriesPublished?.();
          }}
        />
      )}
      {/* TAB 10: FULL-SEASON ONLINE STREAMING THEATER (45 MIN PER EPISODE) */}
      {innerTab === 'ep45' && (() => {
        const activeSeries =
          basaSeries.find((s) => s.id === selectedSeriesId) || basaSeries[0];
        const sid = activeSeries?.id || 'basa-nf10x-1798851413865-927';
        return (
          <Episode45mPlayer
            seriesId={sid}
            totalEpisodes={activeSeries?.episodes?.length || 12}
            sharedMobileUrl={`https://ais-pre-4osvowl6wokf3benmlby72-182188652662.us-west2.run.app/?view=public&watch=${encodeURIComponent(sid)}&ep45=1`}
          />
        );
      })()}
    </div>
  );
};
