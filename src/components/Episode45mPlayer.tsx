import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Music,
  Download,
  Share2,
  Smartphone,
  Film,
  Subtitles,
  Clock,
  Check,
  Info,
  Sparkles,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

export interface Episode45mCastMember {
  name: string;
  role: string;
  voiceName: string;
  photoUrl: string;
}

export interface Episode45mLine {
  index: number;
  speaker: string;
  voiceName: string;
  emotion: string;
  stageDirection: string;
  text: string;
  startOffsetSec: number;
  durationSec: number;
  avatarUrl?: string;
}

export interface Episode45mAct {
  actNumber: number;
  roman: string;
  title: string;
  summary: string;
  location: string;
  cameraNote: string;
  timeOfDay: string;
  mood: string;
  startSec: number;
  endSec: number;
  durationSec: number;
  visualUrl: string;
  lines: Episode45mLine[];
}

export interface Episode45mScript {
  seriesId: string;
  seriesTitle: string;
  genre: string;
  seal: string;
  director: string;
  episodeNumber: number;
  totalEpisodesInSeason?: number;
  episodeTitle: string;
  logline: string;
  totalDurationSec: number;
  generatedAt: string;
  modelUsed: string;
  posterUrl: string;
  openingVideoUrl?: string;
  openingAudioUrl?: string;
  cast: Episode45mCastMember[];
  acts: Episode45mAct[];
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

const MOOD_CHORDS: Record<string, number[]> = {
  scifi_mystery: [110, 130.81, 164.81, 220],
  suspense_tension: [98, 116.54, 146.83, 196],
  emotional_drama: [130.81, 155.56, 196, 233.08],
  caribbean_warmth: [146.83, 185.0, 220, 277.18],
  epic_action: [82.41, 123.47, 164.81, 196],
  climax_finale: [130.81, 164.81, 196, 246.94],
};

const MOOD_LABELS: Record<string, string> = {
  scifi_mystery: 'Misterio Orbital',
  suspense_tension: 'Suspenso Forense',
  emotional_drama: 'Drama Humano',
  caribbean_warmth: 'Caribe Vivo',
  epic_action: 'Acción Épica',
  climax_finale: 'Clímax Final',
};

const MOOD_TINTS: Record<string, string> = {
  scifi_mystery: 'from-cyan-950/35 via-transparent to-black/75',
  suspense_tension: 'from-slate-950/50 via-transparent to-black/80',
  emotional_drama: 'from-amber-950/35 via-transparent to-black/75',
  caribbean_warmth: 'from-orange-900/25 via-transparent to-black/70',
  epic_action: 'from-red-950/35 via-transparent to-black/80',
  climax_finale: 'from-indigo-950/35 via-transparent to-black/75',
};

function readSavedProgress(seriesId: string, epNum: number): number {
  try {
    const raw = localStorage.getItem(`basa_watch_${seriesId}_ep${epNum}`);
    const val = raw ? parseFloat(raw) : 0;
    return Number.isFinite(val) && val > 5 ? val : 0;
  } catch {
    return 0;
  }
}

export const Episode45mPlayer: React.FC<{
  seriesId: string;
  episodeNumber?: number;
  totalEpisodes?: number;
  onSelectEpisode?: (epNum: number) => void;
  initialEpisode?: Episode45mScript | null;
  sharedMobileUrl?: string;
  autoScroll?: boolean;
}> = ({
  seriesId,
  episodeNumber = 1,
  totalEpisodes,
  onSelectEpisode,
  initialEpisode = null,
  sharedMobileUrl,
  autoScroll,
}) => {
  const [activeEpNum, setActiveEpNum] = useState<number>(Math.max(1, episodeNumber));
  const [episode, setEpisode] = useState<Episode45mScript | null>(initialEpisode);
  const [loading, setLoading] = useState(!initialEpisode);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState('');

  // Playback state
  const [mode, setMode] = useState<'episode' | 'pilot'>('episode');
  const [playing, setPlaying] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [speed, setSpeed] = useState<1 | 1.25 | 1.5>(1);
  const [voiceMuted, setVoiceMuted] = useState(false);
  const [scoreMuted, setScoreMuted] = useState(false);
  const [showSubs, setShowSubs] = useState(true);
  const [speakingNow, setSpeakingNow] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [nextCountdown, setNextCountdown] = useState<number | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const lastSpokenKeyRef = useRef<string>('');
  const preloadedUrlsRef = useRef<Set<string>>(new Set());
  const wakeLockRef = useRef<any>(null);

  // Web Audio ambient cinema score
  const audioCtxRef = useRef<AudioContext | null>(null);
  const scoreGainRef = useRef<GainNode | null>(null);
  const oscNodesRef = useRef<OscillatorNode[]>([]);

  const seasonTotal = Math.max(
    1,
    totalEpisodes || episode?.totalEpisodesInSeason || activeEpNum
  );

  useEffect(() => {
    setActiveEpNum(Math.max(1, episodeNumber));
  }, [episodeNumber]);

  const mobileLink = useMemo(() => {
    if (sharedMobileUrl) {
      try {
        const u = new URL(sharedMobileUrl);
        u.searchParams.set('ep', String(activeEpNum));
        u.searchParams.set('ep45', '1');
        return u.toString();
      } catch {
        return sharedMobileUrl;
      }
    }
    if (typeof window === 'undefined') return '';
    const u = new URL(window.location.href);
    u.searchParams.set('view', 'public');
    u.searchParams.set('watch', seriesId);
    u.searchParams.set('ep', String(activeEpNum));
    u.searchParams.set('ep45', '1');
    return u.toString();
  }, [seriesId, activeEpNum, sharedMobileUrl]);

  const switchEpisode = useCallback(
    (nextEp: number) => {
      const clamped = Math.max(1, Math.min(seasonTotal, nextEp));
      setNextCountdown(null);
      setPlaying(false);
      lastSpokenKeyRef.current = '';
      setActiveEpNum(clamped);
      onSelectEpisode?.(clamped);
    },
    [seasonTotal, onSelectEpisode]
  );

  const fetchOrCreateEpisode = useCallback(
    async (epToLoad: number, forceGenerate = false) => {
      setError('');
      setNextCountdown(null);
      if (forceGenerate) setGenerating(true);
      else setLoading(true);
      try {
        if (!forceGenerate) {
          const r = await fetch(
            `/api/episode45m/${encodeURIComponent(seriesId)}?ep=${epToLoad}`
          );
          if (r.ok) {
            const d = await r.json();
            if (d?.success && d.episode) {
              setEpisode(d.episode);
              const saved = readSavedProgress(seriesId, epToLoad);
              setCurrentSec(saved < d.episode.totalDurationSec - 15 ? saved : 0);
              setMode('episode');
              setLoading(false);
              return;
            }
          }
        }
        setGenerating(true);
        const gr = await fetch('/api/episode45m/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            seriesId,
            episodeNumber: epToLoad,
            force: forceGenerate,
          }),
        });
        const gd = await gr.json();
        if (!gr.ok || !gd?.success || !gd.episode) {
          setError(gd?.error || `No se pudo cargar el Capítulo ${epToLoad}.`);
          return;
        }
        setEpisode(gd.episode);
        const saved = forceGenerate ? 0 : readSavedProgress(seriesId, epToLoad);
        setCurrentSec(saved < gd.episode.totalDurationSec - 15 ? saved : 0);
        setMode('episode');
      } catch {
        setError(`Error de conexión al cargar el Capítulo ${epToLoad}.`);
      } finally {
        setLoading(false);
        setGenerating(false);
      }
    },
    [seriesId]
  );

  useEffect(() => {
    if (
      initialEpisode &&
      initialEpisode.seriesId === seriesId &&
      initialEpisode.episodeNumber === activeEpNum
    ) {
      setEpisode(initialEpisode);
      setLoading(false);
      return;
    }
    fetchOrCreateEpisode(activeEpNum, false);
  }, [seriesId, activeEpNum, initialEpisode, fetchOrCreateEpisode]);

  useEffect(() => {
    if (autoScroll && stageRef.current) {
      stageRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [autoScroll, episode?.episodeNumber]);

  // Persist watch progress in localStorage (resume on Android / iPhone / Desktop!)
  useEffect(() => {
    if (!episode || currentSec < 2) return;
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem(
          `basa_watch_${seriesId}_ep${episode.episodeNumber}`,
          String(Math.floor(currentSec))
        );
        localStorage.setItem(
          `basa_last_ep_${seriesId}`,
          JSON.stringify({
            ep: episode.episodeNumber,
            sec: Math.floor(currentSec),
            title: episode.episodeTitle,
            updatedAt: Date.now(),
          })
        );
      } catch {
        // ignore quota errors
      }
    }, 1000);
    return () => window.clearTimeout(t);
  }, [seriesId, episode, currentSec]);

  // Auto-next episode countdown when chapter reaches 45:00
  useEffect(() => {
    if (nextCountdown === null) return;
    if (nextCountdown <= 0) {
      const target = activeEpNum + 1;
      setNextCountdown(null);
      if (target <= seasonTotal) {
        switchEpisode(target);
        setTimeout(() => setPlaying(true), 600);
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setNextCountdown((c) => (c === null ? null : c - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [nextCountdown, activeEpNum, seasonTotal, switchEpisode]);

  // Compute current act & line
  const { currentAct, currentLine, actIndex } = useMemo(() => {
    if (!episode || !episode.acts?.length) {
      return { currentAct: null, currentLine: null, actIndex: 0 };
    }
    let idx = episode.acts.findIndex(
      (a) => currentSec >= a.startSec && currentSec < a.endSec
    );
    if (idx < 0)
      idx = currentSec >= episode.totalDurationSec ? episode.acts.length - 1 : 0;
    const act = episode.acts[idx];
    const rel = Math.max(0, currentSec - act.startSec);
    let line = act.lines.find(
      (l) => rel >= l.startOffsetSec && rel < l.startOffsetSec + l.durationSec
    );
    if (!line) line = act.lines[act.lines.length - 1] || null;
    return { currentAct: act, currentLine: line, actIndex: idx };
  }, [episode, currentSec]);

  const stopScore = useCallback(() => {
    oscNodesRef.current.forEach((o) => {
      try {
        o.stop();
        o.disconnect();
      } catch {
        // ignore
      }
    });
    oscNodesRef.current = [];
  }, []);

  const syncScore = useCallback(
    (mood: string, shouldPlay: boolean, ducked: boolean) => {
      if (!shouldPlay || scoreMuted || mode !== 'episode') {
        if (scoreGainRef.current && audioCtxRef.current) {
          scoreGainRef.current.gain.setTargetAtTime(
            0.0001,
            audioCtxRef.current.currentTime,
            0.2
          );
        }
        return;
      }
      try {
        const AudioCtx =
          window.AudioContext || (window as any).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        if (!scoreGainRef.current) {
          const master = ctx.createGain();
          master.gain.value = 0.0001;
          const filter = ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.value = 720;
          filter.Q.value = 1.2;
          filter.connect(master);
          master.connect(ctx.destination);
          scoreGainRef.current = master;
          (scoreGainRef.current as any).__filter = filter;
        }
        const filterNode: BiquadFilterNode = (scoreGainRef.current as any).__filter;
        const freqs = MOOD_CHORDS[mood] || MOOD_CHORDS.scifi_mystery;
        const key = freqs.join(',');
        if (
          (scoreGainRef.current as any).__chordKey !== key ||
          oscNodesRef.current.length === 0
        ) {
          stopScore();
          const newOscs: OscillatorNode[] = [];
          freqs.forEach((f, i) => {
            const osc = ctx.createOscillator();
            osc.type = i === 0 ? 'sawtooth' : i === 1 ? 'triangle' : 'sine';
            osc.frequency.value = i === 0 ? f * 0.5 : f;
            osc.detune.value = (i - 1.5) * 4;
            const g = ctx.createGain();
            g.gain.value = i === 0 ? 0.22 : 0.14;
            osc.connect(g);
            g.connect(filterNode);
            osc.start();
            newOscs.push(osc);
          });
          oscNodesRef.current = newOscs;
          (scoreGainRef.current as any).__chordKey = key;
        }
        const targetGain = ducked ? 0.03 : 0.085;
        scoreGainRef.current.gain.setTargetAtTime(
          targetGain,
          ctx.currentTime,
          0.35
        );
      } catch {
        // ignore audio errors
      }
    },
    [scoreMuted, mode, stopScore]
  );

  useEffect(() => {
    return () => {
      stopScore();
      try {
        audioCtxRef.current?.close();
      } catch {
        // ignore
      }
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
      try {
        wakeLockRef.current?.release?.();
      } catch {
        // ignore
      }
    };
  }, [stopScore]);

  useEffect(() => {
    const nav: any = typeof navigator !== 'undefined' ? navigator : null;
    if (!nav?.wakeLock) return;
    if (playing) {
      nav.wakeLock
        .request('screen')
        .then((lock: any) => {
          wakeLockRef.current = lock;
        })
        .catch(() => {});
    } else if (wakeLockRef.current) {
      wakeLockRef.current.release?.().catch(() => {});
      wakeLockRef.current = null;
    }
  }, [playing]);

  useEffect(() => {
    if (!playing || !episode || mode !== 'episode') return;
    const stepMs = 250;
    const timer = window.setInterval(() => {
      setCurrentSec((prev) => {
        const next = prev + (stepMs / 1000) * speed;
        if (next >= episode.totalDurationSec) {
          setPlaying(false);
          if (activeEpNum < seasonTotal) {
            setNextCountdown(5);
          }
          return episode.totalDurationSec;
        }
        return next;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [playing, episode, speed, mode, activeEpNum, seasonTotal]);

  useEffect(() => {
    if (currentAct) syncScore(currentAct.mood, playing, speakingNow);
  }, [currentAct, playing, speakingNow, syncScore]);

  // Real TTS voice playback with per-episode URL & browser fallback
  useEffect(() => {
    if (!playing || !episode || !currentAct || !currentLine || mode !== 'episode') {
      audioRef.current?.pause();
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
      setSpeakingNow(false);
      return;
    }

    const lineKey = `${episode.seriesId}_e${episode.episodeNumber}_a${currentAct.actNumber}_l${currentLine.index}`;
    if (lastSpokenKeyRef.current === lineKey) return;
    lastSpokenKeyRef.current = lineKey;

    if (voiceMuted) {
      setSpeakingNow(false);
      return;
    }

    const speakFallback = () => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setSpeakingNow(false);
        return;
      }
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(currentLine.text);
        utt.lang = 'es-US';
        utt.rate = Math.min(1.5, 0.96 * speed);
        utt.pitch = /aoede|kore/i.test(currentLine.voiceName) ? 1.12 : 0.92;
        utt.onstart = () => setSpeakingNow(true);
        utt.onend = () => setSpeakingNow(false);
        utt.onerror = () => setSpeakingNow(false);
        window.speechSynthesis.speak(utt);
      } catch {
        setSpeakingNow(false);
      }
    };

    const ttsUrl = `/api/episode45m/tts?seriesId=${encodeURIComponent(
      episode.seriesId
    )}&ep=${episode.episodeNumber}&act=${currentAct.actNumber}&line=${currentLine.index}`;
    const audioEl = audioRef.current;
    if (audioEl) {
      audioEl.src = ttsUrl;
      audioEl.playbackRate = speed;
      audioEl.onplay = () => setSpeakingNow(true);
      audioEl.onended = () => setSpeakingNow(false);
      audioEl.onerror = () => speakFallback();
      audioEl
        .play()
        .then(() => setSpeakingNow(true))
        .catch(() => speakFallback());
    } else {
      speakFallback();
    }

    const nextLine = currentAct.lines[currentLine.index + 1];
    if (nextLine) {
      const nextUrl = `/api/episode45m/tts?seriesId=${encodeURIComponent(
        episode.seriesId
      )}&ep=${episode.episodeNumber}&act=${currentAct.actNumber}&line=${nextLine.index}`;
      if (!preloadedUrlsRef.current.has(nextUrl)) {
        preloadedUrlsRef.current.add(nextUrl);
        fetch(nextUrl).catch(() => {});
      }
    }
  }, [playing, episode, currentAct, currentLine, voiceMuted, speed, mode]);

  const togglePlay = () => {
    setMode('episode');
    setNextCountdown(null);
    if (playing) {
      setPlaying(false);
      audioRef.current?.pause();
      try {
        window.speechSynthesis?.cancel();
      } catch {
        // ignore
      }
    } else {
      if (episode && currentSec >= episode.totalDurationSec - 1) setCurrentSec(0);
      lastSpokenKeyRef.current = '';
      setPlaying(true);
    }
  };

  const jumpToSec = (target: number) => {
    if (!episode) return;
    setNextCountdown(null);
    const clamped = Math.max(0, Math.min(episode.totalDurationSec - 1, target));
    lastSpokenKeyRef.current = '';
    setMode('episode');
    setCurrentSec(clamped);
  };

  const toggleFullscreen = () => {
    const el = stageRef.current;
    if (!el) return;
    const doc: any = document;
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      (doc.exitFullscreen || doc.webkitExitFullscreen)?.call(doc)?.catch?.(() => {});
      setIsFullscreen(false);
    } else {
      const req = el.requestFullscreen || (el as any).webkitRequestFullscreen;
      if (req) {
        req.call(el)?.catch?.(() => {});
        setIsFullscreen(true);
      }
    }
  };

  useEffect(() => {
    const onFs = () => {
      const doc: any = document;
      setIsFullscreen(Boolean(doc.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const handleCopyMobileLink = async () => {
    try {
      await navigator.clipboard.writeText(mobileLink);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  };

  if (loading || generating) {
    return (
      <div className="rounded-3xl border border-[#FFD700]/30 bg-[#0d1016] p-8 text-center space-y-3">
        <Sparkles className="w-8 h-8 text-[#FFD700] mx-auto animate-spin" />
        <div className="text-sm font-black text-white">
          {generating
            ? `Preparando Capítulo ${activeEpNum} Full (45:00 · 9 Actos)...`
            : `Cargando Capítulo ${activeEpNum} en Sala Online...`}
        </div>
        <p className="text-xs text-zinc-400 max-w-md mx-auto">
          Sincronizando dirección de cámara, elenco real y voces en español listas para Android, iPhone y PC.
        </p>
      </div>
    );
  }

  if (error || !episode) {
    return (
      <div className="rounded-3xl border border-rose-500/30 bg-[#0d1016] p-6 text-center space-y-3">
        <Film className="w-8 h-8 text-rose-400 mx-auto" />
        <div className="text-sm font-bold text-white">
          {error || `Capítulo ${activeEpNum} aún no generado.`}
        </div>
        <button
          onClick={() => fetchOrCreateEpisode(activeEpNum, true)}
          className="px-4 py-2.5 rounded-xl bg-[#FFD700] text-black text-xs font-black hover:bg-[#ffe44d]"
        >
          Preparar Capítulo {activeEpNum} Full (45:00)
        </button>
      </div>
    );
  }

  const pct = Math.min(100, (currentSec / Math.max(1, episode.totalDurationSec)) * 100);
  const waHref = `https://wa.me/?text=${encodeURIComponent(
    `Mira el Cap. ${episode.episodeNumber} (45:00) de ${episode.seriesTitle} en Canal BASA TV: ${mobileLink}`
  )}`;
  const moodTint = MOOD_TINTS[currentAct?.mood || 'scifi_mystery'] || MOOD_TINTS.scifi_mystery;

  return (
    <section className="space-y-4">
      <audio ref={audioRef} preload="auto" playsInline className="hidden" />

      {/* Cinema Screening Stage */}
      <div
        ref={stageRef}
        className="rounded-3xl overflow-hidden border border-[#FFD700]/35 bg-black shadow-2xl"
      >
        {/* Top Broadcast Bar with Episode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 bg-gradient-to-b from-black/95 to-black/75 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#E50914] text-white text-[10px] font-black uppercase tracking-wider shrink-0">
              <Clock className="w-3 h-3" />
              CAP. {episode.episodeNumber}/{seasonTotal} · 45:00
            </span>
            <span className="text-xs font-black text-white truncate">
              {episode.seriesTitle} — {episode.episodeTitle}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {seasonTotal > 1 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={activeEpNum <= 1}
                  onClick={() => switchEpisode(activeEpNum - 1)}
                  className="p-1 rounded-lg bg-white/10 text-white disabled:opacity-35 hover:bg-white/20"
                  title="Capítulo anterior"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <select
                  value={activeEpNum}
                  onChange={(e) => switchEpisode(Number(e.target.value))}
                  className="bg-zinc-900 border border-white/15 rounded-lg px-2 py-1 text-[10px] font-bold text-[#FFD700] outline-none"
                  aria-label="Seleccionar capítulo"
                >
                  {Array.from({ length: seasonTotal }, (_, i) => i + 1).map((n) => (
                    <option key={n} value={n}>
                      Cap. {n} (45m)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={activeEpNum >= seasonTotal}
                  onClick={() => switchEpisode(activeEpNum + 1)}
                  className="p-1 rounded-lg bg-white/10 text-white disabled:opacity-35 hover:bg-white/20"
                  title="Siguiente capítulo"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            {episode.openingVideoUrl && (
              <button
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setMode((m) => (m === 'pilot' ? 'episode' : 'pilot'));
                }}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition ${
                  mode === 'pilot'
                    ? 'bg-[#FFD700] text-black border-[#FFD700]'
                    : 'bg-white/10 text-zinc-200 border-white/15 hover:border-[#FFD700]'
                }`}
              >
                {mode === 'pilot' ? 'Volver 45m' : 'Piloto MP4'}
              </button>
            )}
            <span className="text-[11px] font-mono text-[#FFD700] font-bold">
              {fmtTime(currentSec)} / {fmtTime(episode.totalDurationSec)}
            </span>
          </div>
        </div>

        {/* Visual Stage */}
        {mode === 'pilot' && episode.openingVideoUrl ? (
          <div className="relative bg-black aspect-video">
            <video
              src={episode.openingVideoUrl}
              poster={episode.posterUrl}
              controls
              playsInline
              autoPlay
              onEnded={() => {
                setMode('episode');
                setPlaying(true);
              }}
              className="w-full h-full object-contain"
            />
          </div>
        ) : (
          <div
            onClick={togglePlay}
            className="relative aspect-[16/10] sm:aspect-video w-full overflow-hidden bg-black cursor-pointer select-none"
          >
            <img
              key={`${episode.episodeNumber}-${currentAct?.visualUrl}`}
              src={currentAct?.visualUrl || episode.posterUrl}
              alt={currentAct?.title || episode.episodeTitle}
              className={`absolute inset-0 w-full h-full object-cover transition-transform duration-[12000ms] ease-linear ${
                playing
                  ? actIndex % 2 === 0
                    ? 'scale-110 translate-x-2'
                    : 'scale-110 -translate-x-2'
                  : 'scale-100'
              }`}
            />
            <div className={`absolute inset-0 bg-gradient-to-t ${moodTint}`} />
            <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/85" />

            {/* Top Scene Info */}
            {currentAct && (
              <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2 pointer-events-none">
                <div className="rounded-xl bg-black/70 backdrop-blur-sm border border-white/15 px-3 py-1.5 max-w-[75%]">
                  <div className="text-[10px] font-mono font-bold text-[#FFD700] uppercase">
                    Cap. {episode.episodeNumber} · Acto {currentAct.roman} · {currentAct.location} · {currentAct.timeOfDay}
                  </div>
                  <div className="text-xs sm:text-sm font-black text-white truncate">
                    {currentAct.title}
                  </div>
                </div>
                <span className="hidden sm:inline-flex px-2.5 py-1 rounded-lg bg-black/70 border border-[#48e1eb]/40 text-[10px] font-mono text-[#48e1eb]">
                  {MOOD_LABELS[currentAct.mood] || currentAct.mood}
                </span>
              </div>
            )}

            {/* Next Episode Auto-Play Countdown */}
            {nextCountdown !== null && activeEpNum < seasonTotal && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center p-4 gap-3 z-20"
              >
                <div className="text-xs font-mono text-[#48e1eb] uppercase">
                  Capítulo {episode.episodeNumber} finalizado
                </div>
                <div className="text-lg sm:text-2xl font-black text-white text-center">
                  Siguiente Capítulo ({activeEpNum + 1}) en {nextCountdown}s...
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setNextCountdown(null);
                      switchEpisode(activeEpNum + 1);
                      setTimeout(() => setPlaying(true), 400);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#FFD700] text-black text-xs font-black"
                  >
                    Ver Ahora
                  </button>
                  <button
                    type="button"
                    onClick={() => setNextCountdown(null)}
                    className="px-4 py-2 rounded-xl bg-white/10 text-white text-xs font-bold"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {/* Paused Play Button */}
            {!playing && nextCountdown === null && (
              <div className="absolute inset-0 flex flex-col items-center justify-center p-4 bg-black/25">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    togglePlay();
                  }}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-[#FFD700] text-black flex items-center justify-center shadow-[0_0_40px_rgba(255,215,0,0.45)] hover:scale-105 transition"
                  aria-label="Reproducir capítulo online"
                >
                  <Play className="w-8 h-8 sm:w-10 sm:h-10 fill-current ml-1" />
                </button>
                <div className="mt-3 px-3 py-1 rounded-full bg-black/75 border border-white/15 text-[11px] font-bold text-white">
                  {currentSec > 2
                    ? `Continuar Cap. ${episode.episodeNumber} desde ${fmtTime(currentSec)}`
                    : `Reproducir Cap. ${episode.episodeNumber} · 45:00`}
                </div>
              </div>
            )}

            {/* Speaking Actor Portrait + Live Subtitles */}
            {currentLine && (
              <div className="absolute bottom-3 left-3 right-3 flex flex-col gap-2 pointer-events-none">
                <div className="flex items-end gap-2.5">
                  {currentLine.avatarUrl && (
                    <div
                      className={`relative w-12 h-12 sm:w-16 sm:h-16 rounded-xl overflow-hidden border-2 shrink-0 bg-black ${
                        speakingNow
                          ? 'border-[#FFD700] shadow-[0_0_16px_rgba(255,215,0,0.55)]'
                          : 'border-white/25'
                      }`}
                    >
                      <img
                        src={currentLine.avatarUrl}
                        alt={currentLine.speaker}
                        className="w-full h-full object-cover object-top"
                      />
                    </div>
                  )}
                  <div className="rounded-xl bg-black/80 backdrop-blur-md border border-white/15 px-3 py-2 flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[11px] font-black text-[#FFD700] uppercase truncate">
                          {currentLine.speaker}
                        </span>
                        <span className="hidden sm:inline text-[10px] text-[#48e1eb] font-mono truncate">
                          {currentLine.emotion}
                        </span>
                      </div>
                      {speakingNow && (
                        <div className="flex items-end gap-0.5 h-3 shrink-0" aria-hidden>
                          <span className="w-1 bg-[#FFD700] rounded-full animate-pulse h-3" />
                          <span className="w-1 bg-[#48e1eb] rounded-full animate-pulse h-2" />
                          <span className="w-1 bg-[#FFD700] rounded-full animate-pulse h-3" />
                          <span className="w-1 bg-[#48e1eb] rounded-full animate-pulse h-1.5" />
                        </div>
                      )}
                    </div>
                    {showSubs && (
                      <p className="text-xs sm:text-[15px] text-white font-medium leading-snug line-clamp-3">
                        “{currentLine.text}”
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Scrubbable Timeline & Touch Controls */}
        <div className="bg-[#0b0d12] p-3.5 sm:p-4 space-y-3 border-t border-white/10">
          <div className="space-y-1.5">
            <input
              type="range"
              min={0}
              max={episode.totalDurationSec}
              step={1}
              value={Math.floor(currentSec)}
              onChange={(e) => jumpToSec(Number(e.target.value))}
              aria-label="Posición del capítulo en segundos"
              className="w-full h-2.5 rounded-lg appearance-none bg-white/15 accent-[#FFD700] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-zinc-400 px-0.5">
              <span>00:00</span>
              <span className="text-[#FFD700]">
                {Math.round(pct)}% · Acto {currentAct?.roman || 'I'} de IX
              </span>
              <span>45:00</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={togglePlay}
                className="min-h-[44px] px-4 rounded-xl bg-[#FFD700] text-black font-black text-xs flex items-center gap-1.5 hover:bg-[#ffe44d]"
              >
                {playing ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                {playing ? 'Pausar' : 'Reproducir'}
              </button>
              <button
                type="button"
                onClick={() => jumpToSec(currentSec - 15)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 text-white hover:bg-white/15 flex items-center justify-center"
                title="Retroceder 15s"
              >
                <SkipBack className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => jumpToSec(currentSec + 15)}
                className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 text-white hover:bg-white/15 flex items-center justify-center"
                title="Avanzar 15s"
              >
                <SkipForward className="w-4 h-4" />
              </button>
              {activeEpNum < seasonTotal && (
                <button
                  type="button"
                  onClick={() => {
                    switchEpisode(activeEpNum + 1);
                    setTimeout(() => setPlaying(true), 400);
                  }}
                  className="hidden sm:inline-flex min-h-[44px] px-3 rounded-xl bg-[#E50914] hover:bg-[#ff1c28] text-white text-xs font-bold items-center gap-1"
                >
                  Sig. Cap.
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setVoiceMuted((v) => !v)}
                className={`min-h-[40px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 ${
                  voiceMuted
                    ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                    : 'bg-white/5 border-white/15 text-zinc-200'
                }`}
              >
                {voiceMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-[#FFD700]" />}
                Voz
              </button>
              <button
                type="button"
                onClick={() => setScoreMuted((v) => !v)}
                className={`min-h-[40px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 ${
                  scoreMuted
                    ? 'bg-rose-500/20 border-rose-500/40 text-rose-300'
                    : 'bg-white/5 border-white/15 text-zinc-200'
                }`}
              >
                <Music className="w-3.5 h-3.5 text-[#48e1eb]" />
                Música
              </button>
              <button
                type="button"
                onClick={() => setShowSubs((v) => !v)}
                className={`min-h-[40px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 ${
                  showSubs
                    ? 'bg-[#FFD700]/15 border-[#FFD700]/40 text-[#FFD700]'
                    : 'bg-white/5 border-white/15 text-zinc-300'
                }`}
              >
                <Subtitles className="w-3.5 h-3.5" />
                CC
              </button>
              <button
                type="button"
                onClick={() => setSpeed((s) => (s === 1 ? 1.25 : s === 1.25 ? 1.5 : 1))}
                className="min-h-[40px] px-2.5 rounded-xl border border-white/15 bg-white/5 text-[11px] font-mono font-bold text-white"
              >
                {speed}x
              </button>
              <button
                type="button"
                onClick={toggleFullscreen}
                className="min-h-[40px] min-w-[40px] rounded-xl border border-white/15 bg-white/5 text-white flex items-center justify-center"
                title="Pantalla completa"
              >
                {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Share & Downloads */}
      <div className="rounded-2xl border border-[#48e1eb]/30 bg-[#0d1219] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Smartphone className="w-5 h-5 text-[#48e1eb] shrink-0 mt-0.5" />
          <div className="min-w-0">
            <div className="text-xs font-black text-white">
              Enlace Online Directo · Cap. {episode.episodeNumber} (Android / iPhone)
            </div>
            <div className="text-[11px] text-zinc-400 truncate font-mono">{mobileLink}</div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopyMobileLink}
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Share2 className="w-3.5 h-3.5" />}
            {copiedLink ? 'Copiado' : 'Copiar'}
          </button>
          <a
            href={waHref}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold"
          >
            WhatsApp
          </a>
          <a
            href={`/api/episode45m/screenplay/${encodeURIComponent(episode.seriesId)}?ep=${episode.episodeNumber}&format=txt`}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/15 hover:border-[#FFD700] text-[#FFD700] text-xs font-bold flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" />
            Guión
          </a>
          <a
            href={`/api/episode45m/screenplay/${encodeURIComponent(episode.seriesId)}?ep=${episode.episodeNumber}&format=srt`}
            className="px-3 py-2 rounded-xl bg-white/5 border border-white/15 hover:border-[#48e1eb] text-[#48e1eb] text-xs font-bold flex items-center gap-1"
          >
            <Download className="w-3.5 h-3.5" />
            SRT
          </a>
        </div>
      </div>

      {/* 9-Act Grid */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs sm:text-sm font-black uppercase tracking-wider text-white">
            Cap. {episode.episodeNumber} · 9 Actos (45:00 Exactos)
          </h3>
          <button
            type="button"
            onClick={() => fetchOrCreateEpisode(activeEpNum, true)}
            className="px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/15 text-[11px] font-bold text-zinc-300 hover:text-white flex items-center gap-1"
          >
            <RotateCcw className="w-3 h-3" />
            Regenerar Cap. {episode.episodeNumber}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {episode.acts.map((act) => {
            const active = currentAct?.actNumber === act.actNumber;
            return (
              <button
                key={act.actNumber}
                type="button"
                onClick={() => {
                  jumpToSec(act.startSec);
                  setPlaying(true);
                }}
                className={`text-left rounded-2xl border p-3 transition flex gap-3 ${
                  active
                    ? 'border-[#FFD700] bg-[#FFD700]/10'
                    : 'border-white/10 bg-[#0d1016] hover:border-white/25'
                }`}
              >
                <img
                  src={act.visualUrl}
                  alt={act.title}
                  className="w-16 h-16 rounded-xl object-cover shrink-0 bg-black"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1 text-[10px] font-mono">
                    <span className="text-[#FFD700] font-bold">ACTO {act.roman}</span>
                    <span className="text-zinc-400">
                      {fmtTime(act.startSec)}–{fmtTime(act.endSec)}
                    </span>
                  </div>
                  <div className="text-xs font-black text-white truncate mt-0.5">{act.title}</div>
                  <div className="text-[10px] text-zinc-400 truncate mt-0.5">{act.location}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Honest Transparency Footer */}
      <div className="rounded-xl border border-white/10 bg-black/40 p-3 text-[11px] text-zinc-400 flex items-start gap-2">
        <Info className="w-4 h-4 text-[#48e1eb] shrink-0 mt-0.5" />
        <span>
          Cada capítulo completo de <strong>45:00</strong> se reproduce al instante online con <strong>voces reales, música adaptativa por acto, progreso guardado automático y paso al siguiente capítulo</strong>, sin requerir archivos MP4 de gigabytes.
        </span>
      </div>
    </section>
  );
};
