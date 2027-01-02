import React, { useCallback, useEffect, useState } from 'react';
import { Award, HardDrive, Pause, Play, Radio, RefreshCw, ShieldCheck, Trophy } from 'lucide-react';

interface RankedItem {
  rank: number;
  id: string;
  title: string;
  type: string;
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

interface HistoryItem {
  id: string;
  kind: string;
  title: string;
  status: 'completed' | 'recovered' | 'pending';
  note: string;
  time: string;
}

interface FactoryConfig {
  enabled: boolean;
  intervalSec: number;
  mode: 'balanced' | 'series_focus' | 'cinema_8cam_focus';
  autoPruneDisk: boolean;
  autoPromoteTopRank: boolean;
}

export const Factory247Panel: React.FC<{
  onNotify?: (msg: string) => void;
  onChannelUpdated?: () => void;
}> = ({ onNotify, onChannelUpdated }) => {
  const [config, setConfig] = useState<FactoryConfig>({
    enabled: true,
    intervalSec: 300,
    mode: 'balanced',
    autoPruneDisk: true,
    autoPromoteTopRank: true,
  });
  const [ranking, setRanking] = useState<RankedItem[]>([]);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [meta, setMeta] = useState({
    cyclesCompleted: 0,
    totalSeriesPublished: 0,
    totalMoviesPublished: 0,
    totalHealsAndAbsorbs: 0,
    totalRecoveredOffline: 0,
    lastHeartbeatAt: '',
    lastCycleSummary: '',
    dataDirMb: 0,
  });
  const [busy, setBusy] = useState(false);

  const applyState = useCallback((d: any) => {
    if (d.config) setConfig(d.config);
    setRanking(d.rankingTop10 || []);
    setHistory(d.history || []);
    setMeta({
      cyclesCompleted: d.cyclesCompleted || 0,
      totalSeriesPublished: d.totalSeriesPublished || 0,
      totalMoviesPublished: d.totalMoviesPublished || 0,
      totalHealsAndAbsorbs: d.totalHealsAndAbsorbs || 0,
      totalRecoveredOffline: d.totalRecoveredOffline || 0,
      lastHeartbeatAt: d.lastHeartbeatAt || '',
      lastCycleSummary: d.lastCycleSummary || '',
      dataDirMb: d.dataDirMb || 0,
    });
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/factory-247/status');
      const data = await res.json();
      if (data.success) applyState(data);
    } catch {
      // silent retry
    }
  }, [applyState]);

  useEffect(() => {
    loadStatus();
    const t = setInterval(loadStatus, 15000);
    return () => clearInterval(t);
  }, [loadStatus]);

  const patchConfig = async (patch: Partial<FactoryConfig>) => {
    try {
      const res = await fetch('/api/factory-247/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (data.success && data.state) {
        applyState(data.state);
        onNotify?.(
          patch.enabled !== undefined
            ? patch.enabled
              ? '● Fábrica 24/7 ACTIVADA en servidor'
              : '○ Fábrica 24/7 en pausa'
            : 'Configuración 24/7 guardada'
        );
      }
    } catch {
      onNotify?.('No se pudo actualizar la fábrica 24/7');
    }
  };

