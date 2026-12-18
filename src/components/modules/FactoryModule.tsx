import React, { useState, useEffect, useCallback } from 'react';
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
  Award,
  ShieldCheck,
  FileText,
  Music,
} from 'lucide-react';
import { GENEROS_RD, GENEROS_MUNDIALES, ALL_GENRES, SUPPORTED_LANGUAGES } from '../../data/genres';
import { ArchiveRecord, FactoryProductionItem, FactoryState, TrendTopic } from '../../types';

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
  onSyncAllData?: () => Promise<void>;
}

const AWARD_CATEGORIES = [
  'Latin Grammy · Composición Internacional',
  'Premio Soberano · Producción del Año RD',
  'Billboard Global · Crossover Mundial',
  'Festival Internacional · Banda Sonora 48kHz',
];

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
  onSyncAllData,
}) => {
  const [temaDraft, setTemaDraft] = useState(factoryState.currentTemaBase);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [publishedIds, setPublishedIds] = useState<Record<string, boolean>>({});
  const [archivedIds, setArchivedIds] = useState<Record<string, boolean>>({});

  // Award Hit 100/100 Producer state
  const [awardLanguage, setAwardLanguage] = useState<string>('es');
  const [awardGenre, setAwardGenre] = useState<string>('');
  const [awardCategory, setAwardCategory] = useState<string>(AWARD_CATEGORIES[0]);
  const [awardCustomIdea, setAwardCustomIdea] = useState<string>('');
  const [isProducingAward, setIsProducingAward] = useState<boolean>(false);
  const [lastAwardResult, setLastAwardResult] = useState<{
    title: string;
    genre: string;
    isrcCode: string;
    mp3Url: string;
    wavUrl: string;
    certificateUrl?: string;
    webhooksSent: number;
  } | null>(null);

  // Permanent Record Archive Vault
  const [archiveList, setArchiveList] = useState<ArchiveRecord[]>([]);
  const [loadingArchive, setLoadingArchive] = useState<boolean>(false);

  const loadArchive = useCallback(async () => {
    setLoadingArchive(true);
    try {
      const res = await fetch('/api/archive/list');
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.archive)) {
          setArchiveList(data.archive);
        }
      }
    } catch {
      // ignore offline
    } finally {
      setLoadingArchive(false);
    }
  }, []);

  useEffect(() => {
    loadArchive();
  }, [loadArchive, factoryState.cycleCount]);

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

  const handleProduceAwardHit = async () => {
    if (isProducingAward) return;
    setIsProducingAward(true);
    try {
      const res = await fetch('/api/factory/produce-award-hit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          genero: awardGenre,
          language: awardLanguage,
          awardCategory,
          customIdea: awardCustomIdea,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setLastAwardResult({
          title: data.production?.title || 'Obra Maestra BASA',
          genre: data.production?.genre || awardGenre || 'Internacional',
          isrcCode: data.archiveRecord?.isrcCode || data.production?.isrcCode || 'DO-BASA-26',
          mp3Url: data.masterAudioUrl,
          wavUrl: data.masterWavUrl,
          certificateUrl: data.archiveRecord?.certificateUrl,
          webhooksSent: data.webhooksSent || 0,
        });
        await loadArchive();
        if (onSyncAllData) await onSyncAllData();
      }
    } catch {
      // ignore transient error
    } finally {
      setIsProducingAward(false);
    }
  };

  const handleArchiveQueueItem = async (item: FactoryProductionItem) => {
    try {
      let mp3Url = item.masterAudioUrl || '';
      let wavUrl = item.masterWavUrl || '';

      // If item doesn't yet have a rendered 48kHz audio master, render one before archiving permanently
      if (!mp3Url) {
        const gInfo = ALL_GENRES[item.genero] || GENEROS_RD['Dembow Dominicano'];
        const renderRes = await fetch('/api/suno-studio/render-master', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            titulo: item.title,
            genero: item.genero,
            language: item.language || 'es',
            bpm: String(item.bpm).split('-')[0],
            synthPreset: gInfo.preset,
            letra: item.lyrics,
            djIntroScript: `BASA AUDIO VISIÓN INTERNACIONAL. Lic. Pedro Baldera, El Forense de la Música. ${item.title}.`,
            saveToArchive: true,
            trendTopic: item.trendTopic,
            temaBase: item.temaBase,
            sunoPrompt: item.promptSuno,
            awardCategory: item.awardCategory || AWARD_CATEGORIES[0],
          }),
        });
        const rData = await renderRes.json();
        if (rData.success) {
          setArchivedIds((prev) => ({ ...prev, [item.id]: true }));
          await loadArchive();
          return;
        }
      } else {
        const res = await fetch('/api/archive/save', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: item.title,
            genre: item.genero,
            language: item.language || 'es',
            bpm: item.bpm,
            key: item.tonalidad,
            trendTopic: item.trendTopic,
            temaBase: item.temaBase,
            lyrics: item.lyrics,
            sunoPrompt: item.promptSuno,
            awardCategory: item.awardCategory || AWARD_CATEGORIES[0],
            masterAudioUrl: mp3Url,
            masterWavUrl: wavUrl,
          }),
        });
        if (res.ok) {
          setArchivedIds((prev) => ({ ...prev, [item.id]: true }));
          await loadArchive();
        }
      }
    } catch {
      // ignore
    }
  };

  const exportBatchTxt = () => {
    const content = factoryState.queue
      .map(
        (item) => `[#${item.batchNum} · ${item.title} · ${item.genero} · ${item.timestamp}]
AUTOR: ${item.authorCredit || 'Lic. Pedro Baldera · El Forense de la Música'}
ESTUDIO: ${item.studioBrand || 'BASA AUDIO VISIÓN INTERNACIONAL'}
ISRC: ${item.isrcCode || 'DO-BASA-26'} | PREMIO: ${item.awardCategory || 'Composición Internacional'}
TENDENCIA: ${item.trendTopic}
TEMA BASE: ${item.temaBase}
TEMPO: ${item.bpm} | TONALIDAD: ${item.tonalidad}
HOOK: ${item.hook}
CONCEPTO VISUAL: ${item.visualConcept}
LETRA:
${item.lyrics}
PROMPT SUNO/LYRIA:
${item.promptSuno}
\n----------------------------------------------------\n`
      )
      .join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `basa_internacional_10x_${Date.now()}.txt`;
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
            {' · '}Lic. Pedro Baldera · El Forense de la Música
          </div>
          <h2 className="text-2xl font-black text-white font-display flex items-center gap-2.5">
            <Cog className={`w-6 h-6 text-[#FFD700] ${factoryState.active ? 'animate-spin' : ''}`} />
            <span>Fábrica Autónoma 24/7 · BASA AUDIO VISIÓN INTERNACIONAL</span>
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400">
            Rastrea tendencias de RD y el mundo en vivo, compone 10 obras internacionales únicas por ciclo en 35 géneros, renderiza masters 48 kHz con voz, guarda copias récord permanentes con ISRC y transmite automáticamente a todas tus redes conectadas.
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

      {/* 1-Click International Award Master Hit Producer + Permanent Vault */}
      <div className="bg-[#121212] border border-[#FFD700]/45 rounded-2xl p-5 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
          <div>
            <div className="text-xs font-mono text-[#FFD700] flex items-center gap-1.5">
              <Award className="w-4 h-4" />
              <span>COMPOSICIÓN INTERNACIONAL DE PREMIO · COPIA RÉCORD + MASTER 48 kHz + ISRC</span>
            </div>
            <h3 className="text-lg font-black text-white mt-0.5">
              Autoría Oficial: Lic. Pedro Baldera (El Forense de la Música) · BASA AUDIO VISIÓN INTERNACIONAL
            </h3>
          </div>
          <span className="text-xs font-mono text-emerald-400">
            {archiveList.length} Copias Récord Protegidas en Bóveda
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
          <div className="md:col-span-3 space-y-1">
            <label className="block font-mono text-zinc-400">Género (35 RD + Mundial):</label>
            <select
              value={awardGenre}
              onChange={(e) => setAwardGenre(e.target.value)}
              className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-white focus:border-[#FFD700] focus:outline-none"
            >
              <option value="">Automático según Tendencia en Vivo</option>
              <optgroup label="🇩🇴 República Dominicana (23)">
                {Object.keys(GENEROS_RD).map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </optgroup>
              <optgroup label="🌍 Géneros Mundiales (12)">
                {Object.keys(GENEROS_MUNDIALES).map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="md:col-span-2 space-y-1">
            <label className="block font-mono text-zinc-400">Idioma de Producción:</label>
            <select
              value={awardLanguage}
              onChange={(e) => setAwardLanguage(e.target.value)}
              className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-white focus:border-[#FFD700] focus:outline-none"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3 space-y-1">
            <label className="block font-mono text-zinc-400">Certamen / Meta de Premio:</label>
            <select
              value={awardCategory}
              onChange={(e) => setAwardCategory(e.target.value)}
              className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-white focus:border-[#FFD700] focus:outline-none"
            >
              {AWARD_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          <div className="md:col-span-4 space-y-1">
            <label className="block font-mono text-zinc-400">Temática o Título Opcional (vacío = Tendencia Full):</label>
            <input
              type="text"
              value={awardCustomIdea}
              onChange={(e) => setAwardCustomIdea(e.target.value)}
              placeholder="Ej: Del Barrio al Latin Grammy (vacío usa tendencia en vivo)"
              className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-white focus:border-[#FFD700] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={handleProduceAwardHit}
            disabled={isProducingAward}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FFD700] to-amber-500 hover:brightness-110 text-black text-xs font-black flex items-center gap-2 shadow-[0_0_24px_rgba(255,215,0,0.3)] disabled:opacity-50"
          >
            {isProducingAward ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Award className="w-4 h-4" />}
            <span>
              {isProducingAward
                ? 'Componiendo, Masterizando Voz + Banda 48kHz y Guardando Copia Récord...'
                : 'Crear Hit Internacional 10/10 + Guardar Copia Récord (48 kHz Voz + Banda)'}
            </span>
          </button>

          {lastAwardResult && (
            <div className="flex flex-wrap items-center gap-3 bg-[#0D0D0D] border border-emerald-700/60 rounded-xl px-3.5 py-2 text-xs">
              <div className="font-bold text-emerald-300">
                ✓ {lastAwardResult.title} · <span className="font-mono text-[#FFD700]">{lastAwardResult.isrcCode}</span>
              </div>
              {lastAwardResult.mp3Url && (
                <audio controls src={lastAwardResult.mp3Url} className="h-8 max-w-[230px]" />
              )}
              {lastAwardResult.certificateUrl && (
                <a
                  href={lastAwardResult.certificateUrl}
                  download
                  className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[#FFD700] font-bold flex items-center gap-1"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Certificado</span>
                </a>
              )}
            </div>
          )}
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
              {factoryState.trends.slice(0, 12).map((trend) => {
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
              MOTOR DE GÉNEROS (23 RD + 12 MUNDIALES):
            </label>
            <select
              value={factoryState.generoFocus}
              onChange={(e) => onUpdateConfig({ generoFocus: e.target.value })}
              className="w-full bg-[#181818] border border-zinc-700 text-[#FFD700] rounded-lg p-2.5 text-xs font-bold focus:outline-none focus:border-[#FFD700]"
            >
              <option value="AUTOMATICO (Todos los Géneros RD + Mundiales)">
                AUTOMÁTICO · Todos los 35 Géneros (RD + Mundiales)
              </option>
              <optgroup label="🇩🇴 República Dominicana (23)">
                {Object.keys(GENEROS_RD).map((g) => (
                  <option key={g} value={g}>Enfoque: {g}</option>
                ))}
              </optgroup>
              <optgroup label="🌍 Géneros Mundiales (12)">
                {Object.keys(GENEROS_MUNDIALES).map((g) => (
                  <option key={g} value={g}>Enfoque: {g}</option>
                ))}
              </optgroup>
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
              <div className="font-bold text-white">Auto-Publicar Canal &amp; Redes</div>
              <div className="text-[11px] text-zinc-400">Canal TV, Bóveda Récord y Webhooks</div>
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
              Autoría oficial: Lic. Pedro Baldera · El Forense de la Música | BASA AUDIO VISIÓN INTERNACIONAL.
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
              const isArchived = archivedIds[item.id] || Boolean(item.masterAudioUrl);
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
                      <span className="text-zinc-400 font-mono text-[10px]">
                        {item.isrcCode || item.timestamp}
                      </span>
                    </div>

                    <h4 className="text-sm font-black text-white leading-snug">{item.title}</h4>

                    <div className="text-[11px] text-zinc-400">
                      <span className="text-zinc-500 font-mono">Tema Base:</span> {item.temaBase}
                    </div>

                    <div className="p-2.5 rounded-lg bg-[#0D0D0D] border border-zinc-800/80 text-zinc-200 italic">
                      &ldquo;{item.hook}&rdquo;
                    </div>

                    {item.masterAudioUrl && (
                      <div className="p-2 rounded-lg bg-[#0B0F0D] border border-emerald-800/60 space-y-1.5">
                        <div className="flex items-center justify-between text-[10px] font-mono text-emerald-400">
                          <span>MASTER 48 kHz STEREO LISTO</span>
                          <div className="flex items-center gap-2">
                            <a href={item.masterAudioUrl} download className="hover:underline">MP3 320k</a>
                            {item.masterWavUrl && (
                              <a href={item.masterWavUrl} download className="hover:underline">WAV 48kHz</a>
                            )}
                          </div>
                        </div>
                        <audio controls src={item.masterAudioUrl} className="w-full h-8" />
                      </div>
                    )}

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
                      onClick={() => handleArchiveQueueItem(item)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 ${
                        isArchived
                          ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-700/60'
                          : 'bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-amber-300'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      <span>{isArchived ? 'En Bóveda 48k' : 'Copia Récord'}</span>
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

      {/* Permanent Record Archive Vault & Copyright Certificates */}
      <div className="bg-[#121212] border border-[#FFD700]/30 rounded-2xl p-5 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#FFD700]" />
              <span>Bóveda Permanente de Copias Récord &amp; Certificados ISRC ({archiveList.length})</span>
            </h3>
            <p className="text-xs text-zinc-400">
              Respaldo oficial en disco de masters 48 kHz (.MP3 320 kbps + .WAV PCM) y certificados de autoría a nombre de Lic. Pedro Baldera (El Forense de la Música) · BASA AUDIO VISIÓN INTERNACIONAL.
            </p>
          </div>
          <button
            onClick={loadArchive}
            disabled={loadingArchive}
            className="px-3 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-lg text-xs font-bold text-[#FFD700] flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingArchive ? 'animate-spin' : ''}`} />
            <span>Actualizar Bóveda</span>
          </button>
        </div>

        {archiveList.length === 0 ? (
          <div className="py-8 text-center text-xs text-zinc-500 font-mono">
            Aún no hay copias en bóveda. Pulsa &ldquo;Crear Hit Internacional 10/10&rdquo; o &ldquo;Copia Récord&rdquo; en cualquier producción.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {archiveList.slice(0, 12).map((rec) => (
              <div
                key={rec.id}
                className="p-3.5 rounded-xl bg-[#0D0D0D] border border-zinc-800 hover:border-[#FFD700]/40 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#FFD700]/15 text-[#FFD700] border border-[#FFD700]/40 font-bold">
                    {rec.isrcCode}
                  </span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {rec.bpm} BPM · {rec.key} · {rec.language?.toUpperCase()}
                  </span>
                </div>

                <div className="font-black text-white text-sm flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-[#FFD700] shrink-0" />
                  <span className="truncate">{rec.title}</span>
                </div>

                <div className="text-[11px] text-zinc-400">
                  {rec.genre} · <span className="text-[#FFD700]">{rec.awardCategory}</span>
                </div>
                <div className="text-[10px] font-mono text-zinc-500">
                  {rec.authorCredit} · {rec.studioBrand}
                </div>

                {rec.masterMp3Url && (
                  <audio controls src={rec.masterMp3Url} className="w-full h-8 pt-1" />
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {rec.masterMp3Url && (
                    <a
                      href={rec.masterMp3Url}
                      download
                      className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-white font-bold flex items-center gap-1 text-[11px]"
                    >
                      <Download className="w-3 h-3 text-[#FFD700]" />
                      <span>MP3 320k</span>
                    </a>
                  )}
                  {rec.masterWavUrl && (
                    <a
                      href={rec.masterWavUrl}
                      download
                      className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-white font-bold flex items-center gap-1 text-[11px]"
                    >
                      <Download className="w-3 h-3 text-emerald-400" />
                      <span>WAV 48kHz</span>
                    </a>
                  )}
                  {rec.certificateUrl && (
                    <a
                      href={rec.certificateUrl}
                      download
                      className="ml-auto px-2.5 py-1 rounded bg-[#FFD700] hover:bg-[#FFE566] text-black font-black flex items-center gap-1 text-[11px]"
                    >
                      <FileText className="w-3 h-3" />
                      <span>Certificado Autoría (.TXT)</span>
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
