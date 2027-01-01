import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Cpu,
  ExternalLink,
  Magnet,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  Wrench,
  Zap,
} from 'lucide-react';

interface FreeAiDiscovery {
  id: string;
  title: string;
  source: string;
  capability: string;
  licenseOrAccess: string;
  score: number;
  summary: string;
  url: string;
  absorbedAsEngineId?: string;
  detectedAt: string;
}

interface FreeProviderHealth {
  id: string;
  name: string;
  capability: string;
  endpointLabel: string;
  kind: string;
  priority: number;
  status: 'online' | 'degraded' | 'offline' | 'pending';
  lastStatusCode: number | null;
  lastLatencyMs: number | null;
  successCount: number;
  failCount: number;
  lastError: string;
  lastCheckedAt: string;
}

interface BasaCustomEngine {
  id: string;
  name: string;
  capability: string;
  mode: string;
  primaryProviderId: string;
  fallbackChain: string[];
  localGuarantee: string;
  inspiredByFreeSource: string;
  inspiredByUrl: string;
  version: number;
  health: 'ready' | 'healed' | 'synthesized';
  updatedAt: string;
}

interface RepairLog {
  id: string;
  time: string;
  action: string;
  detail: string;
  severity: 'info' | 'heal' | 'engine' | 'absorb';
}

interface MagnetConfig {
  autoAbsorbEnabled: boolean;
  autoHealEnabled: boolean;
  autoCreateEngines: boolean;
  intervalSec: number;
}

