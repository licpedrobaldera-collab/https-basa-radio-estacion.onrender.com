import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  Download,
  FileArchive,
  Film,
  Mic,
  Music,
  Play,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  CheckCircle2,
  Zap,
} from 'lucide-react';

interface MirrorEngineInfo {
  id: string;
  name: string;
  category: 'musica' | 'voz_libre' | 'guion_ia' | 'imagen_ia' | 'video_8k' | 'inteligencia_radar';
  priority: number;
  status: 'ONLINE' | 'STANDBY' | 'CONFIGURABLE';
  latencyMs: number | null;
  isFree: boolean;
  mirrorRole: string;
  endpointHint: string;
  lastCheckedAt: string;
  detail: string;
}

interface MirrorTraceStep {
  stage: string;
  engineUsed: string;
  fallbackUsed: boolean;
  status: 'ok' | 'mirrored' | 'fallback';
  detail: string;
  elapsedMs: number;
}

interface MirrorJob {
  id: string;
  title: string;
  topic: string;
  genre: string;
  language: string;
  voiceStyle: string;
  format: string;
  aspectRatio: '16:9' | '9:16';
  studioLine: 'A' | 'B';
  bpm: number;
  musicalKey: string;
  durationSec: number;
  lufsIntegrated: number;
  hasFullVocals: boolean;
  vocalSectionsCount: number;
  lyrics: string;
  scriptText: string;
  mp3Url: string;
  instUrl: string;
  videoUrl: string;
  posterUrl: string;
  export8kUrl: string;
  exportZipUrl: string;
  enginesTrace: MirrorTraceStep[];
  createdAt: string;
}

interface AdoptedNovelty {
  id: string;
  source: string;
  kind: 'musica' | 'ia_herramienta' | 'video_cine';
  title: string;
  summary: string;
  suggestedFormat: string;
  externalUrl: string;
  adoptedAt: string;
}

interface AutoConfig {
  autoAdoptEnabled: boolean;
  autoProduceEnabled: boolean;
  intervalSec: number;
  studioLine: 'A' | 'B';
}

const CATEGORY_LABEL: Record<MirrorEngineInfo['category'], string> = {
  musica: 'Música Real',
  voz_libre: 'Voz Libre',
  guion_ia: 'Letras & Guion',
  imagen_ia: 'Imagen / Arte',
  video_8k: 'Video / Cine 8K',
  inteligencia_radar: 'Radar & Novedades',
};

