import React, { useEffect, useState } from 'react';
import { Award, Clock, Film, Heart, Play, Share2, Smartphone, Tv, Users, Volume2 } from 'lucide-react';
import { Episode45mPlayer } from './Episode45mPlayer';

interface PublicSeriesData {
  id: string;
  title: string;
  subtitle?: string;
  seal?: string;
  genre?: string;
  year?: number;
  duration?: string;
  rating?: string;
  logline?: string;
  synopsis?: string;
  director?: string;
  posterUrl?: string;
  backdropUrl?: string;
  videoUrl?: string;
  audioUrl?: string;
  actualVideoDurationSec?: number;
  views?: number;
  likes?: number;
  cast?: { name: string; role: string; profile?: string; traits?: string }[];
  episodes?: {
    episodeNumber: number;
    title: string;
    duration?: string;
    synopsis?: string;
    act?: string;
    tensionLevel?: number;
    musicCue?: string;
    realisticHook?: string;
  }[];
  publishedAt?: string;
}

export const PublicSeriesViewer: React.FC<{
  seriesId: string;
  onExitToChannel?: () => void;
}> = ({ seriesId, onExitToChannel }) => {
  const [data, setData] = useState<PublicSeriesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actFilter, setActFilter] = useState('ALL');
  const [liked, setLiked] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showEp45, setShowEp45] = useState<boolean>(true);
  const [selectedEp, setSelectedEp] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const q = parseInt(sp.get('ep') || '', 10);
      if (Number.isFinite(q) && q >= 1) return q;
      try {
        const last = JSON.parse(localStorage.getItem(`basa_last_ep_${seriesId}`) || 'null');
        if (last?.ep >= 1) return Number(last.ep);
      } catch {
        // ignore
      }
    }
    return 1;
  });
  const [resumeHint, setResumeHint] = useState<{ ep: number; sec: number; title?: string } | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const last = JSON.parse(localStorage.getItem(`basa_last_ep_${seriesId}`) || 'null');
      return last?.ep >= 1 && last?.sec > 10 ? last : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    fetch(`/api/public/series/${encodeURIComponent(seriesId)}`)
      .then((r) => r.json())
      .then((res) => {
        if (!active) return;
        if (res.success && res.series) {
          setData(res.series);
        } else {
          setError(res.error || 'No se encontró esta producción.');
        }
      })
      .catch(() => {
        if (active) setError('No se pudo conectar con Canal BASA TV.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [seriesId]);

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070709] text-zinc-200 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <Tv className="w-8 h-8 text-[#FFD700] mx-auto animate-pulse" />
          <div className="text-sm font-bold">Cargando estreno oficial en Canal BASA TV...</div>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#070709] text-zinc-200 flex items-center justify-center p-6">
        <div className="max-w-md text-center space-y-4 rounded-2xl border border-white/10 bg-[#101218] p-8">
          <Film className="w-10 h-10 text-zinc-500 mx-auto" />
          <h1 className="text-lg font-black text-white">Transmisión no disponible</h1>
          <p className="text-xs text-zinc-400">{error || 'La serie solicitada no está publicada aún.'}</p>
          {onExitToChannel && (
            <button
              onClick={onExitToChannel}
              className="px-4 py-2 rounded-lg bg-[#FFD700] text-black text-xs font-black hover:bg-[#ffe033]"
            >
              Ir a Canal BASA TV
            </button>
          )}
        </div>
      </div>
    );
  }

  const episodes = data.episodes || [];
  const hasActs = episodes.some((ep) => ep.act);
  const visibleEpisodes = episodes.filter((ep) => actFilter === 'ALL' || (ep.act && ep.act.startsWith(actFilter)));
  const likesCount = (data.likes || 0) + (liked ? 1 : 0);

  return (
    <div className="min-h-screen bg-[#070709] text-slate-100">
      {/* Clean Public Header — zero admin/studio controls */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070709]/90 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#FFD700] text-black flex items-center justify-center font-black text-xs">
              BS
            </div>
            <div>
              <div className="text-xs font-black tracking-wider text-white uppercase">Canal BASA TV</div>
              <div className="text-[10px] text-[#FFD700] font-semibold">Vista Pública Oficial</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleShare}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white/10 text-white hover:bg-white/20"
            >
              <Share2 className="w-3.5 h-3.5" />
              {copied ? 'Enlace copiado' : 'Compartir'}
            </button>
            {onExitToChannel && (
              <button
                onClick={onExitToChannel}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#E50914] text-white hover:bg-[#ff1c28]"
              >
                <Tv className="w-3.5 h-3.5" />
                Más estrenos
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {/* Resume Watching Banner */}
        {resumeHint && (
          <div className="rounded-2xl border border-[#FFD700]/35 bg-[#FFD700]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-white">
              <span className="font-black text-[#FFD700]">Continuar viendo:</span>{' '}
              Capítulo {resumeHint.ep} ({Math.floor(resumeHint.sec / 60)}:{String(resumeHint.sec % 60).padStart(2, '0')})
              {resumeHint.title ? ` — ${resumeHint.title}` : ''}
            </div>
            <button
              onClick={() => {
                setSelectedEp(resumeHint.ep);
                setShowEp45(true);
                setResumeHint(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-[#FFD700] text-black text-xs font-black"
            >
              Reanudar
            </button>
          </div>
        )}

        {/* Hero Full-Season Online Screening Room (Android & iPhone Ready) */}
        {showEp45 && (
          <Episode45mPlayer
            seriesId={seriesId}
            episodeNumber={selectedEp}
            totalEpisodes={Math.max(1, episodes.length)}
            onSelectEpisode={(epNum) => setSelectedEp(epNum)}
            autoScroll={typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('ep45') === '1'}
          />
        )}

        {/* Series Info & Optional Pilot MP4 */}
        <section className="rounded-3xl overflow-hidden border border-white/10 bg-[#0d1016]">
          <div className="relative bg-black">
            {!showEp45 && data.videoUrl ? (
              <video
                src={data.videoUrl}
                poster={data.posterUrl || data.backdropUrl}
                controls
                playsInline
                className="w-full aspect-video max-h-[540px] object-contain bg-black"
              />
            ) : !showEp45 ? (
              <div className="relative aspect-video max-h-[420px] w-full overflow-hidden">
                <img
                  src={data.backdropUrl || data.posterUrl}
                  alt={data.title}
                  className="w-full h-full object-cover opacity-75"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0d1016] via-transparent to-black/30 flex items-end p-6">
                  <button
                    onClick={() => setShowEp45(true)}
                    className="px-4 py-2.5 rounded-xl bg-[#FFD700] text-black text-xs font-black flex items-center gap-2 hover:bg-[#ffe44d]"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Abrir Capítulo 1 Full (45:00)
                  </button>
                </div>
              </div>
            ) : null}
          </div>

          <div className="p-5 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#FFD700] text-black">
                  <Award className="w-3 h-3" />
                  {data.seal || 'BASA STUDIO ORIGINAL OFICIAL'}
                </span>
                {data.rating && <span className="text-emerald-300">{data.rating}</span>}
                {data.duration && <span className="text-zinc-300">· {data.duration}</span>}
                {data.year && <span className="text-zinc-400">· {data.year}</span>}
              </div>
              <button
                onClick={() => setShowEp45((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#48e1eb]/15 border border-[#48e1eb]/40 text-[#48e1eb] text-[11px] font-bold hover:bg-[#48e1eb]/25"
              >
                {showEp45 ? <Smartphone className="w-3.5 h-3.5" /> : <Clock className="w-3.5 h-3.5" />}
                {showEp45 ? 'Ocultar Reproductor 45:00' : 'Ver Capítulo 1 Full (45:00)'}
              </button>
            </div>

            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
              <div className="space-y-2 max-w-3xl">
                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">{data.title}</h1>
                {data.logline && <p className="text-sm font-semibold text-[#48e1eb]">{data.logline}</p>}
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">{data.synopsis}</p>
                <div className="text-[11px] text-zinc-400 font-mono">
                  Dirección: {data.director || 'Lic. Pedro Baldera · BASA Studio'}
                  {data.genre ? ` · ${data.genre}` : ''}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  onClick={() => setLiked((v) => !v)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black border transition ${
                    liked
                      ? 'bg-rose-500 text-white border-rose-400'
                      : 'bg-black/50 text-zinc-200 border-white/15 hover:border-rose-400/50'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${liked ? 'fill-current' : ''}`} />
                  {likesCount.toLocaleString()}
                </button>
                <div className="px-3.5 py-2 rounded-xl text-xs font-mono bg-black/50 border border-white/10 text-zinc-300">
                  {(data.views || 0).toLocaleString()} vistas
                </div>
              </div>
            </div>

            {data.audioUrl && (
              <div className="rounded-xl bg-black/50 border border-white/10 p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-2 text-xs font-bold text-[#48e1eb] shrink-0">
                  <Volume2 className="w-4 h-4" />
                  Banda Sonora &amp; Diálogo Master (48 kHz)
                </div>
                <audio src={data.audioUrl} controls className="w-full h-9" />
              </div>
            )}
          </div>
        </section>

        {/* Cast */}
        {data.cast && data.cast.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#FFD700]" />
              Elenco Principal ({data.cast.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.cast.map((c, idx) => (
                <div key={idx} className="rounded-2xl border border-white/10 bg-[#0d1016] p-4 space-y-1">
                  <div className="text-sm font-black text-[#FFD700]">{c.name}</div>
                  <div className="text-xs font-semibold text-[#48e1eb]">{c.role}</div>
                  <p className="text-[11px] text-zinc-400 leading-snug">{c.profile || c.traits}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Episode Guide */}
        {episodes.length > 0 && (
          <section className="space-y-3 pb-10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black uppercase tracking-wider text-white flex items-center gap-2">
                <Play className="w-4 h-4 text-[#E50914]" />
                Temporada Online · {episodes.length} Capítulos ({Math.floor((episodes.length * 45) / 60)}h {(episodes.length * 45) % 60}m)
              </h2>
              {hasActs && (
                <div className="flex flex-wrap gap-1.5">
                  {['ALL', 'Acto I', 'Acto II', 'Acto III', 'Acto IV'].map((label) => (
                    <button
                      key={label}
                      onClick={() => setActFilter(label)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border ${
                        actFilter === label
                          ? 'bg-[#FFD700] text-black border-[#FFD700]'
                          : 'bg-black/50 text-zinc-300 border-white/15 hover:border-[#FFD700]/40'
                      }`}
                    >
                      {label === 'ALL' ? `Todos (${episodes.length})` : label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {visibleEpisodes.map((ep) => {
                const isActive = showEp45 && selectedEp === ep.episodeNumber;
                return (
                  <div
                    key={ep.episodeNumber}
                    className={`rounded-2xl border p-4 space-y-2 transition ${
                      isActive
                        ? 'border-[#FFD700] bg-[#FFD700]/10'
                        : 'border-white/10 bg-[#0d1016] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs sm:text-sm font-black text-white">{ep.title}</div>
                      <span className="text-[10px] font-mono text-[#FFD700] shrink-0">45:00</span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[10px] font-mono">
                      {ep.act && <span className="text-[#FFD700]">{ep.act}</span>}
                      {ep.tensionLevel && <span className="text-rose-300">Tensión {ep.tensionLevel}/10</span>}
                      {ep.musicCue && <span className="text-emerald-300">{ep.musicCue}</span>}
                    </div>
                    {ep.synopsis && <p className="text-xs text-zinc-300 leading-snug">{ep.synopsis}</p>}
                    {ep.realisticHook && (
                      <p className="text-[11px] text-[#48e1eb]/90 italic leading-snug">Gancho: {ep.realisticHook}</p>
                    )}
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEp(ep.episodeNumber);
                          setShowEp45(true);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-black transition ${
                          isActive
                            ? 'bg-[#FFD700] text-black'
                            : 'bg-white/10 hover:bg-[#FFD700] hover:text-black text-white'
                        }`}
                      >
                        <Play className="w-3 h-3 fill-current" />
                        {isActive ? 'Reproduciendo Cap. ' + ep.episodeNumber : 'Ver Cap. ' + ep.episodeNumber + ' (45:00)'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
