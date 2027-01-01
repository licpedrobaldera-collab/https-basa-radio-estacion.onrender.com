import React, { useCallback, useEffect, useState } from 'react';
import { Camera, Clapperboard, Download, Film, Grid2X2, Play, Sparkles } from 'lucide-react';

interface CameraRigSpec {
  camNumber: number;
  code: string;
  body: string;
  lens: string;
  role: string;
  motionLabel: string;
  defaultAngleNote: string;
}

interface EightCamShotRecord {
  camNumber: number;
  code: string;
  body: string;
  lens: string;
  role: string;
  motionLabel: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  shotTitle: string;
  narrationLine: string;
  speaker: string;
  imageSource: string;
}

interface EightCamProductionRecord {
  id: string;
  title: string;
  trendRef: string;
  premise: string;
  genre: string;
  mood: string;
  masterProfile: 'streaming' | 'netflix_qc';
  targetLufs: number;
  durationSec: number;
  actualVideoDurationSec: number;
  shots: EightCamShotRecord[];
  uniqueImagesCount: number;
  spokenShotsCount: number;
  videoUrl: string;
  audioUrl: string;
  gridUrl: string;
  posterUrl: string;
  engineUsed: string;
  publishedToChannel: boolean;
  createdAt: string;
}

export const EightCameraStudioPanel: React.FC<{
  trendTitles?: string[];
  onNotify?: (msg: string) => void;
  onPublished?: () => void;
}> = ({ trendTitles = [], onNotify, onPublished }) => {
  const [rigs, setRigs] = useState<CameraRigSpec[]>([]);
  const [productions, setProductions] = useState<EightCamProductionRecord[]>([]);
  const [selectedId, setSelectedId] = useState('');

  const [premise, setPremise] = useState(
    'Un investigador descubre en plena lluvia nocturna una señal oculta que conecta un satélite en órbita con una conspiración financiera global.'
  );
  const [trendRef, setTrendRef] = useState('');
  const [mood, setMood] = useState<'epic_action' | 'suspense_tension' | 'emotional_drama' | 'scifi_mystery' | 'caribbean_warmth' | 'climax_finale'>('epic_action');
  const [durationSec, setDurationSec] = useState<number>(32);
  const [masterProfile, setMasterProfile] = useState<'streaming' | 'netflix_qc'>('streaming');
  const [autoPublish, setAutoPublish] = useState(true);
  const [busy, setBusy] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/eight-cam/status');
      const data = await res.json();
      if (data.success) {
        setRigs(data.rigs || []);
        const list: EightCamProductionRecord[] = data.productions || [];
        setProductions(list);
        if (list.length > 0) {
          setSelectedId((prev) => (prev && list.some((p) => p.id === prev) ? prev : list[0].id));
        }
      }
    } catch {
      // silent retry
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleProduce = async () => {
    if (!premise.trim()) {
      onNotify?.('Describe la escena narrada que quieres crear con 8 cámaras.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/eight-cam/produce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          premise: premise.trim(),
          trendRef: trendRef.trim() || trendTitles[0] || '',
          mood,
          durationSec,
          masterProfile,
          autoPublish,
        }),
      });
      const data = await res.json();
      if (data.success && data.production) {
        setProductions(data.productions || [data.production]);
        setSelectedId(data.production.id);
        if (data.production.publishedToChannel) onPublished?.();
        onNotify?.(
          `★ Escena 8-Cámaras lista: "${data.production.title}" (${data.production.actualVideoDurationSec}s REAL · 8 tomas)`
        );
      } else {
        onNotify?.(data.error || 'No se pudo renderizar la escena 8-Cámaras');
      }
    } catch {
      onNotify?.('Error conectando con el director 8-Cámaras');
    } finally {
      setBusy(false);
    }
  };

  const active = productions.find((p) => p.id === selectedId) || productions[0] || null;

  return (
    <div className="space-y-5">
      {/* Studio Header & Controls */}
      <div className="rounded-2xl border border-[#FFD700]/30 bg-gradient-to-br from-[#170f05] via-[#0c0e14] to-[#06161c] p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#FFD700] text-xs font-black uppercase tracking-wider">
            <Camera className="w-4 h-4" />
            Director IA 8-Cámaras · Escena Narrada Estilo Sony / Netflix
          </div>
          <h2 className="text-lg font-black text-white">
            Multi-Cámara Real (8 Ángulos · 8 Movimientos · Grid 4×2 · Audio 48 kHz)
          </h2>
          <p className="text-xs text-zinc-300 max-w-3xl">
            La IA diseña 8 tomas cinematográficas consecutivas (ARRI Alexa 35, RED V-Raptor 8K, Sony Venice 2, URSA 12K, Mini LF, Drone Inspire 3, FX9 e IMAX), descarga fotografías reales únicas para cada cámara, graba narración con voces diferenciadas y renderiza un video MP4 real más el monitor multi-vista 4×2.
          </p>
        </div>

        <div className="space-y-2.5">
          <textarea
            value={premise}
            onChange={(e) => setPremise(e.target.value)}
            rows={2}
            placeholder="Describe o imagina tu escena narrada (drama, acción, ciencia, suspenso, historia real)..."
            className="w-full bg-black/60 border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-[#FFD700] outline-none"
          />
          <div className="flex flex-wrap gap-2 items-center">
            {trendTitles.length > 0 && (
              <select
                value={trendRef}
                onChange={(e) => setTrendRef(e.target.value)}
                className="bg-black/70 border border-[#E50914]/45 rounded-lg px-3 py-2 text-xs text-white outline-none max-w-[240px]"
              >
                <option value="">Tendencia: Libre / Imaginación</option>
                {trendTitles.slice(0, 12).map((t) => (
                  <option key={t} value={t}>
                    Inspirada en: {t}
                  </option>
                ))}
              </select>
            )}
            <select
              value={mood}
              onChange={(e) => setMood(e.target.value as any)}
              className="bg-black/70 border border-[#48e1eb]/45 rounded-lg px-3 py-2 text-xs font-bold text-[#48e1eb] outline-none"
            >
              <option value="epic_action">Mood: Acción Épica</option>
              <option value="suspense_tension">Mood: Suspenso / Noir</option>
              <option value="emotional_drama">Mood: Drama Emocional</option>
              <option value="scifi_mystery">Mood: Ciencia / Misterio</option>
              <option value="caribbean_warmth">Mood: Caribe / Calidez</option>
              <option value="climax_finale">Mood: Clímax Sinfónico</option>
            </select>
            <select
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="bg-black/70 border border-[#FFD700]/45 rounded-lg px-3 py-2 text-xs font-bold text-[#FFD700] outline-none"
            >
              <option value={24}>24s (3s por cámara)</option>
              <option value={32}>32s (4s por cámara)</option>
              <option value={48}>48s (6s por cámara)</option>
              <option value={64}>64s (8s por cámara)</option>
            </select>
            <select
              value={masterProfile}
              onChange={(e) => setMasterProfile(e.target.value as 'streaming' | 'netflix_qc')}
              className="bg-black/70 border border-emerald-400/40 rounded-lg px-3 py-2 text-xs font-bold text-emerald-300 outline-none"
            >
              <option value="streaming">Streaming -14 LUFS</option>
              <option value="netflix_qc">Netflix QC -27 LUFS</option>
            </select>
            <label className="flex items-center gap-1.5 text-[11px] text-zinc-300 px-2">
              <input
                type="checkbox"
                checked={autoPublish}
                onChange={(e) => setAutoPublish(e.target.checked)}
                className="accent-[#FFD700]"
              />
              Auto-publicar en Canal TV
            </label>
            <button
              onClick={handleProduce}
              disabled={busy}
              className="ml-auto flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-black bg-[#FFD700] text-black hover:bg-[#ffe13b] disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {busy ? 'Renderizando 8 Cámaras...' : `Crear Escena 8 Cámaras (${durationSec}s)`}
            </button>
          </div>
        </div>

        {/* 8 Cinema Rigs Reference Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5 pt-1">
          {rigs.map((r) => (
            <div key={r.camNumber} className="rounded-lg bg-black/50 border border-white/10 p-2 space-y-0.5">
              <div className="text-[10px] font-black text-[#FFD700]">{r.code}</div>
              <div className="text-[9px] text-white truncate">{r.body}</div>
              <div className="text-[9px] font-mono text-[#48e1eb] truncate">{r.lens}</div>
              <div className="text-[9px] text-zinc-400 truncate">{r.motionLabel}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Active 8-Camera Output */}
      {active ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[#0b0e14] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-black text-white">{active.title}</div>
                  <div className="text-[10px] font-mono text-zinc-400">
                    {active.actualVideoDurationSec}s verificados · {active.uniqueImagesCount}/8 fotos únicas · {active.spokenShotsCount}/8 tomas narradas · {active.targetLufs} LUFS
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {active.videoUrl && (
                    <a
                      href={active.videoUrl}
                      download={`${active.id}_8cam.mp4`}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-white/10 text-white hover:bg-white/20"
                    >
                      <Download className="w-3.5 h-3.5" /> MP4
                    </a>
                  )}
                  {active.gridUrl && (
                    <a
                      href={active.gridUrl}
                      download={`${active.id}_multicam_grid.jpg`}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-bold bg-[#48e1eb]/15 text-[#48e1eb] border border-[#48e1eb]/35 hover:bg-[#48e1eb]/25"
                    >
                      <Grid2X2 className="w-3.5 h-3.5" /> Grid 4×2
                    </a>
                  )}
                </div>
              </div>

              {active.videoUrl ? (
                <video
                  key={active.videoUrl}
                  src={active.videoUrl}
                  poster={active.posterUrl || undefined}
                  controls
                  playsInline
                  className="w-full rounded-xl bg-black border border-white/10 aspect-video"
                />
              ) : (
                <div className="rounded-xl bg-black/50 p-8 text-center text-xs text-zinc-400">
                  Sin archivo MP4 disponible.
                </div>
              )}

              {active.gridUrl && (
                <div className="space-y-1.5 pt-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FFD700]">
                    <Grid2X2 className="w-3.5 h-3.5" />
                    Monitor Multi-Vista Broadcast (Las 8 Cámaras Simultáneas)
                  </div>
                  <img
                    src={active.gridUrl}
                    alt={`Monitor 8 cámaras ${active.title}`}
                    className="w-full rounded-xl border border-white/10"
                  />
                </div>
              )}
            </div>

            {/* Shot-by-Shot 8-Camera Breakdown */}
            <div className="rounded-2xl border border-white/10 bg-[#0b0e14] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-black text-white uppercase tracking-wider">
                <Film className="w-4 h-4 text-[#FFD700]" />
                Escaleta de 8 Tomas y Narración Sincronizada
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {active.shots.map((sh) => (
                  <div key={sh.camNumber} className="rounded-xl bg-black/45 border border-white/10 p-3 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                      <span className="font-black text-[#FFD700]">
                        {sh.code} · {sh.body} ({sh.lens})
                      </span>
                      <span className="text-[#48e1eb]">
                        {sh.startSec.toFixed(1)}s–{sh.endSec.toFixed(1)}s
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-white">{sh.shotTitle}</div>
                    <div className="text-[11px] text-zinc-200 leading-snug">
                      <span className="text-zinc-400">{sh.speaker}:</span> “{sh.narrationLine}”
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500">
                      {sh.motionLabel} · {sh.imageSource}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Production History Rail */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="rounded-2xl border border-white/10 bg-[#0b0e14] p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-black text-white uppercase tracking-wider">
                <Clapperboard className="w-4 h-4 text-[#48e1eb]" />
                Escenas 8-Cámaras ({productions.length})
              </div>
              <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                {productions.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className={`w-full text-left rounded-xl p-2.5 border transition ${
                      active.id === p.id
                        ? 'bg-[#FFD700]/15 border-[#FFD700]/55'
                        : 'bg-black/45 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white truncate">{p.title}</span>
                      <Play className="w-3 h-3 text-[#FFD700] shrink-0" />
                    </div>
                    <div className="text-[10px] font-mono text-zinc-400 mt-0.5">
                      {p.actualVideoDurationSec}s · {p.uniqueImagesCount}/8 fotos · {p.targetLufs} LUFS
                      {p.publishedToChannel ? ' · En Canal TV' : ''}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/40 p-3 text-[11px] text-zinc-400 leading-snug">
              <strong className="text-zinc-200">Nota honesta:</strong> el master reproducible se renderiza en vivo a 1280×720 HD / 24 fps con 8 cortes de cámara distintos, narración y audio 48 kHz; la escaleta técnica queda lista para llevar a un rodaje real 8K RAW en ARRI / RED / Sony Venice y DaVinci Resolve.
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-white/15 p-10 text-center text-xs text-zinc-400">
          Escribe tu escena narrada arriba y presiona “Crear Escena 8 Cámaras” para generar el video multi-cámara y su monitor 4×2 en vivo.
        </div>
      )}
    </div>
  );
};
