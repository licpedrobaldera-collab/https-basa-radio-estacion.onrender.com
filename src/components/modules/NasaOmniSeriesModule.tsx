import React, { useCallback, useEffect, useState } from 'react';
import {
  Rocket,
  Sparkles,
  RefreshCw,
  Globe,
  BookOpen,
  Zap,
  ExternalLink,
  Download,
  Play,
  Pause,
  Tv,
  Award,
  Layers,
  CheckCircle2,
} from 'lucide-react';

type OmniCategory =
  | 'Drama'
  | 'Acción'
  | 'Karate'
  | 'Arte'
  | 'Ciencia y Tecnología'
  | 'NASA & Cosmos'
  | 'Mitos y Leyendas';

interface OmniEvidenceItem {
  id: string;
  source: 'NASA Images' | 'NASA APOD' | 'Spaceflight News' | 'Wikipedia ES' | 'Tech Trends Live';
  category: OmniCategory;
  title: string;
  summary: string;
  imageUrl?: string;
  externalUrl?: string;
  dateHint?: string;
  collectedAt: string;
}

interface OmniEpisode {
  episodeNumber: number;
  title: string;
  duration: string;
  synopsis: string;
  nasaEvidenceHook: string;
  mythLegendElement: string;
}

interface OmniSeriesRecord {
  id: string;
  title: string;
  subtitle: string;
  category: OmniCategory;
  logline: string;
  synopsis: string;
  mythLegendCore: string;
  nasaMissionHook: string;
  techInnovationNote: string;
  improvementMultiplier: number;
  editionVersion: number;
  posterUrl: string;
  rating: string;
  cast: { id: string; name: string; role: string; photoUrl: string; traits?: string }[];
  episodes: OmniEpisode[];
  evidenceRefs: OmniEvidenceItem[];
  engineUsed: string;
  publishedToChannel: boolean;
  studioLine: 'A' | 'B';
  createdAt: string;
  updatedAt: string;
}

interface OmniConfig {
  autoEnabled: boolean;
  intervalSec: number;
  focusCategory: OmniCategory | 'AUTO';
  autoPublishToChannel: boolean;
  autoUpgrade10x: boolean;
  studioLine: 'A' | 'B';
}

const DEFAULT_CATEGORIES: OmniCategory[] = [
  'Drama',
  'Acción',
  'Karate',
  'Arte',
  'Ciencia y Tecnología',
  'NASA & Cosmos',
  'Mitos y Leyendas',
];