export const MultiAiMirrorModule: React.FC<{ onNotify?: (msg: string) => void }> = ({ onNotify }) => {
  const [engines, setEngines] = useState<MirrorEngineInfo[]>([]);
  const [jobs, setJobs] = useState<MirrorJob[]>([]);
  const [genres, setGenres] = useState<string[]>(['Dembow Dominicano', 'Bachata Tradicional', 'Merengue Clásico', 'Salsa Dominicana', 'Pop Internacional']);
  const [languages, setLanguages] = useState<{ code: string; label: string }[]>([{ code: 'es', label: 'Español' }, { code: 'en', label: 'English' }]);
  const [voiceStyles, setVoiceStyles] = useState<string[]>([
    'Masculina Juvenil',
    'Femenina Melódica',
    'Urbana RD / Flow Callejero',
    'Coro Gospel / Tropical',
    'Infantil Alegre',
    'Solo Instrumental',
  ]);
  const [lastProbeAt, setLastProbeAt] = useState<string>('');
  const [totalCompleted, setTotalCompleted] = useState<number>(0);
  const [totalAdopted, setTotalAdopted] = useState<number>(0);
  const [adoptedNovelties, setAdoptedNovelties] = useState<AdoptedNovelty[]>([]);
  const [autoConfig, setAutoConfig] = useState<AutoConfig>({
    autoAdoptEnabled: true,
    autoProduceEnabled: true,
    intervalSec: 240,
    studioLine: 'B',
  });

  const [isProbing, setIsProbing] = useState(false);
  const [isAdopting, setIsAdopting] = useState(false);
  const [isProducing, setIsProducing] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [playInstrumental, setPlayInstrumental] = useState(false);

  // Composer Form
  const [topic, setTopic] = useState('Una historia real de superación, ritmo caribeño y conquista global');
  const [genre, setGenre] = useState('Bachata Moderna / Urbana');
  const [language, setLanguage] = useState('es');
  const [voiceStyle, setVoiceStyle] = useState('Masculina Juvenil');
  const [format, setFormat] = useState<'cancion_48k' | 'videoclip_hd_8k' | 'serie_8k' | 'pelicula_8k' | 'suite_completa'>('suite_completa');
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [studioLine, setStudioLine] = useState<'A' | 'B'>('A');
  const [durationSec, setDurationSec] = useState(28);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/orchestrator/status');
      const data = await res.json();
      if (data.success) {
        setEngines(data.engines || []);
        setJobs(data.jobs || []);
        setLastProbeAt(data.lastProbeAt || '');
        setTotalCompleted(data.totalCompleted || 0);
        setTotalAdopted(data.totalAdopted || 0);
        setAdoptedNovelties(data.adoptedNovelties || []);
        if (data.autoConfig) setAutoConfig(data.autoConfig);
        if (Array.isArray(data.genres) && data.genres.length > 0) {
          setGenres(data.genres);
          setGenre((cur) => (data.genres.includes(cur) ? cur : data.genres[0]));
        }
        if (Array.isArray(data.languages) && data.languages.length > 0) setLanguages(data.languages);
        if (Array.isArray(data.voiceStyles) && data.voiceStyles.length > 0) setVoiceStyles(data.voiceStyles);
        if (data.jobs?.[0]?.id) setSelectedJobId((cur) => cur || data.jobs[0].id);
      }
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleProbeAll = async () => {
    setIsProbing(true);
    try {
      const res = await fetch('/api/orchestrator/probe', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setEngines(data.engines || []);
        setLastProbeAt(data.lastProbeAt || '');
        onNotify?.('✓ Sondeo en vivo completado en todos los motores IA');
      }
    } finally {
      setIsProbing(false);
    }
  };

  const handleAdoptScan = async () => {
    setIsAdopting(true);
    try {
      const res = await fetch('/api/orchestrator/adopt-scan', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setAdoptedNovelties(data.adoptedNovelties || []);
        setTotalAdopted(data.totalAdopted || 0);
        onNotify?.(`✓ ${data.freshCount} novedades detectadas y adoptadas (música, IA y cine libre)`);
      }
    } finally {
      setIsAdopting(false);
    }
  };

  const handleAdoptAndProduce = async (noveltyId?: string) => {
    if (isProducing) return;
    setIsProducing(true);
    try {
      const res = await fetch('/api/orchestrator/adopt-produce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ noveltyId }),
      });
      const data = await res.json();
      if (data.success && data.job) {
        setJobs((prev) => [data.job, ...prev]);
        setSelectedJobId(data.job.id);
        setTotalCompleted(data.totalCompleted || totalCompleted + 1);
        onNotify?.(`✓ Auto-creada y publicada "${data.job.title}" desde novedad adoptada`);
      } else {
        onNotify?.(`⚠ ${data.error || 'Espera unos segundos'}`);
      }
    } finally {
      setIsProducing(false);
    }
  };

  const handleToggleAuto = async () => {
    try {
      const res = await fetch('/api/orchestrator/auto-config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ autoAdoptEnabled: !autoConfig.autoAdoptEnabled }),
      });
      const data = await res.json();
      if (data.success && data.autoConfig) {
        setAutoConfig(data.autoConfig);
        onNotify?.(`Auto-Adopción 24/7: ${data.autoConfig.autoAdoptEnabled ? 'ACTIVA' : 'PAUSADA'}`);
      }
    } catch {
      // ignore
    }
  };

  const handleProduceMaster = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || isProducing) return;
    setIsProducing(true);
    try {
      const res = await fetch('/api/orchestrator/produce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: topic.trim(),
          genre,
          language,
          voiceStyle,
          format,
          aspectRatio,
          studioLine,
          durationSec,
        }),
      });
      const data = await res.json();
      if (data.success && data.job) {
        setJobs((prev) => [data.job, ...prev]);
        setSelectedJobId(data.job.id);
        setTotalCompleted(data.totalCompleted || totalCompleted + 1);
        setPlayInstrumental(false);
        onNotify?.(`✓ Producción "${data.job.title}" lista y lanzada al aire en Estudio ${studioLine}`);
      } else {
        onNotify?.(`⚠ ${data.error || 'Error produciendo tema espejo'}`);
      }
    } finally {
      setIsProducing(false);
    }
  };

  const activeJob = jobs.find((j) => j.id === selectedJobId) || jobs[0] || null;
  const onlineCount = engines.filter((e) => e.status === 'ONLINE').length;

  return (
    <div className="bg-[#090b0e] text-slate-100 rounded-2xl border border-[#48e1eb]/30 p-4 sm:p-6 space-y-6 shadow-2xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <Cpu className="w-6 h-6 text-[#48e1eb]" />
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white font-display">
              ORQUESTADOR <span className="text-[#FFD700]">ESPEJO MULTI-IA</span> · CERO ERROR
            </h1>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Música real 48 kHz con ritmo humano, voz libre multi-sección (-14 LUFS) y espejo automático para canciones, videos, series y cine 8K
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="px-3 py-1.5 rounded-lg bg-[#0f1318] border border-emerald-500/35 text-xs font-mono text-emerald-300 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            <span>{onlineCount}/{engines.length || 10} Motores ONLINE</span>
          </div>
          <button
            onClick={handleProbeAll}
            disabled={isProbing}
            className="px-3.5 py-2 rounded-lg bg-[#48e1eb] hover:bg-[#73ecf4] text-black text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isProbing ? 'animate-spin' : ''}`} />
            <span>{isProbing ? 'Sondeando IA...' : 'Sondear Todas las IA en Vivo'}</span>
          </button>
        </div>
      </div>

      {/* Live Engine Mirror Grid */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <h2 className="font-black uppercase tracking-wider text-zinc-200 flex items-center gap-2">
            <Activity className="w-4 h-4 text-[#FFD700]" />
            <span>Monitor en Vivo & Jerarquía Espejo (Gratis + Configurables)</span>
          </h2>
          {lastProbeAt && (
            <span className="font-mono text-zinc-400">
              Último sondeo real: {new Date(lastProbeAt).toLocaleTimeString()} · Completadas: {totalCompleted}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {engines.map((eng) => {
            const isOnline = eng.status === 'ONLINE';
            const isCfg = eng.status === 'CONFIGURABLE';
            return (
              <div
                key={eng.id}
                className={`rounded-xl border p-3.5 bg-[#0f1318] flex flex-col gap-1.5 ${
                  isOnline
                    ? 'border-emerald-500/40'
                    : isCfg
                    ? 'border-zinc-700/80'
                    : 'border-amber-500/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono uppercase text-[#48e1eb]">
                      {CATEGORY_LABEL[eng.category]} · P{eng.priority} {eng.isFree ? '· GRATIS' : ''}
                    </span>
                    <h3 className="text-xs font-bold text-white leading-snug">{eng.name}</h3>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 ${
                      isOnline
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : isCfg
                        ? 'bg-zinc-800 text-zinc-300'
                        : 'bg-amber-500/20 text-amber-300'
                    }`}
                  >
                    {eng.status}
                    {eng.latencyMs !== null ? ` · ${eng.latencyMs}ms` : ''}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-300">{eng.mirrorRole}</p>
                <p className="text-[10px] font-mono text-zinc-400 truncate">{eng.detail}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Autonomous Novelty Adoption & Full Content Creation */}
      <section className="bg-[#0f1318] border border-[#48e1eb]/30 rounded-xl p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#48e1eb]" />
              <span>Monitor de Novedades & Auto-Adopción Full ({totalAdopted} adoptadas)</span>
            </h2>
            <p className="text-xs text-zinc-400">
              Detecta y adopta automáticamente herramientas IA (GitHub/HuggingFace), éxitos musicales (Deezer/iTunes) y cine libre (Internet Archive) para crear música, videos, series y películas.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleToggleAuto}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                autoConfig.autoAdoptEnabled
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                  : 'bg-zinc-900 text-zinc-300 border-zinc-700'
              }`}
            >
              Auto-Adoptar {autoConfig.autoAdoptEnabled ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={handleAdoptScan}
              disabled={isAdopting}
              className="px-3 py-1.5 rounded-lg bg-[#090b0e] border border-[#48e1eb]/50 text-[#48e1eb] text-xs font-bold hover:bg-[#48e1eb]/15 disabled:opacity-50"
            >
              {isAdopting ? 'Adoptando...' : 'Escanear & Adoptar Novedades'}
            </button>
            <button
              onClick={() => handleAdoptAndProduce()}
              disabled={isProducing}
              className="px-3 py-1.5 rounded-lg bg-[#FFD700] text-black text-xs font-black hover:bg-[#FFE566] disabled:opacity-50"
            >
              {isProducing ? 'Creando...' : 'Adoptar & Crear Full'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {adoptedNovelties.slice(0, 6).map((nov) => (
            <div key={nov.id} className="rounded-lg bg-black/55 border border-zinc-800 p-3 flex flex-col justify-between gap-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-[#48e1eb] font-bold">{nov.source}</span>
                  <span className="text-emerald-300 uppercase">Adoptada</span>
                </div>
                <div className="text-xs font-bold text-white line-clamp-1">{nov.title}</div>
                <p className="text-[11px] text-zinc-400 line-clamp-2">{nov.summary}</p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  onClick={() => handleAdoptAndProduce(nov.id)}
                  disabled={isProducing}
                  className="px-2.5 py-1 rounded bg-[#48e1eb]/20 text-[#48e1eb] hover:bg-[#48e1eb]/30 text-[10px] font-bold"
                >
                  Crear ({nov.suggestedFormat.replace('_', ' ')})
                </button>
                <a
                  href={nov.externalUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[10px] font-mono text-zinc-400 hover:text-white underline"
                >
                  Fuente
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Main Master Mirror Generator */}
      <form
        onSubmit={handleProduceMaster}
        className="bg-[#0f1318] border border-[#FFD700]/35 rounded-xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <Zap className="w-5 h-5 text-[#FFD700]" />
          <h2 className="text-sm font-black uppercase tracking-wider text-white">
            Fábrica Espejo 1-Clic · Canción Real + Voz Libre + Video / Serie / Cine 8K
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <label className="text-xs text-zinc-400 block mb-1">Tema / Historia / Concepto de la Obra</label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full bg-black border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white"
              required
            />
          </div>

          <div>
            <label className="text-xs text-zinc-400 block mb-1">Género Musical Real (35 estilos)</label>
            <select
              value={genre}
              onChange={(e) => setGenre(e.target.value)}
              className="w-full bg-black border border-zinc-700 rounded-lg px-3 py-2 text-sm text-[#FFD700] font-bold"
            >
              {genres.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-zinc-400 block mb-1">Voz Libre Multi-Sección</label>
            <select
              value={voiceStyle}
              onChange={(e) => setVoiceStyle(e.target.value)}
              className="w-full bg-black border border-zinc-700 rounded-lg px-3 py-2 text-sm text-[#48e1eb] font-bold"
            >
              {voiceStyles.map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div>
            <label className="text-xs text-zinc-400 block mb-1">Idioma</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              className="w-full bg-black border border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-white"
            >
              {languages.map((l) => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs text-zinc-400 block mb-1">Formato Producción</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as any)}
              className="w-full bg-black border border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-white"
            >
              <option value="suite_completa">Suite Completa (Audio+Video+8K)</option>
              <option value="cancion_48k">Solo Canción Real 48kHz</option>
              <option value="videoclip_hd_8k">Videoclip Musical HD/8K</option>
              <option value="serie_8k">Serie 8K Pilot</option>
              <option value="pelicula_8k">Película Cine 8K</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-zinc-400 block mb-1">Aspecto</label>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as '16:9' | '9:16')}
              className="w-full bg-black border border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-white"
            >
              <option value="16:9">16:9 Cine / YouTube</option>
              <option value="9:16">9:16 Vertical / Reels</option>
            </select>
          </div>

          <div>
            <label className="text-xs text-zinc-400 block mb-1">Duración (seg)</label>
            <input
              type="number"
              min={20}
              max={48}
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="w-full bg-black border border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-white"
            />
          </div>

          <div>
            <label className="text-xs text-zinc-400 block mb-1">Lanzar al Aire en</label>
            <select
              value={studioLine}
              onChange={(e) => setStudioLine(e.target.value as 'A' | 'B')}
              className="w-full bg-black border border-zinc-700 rounded-lg px-2.5 py-2 text-xs text-[#FFD700] font-bold"
            >
              <option value="A">Estudio A (Principal)</option>
              <option value="B">Estudio B (Hollywood 8K)</option>
            </select>
          </div>
        </div>

        <button
          type="submit"
          disabled={isProducing}
          className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#FFD700] hover:bg-[#FFE566] text-black font-black text-sm flex items-center justify-center gap-2 disabled:opacity-50"
        >
          <Sparkles className={`w-4 h-4 ${isProducing ? 'animate-spin' : ''}`} />
          <span>
            {isProducing
              ? 'Orquestando Letra + Música Real 48kHz + Voz Libre + Video...'
              : 'Generar Producción Maestra Espejo (0 Error)'}
          </span>
        </button>
      </form>

      {/* Active Result + History */}
      {activeJob && (
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-[#0f1318] border border-zinc-800 rounded-xl p-4 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono text-[#48e1eb] uppercase">
                  {activeJob.genre} · {activeJob.bpm} BPM · {activeJob.musicalKey} · -14 LUFS
                </span>
                <h3 className="text-lg font-black text-[#FFD700]">{activeJob.title}</h3>
                <p className="text-xs text-zinc-400">
                  Voz Libre: {activeJob.voiceStyle} ({activeJob.vocalSectionsCount} secciones sincronizadas) · Emitida en Estudio {activeJob.studioLine}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setPlayInstrumental(false)}
                  className={`px-2.5 py-1 rounded text-xs font-bold ${
                    !playInstrumental ? 'bg-[#48e1eb] text-black' : 'bg-zinc-900 text-zinc-300'
                  }`}
                >
                  <Mic className="w-3 h-3 inline mr-1" />Voz + Pista
                </button>
                <button
                  onClick={() => setPlayInstrumental(true)}
                  className={`px-2.5 py-1 rounded text-xs font-bold ${
                    playInstrumental ? 'bg-[#FFD700] text-black' : 'bg-zinc-900 text-zinc-300'
                  }`}
                >
                  <Music className="w-3 h-3 inline mr-1" />Instrumental
                </button>
              </div>
            </div>

            {activeJob.videoUrl && !playInstrumental ? (
              <video
                key={activeJob.videoUrl}
                src={activeJob.videoUrl}
                poster={activeJob.posterUrl}
                controls
                className="w-full rounded-xl bg-black border border-zinc-800 max-h-72 object-contain"
              />
            ) : (
              <div className="flex flex-col sm:flex-row gap-4 items-center bg-black/70 border border-zinc-800 rounded-xl p-3">
                <img
                  src={activeJob.posterUrl}
                  alt={activeJob.title}
                  className="w-36 h-24 object-cover rounded-lg border border-zinc-700 shrink-0"
                />
                <div className="flex-1 w-full space-y-2">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <Play className="w-3.5 h-3.5 text-[#48e1eb]" />
                    <span>{playInstrumental ? 'Pista Instrumental 48kHz Real' : 'Máster Completo con Voz Libre'}</span>
                  </div>
                  <audio
                    key={playInstrumental ? activeJob.instUrl : activeJob.mp3Url}
                    src={playInstrumental ? activeJob.instUrl : activeJob.mp3Url}
                    controls
                    className="w-full h-9"
                  />
                </div>
              </div>
            )}

            {/* Download Bar */}
            <div className="flex flex-wrap gap-2">
              <a
                href={`/api/orchestrator/export/${activeJob.id}?format=mp3`}
                className="px-3 py-1.5 rounded-lg bg-[#48e1eb] text-black text-xs font-black flex items-center gap-1"
              >
                <Download className="w-3.5 h-3.5" />
                <span>MP3 48kHz</span>
              </a>
              <a
                href={`/api/orchestrator/export/${activeJob.id}?format=inst`}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold"
              >
                Instrumental MP3
              </a>
              {activeJob.videoUrl && (
                <a
                  href={`/api/orchestrator/export/${activeJob.id}?format=mp4`}
                  className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold flex items-center gap-1"
                >
                  <Film className="w-3.5 h-3.5 text-[#48e1eb]" />
                  <span>Video HD MP4</span>
                </a>
              )}
              <a
                href={activeJob.export8kUrl}
                className="px-3 py-1.5 rounded-lg bg-[#FFD700] text-black text-xs font-black"
              >
                Escalar 8K UHD (7680×4320)
              </a>
              <a
                href={activeJob.exportZipUrl}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[#FFD700] text-xs font-bold flex items-center gap-1"
              >
                <FileArchive className="w-3.5 h-3.5" />
                <span>Paquete .ZIP</span>
              </a>
            </div>

            {/* Real Execution Trace */}
            <div className="bg-black/60 border border-zinc-800 rounded-lg p-3 space-y-1.5">
              <div className="text-[11px] font-mono uppercase text-zinc-400">
                Traza Real de Motores Espejo (Fallback Cero Error):
              </div>
              {activeJob.enginesTrace.map((step, i) => (
                <div key={i} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${
                        step.status === 'ok'
                          ? 'text-emerald-400'
                          : step.status === 'mirrored'
                          ? 'text-[#48e1eb]'
                          : 'text-amber-400'
                      }`}
                    />
                    <span className="font-bold text-white">{step.stage}:</span>
                    <span className="text-zinc-300">{step.engineUsed}</span>
                  </div>
                  <span className="text-[10px] font-mono text-zinc-400">
                    {step.detail} · {step.elapsedMs}ms
                  </span>
                </div>
              ))}
            </div>

            <pre className="bg-black/70 border border-zinc-800 rounded-lg p-3 text-xs text-zinc-200 whitespace-pre-wrap max-h-52 overflow-y-auto font-sans">
              {activeJob.lyrics}
            </pre>
          </div>

          {/* History list */}
          <div className="bg-[#0f1318] border border-zinc-800 rounded-xl p-4 space-y-2.5 max-h-[600px] overflow-y-auto">
            <h3 className="text-xs font-black uppercase tracking-wider text-zinc-300">
              Historial de Producciones Espejo ({jobs.length})
            </h3>
            {jobs.map((j) => (
              <button
                key={j.id}
                onClick={() => setSelectedJobId(j.id)}
                className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                  j.id === activeJob.id
                    ? 'border-[#FFD700] bg-[#FFD700]/10'
                    : 'border-zinc-800 bg-black/50 hover:border-zinc-700'
                }`}
              >
                <div className="text-xs font-bold text-white truncate">{j.title}</div>
                <div className="text-[10px] text-zinc-400 mt-0.5">
                  {j.genre} · {j.vocalSectionsCount} sec. voz · Estudio {j.studioLine}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
