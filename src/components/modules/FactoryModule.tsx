import React, { useState, useEffect } from 'react';
import {
  Cog,
  Play,
  Pause,
  Download,
  Copy,
  Check,
  Flame,
  Sparkles,
  TrendingUp,
  RefreshCw,
  Send,
  Save,
  Trash2,
} from 'lucide-react';
import { GENEROS_RD } from '../../data/genres';
import { FactoryProductionItem, FactoryState, TrendTopic } from '../../types';

interface FactoryModuleProps {
  factoryState: FactoryState;
  isProducing10x: boolean;
  isSearchingTrends: boolean;
  nextCycleCountdown: number;
  onToggleActive: () => Promise<void>;
  onUpdateConfig: (patch: Partial<FactoryState> & { clearQueue?: boolean }) => Promise<void>;
  onSearchAndApplyTrend: () => Promise<void>;
  onProduce10xNow: (opts?: { forceTrendSearch?: boolean }) => Promise<void>;
  onPublishItemToChannel: (item: FactoryProductionItem) => Promise<void>;
  onSaveItemToProjects: (item: FactoryProductionItem) => Promise<void>;
}

export const FactoryModule: React.FC<FactoryModuleProps> = ({
  factoryState,
  isProducing10x,
  isSearchingTrends,
  nextCycleCountdown,
  onToggleActive,
  onUpdateConfig,
  onSearchAndApplyTrend,
  onProduce10xNow,
  onPublishItemToChannel,
  onSaveItemToProjects,
}) => {
  const [temaDraft, setTemaDraft] = useState(factoryState.currentTemaBase);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [publishedIds, setPublishedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setTemaDraft(factoryState.currentTemaBase);
  }, [factoryState.currentTemaBase]);

  const copyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const handleApplyTrendTopic = async (trend: TrendTopic) => {
    setTemaDraft(trend.temaBase);
    await onUpdateConfig({
      currentTrend: trend.title,
      currentTemaBase: trend.temaBase,
    });
  };

  const handleCommitTemaDraft = async () => {
    const clean = temaDraft.trim();
    if (!clean || clean === factoryState.currentTemaBase) return;
    await onUpdateConfig({ currentTemaBase: clean });
  };

  const exportBatchTxt = () => {
    const content = factoryState.queue
      .map(
        (item) => `[#${item.batchNum} · ${item.title} · ${item.genero} · ${item.timestamp}]
TENDENCIA: ${item.trendTopic}
TEMA BASE: ${item.temaBase}
TEMPO: ${item.bpm} | TONALIDAD: ${item.tonalidad}
HOOK: ${item.hook}
CONCEPTO VISUAL: ${item.visualConcept}
LETRA:
${item.lyrics}
PROMPT SUNO/UDIO:
${item.promptSuno}
\n----------------------------------------------------\n`
      )
      .join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `basa_fabrica_10x_${Date.now()}.txt`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const cycleProgressPct = factoryState.active
    ? Math.min(
        100,
        Math.max(
          5,
          Math.round(((factoryState.intervalSec - nextCycleCountdown) / Math.max(1, factoryState.intervalSec)) * 100)
        )
      )
    : 0;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#121212] border border-[#FFD700]/35 rounded-2xl p-5 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-2xl">
          <div className="text-xs font-mono text-[#FFD700]">
            {factoryState.active
              ? `ACTIVO PERMANENTE 24/7 · PRÓXIMO LOTE ${factoryState.multiplier}x EN ${nextCycleCountdown}s`
              : 'MODO FÁBRICA EN PAUSA TEMPORAL'}
            {' · '}Lic. Pedro Baldera x El Forense
          </div>
          <h2 className="text-2xl font-black text-white font-display flex items-center gap-2.5">
            <Cog className={`w-6 h-6 text-[#FFD700] ${factoryState.active ? 'animate-spin' : ''}`} />
            <span>Producción Ininterrumpida 24/7 · Modo Fábrica 10x</span>
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400">
            Busca tendencias en vivo, renueva automáticamente el TEMA / FRASE BASE DE PRODUCCIÓN, crea 10 obras distintas y superiores por ciclo y las publica en tu Canal TV y Catálogo sin detenerse aunque cambies de pestaña.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => onProduce10xNow({ forceTrendSearch: true })}
            disabled={isProducing10x}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#FFD700] hover:bg-[#FFE566] text-black text-xs font-black flex items-center gap-2 shadow-[0_0_20px_rgba(255,215,0,0.3)] disabled:opacity-50"
          >
            {isProducing10x ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>{isProducing10x ? 'Creando Lote 10x...' : `Producir Lote ${factoryState.multiplier}x Creativo Ahora`}</span>
          </button>

          <button
            onClick={onToggleActive}
            className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 border transition-colors ${
              factoryState.active
                ? 'bg-emerald-950/70 hover:bg-red-950/70 border-emerald-600/60 hover:border-red-600/60 text-emerald-300 hover:text-red-300'
                : 'bg-zinc-900 hover:bg-[#FFD700] border-zinc-700 text-white hover:text-black'
            }`}
          >
            {factoryState.active ? (
              <>
                <Pause className="w-4 h-4" />
                <span>Permanente ON (Pausar)</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                <span>Activar Permanente 24/7</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Trend Hunter + Dynamic Theme Base + 10x Controls */}
      <div className="bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-5 shadow-xl">
        {/* Live Trend Radar Strip */}
        <div className="space-y-3 pb-4 border-b border-zinc-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-mono text-[#FFD700] flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4" />
                <span>BUSCADOR AUTÓNOMO DE TENDENCIAS FULL (RD &amp; MUNDIAL)</span>
              </div>
              <div className="text-sm font-bold text-white mt-0.5">
                Tendencia Activa: <span className="text-[#FFD700]">{factoryState.currentTrend}</span>
              </div>
            </div>

            <button
              onClick={onSearchAndApplyTrend}
              disabled={isSearchingTrends}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#FFD700]/50 text-[#FFD700] text-xs font-bold flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSearchingTrends ? 'animate-spin' : ''}`} />
              <span>{isSearchingTrends ? 'Buscando Tendencia...' : 'Buscar Tendencia Full & Aplicar'}</span>
            </button>
          </div>

          {factoryState.trends.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1.5">
              {factoryState.trends.slice(0, 10).map((trend) => {
                const selected = trend.title === factoryState.currentTrend;
                return (
                  <button
                    key={trend.id}
                    onClick={() => handleApplyTrendTopic(trend)}
                    className={`px-3 py-2 rounded-xl border text-left shrink-0 max-w-[260px] transition-colors ${
                      selected
                        ? 'bg-[#FFD700]/15 border-[#FFD700] text-white'
                        : 'bg-[#0D0D0D] border-zinc-800 hover:border-zinc-600 text-zinc-300'
                    }`}
                  >
                    <div className="text-[10px] font-mono text-[#FFD700] truncate">{trend.source}</div>
                    <div className="text-xs font-bold truncate mt-0.5">{trend.title}</div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Dynamic Theme Base & Genre Config */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 space-y-1.5">
            <label className="block text-xs font-mono font-bold text-zinc-300">
              MOTOR DE GÉNEROS RD:
            </label>
            <select
              value={factoryState.generoFocus}
              onChange={(e) => onUpdateConfig({ generoFocus: e.target.value })}
              className="w-full bg-[#181818] border border-zinc-700 text-[#FFD700] rounded-lg p-2.5 text-xs font-bold focus:outline-none focus:border-[#FFD700]"
            >
              <option value="AUTOMATICO (23 Géneros RD)">AUTOMÁTICO · Todos los 23 Géneros RD (Máxima Variedad)</option>
              {Object.keys(GENEROS_RD).map((g) => (
                <option key={g} value={g}>
                  Enfoque: {g}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-7 space-y-1.5">
            <label className="block text-xs font-mono font-bold text-zinc-300">
              TEMA / FRASE BASE DE PRODUCCIÓN (Se renueva automáticamente con cada tendencia):
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={temaDraft}
                onChange={(e) => setTemaDraft(e.target.value)}
                onBlur={handleCommitTemaDraft}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleCommitTemaDraft();
                }}
                className="flex-1 bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                placeholder="Tema o frase base creativa..."
              />
              <button
                onClick={handleCommitTemaDraft}
                className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-[#FFD700] hover:text-black text-xs font-bold text-zinc-200 shrink-0"
              >
                Fijar
              </button>
            </div>
          </div>
        </div>

        {/* Sliders & Autonomous Switches */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-1 text-xs">
          <label className="p-3 rounded-xl bg-[#0D0D0D] border border-zinc-800 flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={factoryState.autoRotateTopic}
              onChange={(e) => onUpdateConfig({ autoRotateTopic: e.target.checked })}
              className="accent-[#FFD700] w-4 h-4"
            />
            <div>
              <div className="font-bold text-white">Rotar Tema &amp; Tendencia</div>
              <div className="text-[11px] text-zinc-400">Nunca repite un solo título</div>
            </div>
          </label>

          <label className="p-3 rounded-xl bg-[#0D0D0D] border border-zinc-800 flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={factoryState.autoPublishToChannel}
              onChange={(e) => onUpdateConfig({ autoPublishToChannel: e.target.checked })}
              className="accent-[#FFD700] w-4 h-4"
            />
            <div>
              <div className="font-bold text-white">Auto-Publicar Canal TV</div>
              <div className="text-[11px] text-zinc-400">Lanza estrenos al Canal y Catálogo</div>
            </div>
          </label>

          <div className="p-3 rounded-xl bg-[#0D0D0D] border border-zinc-800 space-y-1">
            <div className="flex justify-between font-mono text-[11px]">
              <span className="text-zinc-400">Multiplicador Creativo:</span>
              <span className="text-[#FFD700] font-bold">{factoryState.multiplier}x por lote</span>
            </div>
            <input
              type="range"
              min="10"
              max="15"
              step="1"
              value={factoryState.multiplier}
              onChange={(e) => onUpdateConfig({ multiplier: parseInt(e.target.value, 10) })}
              className="w-full accent-[#FFD700]"
            />
          </div>

          <div className="p-3 rounded-xl bg-[#0D0D0D] border border-zinc-800 space-y-1">
            <div className="flex justify-between font-mono text-[11px]">
              <span className="text-zinc-400">Ritmo de Ciclos:</span>
              <span className="text-[#FFD700] font-bold">Cada {factoryState.intervalSec}s</span>
            </div>
            <input
              type="range"
              min="20"
              max="120"
              step="5"
              value={factoryState.intervalSec}
              onChange={(e) => onUpdateConfig({ intervalSec: parseInt(e.target.value, 10) })}
              className="w-full accent-[#FFD700]"
            />
          </div>
        </div>

        {/* Progress & Live Counter */}
        <div className="pt-1 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <span className="text-zinc-400">
              Estado:{' '}
              <strong className={factoryState.active ? 'text-emerald-400' : 'text-zinc-500'}>
                {factoryState.active
                  ? `Produciendo sin parar 24/7 (Ciclo #${factoryState.cycleCount + 1})`
                  : 'En pausa manual'}
              </strong>
            </span>
            <span className="text-[#FFD700] font-bold">
              {factoryState.totalProduced} Obras Creadas en Total · {factoryState.queue.length} en Cola Activa
            </span>
          </div>

          <div className="w-full bg-zinc-800 h-2 rounded-full overflow-hidden">
            <div
              className="bg-[#FFD700] h-full transition-all duration-300 shadow-[0_0_10px_#FFD700]"
              style={{ width: `${cycleProgressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Production Output Queue */}
      <div className="bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-[#FFD700]" />
              <span>Cola Creativa 10x ({factoryState.queue.length} Producciones Únicas)</span>
            </h3>
            <p className="text-xs text-zinc-400">
              Cada elemento tiene su propio título, género RD, ángulo creativo, letra, concepto audiovisual y prompt Suno/Udio.
            </p>
          </div>

          {factoryState.queue.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={exportBatchTxt}
                className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg text-xs font-bold border border-zinc-700 flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#FFD700]" />
                <span>Exportar Todo (.TXT)</span>
              </button>
              <button
                onClick={() => onUpdateConfig({ clearQueue: true })}
                className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white rounded-lg text-xs border border-zinc-800 flex items-center gap-1"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpiar Vista</span>
              </button>
            </div>
          )}
        </div>

        {factoryState.queue.length === 0 ? (
          <div className="py-12 text-center text-zinc-400 text-xs font-mono space-y-2">
            <RefreshCw className="w-6 h-6 text-[#FFD700] animate-spin mx-auto" />
            <div>Iniciando primer lote creativo 10x con tendencias en vivo...</div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {factoryState.queue.map((item) => {
              const isPublished = item.publishedToChannel || publishedIds[item.id];
              const isSaved = savedIds[item.id];
              return (
                <div
                  key={item.id}
                  className="p-4 bg-[#161616] border border-zinc-800 hover:border-[#FFD700]/45 rounded-xl space-y-2.5 text-xs flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="px-2 py-0.5 rounded bg-[#FFD700] text-black font-black font-mono text-[10px] shrink-0">
                          #{item.batchNum}
                        </span>
                        <span className="text-[#FFD700] font-mono text-[11px] truncate">
                          {item.format === 'series'
                            ? 'SERIE'
                            : item.format === 'movie'
                            ? 'CINE / DOC'
                            : item.format === 'music_video'
                            ? 'VIDEOCLIP'
                            : 'MÚSICA'}
                          {' · '}
                          {item.genero}
                        </span>
                      </div>
                      <span className="text-zinc-500 font-mono text-[11px]">{item.timestamp}</span>
                    </div>

                    <h4 className="text-sm font-black text-white leading-snug">{item.title}</h4>

                    <div className="text-[11px] text-zinc-400">
                      <span className="text-zinc-500 font-mono">Tema Base:</span> {item.temaBase}
                    </div>

                    <div className="p-2.5 rounded-lg bg-[#0D0D0D] border border-zinc-800/80 text-zinc-200 italic">
                      &ldquo;{item.hook}&rdquo;
                    </div>

                    <div className="text-[11px] text-zinc-400">
                      <span className="text-[#FFD700] font-mono font-bold">Visual:</span> {item.visualConcept}
                    </div>

                    <div className="flex items-center gap-2 font-mono text-[11px] text-zinc-400">
                      <span>{item.bpm} BPM</span>
                      <span>·</span>
                      <span className="text-emerald-400">{item.tonalidad}</span>
                      <span>·</span>
                      <span className="truncate text-zinc-500">{item.trendTopic}</span>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-zinc-800/80 flex flex-wrap items-center gap-1.5">
                    <button
                      onClick={() => copyText(item.promptSuno, `p-${item.id}`)}
                      className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-lg text-[11px] font-bold flex items-center gap-1"
                    >
                      {copiedKey === `p-${item.id}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === `p-${item.id}` ? 'Prompt OK' : 'Prompt'}</span>
                    </button>

                    <button
                      onClick={() => copyText(item.lyrics, `l-${item.id}`)}
                      className="px-2.5 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 rounded-lg text-[11px] font-bold flex items-center gap-1"
                    >
                      {copiedKey === `l-${item.id}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedKey === `l-${item.id}` ? 'Letra OK' : 'Letra'}</span>
                    </button>

                    <button
                      onClick={async () => {
                        await onPublishItemToChannel(item);
                        setPublishedIds((prev) => ({ ...prev, [item.id]: true }));
                      }}
                      disabled={isPublished}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                        isPublished
                          ? 'bg-emerald-900/60 text-emerald-300 border border-emerald-700/50'
                          : 'bg-[#FFD700] hover:bg-[#FFE566] text-black font-black'
                      }`}
                    >
                      {isPublished ? <Check className="w-3 h-3" /> : <Send className="w-3 h-3" />}
                      <span>{isPublished ? 'En Canal TV' : 'Lanzar a TV'}</span>
                    </button>

                    <button
                      onClick={async () => {
                        await onSaveItemToProjects(item);
                        setSavedIds((prev) => ({ ...prev, [item.id]: true }));
                      }}
                      className={`ml-auto px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                        isSaved ? 'bg-emerald-700 text-white' : 'bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[#FFD700]'
                      }`}
                    >
                      <Save className="w-3 h-3" />
                      <span>{isSaved ? 'Guardado' : 'Guardar'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
