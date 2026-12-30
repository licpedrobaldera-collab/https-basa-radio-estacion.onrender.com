import React, { useState, useEffect, useRef } from 'react';
import {
  Play,
  Pause,
  Heart,
  Film,
  Tv,
  Music,
  X,
  Volume2,
  VolumeX,
  Download,
  ChevronRight,
  Sparkles,
  Share2,
  Radio,
  Check,
  Smartphone,
  Monitor,
  Copy,
  Users,
} from 'lucide-react';
import { ChannelProduction, CinemaScene, SeriesEpisode } from '../../types';
import { renderDominicanTrackWav } from '../../utils/musicRenderer';
import { renderCinemaVideoWebm } from '../../utils/videoRenderer';

interface NetflixChannelModuleProps {
  productions: ChannelProduction[];
  onInteract: (id: string, action: { like?: boolean; view?: boolean }) => void;
  onGoToStudio: (tab: string) => void;
  onManageCast?: (productionId: string) => void;
  onPlayRadio: () => void;
  onPauseRadio?: () => void;
}

export const NetflixChannelModule: React.FC<NetflixChannelModuleProps> = ({
  productions,
  onInteract,
  onGoToStudio,
  onManageCast,
  onPlayRadio,
  onPauseRadio,
}) => {
  const [filter, setFilter] = useState<'all' | 'series' | 'movie' | 'music_video'>('all');
  const [selectedProd, setSelectedProd] = useState<ChannelProduction | null>(null);
  const [activeAspect, setActiveAspect] = useState<'16:9' | '9:16'>('16:9');
  const [activeEpisodeIdx, setActiveEpisodeIdx] = useState(0);
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [isTheaterPlaying, setIsTheaterPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [ttsAudioUrl, setTtsAudioUrl] = useState<string | null>(null);
  const [isRenderingVideo, setIsRenderingVideo] = useState(false);
  const [renderProgress, setRenderProgress] = useState(0);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [seoCopied, setSeoCopied] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sceneTimerRef = useRef<number | null>(null);

  const featuredProd = productions.find((p) => p.featured) || productions[0];
  const movies = productions.filter((p) => p.type === 'movie');
  const series = productions.filter((p) => p.type === 'series');
  const musicVideos = productions.filter((p) => p.type === 'music_video' || p.type === 'track');

  const filteredList =
    filter === 'all'
      ? productions
      : productions.filter((p) =>
          filter === 'music_video' ? p.type === 'music_video' || p.type === 'track' : p.type === filter
        );

  const openTheater = async (prod: ChannelProduction, initialAspect: '16:9' | '9:16' = '16:9') => {
    if (onPauseRadio) onPauseRadio();
    const useVertical = initialAspect === '9:16' && Boolean(prod.verticalVideoUrl);
    const chosenAspect: '16:9' | '9:16' = useVertical ? '9:16' : '16:9';

    setSelectedProd(prod);
    setActiveAspect(chosenAspect);
    setActiveEpisodeIdx(0);
    setActiveSceneIdx(0);

    const directVideo = useVertical
      ? prod.verticalVideoUrl || null
      : prod.videoUrl || prod.videoDataUrl || null;
    setExportedVideoUrl(directVideo);
    setIsTheaterPlaying(true);
    onInteract(prod.id, { view: true });

    // Only prepare fallback synthesized soundtrack if this production has no native MP4 video
    if (!directVideo) {
      const directAudio = prod.audioUrl || prod.audioDataUrl;
      if (directAudio) {
        setAudioUrl(directAudio);
      } else {
        try {
          const bpmNum = parseInt(String(prod.bpm || '128').replace(/[^0-9]/g, ''), 10) || 128;
          const { blobUrl } = await renderDominicanTrackWav({
            bpm: bpmNum,
            chords: prod.chords || ['Am', 'F', 'C', 'G'],
            preset: prod.synthPreset || (prod.type === 'movie' ? 'bachata' : 'dembow'),
            bars: 8,
          });
          setAudioUrl(blobUrl);
        } catch (e) {
          console.warn('Soundtrack synthesis skipped:', e);
        }
      }
    } else {
      setAudioUrl(null);
    }
  };

  const handleSwitchAspect = (aspect: '16:9' | '9:16') => {
    if (!selectedProd) return;
    setActiveAspect(aspect);
    if (aspect === '9:16' && selectedProd.verticalVideoUrl) {
      setExportedVideoUrl(selectedProd.verticalVideoUrl);
    } else if (selectedProd.videoUrl || selectedProd.videoDataUrl) {
      setExportedVideoUrl(selectedProd.videoUrl || selectedProd.videoDataUrl || null);
    }
  };

  const closeTheater = () => {
    setIsTheaterPlaying(false);
    setSelectedProd(null);
    setAudioUrl(null);
    setTtsAudioUrl(null);
    setExportedVideoUrl(null);
    if (sceneTimerRef.current) clearInterval(sceneTimerRef.current);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  // Sync play/pause & mute state when native <video> is displayed
  useEffect(() => {
    if (!videoRef.current || !exportedVideoUrl) return;
    videoRef.current.muted = isMuted;
    if (isTheaterPlaying) {
      videoRef.current.play().catch(() => {});
    } else {
      videoRef.current.pause();
    }
  }, [exportedVideoUrl, isTheaterPlaying, isMuted]);

  const currentEpisode: SeriesEpisode | undefined =
    selectedProd?.type === 'series' && selectedProd.episodes?.length
      ? selectedProd.episodes[activeEpisodeIdx] || selectedProd.episodes[0]
      : undefined;

  const currentScenes: CinemaScene[] =
    currentEpisode?.scenes?.length
      ? currentEpisode.scenes
      : selectedProd?.scenes?.length
      ? selectedProd.scenes
      : selectedProd
      ? [
          {
            sceneNumber: 1,
            title: selectedProd.title,
            location: selectedProd.lugar,
            visualPrompt: selectedProd.synopsis,
            cameraAngle: 'Cinemascope 4K',
            moodColor: '#FFD700',
            narration: selectedProd.synopsis,
            dialogue: [{ speaker: selectedProd.protagonista, line: selectedProd.subtitle }],
            durationSec: 8,
          },
        ]
      : [];

  const activeScene = currentScenes[activeSceneIdx] || currentScenes[0];

  // Auto-advance scenes & play audio/narration ONLY in interactive cinema mode (no native MP4)
  useEffect(() => {
    if (!selectedProd || !isTheaterPlaying || exportedVideoUrl) {
      if (sceneTimerRef.current) clearInterval(sceneTimerRef.current);
      if (audioRef.current) audioRef.current.pause();
      if (ttsRef.current) ttsRef.current.pause();
      return;
    }

    if (audioRef.current && audioUrl) {
      audioRef.current.volume = isMuted ? 0 : 0.35;
      audioRef.current.play().catch(() => {});
    }

    sceneTimerRef.current = window.setInterval(() => {
      setActiveSceneIdx((prev) => {
        if (currentScenes.length <= 1) return 0;
        return (prev + 1) % currentScenes.length;
      });
    }, (activeScene?.durationSec || 8) * 1000);

    return () => {
      if (sceneTimerRef.current) clearInterval(sceneTimerRef.current);
    };
  }, [selectedProd, isTheaterPlaying, exportedVideoUrl, audioUrl, isMuted, currentScenes.length, activeScene?.durationSec]);

  useEffect(() => {
    if (!selectedProd || !isTheaterPlaying || !activeScene || isMuted || exportedVideoUrl) return;

    let cancelled = false;
    const speakText = activeScene.narration || activeScene.dialogue?.[0]?.line;
    if (!speakText) return;

    fetch('/api/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: speakText,
        dialogue: activeScene.dialogue,
        voice: 'Fenrir',
      }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data.success && data.audioDataUrl) {
          setTtsAudioUrl(data.audioDataUrl);
          if (ttsRef.current) {
            ttsRef.current.src = data.audioDataUrl;
            ttsRef.current.volume = isMuted ? 0 : 0.9;
            ttsRef.current.play().catch(() => {});
          }
        } else if ('speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(speakText);
          utter.lang = 'es-DO';
          utter.rate = 1.02;
          window.speechSynthesis.speak(utter);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [activeSceneIdx, activeEpisodeIdx, selectedProd?.id, isTheaterPlaying, isMuted, exportedVideoUrl]);

  const handleExportVideo = async () => {
    if (!selectedProd) return;
    setIsRenderingVideo(true);
    setRenderProgress(0);
    try {
      const { videoUrl } = await renderCinemaVideoWebm({
        title: selectedProd.title,
        subtitle: currentEpisode ? currentEpisode.title : selectedProd.subtitle,
        posterUrl: selectedProd.posterUrl,
        lyricsOrNarration:
          selectedProd.lyrics ||
          currentScenes.map((s) => s.narration).join('\n') ||
          selectedProd.synopsis,
        moodColor: activeScene?.moodColor || '#FFD700',
        durationMs: 7000,
        aspect: '16:9',
        onProgress: setRenderProgress,
      });
      setExportedVideoUrl(videoUrl);
    } catch (e) {
      console.error('Video render failed:', e);
    } finally {
      setIsRenderingVideo(false);
    }
  };

  const handleShareChannel = () => {
    const shareUrl = window.location.origin;
    if (navigator.share) {
      navigator
        .share({
          title: 'BASA TV & Radio 24/7 — En Vivo',
          text: 'Mira documentales narrados, películas, series y escucha radio 24/7 en BASA V11 ULTRA.',
          url: shareUrl,
        })
        .catch(() => {});
    } else {
      navigator.clipboard.writeText(shareUrl);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2500);
    }
  };

  const handleCopyYouTubeSeo = (prod: ChannelProduction) => {
    const txt = `${prod.youtubeTitle || prod.title}\n\n${prod.youtubeDescription || prod.synopsis}`;
    navigator.clipboard.writeText(txt);
    setSeoCopied(true);
    setTimeout(() => setSeoCopied(false), 2500);
  };

  const isMp4Url = (url: string | null) => Boolean(url && url.toLowerCase().includes('.mp4'));

  const renderPosterCard = (item: ChannelProduction) => (
    <div
      key={item.id}
      onClick={() => openTheater(item, '16:9')}
      className="group relative flex-shrink-0 w-[168px] sm:w-[215px] rounded-xl overflow-hidden bg-[#141414] border border-zinc-800/80 hover:border-[#FFD700] transition-all duration-200 cursor-pointer hover:-translate-y-1 shadow-lg"
    >
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-zinc-900">
        <img
          src={item.posterUrl}
          alt={item.title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/35 to-transparent" />

        {(item.videoUrl || item.videoDataUrl) && (
          <div className="absolute top-2.5 left-2.5 bg-black/80 border border-[#FFD700]/60 text-[#FFD700] px-2 py-0.5 rounded text-[10px] font-mono font-bold">
            MP4 REAL
          </div>
        )}

        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/40">
          <div className="w-12 h-12 rounded-full bg-[#FFD700] text-black flex items-center justify-center shadow-[0_0_20px_rgba(255,215,0,0.6)]">
            <Play className="w-6 h-6 fill-black ml-0.5" />
          </div>
        </div>

        <div className="absolute bottom-0 inset-x-0 p-3 space-y-1">
          <div className="text-[10px] font-mono text-[#FFD700] uppercase tracking-wider truncate">
            {item.type === 'series'
              ? 'Serie Original'
              : item.type === 'movie'
              ? item.videoUrl || item.videoDataUrl
                ? 'Película / MP4 Real'
                : 'Película HD'
              : 'Videoclip & Audio'}
          </div>
          <h4 className="text-xs sm:text-sm font-black text-white leading-tight line-clamp-2 font-display">
            {item.title}
          </h4>
          <div className="flex items-center gap-1.5 text-[10px] text-zinc-400 font-mono">
            <span>{item.duration}</span>
            <span>·</span>
            <span>{item.views.toLocaleString()} vistas</span>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-8">
      {/* Top Action Strip: Public Share + Quick Studio Access */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#121212] border border-zinc-800 rounded-xl px-4 py-3">
        <div className="flex items-center gap-2.5 text-xs">
          <span className="font-bold text-[#FFD700]">BASA TV & Radio</span>
          <span className="text-zinc-600">·</span>
          <span className="text-zinc-300">Canal Streaming Online (PC, Android & iPhone)</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onPlayRadio}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-white flex items-center gap-1.5 transition-colors"
          >
            <Radio className="w-3.5 h-3.5 text-emerald-400" />
            <span>Radio 24/7 En Vivo</span>
          </button>

          <button
            onClick={handleShareChannel}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-[#FFD700] flex items-center gap-1.5 transition-colors"
          >
            {shareCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Share2 className="w-3.5 h-3.5" />}
            <span>{shareCopied ? 'Enlace Copiado' : 'Compartir Canal'}</span>
          </button>
        </div>
      </div>

      {/* Netflix-Style Hero Billboard */}
      {featuredProd && (
        <section className="relative rounded-2xl overflow-hidden border border-[#FFD700]/35 bg-black min-h-[390px] sm:min-h-[450px] flex items-end shadow-2xl">
          <img
            src={featuredProd.backdropUrl || featuredProd.posterUrl}
            alt={featuredProd.title}
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0A] via-[#0A0A0A]/65 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#0A0A0A] via-[#0A0A0A]/75 to-transparent" />

          <div className="relative z-10 p-5 sm:p-10 max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-300">
              <span className="text-[#FFD700] font-bold">ESTRENO OFICIAL BASA</span>
              <span aria-hidden="true">·</span>
              <span>{featuredProd.genre}</span>
              <span aria-hidden="true">·</span>
              <span>{featuredProd.duration}</span>
              <span aria-hidden="true">·</span>
              <span>{featuredProd.rating}</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-black text-white font-display tracking-tight leading-none text-balance">
              {featuredProd.title}
            </h1>

            <p className="text-sm sm:text-base text-zinc-200 leading-relaxed max-w-2xl">
              {featuredProd.synopsis}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={() => openTheater(featuredProd, '16:9')}
                className="min-h-[44px] px-6 py-3 rounded-xl bg-[#FFD700] hover:bg-[#FFE566] text-black font-black text-sm flex items-center gap-2 shadow-[0_0_25px_rgba(255,215,0,0.4)] transition-transform active:scale-95"
              >
                <Play className="w-5 h-5 fill-black" />
                <span>Ver Documental (16:9)</span>
              </button>

              {featuredProd.verticalVideoUrl && (
                <button
                  onClick={() => openTheater(featuredProd, '9:16')}
                  className="min-h-[44px] px-4 py-3 rounded-xl bg-zinc-900/95 hover:bg-zinc-800 border border-[#FFD700]/50 text-[#FFD700] font-bold text-sm flex items-center gap-2 transition-colors"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Reel Motivación (9:16)</span>
                </button>
              )}

              <button
                onClick={() => onInteract(featuredProd.id, { like: true })}
                className="min-h-[44px] px-4 py-3 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700 text-white font-bold text-sm flex items-center gap-2 transition-colors"
              >
                <Heart className="w-4 h-4 text-rose-500 fill-rose-500" />
                <span className="tabular-nums font-mono">{featuredProd.likes.toLocaleString()}</span>
              </button>

              <button
                onClick={() => onGoToStudio('cinema')}
                className="min-h-[44px] px-4 py-3 rounded-xl bg-zinc-900/90 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 font-bold text-sm flex items-center gap-2 transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#FFD700]" />
                <span>Crear Video Narrado</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Segmented Category Filter */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#141414] border border-zinc-800 rounded-xl overflow-x-auto max-w-full">
          {[
            { id: 'all', label: 'Todo el Canal', icon: Sparkles },
            { id: 'movie', label: 'Documentales & Cine', icon: Film },
            { id: 'series', label: 'Series', icon: Tv },
            { id: 'music_video', label: 'Videoclips & Música', icon: Music },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id as typeof filter)}
                className={`min-h-[38px] px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'bg-[#FFD700] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <span className="text-xs font-mono text-zinc-400">
          {filteredList.length} producciones listas para ver en línea
        </span>
      </div>

      {/* Netflix Horizontal Carousels when showing 'all', or filtered grid */}
      {filter === 'all' ? (
        <div className="space-y-8">
          {/* Row 1: Documentaries & Movies */}
          {movies.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg sm:text-xl font-black text-white font-display flex items-center gap-2">
                  <Film className="w-5 h-5 text-[#FFD700]" />
                  Documentales Narrados & Cine BASA
                </h2>
                <button
                  onClick={() => setFilter('movie')}
                  className="text-xs font-bold text-[#FFD700] hover:underline flex items-center gap-1"
                >
                  <span>Ver todos</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-stretch gap-4 overflow-x-auto pb-3 snap-x">
                {movies.map(renderPosterCard)}
              </div>
            </section>
          )}

          {/* Row 2: Series */}
          {series.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg sm:text-xl font-black text-white font-display flex items-center gap-2">
                  <Tv className="w-5 h-5 text-[#FFD700]" />
                  Series Originales BASA (Episodios Completos)
                </h2>
                <button
                  onClick={() => setFilter('series')}
                  className="text-xs font-bold text-[#FFD700] hover:underline flex items-center gap-1"
                >
                  <span>Ver todas</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-stretch gap-4 overflow-x-auto pb-3 snap-x">
                {series.map(renderPosterCard)}
              </div>
            </section>
          )}

          {/* Row 3: Music Videos & Songs */}
          {musicVideos.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg sm:text-xl font-black text-white font-display flex items-center gap-2">
                  <Music className="w-5 h-5 text-[#FFD700]" />
                  Videoclips Musicales & Estrenos Suno / Gemini
                </h2>
                <button
                  onClick={() => setFilter('music_video')}
                  className="text-xs font-bold text-[#FFD700] hover:underline flex items-center gap-1"
                >
                  <span>Ver todos</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-stretch gap-4 overflow-x-auto pb-3 snap-x">
                {musicVideos.map(renderPosterCard)}
              </div>
            </section>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {filteredList.map(renderPosterCard)}
        </div>
      )}

      {/* Fullscreen Interactive Netflix Cinema & Narrated Documentary Theater Modal */}
      {selectedProd && (
        <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md overflow-y-auto p-3 sm:p-6">
          <audio ref={audioRef} src={audioUrl || undefined} loop />
          <audio ref={ttsRef} src={ttsAudioUrl || undefined} />

          <div className="max-w-5xl mx-auto bg-[#111111] border border-[#FFD700]/35 rounded-2xl overflow-hidden shadow-2xl">
            {/* Theater Top Bar */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 bg-[#0A0A0A] border-b border-zinc-800">
              <div className="min-w-0">
                <div className="text-[11px] font-mono text-[#FFD700] uppercase">
                  {selectedProd.type === 'series'
                    ? `Serie · ${currentEpisode?.title || 'Temporada 1'}`
                    : selectedProd.videoUrl || selectedProd.videoDataUrl
                    ? `Estreno MP4 Real · ${activeAspect === '9:16' ? 'Formato Móvil Reels 9:16' : 'Formato TV / YouTube 16:9'}`
                    : selectedProd.type === 'movie'
                    ? 'Cine Original BASA'
                    : 'Videoclip & Audio Master'}
                </div>
                <h3 className="text-base sm:text-lg font-black text-white truncate font-display">
                  {selectedProd.title}
                </h3>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {selectedProd.verticalVideoUrl && (selectedProd.videoUrl || selectedProd.videoDataUrl) && (
                  <div className="hidden sm:flex items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-lg">
                    <button
                      onClick={() => handleSwitchAspect('16:9')}
                      className={`px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 ${
                        activeAspect === '16:9' ? 'bg-[#FFD700] text-black' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      <span>16:9 TV</span>
                    </button>
                    <button
                      onClick={() => handleSwitchAspect('9:16')}
                      className={`px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 ${
                        activeAspect === '9:16' ? 'bg-[#FFD700] text-black' : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      <span>9:16 Reel</span>
                    </button>
                  </div>
                )}

                <button
                  onClick={closeTheater}
                  className="min-h-[44px] min-w-[44px] rounded-full bg-zinc-800 hover:bg-zinc-700 text-white flex items-center justify-center transition-colors"
                  title="Cerrar Reproductor"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Mobile Aspect Switcher if verticalVideoUrl exists */}
            {selectedProd.verticalVideoUrl && (selectedProd.videoUrl || selectedProd.videoDataUrl) && (
              <div className="sm:hidden flex items-center justify-center gap-2 px-4 py-2 bg-[#0D0D0D] border-b border-zinc-800">
                <button
                  onClick={() => handleSwitchAspect('16:9')}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                    activeAspect === '16:9' ? 'bg-[#FFD700] text-black' : 'bg-zinc-900 text-zinc-300'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>Horizontal 16:9</span>
                </button>
                <button
                  onClick={() => handleSwitchAspect('9:16')}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                    activeAspect === '9:16' ? 'bg-[#FFD700] text-black' : 'bg-zinc-900 text-zinc-300'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Reel Móvil 9:16</span>
                </button>
              </div>
            )}

            {/* Video / Interactive Cinema Viewport */}
            <div
              className={`relative bg-black overflow-hidden flex items-center justify-center ${
                activeAspect === '9:16' ? 'max-h-[72vh] py-2' : 'aspect-video'
              }`}
            >
              {exportedVideoUrl ? (
                <video
                  ref={videoRef}
                  key={exportedVideoUrl}
                  src={exportedVideoUrl}
                  controls
                  autoPlay
                  playsInline
                  preload="metadata"
                  onPlay={() => setIsTheaterPlaying(true)}
                  onPause={() => setIsTheaterPlaying(false)}
                  className={
                    activeAspect === '9:16'
                      ? 'h-[68vh] max-h-[640px] w-auto rounded-lg bg-black shadow-2xl'
                      : 'w-full h-full object-contain bg-black'
                  }
                />
              ) : (
                <>
                  <img
                    src={selectedProd.posterUrl}
                    alt={selectedProd.title}
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover opacity-50 transition-transform duration-[8000ms] ease-linear ${
                      isTheaterPlaying ? 'scale-110' : 'scale-100'
                    }`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-black/70" />

                  <div className="absolute top-4 left-4 right-4 flex items-center justify-between text-xs font-mono">
                    <span className="bg-black/70 border border-zinc-700 px-2.5 py-1 rounded text-[#FFD700]">
                      Escena {activeSceneIdx + 1}/{currentScenes.length} · {activeScene?.location}
                    </span>
                    <span className="bg-black/70 border border-zinc-700 px-2.5 py-1 rounded text-zinc-300 hidden sm:inline">
                      {activeScene?.cameraAngle}
                    </span>
                  </div>

                  <div className="absolute bottom-6 left-4 right-4 sm:left-10 sm:right-10 space-y-2 text-center">
                    <div className="text-xs font-mono text-[#FFD700] uppercase tracking-wider">
                      {activeScene?.title}
                    </div>
                    <div className="inline-block bg-black/80 border border-[#FFD700]/40 rounded-xl px-4 py-3 max-w-3xl">
                      <p className="text-sm sm:text-base font-semibold text-white leading-snug">
                        {activeScene?.narration}
                      </p>
                      {activeScene?.dialogue?.map((d, idx) => (
                        <p key={idx} className="text-xs sm:text-sm text-[#FFE566] mt-1">
                          <strong>{d.speaker}:</strong> &ldquo;{d.line}&rdquo;
                        </p>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Theater Controls Bar */}
            <div className="p-4 sm:p-5 bg-[#141414] border-t border-zinc-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  onClick={() => setIsTheaterPlaying(!isTheaterPlaying)}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-[#FFD700] hover:bg-[#FFE566] text-black font-bold text-xs flex items-center gap-1.5"
                >
                  {isTheaterPlaying ? <Pause className="w-4 h-4 fill-black" /> : <Play className="w-4 h-4 fill-black" />}
                  <span>{isTheaterPlaying ? 'Pausar' : 'Reproducir'}</span>
                </button>

                <button
                  onClick={() => setIsMuted(!isMuted)}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  {isMuted ? <VolumeX className="w-4 h-4 text-red-400" /> : <Volume2 className="w-4 h-4 text-[#FFD700]" />}
                  <span>{isMuted ? 'Silenciado' : 'Audio Activo'}</span>
                </button>

                <button
                  onClick={() => onInteract(selectedProd.id, { like: true })}
                  className="min-h-[40px] px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-rose-400 text-xs font-bold flex items-center gap-1.5"
                >
                  <Heart className="w-4 h-4 fill-rose-500" />
                  <span className="font-mono tabular-nums">{selectedProd.likes.toLocaleString()}</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(selectedProd.videoUrl || selectedProd.videoDataUrl) && (
                  <a
                    href={selectedProd.videoUrl || selectedProd.videoDataUrl}
                    download={`${selectedProd.title.replace(/\s+/g, '_')}_16x9.mp4`}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Descargar MP4 (16:9)</span>
                  </a>
                )}

                {selectedProd.verticalVideoUrl && (
                  <a
                    href={selectedProd.verticalVideoUrl}
                    download={`${selectedProd.title.replace(/\s+/g, '_')}_REEL_9x16.mp4`}
                    className="min-h-[40px] px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-[#FFD700]/40 text-[#FFD700] text-xs font-bold flex items-center gap-1.5"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Descargar Reel (9:16)</span>
                  </a>
                )}

                {(audioUrl || selectedProd.audioUrl) && !(selectedProd.videoUrl || selectedProd.videoDataUrl) && (
                  <a
                    href={audioUrl || selectedProd.audioUrl}
                    download={`${selectedProd.title.replace(/\s+/g, '_')}.${selectedProd.audioUrl ? 'mp3' : 'wav'}`}
                    className="min-h-[40px] px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs font-bold flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Descargar Audio</span>
                  </a>
                )}

                {!(selectedProd.videoUrl || selectedProd.videoDataUrl) && (
                  <>
                    <button
                      onClick={handleExportVideo}
                      disabled={isRenderingVideo}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-[#FFD700]/40 text-[#FFD700] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>
                        {isRenderingVideo
                          ? `Renderizando Video ${renderProgress}%...`
                          : exportedVideoUrl
                          ? 'Re-Renderizar Video HD'
                          : 'Generar Video HD (.WEBM)'}
                      </span>
                    </button>

                    {exportedVideoUrl && !isMp4Url(exportedVideoUrl) && (
                      <a
                        href={exportedVideoUrl}
                        download={`${selectedProd.title.replace(/\s+/g, '_')}.webm`}
                        className="min-h-[40px] px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Bajar Video</span>
                      </a>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Episodes Selector (if Series), Narration Script & Scenes Selector */}
            <div className="p-4 sm:p-6 space-y-4 bg-[#0D0D0D] border-t border-zinc-800">
              {selectedProd.scriptText && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-mono font-bold text-[#FFD700] uppercase">
                      Narración Completa & SEO YouTube / Redes
                    </h4>
                    <button
                      onClick={() => handleCopyYouTubeSeo(selectedProd)}
                      className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-[#FFD700] flex items-center gap-1.5"
                    >
                      {seoCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{seoCopied ? 'Título + Descripción Copiados' : 'Copiar Título & Descripción YouTube'}</span>
                    </button>
                  </div>
                  <p className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-xs sm:text-sm text-zinc-200 leading-relaxed">
                    {selectedProd.scriptText}
                  </p>
                </div>
              )}

              {/* Reparto / Cast Cards */}
              {((selectedProd.cast && selectedProd.cast.length > 0) || onManageCast) && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-mono font-bold text-[#FFD700] uppercase flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" />
                      <span>Reparto &amp; Personajes ({selectedProd.cast?.length || 0})</span>
                    </h4>
                    {onManageCast && (
                      <button
                        onClick={() => {
                          const targetId = selectedProd.id;
                          closeTheater();
                          onManageCast(targetId);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-[#FFD700]/40 text-xs font-bold text-[#FFD700] flex items-center gap-1.5"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Editar / Agregar Personajes</span>
                      </button>
                    )}
                  </div>

                  {selectedProd.cast && selectedProd.cast.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {selectedProd.cast.map((member, idx) => (
                        <div
                          key={member.id}
                          className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 flex items-center gap-3"
                        >
                          <div className="flex items-center gap-1.5 shrink-0">
                            <img
                              src={member.photoUrl}
                              alt={member.name}
                              referrerPolicy="no-referrer"
                              className="w-14 h-14 rounded-lg object-cover border border-[#FFD700]/60 bg-zinc-900"
                            />
                            {member.secondaryPhotoUrl && (
                              <img
                                src={member.secondaryPhotoUrl}
                                alt={`${member.name} secundario`}
                                referrerPolicy="no-referrer"
                                className="w-11 h-14 rounded-lg object-cover border border-zinc-700 bg-zinc-900"
                              />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-[11px] font-mono text-[#FFD700] truncate">
                              {idx === 0 ? 'Actor Principal' : idx === 1 ? '2do Personaje' : `${idx + 1}° Personaje`}
                              {member.chapter ? ` · ${member.chapter}` : ''}
                            </div>
                            <div className="text-xs font-black text-white truncate">{member.name}</div>
                            <div className="text-[11px] text-zinc-300 truncate">{member.role}</div>
                            {member.traits && (
                              <div className="text-[10px] text-zinc-500 line-clamp-1 mt-0.5">{member.traits}</div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {selectedProd.type === 'series' && selectedProd.episodes && selectedProd.episodes.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-mono font-bold text-[#FFD700] uppercase">
                    Episodios de la Temporada
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {selectedProd.episodes.map((ep, idx) => (
                      <button
                        key={idx}
                        onClick={() => {
                          setActiveEpisodeIdx(idx);
                          setActiveSceneIdx(0);
                          setIsTheaterPlaying(true);
                        }}
                        className={`p-3 rounded-xl text-left border transition-colors ${
                          activeEpisodeIdx === idx
                            ? 'bg-[#FFD700]/15 border-[#FFD700] text-white'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <div className="text-xs font-bold">{ep.title}</div>
                        <div className="text-[11px] font-mono text-zinc-400 mt-0.5">{ep.duration}</div>
                        <p className="text-[11px] text-zinc-400 line-clamp-2 mt-1">{ep.synopsis}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {currentScenes.length > 1 && !(selectedProd.videoUrl || selectedProd.videoDataUrl) && (
                <div className="space-y-2">
                  <h4 className="text-xs font-mono font-bold text-zinc-400 uppercase">
                    Escenas Interactivas
                  </h4>
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {currentScenes.map((sc, idx) => (
                      <button
                        key={idx}
                        onClick={() => setActiveSceneIdx(idx)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 border ${
                          activeSceneIdx === idx
                            ? 'bg-[#FFD700] text-black border-[#FFD700] font-bold'
                            : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:bg-zinc-800'
                        }`}
                      >
                        {sc.sceneNumber}. {sc.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {selectedProd.lyrics && (
                <div className="space-y-1.5 pt-2">
                  <h4 className="text-xs font-mono font-bold text-zinc-400 uppercase">Letra Oficial</h4>
                  <pre className="p-3 rounded-xl bg-zinc-950 border border-zinc-800 text-xs text-zinc-300 font-mono whitespace-pre-wrap max-h-48 overflow-y-auto">
                    {selectedProd.lyrics}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