export const NasaOmniSeriesModule: React.FC<{
  onNotify?: (msg: string) => void;
  onSeriesPublished?: () => void;
}> = ({ onNotify, onSeriesPublished }) => {
  const [categories, setCategories] = useState<OmniCategory[]>(DEFAULT_CATEGORIES);
  const [config, setConfig] = useState<OmniConfig>({
    autoEnabled: true,
    intervalSec: 120,
    focusCategory: 'AUTO',
    autoPublishToChannel: true,
    autoUpgrade10x: true,
    studioLine: 'B',
  });
  const [evidenceVault, setEvidenceVault] = useState<OmniEvidenceItem[]>([]);
  const [seriesHistory, setSeriesHistory] = useState<OmniSeriesRecord[]>([]);
  const [cycleCount, setCycleCount] = useState(0);
  const [totalPublished, setTotalPublished] = useState(0);
  const [lastHarvestAt, setLastHarvestAt] = useState('');
  const [lastSeriesAt, setLastSeriesAt] = useState('');

  const [selectedCat, setSelectedCat] = useState<OmniCategory | 'AUTO'>('AUTO');
  const [customTopic, setCustomTopic] = useState('');
  const [selectedSeriesId, setSelectedSeriesId] = useState<string>('');
  const [busyHarvest, setBusyHarvest] = useState(false);
  const [busyGenerate, setBusyGenerate] = useState(false);
  const [busyUpgradeId, setBusyUpgradeId] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/omni-series/status');
      const data = await res.json();
      if (data.success) {
        if (Array.isArray(data.categories)) setCategories(data.categories);
        if (data.config) setConfig(data.config);
        setEvidenceVault(data.evidenceVault || []);
        setSeriesHistory(data.seriesHistory || []);
        setCycleCount(data.cycleCount || 0);
        setTotalPublished(data.totalPublished || 0);
        setLastHarvestAt(data.lastHarvestAt || '');
        setLastSeriesAt(data.lastSeriesAt || '');
        if (data.seriesHistory?.[0]?.id) {
          setSelectedSeriesId((cur) => cur || data.seriesHistory[0].id);
        }
      }
    } catch {
      // ignore transient error
    }
  }, []);

  useEffect(() => {
    loadStatus();
    const timer = setInterval(loadStatus, 15000);
    return () => clearInterval(timer);
  }, [loadStatus]);

  const handleHarvest = async () => {
    setBusyHarvest(true);
    try {
      const res = await fetch('/api/omni-series/harvest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: selectedCat }),
      });
      const data = await res.json();
      if (data.success) {
        setEvidenceVault(data.evidenceVault || []);
        setLastHarvestAt(data.lastHarvestAt || new Date().toISOString());
        onNotify?.(`✓ ${data.harvestedCount} evidencias reales cosechadas (NASA + Wikipedia + Tendencias)`);
      }
    } finally {
      setBusyHarvest(false);
    }
  };

  const handleGenerateSeries = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busyGenerate) return;
    setBusyGenerate(true);
    try {
      const res = await fetch('/api/omni-series/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: selectedCat,
          customTopic: customTopic.trim(),
        }),
      });
      const data = await res.json();
      if (data.success && data.series) {
        setSeriesHistory(data.state?.seriesHistory || [data.series, ...seriesHistory]);
        setEvidenceVault(data.state?.evidenceVault || evidenceVault);
        setCycleCount(data.state?.cycleCount ?? cycleCount + 1);
        setTotalPublished(data.state?.totalPublished ?? totalPublished + 1);
        setSelectedSeriesId(data.series.id);
        setCustomTopic('');
        onSeriesPublished?.();
        onNotify?.(`✓ Serie "${data.series.title}" creada y publicada en Canal BASA TV`);
      } else {
        onNotify?.(`⚠ ${data.error || 'No se pudo generar la serie'}`);
      }
    } finally {
      setBusyGenerate(false);
    }
  };

  const handleUpgrade10x = async (id: string) => {
    setBusyUpgradeId(id);
    try {
      const res = await fetch(`/api/omni-series/upgrade/${id}`, { method: 'POST' });
      const data = await res.json();
      if (data.success && data.series) {
        setSeriesHistory(data.state?.seriesHistory || []);
        onSeriesPublished?.();
        onNotify?.(`✓ Serie mejorada a Edición v${data.series.editionVersion} (x${data.series.improvementMultiplier}) en Canal TV`);
      }
    } finally {
      setBusyUpgradeId(null);
    }
  };

  const handlePatchConfig = async (patch: Partial<OmniConfig>) => {
    const res = await fetch('/api/omni-series/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (data.success && data.config) {
      setConfig(data.config);
      onNotify?.(
        patch.autoEnabled !== undefined
          ? patch.autoEnabled
            ? '✓ Producción Autónoma 24/7 ACTIVADA'
            : '⏸ Producción Autónoma pausada'
          : '✓ Configuración Omni NASA actualizada'
      );
    }
  };

  const activeSeries = seriesHistory.find((s) => s.id === selectedSeriesId) || seriesHistory[0] || null;
  const visibleEvidence =
    selectedCat === 'AUTO'
      ? evidenceVault.slice(0, 8)
      : evidenceVault.filter((e) => e.category === selectedCat || e.source === 'NASA APOD').slice(0, 8);

  return (
    <div className="bg-[#090b0e] text-slate-100 rounded-2xl border border-[#48e1eb]/35 p-4 sm:p-6 space-y-6 shadow-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Rocket className="w-6 h-6 text-[#48e1eb]" />
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white font-display">
              SERIES <span className="text-[#FFD700]">NASA & OMNI IA</span> · 10X AUTÓNOMO
            </h1>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Drama, Acción, Karate, Arte, Ciencia & Tecnología + Mitos y Leyendas con evidencias reales de NASA, Wikipedia y tendencias en vivo publicadas sin interrupciones en Canal BASA TV
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handlePatchConfig({ autoEnabled: !config.autoEnabled })}
            className={`px-3.5 py-2 rounded-lg text-xs font-black flex items-center gap-1.5 border ${
              config.autoEnabled
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                : 'bg-zinc-900 text-zinc-300 border-zinc-700'
            }`}
          >
            {config.autoEnabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{config.autoEnabled ? 'Autónomo 24/7 ACTIVO' : 'Activar Autónomo 24/7'}</span>
          </button>

          <button
            onClick={handleHarvest}
            disabled={busyHarvest}
            className="px-3.5 py-2 rounded-lg bg-[#0f1318] border border-[#48e1eb]/50 text-[#48e1eb] hover:bg-[#48e1eb]/15 text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyHarvest ? 'animate-spin' : ''}`} />
            <span>{busyHarvest ? 'Cosechando...' : 'Cosechar Evidencias NASA'}</span>
          </button>
        </div>
      </div>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
        <div className="bg-[#0f1318] border border-zinc-800 rounded-xl p-3">
          <div className="text-zinc-400 font-mono text-[10px]">SERIES PUBLICADAS</div>
          <div className="text-2xl font-black text-[#FFD700] mt-0.5">{totalPublished}</div>
        </div>
        <div className="bg-[#0f1318] border border-zinc-800 rounded-xl p-3">
          <div className="text-zinc-400 font-mono text-[10px]">EVIDENCIAS EN BÓVEDA</div>
          <div className="text-2xl font-black text-[#48e1eb] mt-0.5">{evidenceVault.length}</div>
        </div>
        <div className="bg-[#0f1318] border border-zinc-800 rounded-xl p-3">
          <div className="text-zinc-400 font-mono text-[10px]">CICLOS COMPLETADOS</div>
          <div className="text-2xl font-black text-emerald-400 mt-0.5">{cycleCount}</div>
        </div>
        <div className="bg-[#0f1318] border border-zinc-800 rounded-xl p-3">
          <div className="text-zinc-400 font-mono text-[10px]">INTERVALO AUTO</div>
          <select
            value={config.intervalSec}
            onChange={(e) => handlePatchConfig({ intervalSec: Number(e.target.value) })}
            className="mt-1 bg-black border border-zinc-700 rounded px-2 py-1 text-xs text-white font-bold w-full"
          >
            <option value={60}>Cada 60 seg</option>
            <option value={120}>Cada 2 min</option>
            <option value={300}>Cada 5 min</option>
            <option value={600}>Cada 10 min</option>
          </select>
        </div>
      </div>

      {/* Category Filter Pills + Instant Series Generator */}
      <form
        onSubmit={handleGenerateSeries}
        className="bg-[#0f1318] border border-[#FFD700]/35 rounded-xl p-4 space-y-4"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedCat('AUTO')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              selectedCat === 'AUTO'
                ? 'bg-[#48e1eb] text-black'
                : 'bg-black text-zinc-300 border border-zinc-800 hover:border-zinc-600'
            }`}
          >
            Auto (Rotar Todas)
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCat(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                selectedCat === cat
                  ? 'bg-[#FFD700] text-black'
                  : 'bg-black text-zinc-300 border border-zinc-800 hover:border-zinc-600'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          <input
            type="text"
            value={customTopic}
            onChange={(e) => setCustomTopic(e.target.value)}
            placeholder="Tema opcional (ej. Misterio del templo de Okinawa y el telescopio James Webb)..."
            className="flex-1 min-w-[240px] bg-black border border-zinc-700 rounded-lg px-3 py-2.5 text-sm text-white"
          />
          <button
            type="submit"
            disabled={busyGenerate}
            className="px-5 py-2.5 rounded-lg bg-[#FFD700] hover:bg-[#FFE566] text-black font-black text-xs flex items-center gap-2 disabled:opacity-50"
          >
            <Zap className={`w-4 h-4 ${busyGenerate ? 'animate-spin' : ''}`} />
            <span>
              {busyGenerate ? 'Recolectando & Creando 10X...' : 'Crear & Publicar Serie 10X Ahora'}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400">
          <span>
            Última cosecha real: {lastHarvestAt ? new Date(lastHarvestAt).toLocaleTimeString() : 'Inicializando...'}
          </span>
          <span>
            Última serie publicada: {lastSeriesAt ? new Date(lastSeriesAt).toLocaleTimeString() : 'En espera...'}
          </span>
        </div>
      </form>

      {/* Main Split: Active Series Bible & Historical Vault */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 bg-[#0f1318] border border-zinc-800 rounded-xl p-4 space-y-4">
          {activeSeries ? (
            <>
              <div className="flex flex-col sm:flex-row gap-4">
                <img
                  src={activeSeries.posterUrl}
                  alt={activeSeries.title}
                  className="w-full sm:w-44 h-36 object-cover rounded-xl border border-[#FFD700]/40 shrink-0"
                />
                <div className="flex-1 space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-[#48e1eb]/20 text-[#48e1eb] font-bold">
                      {activeSeries.category}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#FFD700]/20 text-[#FFD700] font-bold">
                      v{activeSeries.editionVersion} · MEJORA X{activeSeries.improvementMultiplier}
                    </span>
                    {activeSeries.publishedToChannel && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold flex items-center gap-1">
                        <Tv className="w-3 h-3" /> EN CANAL BASA TV
                      </span>
                    )}
                  </div>
                  <h2 className="text-lg font-black text-white leading-tight">{activeSeries.title}</h2>
                  <p className="text-xs text-[#FFD700] font-medium">{activeSeries.logline}</p>
                  <p className="text-xs text-zinc-300">{activeSeries.synopsis}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                <div className="bg-black/60 border border-zinc-800 rounded-lg p-3">
                  <div className="text-[#48e1eb] font-bold flex items-center gap-1.5 mb-1">
                    <Rocket className="w-3.5 h-3.5" /> Evidencia Científica NASA
                  </div>
                  <p className="text-zinc-300">{activeSeries.nasaMissionHook}</p>
                </div>
                <div className="bg-black/60 border border-zinc-800 rounded-lg p-3">
                  <div className="text-[#FFD700] font-bold flex items-center gap-1.5 mb-1">
                    <BookOpen className="w-3.5 h-3.5" /> Mitos y Leyendas Integrados
                  </div>
                  <p className="text-zinc-300">{activeSeries.mythLegendCore}</p>
                </div>
              </div>

              {/* Action Bar */}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => handleUpgrade10x(activeSeries.id)}
                  disabled={busyUpgradeId === activeSeries.id}
                  className="px-3.5 py-2 rounded-lg bg-[#FFD700] hover:bg-[#FFE566] text-black text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Award className={`w-3.5 h-3.5 ${busyUpgradeId === activeSeries.id ? 'animate-spin' : ''}`} />
                  <span>{busyUpgradeId === activeSeries.id ? 'Mejorando x10...' : 'Mejorar x10 + Añadir Episodio'}</span>
                </button>
                <a
                  href={`/api/omni-series/export/${activeSeries.id}?format=txt`}
                  className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-[#48e1eb]" />
                  <span>Biblia .TXT</span>
                </a>
                <a
                  href={`/api/omni-series/export/${activeSeries.id}?format=json`}
                  className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Layers className="w-3.5 h-3.5 text-[#FFD700]" />
                  <span>Snapshot .JSON</span>
                </a>
              </div>

              {/* Episodes List */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-black uppercase tracking-wider text-zinc-300">
                  Episodios ({activeSeries.episodes.length})
                </h3>
                {activeSeries.episodes.map((ep) => (
                  <div key={ep.episodeNumber} className="bg-black/60 border border-zinc-800 rounded-lg p-3 space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white">
                        Ep. {ep.episodeNumber} · {ep.title}
                      </span>
                      <span className="font-mono text-[10px] text-[#48e1eb]">{ep.duration}</span>
                    </div>
                    <p className="text-xs text-zinc-300">{ep.synopsis}</p>
                  </div>
                ))}
              </div>

              <div className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>Motor: {activeSeries.engineUsed}</span>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-sm text-zinc-400">
              Iniciando cosecha real de NASA, Wikipedia y tendencias...
            </div>
          )}
        </div>

        {/* Series Historical Ledger */}
        <div className="bg-[#0f1318] border border-zinc-800 rounded-xl p-4 space-y-2.5 max-h-[680px] overflow-y-auto">
          <h3 className="text-xs font-black uppercase tracking-wider text-zinc-200 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-[#FFD700]" />
            <span>Histórico de Series ({seriesHistory.length})</span>
          </h3>
          {seriesHistory.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedSeriesId(s.id)}
              className={`w-full text-left p-2.5 rounded-lg border transition-colors flex items-center gap-2.5 ${
                s.id === activeSeries?.id
                  ? 'border-[#FFD700] bg-[#FFD700]/10'
                  : 'border-zinc-800 bg-black/50 hover:border-zinc-700'
              }`}
            >
              <img
                src={s.posterUrl}
                alt={s.title}
                className="w-12 h-12 rounded object-cover border border-zinc-700 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-white truncate">{s.title}</div>
                <div className="text-[10px] text-[#48e1eb]">{s.category} · v{s.editionVersion} (x{s.improvementMultiplier})</div>
                <div className="text-[10px] text-zinc-500">{s.episodes.length} episodios</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Live Evidence Vault */}
      <section className="space-y-3">
        <h2 className="text-xs font-black uppercase tracking-wider text-zinc-200 flex items-center gap-2">
          <Globe className="w-4 h-4 text-[#48e1eb]" />
          <span>Bóveda de Evidencias Reales Recolectadas (NASA Images, NASA APOD, Wikipedia ES & Tech Trends)</span>
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {visibleEvidence.map((ev) => (
            <div key={ev.id} className="bg-[#0f1318] border border-zinc-800 rounded-xl p-3 flex flex-col gap-2">
              {ev.imageUrl && (
                <img
                  src={ev.imageUrl}
                  alt={ev.title}
                  className="w-full h-28 object-cover rounded-lg border border-zinc-800"
                />
              )}
              <div className="flex items-center justify-between text-[10px] font-mono">
                <span className="text-[#FFD700] font-bold">{ev.source}</span>
                <span className="text-zinc-500">{ev.category}</span>
              </div>
              <h4 className="text-xs font-bold text-white line-clamp-2">{ev.title}</h4>
              <p className="text-[11px] text-zinc-400 line-clamp-3 flex-1">{ev.summary}</p>
              {ev.externalUrl && (
                <a
                  href={ev.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] font-bold text-[#48e1eb] hover:underline flex items-center gap-1"
                >
                  <ExternalLink className="w-3 h-3" /> Ver fuente real
                </a>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