  const runNow = async (kind?: 'serie_10x' | 'pelicula_8cam' | 'magnet_heal') => {
    setBusy(true);
    try {
      const res = await fetch('/api/factory-247/run-now', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind }),
      });
      const data = await res.json();
      if (data.success && data.state) {
        applyState(data.state);
        onChannelUpdated?.();
        onNotify?.(`★ Ciclo 24/7: ${data.result?.summary || 'Completado'}`);
      }
    } catch {
      onNotify?.('Error ejecutando ciclo autónomo');
    } finally {
      setBusy(false);
    }
  };

  const refreshRank = async () => {
    try {
      const res = await fetch('/api/factory-247/refresh-ranking', { method: 'POST' });
      const data = await res.json();
      if (data.success && data.state) {
        applyState(data.state);
        onNotify?.('Ranking Top 10 actualizado en vivo');
      }
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      {/* Control Banner */}
      <div className="rounded-2xl border border-emerald-400/35 bg-gradient-to-br from-[#061812] via-[#0a0f16] to-[#1a1306] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-300">
              <Radio className={`w-4 h-4 ${config.enabled ? 'animate-pulse' : ''}`} />
              Fábrica Autónoma 24/7 en Servidor · Ranking Top 10 BASA
            </div>
            <h2 className="text-lg font-black text-white">
              Producción Continua Sin Depender de Tu Celular o Navegador
            </h2>
            <p className="text-xs text-zinc-300 max-w-3xl">
              Mientras el servidor permanezca encendido, este motor rota entre **Series 10X**, **Escenas 8-Cámaras**, **Auto-Reparación IA Gratis** y **Ranking Top 10**, publicando en Canal BASA TV y limpiando archivos antiguos automáticamente para mantener el almacenamiento bajo control.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => patchConfig({ enabled: !config.enabled })}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-black border ${
                config.enabled
                  ? 'bg-emerald-500 text-black border-emerald-400'
                  : 'bg-zinc-900 text-zinc-300 border-white/20'
              }`}
            >
              {config.enabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {config.enabled ? 'ACTIVA 24/7 (Pausar)' : 'EN PAUSA (Activar 24/7)'}
            </button>
            <button
              onClick={() => runNow()}
              disabled={busy}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-black bg-[#FFD700] text-black hover:bg-[#ffe13d] disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              {busy ? 'Produciendo...' : 'Ejecutar Ciclo Ahora'}
            </button>
          </div>
        </div>

        {/* Metrics Row */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <div className="bg-black/45 border border-white/10 rounded-xl p-2.5">
            <div className="text-[10px] text-zinc-400">Ciclos 24/7</div>
            <div className="text-lg font-black text-emerald-300">{meta.cyclesCompleted}</div>
          </div>
          <div className="bg-black/45 border border-white/10 rounded-xl p-2.5">
            <div className="text-[10px] text-zinc-400">Series Publicadas</div>
            <div className="text-lg font-black text-[#FFD700]">{meta.totalSeriesPublished}</div>
          </div>
          <div className="bg-black/45 border border-white/10 rounded-xl p-2.5">
            <div className="text-[10px] text-zinc-400">Escenas 8-Cámaras</div>
            <div className="text-lg font-black text-[#48e1eb]">{meta.totalMoviesPublished}</div>
          </div>
          <div className="bg-black/45 border border-white/10 rounded-xl p-2.5">
            <div className="text-[10px] text-zinc-400">Auto-Reparaciones</div>
            <div className="text-lg font-black text-amber-300">{meta.totalHealsAndAbsorbs}</div>
          </div>
          <div className="bg-black/45 border border-white/10 rounded-xl p-2.5">
            <div className="text-[10px] text-zinc-400">Recuperadas Sin Red</div>
            <div className="text-lg font-black text-rose-300">{meta.totalRecoveredOffline}</div>
          </div>
          <div className="bg-black/45 border border-white/10 rounded-xl p-2.5">
            <div className="text-[10px] text-zinc-400 flex items-center gap-1">
              <HardDrive className="w-3 h-3" /> Disco Data
            </div>
            <div className="text-lg font-black text-white">{meta.dataDirMb} MB</div>
          </div>
        </div>

        {/* Mode & Manual Quick Triggers */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={config.mode}
            onChange={(e) => patchConfig({ mode: e.target.value as FactoryConfig['mode'] })}
            className="bg-black/70 border border-emerald-400/40 rounded-lg px-3 py-1.5 text-xs font-bold text-emerald-300 outline-none"
          >
            <option value="balanced">Modo: Balanceado (IA + Series + 8C)</option>
            <option value="series_focus">Modo: Enfoque Series 10X</option>
            <option value="cinema_8cam_focus">Modo: Enfoque Películas 8-Cámaras</option>
          </select>
          <select
            value={config.intervalSec}
            onChange={(e) => patchConfig({ intervalSec: Number(e.target.value) })}
            className="bg-black/70 border border-[#FFD700]/40 rounded-lg px-3 py-1.5 text-xs font-bold text-[#FFD700] outline-none"
          >
            <option value={180}>Cada 3 min</option>
            <option value={300}>Cada 5 min</option>
            <option value={600}>Cada 10 min</option>
            <option value={900}>Cada 15 min</option>
            <option value={1800}>Cada 30 min</option>
          </select>
          <button
            onClick={() => runNow('magnet_heal')}
            disabled={busy}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-white/10 text-white hover:bg-white/20 disabled:opacity-50"
          >
            Chequear IA Gratis
          </button>
          <button
            onClick={() => runNow('pelicula_8cam')}
            disabled={busy}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-[#48e1eb]/15 text-[#48e1eb] border border-[#48e1eb]/35 hover:bg-[#48e1eb]/25 disabled:opacity-50"
          >
            + Escena 8-Cámaras
          </button>
          <button
            onClick={refreshRank}
            className="px-3 py-1.5 rounded-lg text-[11px] font-bold bg-[#FFD700]/15 text-[#FFD700] border border-[#FFD700]/35 hover:bg-[#FFD700]/25"
          >
            Recalcular Ranking
          </button>
        </div>

        {meta.lastCycleSummary && (
          <div className="text-[11px] font-mono text-zinc-300 bg-black/40 border border-white/10 rounded-lg px-3 py-2">
            Último latido {meta.lastHeartbeatAt ? new Date(meta.lastHeartbeatAt).toLocaleTimeString('es-DO') : ''}: {meta.lastCycleSummary}
          </div>
        )}
      </div>

      {/* Ranking Top 10 + Autonomous Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-2xl border border-[#FFD700]/25 bg-[#0c0a06] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-black text-[#FFD700] uppercase tracking-wider">
              <Trophy className="w-4 h-4" />
              Ranking Top 10 · Canal BASA TV (Puntaje Real /100)
            </div>
            <span className="text-[10px] font-mono text-zinc-400">Calidad + Video + Audio + Audiencia</span>
          </div>
          <div className="space-y-2">
            {ranking.map((item) => (
              <div
                key={item.id}
                className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                  item.rank === 1
                    ? 'bg-[#FFD700]/10 border-[#FFD700]/50'
                    : 'bg-black/45 border-white/10'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black shrink-0 ${
                      item.rank === 1
                        ? 'bg-[#FFD700] text-black'
                        : item.rank <= 3
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : 'bg-white/10 text-zinc-300'
                    }`}
                  >
                    #{item.rank}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-black text-white truncate flex items-center gap-1.5">
                      {item.title}
                      {item.featured && <Award className="w-3.5 h-3.5 text-[#FFD700] shrink-0" />}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-400 truncate">
                      {item.duration} · {item.breakdown.join(' · ')}
                    </div>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-sm font-black text-[#FFD700]">{item.score}/100</div>
                  <div className="text-[10px] font-mono text-zinc-500">{item.views.toLocaleString()} vistas</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3">
          <div className="rounded-2xl border border-white/10 bg-[#0b0e14] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-black text-emerald-300 uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4" />
              Bitácora Autónoma 24/7 ({history.length})
            </div>
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {history.length === 0 ? (
                <div className="text-xs text-zinc-400 py-6 text-center">
                  Presiona “Ejecutar Ciclo Ahora” o espera el próximo ciclo automático.
                </div>
              ) : (
                history.map((h) => (
                  <div key={h.id} className="rounded-lg bg-black/45 border border-white/10 p-2.5 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[10px] font-bold truncate ${
                          h.status === 'recovered' ? 'text-amber-300' : 'text-emerald-300'
                        }`}
                      >
                        {h.title}
                      </span>
                      <span className="text-[9px] font-mono text-zinc-500 shrink-0">
                        {new Date(h.time).toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-300 leading-snug">{h.note}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-amber-400/25 bg-amber-950/15 p-3 text-[11px] text-amber-100/90 leading-snug">
            <strong>Transparencia 24/7:</strong> cuando apagas tu celular o cierras el navegador, los motores siguen trabajando en el servidor sin necesidad de tu pantalla. Para que nunca duerma 24/7/365 fuera del entorno de vista previa, publica la app en un hosting nube siempre encendido.
          </div>
        </div>
      </div>
    </div>
  );
};