export const FreeAiMagnetPanel: React.FC<{ onNotify?: (msg: string) => void }> = ({ onNotify }) => {
  const [config, setConfig] = useState<MagnetConfig>({
    autoAbsorbEnabled: true,
    autoHealEnabled: true,
    autoCreateEngines: true,
    intervalSec: 300,
  });
  const [providers, setProviders] = useState<FreeProviderHealth[]>([]);
  const [discoveries, setDiscoveries] = useState<FreeAiDiscovery[]>([]);
  const [engines, setEngines] = useState<BasaCustomEngine[]>([]);
  const [logs, setLogs] = useState<RepairLog[]>([]);
  const [stats, setStats] = useState({
    totalAbsorbs: 0,
    totalProbes: 0,
    totalAutoHeals: 0,
    totalEnginesCreated: 0,
    lastAbsorbAt: '',
    lastProbeAt: '',
  });
  const [busyAbsorb, setBusyAbsorb] = useState(false);
  const [busyProbe, setBusyProbe] = useState(false);
  const [newEngineName, setNewEngineName] = useState('');
  const [newEngineCap, setNewEngineCap] = useState('Video/Cine');
  const [newEngineGoal, setNewEngineGoal] = useState('');
  const [busyCreate, setBusyCreate] = useState(false);

  const applyState = useCallback((d: any) => {
    if (d.config) setConfig(d.config);
    setProviders(d.providers || []);
    setDiscoveries(d.discoveries || []);
    setEngines(d.customEngines || []);
    setLogs(d.repairLogs || []);
    setStats({
      totalAbsorbs: d.totalAbsorbs || 0,
      totalProbes: d.totalProbes || 0,
      totalAutoHeals: d.totalAutoHeals || 0,
      totalEnginesCreated: d.totalEnginesCreated || 0,
      lastAbsorbAt: d.lastAbsorbAt || '',
      lastProbeAt: d.lastProbeAt || '',
    });
  }, []);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/free-ai-magnet/status');
      const data = await res.json();
      if (data.success) applyState(data);
    } catch {
      // silent retry
    }
  }, [applyState]);

  useEffect(() => {
    loadStatus();
    const t = setInterval(loadStatus, 18000);
    return () => clearInterval(t);
  }, [loadStatus]);

  const handleAbsorb = async () => {
    setBusyAbsorb(true);
    try {
      const res = await fetch('/api/free-ai-magnet/absorb', { method: 'POST' });
      const data = await res.json();
      if (data.success && data.state) {
        applyState(data.state);
        onNotify?.(
          `✓ Esponja IA: ${data.result.totalScanned} escaneados, ${data.result.added} nuevos absorbidos, ${data.result.enginesSynthesized} motores creados`
        );
      } else {
        onNotify?.(data.error || 'No se pudo completar el escaneo');
      }
    } catch {
      onNotify?.('Error conectando con el Imán IA');
    } finally {
      setBusyAbsorb(false);
    }
  };

  const handleProbe = async () => {
    setBusyProbe(true);
    try {
      const res = await fetch('/api/free-ai-magnet/test-online', { method: 'POST' });
      const data = await res.json();
      if (data.success && data.state) {
        applyState(data.state);
        onNotify?.(
          `✓ Prueba online: ${data.result.onlineCount} en línea · ${data.result.healsTriggered} auto-failovers`
        );
      } else {
        onNotify?.(data.error || 'Error probando proveedores');
      }
    } catch {
      onNotify?.('Error ejecutando prueba online');
    } finally {
      setBusyProbe(false);
    }
  };

  const handleToggle = async (key: keyof MagnetConfig) => {
    const next = !config[key];
    try {
      const res = await fetch('/api/free-ai-magnet/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [key]: next }),
      });
      const data = await res.json();
      if (data.success && data.state) applyState(data.state);
    } catch {
      // ignore
    }
  };

  const handleCreateEngine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEngineName.trim()) return;
    setBusyCreate(true);
    try {
      const res = await fetch('/api/free-ai-magnet/create-engine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newEngineName.trim(),
          capability: newEngineCap,
          goal: newEngineGoal.trim(),
        }),
      });
      const data = await res.json();
      if (data.success && data.state) {
        applyState(data.state);
        setNewEngineName('');
        setNewEngineGoal('');
        onNotify?.(`★ Motor propio creado: "${data.engine.name}"`);
      } else {
        onNotify?.(data.error || 'No se pudo crear el motor');
      }
    } catch {
      onNotify?.('Error creando motor personalizado');
    } finally {
      setBusyCreate(false);
    }
  };

  const onlineCount = providers.filter((p) => p.status === 'online').length;

  return (
    <div className="space-y-5">
      {/* Header Control Bar */}
      <div className="rounded-2xl border border-[#48e1eb]/30 bg-gradient-to-br from-[#06181d] via-[#0b1018] to-[#1a1305] p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[#48e1eb] text-xs font-black tracking-wider uppercase">
              <Magnet className="w-4 h-4" />
              Imán &amp; Esponja IA Gratis · Auto-Failover &amp; Creador de Motores
            </div>
            <h2 className="text-lg font-black text-white">
              Búsqueda Continua Gratis · Prueba Online Real · Auto-Reparación
            </h2>
            <p className="text-xs text-zinc-300 max-w-3xl">
              Rastrea automáticamente modelos, papers y repositorios libres (Hugging Face, GitHub, OpenAlex), prueba en vivo qué servicios responden, aplica failover automático cuando alguno falla o se limita, y genera recetas de motores propios BASA cuando falta una capacidad.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={handleProbe}
              disabled={busyProbe}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 hover:bg-emerald-500/30 disabled:opacity-60"
            >
              <Activity className={`w-3.5 h-3.5 ${busyProbe ? 'animate-spin' : ''}`} />
              {busyProbe ? 'Probando Online...' : 'Probar Online + Auto-Reparar'}
            </button>
            <button
              onClick={handleAbsorb}
              disabled={busyAbsorb}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold bg-[#FFD700] text-black hover:bg-[#ffdf33] disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyAbsorb ? 'animate-spin' : ''}`} />
              {busyAbsorb ? 'Absorbiendo...' : 'Absorber Nuevas IA Gratis'}
            </button>
          </div>
        </div>

        {/* Counters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="bg-black/45 border border-white/10 rounded-xl p-3">
            <div className="text-[11px] text-zinc-400">Proveedores en Línea</div>
            <div className="text-lg font-black text-emerald-300">
              {onlineCount}/{providers.length}
            </div>
            <div className="text-[10px] font-mono text-zinc-500">{stats.totalProbes} pruebas reales</div>
          </div>
          <div className="bg-black/45 border border-white/10 rounded-xl p-3">
            <div className="text-[11px] text-zinc-400">IA Gratis Absorbidas</div>
            <div className="text-lg font-black text-[#48e1eb]">{discoveries.length}</div>
            <div className="text-[10px] font-mono text-zinc-500">{stats.totalAbsorbs} ciclos de esponja</div>
          </div>
          <div className="bg-black/45 border border-white/10 rounded-xl p-3">
            <div className="text-[11px] text-zinc-400">Motores Activos / Creados</div>
            <div className="text-lg font-black text-[#FFD700]">{engines.length}</div>
            <div className="text-[10px] font-mono text-zinc-500">{stats.totalEnginesCreated} acumulados</div>
          </div>
          <div className="bg-black/45 border border-white/10 rounded-xl p-3">
            <div className="text-[11px] text-zinc-400">Auto-Reparaciones</div>
            <div className="text-lg font-black text-amber-300">{stats.totalAutoHeals}</div>
            <div className="text-[10px] font-mono text-zinc-500">failover automático</div>
          </div>
        </div>

        {/* Autonomous Toggles */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              { key: 'autoAbsorbEnabled', label: 'Auto-Absorción IA Gratis' },
              { key: 'autoHealEnabled', label: 'Auto-Failover al Fallar' },
              { key: 'autoCreateEngines', label: 'Auto-Crear Motores Faltantes' },
            ] as { key: keyof MagnetConfig; label: string }[]
          ).map((item) => {
            const on = Boolean(config[item.key]);
            return (
              <button
                key={item.key}
                onClick={() => handleToggle(item.key)}
                className={`px-3 py-1 rounded-lg text-[11px] font-bold border transition ${
                  on
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                    : 'bg-black/50 text-zinc-400 border-white/15'
                }`}
              >
                {on ? '● ON' : '○ OFF'} · {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Online Provider Health Matrix */}
      <div className="rounded-2xl border border-white/10 bg-[#0b0e14] p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-black text-white uppercase tracking-wider">
          <ShieldCheck className="w-4 h-4 text-emerald-300" />
          Salud Online en Tiempo Real (Conmutación Automática)
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {providers.map((p) => {
            const color =
              p.status === 'online'
                ? 'border-emerald-400/40 text-emerald-300'
                : p.status === 'degraded'
                ? 'border-amber-400/40 text-amber-300'
                : p.status === 'offline'
                ? 'border-rose-400/40 text-rose-300'
                : 'border-white/15 text-zinc-400';
            return (
              <div key={p.id} className={`rounded-xl bg-black/50 border p-3 space-y-1 ${color}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-black text-white truncate">{p.name}</span>
                  <span className="text-[10px] font-mono uppercase">{p.status}</span>
                </div>
                <div className="text-[10px] font-mono text-zinc-400 truncate">{p.endpointLabel}</div>
                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-300 pt-1">
                  <span>{p.capability}</span>
                  <span>
                    {p.lastLatencyMs != null ? `${p.lastLatencyMs}ms` : '—'}
                    {p.lastStatusCode ? ` · HTTP ${p.lastStatusCode}` : ''}
                  </span>
                </div>
                {p.lastError && <div className="text-[10px] text-amber-300 truncate">{p.lastError}</div>}
              </div>
            );
          })}
        </div>
      </div>

      {/* Custom Engine Creator + Engines Grid */}
      <div className="rounded-2xl border border-[#FFD700]/25 bg-[#0e0c07] p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-black text-[#FFD700] uppercase tracking-wider">
          <Wrench className="w-4 h-4" />
          Motores Propios BASA &amp; Auto-Sintetizados ({engines.length})
        </div>
        <form onSubmit={handleCreateEngine} className="grid grid-cols-1 md:grid-cols-12 gap-2">
          <input
            value={newEngineName}
            onChange={(e) => setNewEngineName(e.target.value)}
            placeholder="Nombre del nuevo motor (ej: Motor Master Bachata 24-bit)"
            className="md:col-span-4 bg-black/60 border border-white/15 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#FFD700]"
          />
          <select
            value={newEngineCap}
            onChange={(e) => setNewEngineCap(e.target.value)}
            className="md:col-span-2 bg-black/60 border border-[#FFD700]/40 rounded-lg px-3 py-2 text-xs font-bold text-[#FFD700] outline-none"
          >
            {['LLM/Guión', 'Video/Cine', 'Audio/Música', 'Imagen', 'Voz/TTS', 'VFX/3D', 'Agente/Auto'].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            value={newEngineGoal}
            onChange={(e) => setNewEngineGoal(e.target.value)}
            placeholder="Objetivo o garantía local (opcional)"
            className="md:col-span-4 bg-black/60 border border-white/15 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#48e1eb]"
          />
          <button
            type="submit"
            disabled={busyCreate || !newEngineName.trim()}
            className="md:col-span-2 flex items-center justify-center gap-1.5 bg-[#FFD700] text-black text-xs font-bold rounded-lg px-3 py-2 hover:bg-[#ffe13d] disabled:opacity-50"
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Crear Motor
          </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {engines.map((eng) => (
            <div key={eng.id} className="rounded-xl bg-black/45 border border-white/10 p-3 space-y-1.5">
              <div className="flex items-start justify-between gap-2">
                <div className="text-xs font-black text-white leading-tight">{eng.name}</div>
                <span
                  className={`text-[10px] font-mono shrink-0 ${
                    eng.health === 'healed'
                      ? 'text-amber-300'
                      : eng.health === 'synthesized'
                      ? 'text-[#48e1eb]'
                      : 'text-emerald-300'
                  }`}
                >
                  v{eng.version} · {eng.health}
                </span>
              </div>
              <div className="text-[10px] font-mono text-[#FFD700]">
                {eng.capability} · Primario: {eng.primaryProviderId}
              </div>
              <p className="text-[11px] text-zinc-300 leading-snug">{eng.localGuarantee}</p>
              <div className="text-[10px] text-zinc-500 font-mono truncate">
                Base: {eng.inspiredByFreeSource}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Absorbed Free AI Discoveries */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-2xl border border-white/10 bg-[#0b0e14] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-black text-[#48e1eb] uppercase tracking-wider">
            <Cpu className="w-4 h-4" />
            Nuevas IA Gratis Absorbidas ({discoveries.length})
          </div>
          {discoveries.length === 0 ? (
            <div className="text-xs text-zinc-400 py-6 text-center">
              Presiona “Absorber Nuevas IA Gratis” para rastrear Hugging Face, GitHub y OpenAlex en vivo.
            </div>
          ) : (
            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {discoveries.map((d) => (
                <div key={d.id} className="rounded-xl bg-black/45 border border-white/10 p-3 flex flex-col gap-1">
                  <div className="flex items-start justify-between gap-2">
                    <a
                      href={d.url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-white hover:text-[#48e1eb] flex items-center gap-1"
                    >
                      {d.title}
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                    <span className="text-[10px] font-mono text-[#FFD700] shrink-0">Score {d.score}</span>
                  </div>
                  <div className="flex flex-wrap gap-x-3 text-[10px] font-mono text-zinc-400">
                    <span className="text-[#48e1eb]">{d.capability}</span>
                    <span>{d.source}</span>
                    <span className="text-emerald-300">{d.licenseOrAccess}</span>
                    {d.absorbedAsEngineId && <span className="text-amber-300">→ Adoptado como motor</span>}
                  </div>
                  <p className="text-[11px] text-zinc-300 leading-snug">{d.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Live Self-Healing Logs */}
        <div className="rounded-2xl border border-white/10 bg-[#0b0e14] p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-black text-amber-300 uppercase tracking-wider">
            <Zap className="w-4 h-4" />
            Bitácora Auto-Reparación ({logs.length})
          </div>
          <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
            {logs.length === 0 ? (
              <div className="text-xs text-zinc-500">Sin eventos todavía.</div>
            ) : (
              logs.map((l) => (
                <div key={l.id} className="rounded-lg bg-black/45 border border-white/10 p-2.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-bold ${
                        l.severity === 'heal'
                          ? 'text-amber-300'
                          : l.severity === 'engine'
                          ? 'text-[#FFD700]'
                          : l.severity === 'absorb'
                          ? 'text-[#48e1eb]'
                          : 'text-emerald-300'
                      }`}
                    >
                      {l.action}
                    </span>
                    <span className="text-[9px] font-mono text-zinc-500">
                      {new Date(l.time).toLocaleTimeString('es-DO', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-300 leading-snug">{l.detail}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
