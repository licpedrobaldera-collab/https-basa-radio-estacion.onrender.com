import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Sparkles,
  Music,
  Mic,
  Square,
  Upload,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  Download,
  Sliders,
  Compass,
  Video,
  Layers,
  Wand2,
  MoreHorizontal,
  RefreshCw,
  Scissors,
  Archive,
  FileAudio,
  ArrowLeft,
  Check,
  ShieldCheck,
  Globe,
  Headphones,
} from 'lucide-react';
import {
  YoelfriProject,
  YoelfriTrackVersion,
  YoelfriAudioReference,
  YoelfriPromptHistory,
  YoelfriMode,
  YoelfriStemAsset,
} from '../../types';

interface YoelfriStudioModuleProps {
  onExitToBasa?: () => void;
  onSyncWithCatalog?: (track: {
    titulo: string;
    genero: string;
    protagonista: string;
    lugar: string;
    bpm: string;
    reproducciones: number;
    letra?: string;
    promptSuno?: string;
  }) => void;
}

type SidebarView = 'explore' | 'create' | 'video' | 'studio';
type UiLang = 'es' | 'en';

interface GenreOption {
  name: string;
  region: 'República Dominicana' | 'Caribe / Latam' | 'USA / UK' | 'Global';
  defaultBpm: number;
  defaultKey: string;
}

const GENRE_OPTIONS: GenreOption[] = [
  { name: 'Bachata Moderna / Urbana', region: 'República Dominicana', defaultBpm: 128, defaultKey: 'E Minor' },
  { name: 'Dembow Dominicano', region: 'República Dominicana', defaultBpm: 128, defaultKey: 'F# Minor' },
  { name: 'Merengue Clásico', region: 'República Dominicana', defaultBpm: 140, defaultKey: 'C Major' },
  { name: 'Perico Ripiao / Merengue Típico', region: 'República Dominicana', defaultBpm: 148, defaultKey: 'D Major' },
  { name: 'Salsa Dominicana', region: 'Caribe / Latam', defaultBpm: 176, defaultKey: 'D Minor' },
  { name: 'Reggaeton RD', region: 'Caribe / Latam', defaultBpm: 96, defaultKey: 'A Minor' },
  { name: 'Afrobeat RD / Afro-Dembow', region: 'Global', defaultBpm: 110, defaultKey: 'G# Minor' },
  { name: 'Pop Internacional', region: 'USA / UK', defaultBpm: 118, defaultKey: 'C Major' },
  { name: 'R&B / Neo-Soul Global', region: 'USA / UK', defaultBpm: 88, defaultKey: 'Eb Major' },
  { name: 'Hip-Hop / Trap Global', region: 'USA / UK', defaultBpm: 140, defaultKey: 'C# Minor' },
  { name: 'Jazz / Lo-Fi Chill', region: 'Global', defaultBpm: 86, defaultKey: 'F Major' },
  { name: 'EDM / House Club', region: 'Global', defaultBpm: 126, defaultKey: 'D Minor' },
  { name: 'Cine Orquestal / Épico', region: 'Global', defaultBpm: 92, defaultKey: 'D Minor' },
];

const FUSION_PRESETS = [
  {
    id: 'fusion-bachata-pop-rnb',
    title: 'Bachata + Pop + R&B',
    region: 'República Dominicana',
    bpm: 126,
    key: 'E Minor',
    genres: ['Bachata Moderna / Urbana', 'Pop Internacional', 'R&B / Neo-Soul Global'],
    prompt: 'Bachata romántica moderna fusionada con acordes R&B suaves y hook pop internacional',
  },
  {
    id: 'fusion-merengue-dembow-urbano',
    title: 'Merengue + Dembow + Urbano',
    region: 'República Dominicana',
    bpm: 134,
    key: 'D Major',
    genres: ['Merengue Clásico', 'Dembow Dominicano', 'Reggaeton RD'],
    prompt: 'Explosión bailable caribeña con mambo de metales, güira viva y bajo 808 pesado',
  },
  {
    id: 'fusion-salsa-jazz',
    title: 'Salsa + Jazz Latino',
    region: 'Caribe / Latam',
    bpm: 116,
    key: 'Eb Major',
    genres: ['Salsa Dominicana', 'Jazz / Lo-Fi Chill'],
    prompt: 'Piano montuno sofisticado con metales de salsa dura e improvisación de jazz latino',
  },
  {
    id: 'fusion-afro-dembow-pop',
    title: 'Afrobeats + Dembow + Pop',
    region: 'Global',
    bpm: 112,
    key: 'G# Minor',
    genres: ['Afrobeat RD / Afro-Dembow', 'Dembow Dominicano', 'Pop Internacional'],
    prompt: 'Groove mundial Amapiano log drum con guitarra limpia y coro bailable para radio global',
  },
];

const MUSICAL_KEYS = ['A Minor', 'E Minor', 'D Minor', 'C Major', 'D Major', 'G Major', 'Eb Major', 'F# Minor', 'Bb Major', 'C# Minor'];

const VOCAL_TYPES = [
  { id: 'Masculina Juvenil', es: 'Masculina Juvenil', en: 'Youth Male' },
  { id: 'Femenina', es: 'Voz Femenina', en: 'Female Lead' },
  { id: 'Coro Tropical/Gospel', es: 'Coro Tropical / Gospel', en: 'Tropical / Gospel Choir' },
  { id: 'Infantil', es: 'Voz Infantil', en: 'Kids Vocal' },
  { id: 'Solo Instrumental', es: 'Solo Instrumental', en: 'Instrumental Only' },
];

const LYRIC_SECTIONS = ['[Intro]', '[Verso 1]', '[Pre-Coro]', '[Coro]', '[Puente]', '[Mambo/Solo]', '[Outro]'];

const I18N = {
  es: {
    explore: 'Explore',
    createMusic: 'Create Music',
    createVideo: 'Create Video',
    studio: 'Studio',
    humBanner: 'Voz IA / Tarareo (20s)',
    humRecording: 'Grabando Tarareo...',
    agent: 'Agent',
    custom: 'Custom',
    remix: 'Remix',
    genresLabel: 'Fusión de Géneros (máx. 3)',
    regionLabel: 'País / Región',
    promptPlaceholder: 'Describe tu canción, historia, vibra e instrumentos (ej. Bachata moderna con guitarra requinto y R&B)...',
    lyricsLabel: 'Estructura de Letras (Gemini 3.5 Flash Lite / Helium)',
    structureBtn: 'Estructurar con Gemini',
    refTitle: 'Audio de Referencia o Tarareo (20s)',
    uploadRef: 'Subir MP3 / WAV',
    recordHum: 'Grabar Tarareo 20s',
    generateBtn: 'Generar 3 Versiones (Original · Acústica · Bailable)',
    queueTitle: 'Cola de Generación y Biblioteca',
    openStudio: 'Abrir en Studio',
    instrumentalToggle: 'Instrumental',
    vocalToggle: 'Vocal Mix',
    lufsBadge: '-14 LUFS Streaming Ready',
    autoSaved: 'Auto-guardado SQL',
    backBasa: 'Volver a BASA TV',
  },
  en: {
    explore: 'Explore',
    createMusic: 'Create Music',
    createVideo: 'Create Video',
    studio: 'Studio',
    humBanner: 'AI Voice / Hum (20s)',
    humRecording: 'Recording Hum...',
    agent: 'Agent',
    custom: 'Custom',
    remix: 'Remix',
    genresLabel: 'Genre Fusion (max 3)',
    regionLabel: 'Country / Region',
    promptPlaceholder: 'Describe your song story, mood, instruments and vocal vibe...',
    lyricsLabel: 'Lyrics Structurer (Gemini 3.5 Flash Lite / Helium)',
    structureBtn: 'Structure with Gemini',
    refTitle: 'Audio Reference or 20s Hum',
    uploadRef: 'Upload MP3 / WAV',
    recordHum: 'Record 20s Hum',
    generateBtn: 'Generate 3 Versions (Original · Acoustic · Dance)',
    queueTitle: 'Generation Queue & Track Library',
    openStudio: 'Open in Studio',
    instrumentalToggle: 'Instrumental',
    vocalToggle: 'Vocal Mix',
    lufsBadge: '-14 LUFS Streaming Ready',
    autoSaved: 'SQL Auto-Saved',
    backBasa: 'Back to BASA TV',
  },
};

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const YoelfriStudioModule: React.FC<YoelfriStudioModuleProps> = ({ onExitToBasa, onSyncWithCatalog }) => {
  const [lang, setLang] = useState<UiLang>('es');
  const t = I18N[lang];

  const [sidebarView, setSidebarView] = useState<SidebarView>(() => {
    if (typeof window !== 'undefined' && window.location.pathname.startsWith('/studio')) {
      return 'studio';
    }
    return 'create';
  });

  // Composition & Auto-Save State
  const [projectId, setProjectId] = useState<string>(() => `proj-${Date.now()}`);
  const [mode, setMode] = useState<YoelfriMode>('agent');
  const [modelUsed, setModelUsed] = useState<string>('Mureka/BASA V11 + Gemini 3.5 Flash Lite');
  const [title, setTitle] = useState<string>('NOCHE CIAN EN SANTO DOMINGO');
  const [selectedGenres, setSelectedGenres] = useState<string[]>(['Bachata Moderna / Urbana', 'Pop Internacional', 'R&B / Neo-Soul Global']);
  const [regionFilter, setRegionFilter] = useState<string>('República Dominicana');
  const [bpm, setBpm] = useState<number>(126);
  const [musicalKey, setMusicalKey] = useState<string>('E Minor');
  const [targetDurationSec, setTargetDurationSec] = useState<number>(44);
  const [vocalType, setVocalType] = useState<string>('Masculina Juvenil');
  const [songLanguage, setSongLanguage] = useState<string>('es');
  const [prompt, setPrompt] = useState<string>('Fusión romántica nocturna con guitarra requinto, piano R&B y percusión caribeña limpia a 48kHz.');
  const [lyrics, setLyrics] = useState<string>(`[Intro]\n(Bachata + Pop + R&B · 48kHz)\n\n[Verso 1]\nLuces cian sobre la avenida en calma,\nCada nota limpia me llega hasta el alma.\n\n[Pre-Coro]\nSube el bajo que ya rompe el compás...\n\n[Coro]\nEsta fusión no se detiene jamás,\nDe Los Frailes pal mundo a brillar.\n\n[Puente]\nSolo guitarra y voz en la oscuridad.\n\n[Mambo/Solo]\n(Requinto Dorado & Sintetizador)\n\n[Outro]\nYOELFRI MUSIC AI STUDIO FULL.`);

  const [autoSaveState, setAutoSaveState] = useState<'idle' | 'saving' | 'saved'>('saved');
  const [engineLabel, setEngineLabel] = useState<string>('BASA 48kHz Multi-Stem Engine (-14 LUFS)');

  // Data from SQLite backend
  const [projects, setProjects] = useState<YoelfriProject[]>([]);
  const [versions, setVersions] = useState<YoelfriTrackVersion[]>([]);
  const [promptHistory, setPromptHistory] = useState<YoelfriPromptHistory[]>([]);
  const [references, setReferences] = useState<YoelfriAudioReference[]>([]);
  const [activeRefId, setActiveRefId] = useState<string | null>(null);

  // Generation / Action Flags
  const [isStructuringLyrics, setIsStructuringLyrics] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [librarySearch, setLibrarySearch] = useState('');
  const [variantFilter, setVariantFilter] = useState<'all' | 'original' | 'acustica' | 'bailable'>('all');
  const [toast, setToast] = useState<string | null>(null);

  // 20-Second Mic Hum Recorder State
  const [isRecordingHum, setIsRecordingHum] = useState(false);
  const [humSecondsLeft, setHumSecondsLeft] = useState(20);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const humChunksRef = useRef<Blob[]>([]);
  const humTimerRef = useRef<number | null>(null);

  // Global Bottom AudioPlayer State
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [activeTrack, setActiveTrack] = useState<YoelfriTrackVersion | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playerStemMode, setPlayerStemMode] = useState<'vocal' | 'instrumental'>('vocal');
  const [currentTimeSec, setCurrentTimeSec] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [volume, setVolume] = useState(0.9);
  const [isMuted, setIsMuted] = useState(false);

  // Multitrack DAW Studio View State (Web Audio API Synchronized 5-Stem Engine)
  const [studioTrackId, setStudioTrackId] = useState<string | null>(null);
  const [studioStems, setStudioStems] = useState<YoelfriStemAsset[]>([]);
  const [dawPlaying, setDawPlaying] = useState(false);
  const [dawPosition, setDawPosition] = useState(0);
  const [dawLoadingStems, setDawLoadingStems] = useState(false);
  const dawCtxRef = useRef<AudioContext | null>(null);
  const dawBuffersRef = useRef<Map<string, AudioBuffer>>(new Map());
  const dawNodesRef = useRef<Map<string, { source: AudioBufferSourceNode; gain: GainNode }>>(new Map());
  const dawStartOffsetRef = useRef<number>(0);
  const dawStartClockRef = useRef<number>(0);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/yoelfri/bootstrap');
      if (!res.ok) return;
      const data = await res.json();
      if (data.success) {
        setProjects(data.projects || []);
        setVersions(data.versions || []);
        setPromptHistory(data.promptHistory || []);
        setReferences(data.references || []);
        if (data.engineStatus?.label) setEngineLabel(data.engineStatus.label);

        const readyList = (data.versions || []).filter((v: YoelfriTrackVersion) => v.status === 'ready');
        if (readyList.length > 0) {
          setActiveTrack((prev) => prev || readyList[0]);
          setStudioTrackId((prev) => prev || readyList[0].id);
        }
      }
    } catch {
      // ignore transient startup network error
    }
  }, []);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  // Poll while any TrackVersion is in 'rendering' status
  useEffect(() => {
    const hasRendering = versions.some((v) => v.status === 'rendering' || v.status === 'queued');
    if (!hasRendering) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch('/api/yoelfri/bootstrap');
        if (!res.ok) return;
        const data = await res.json();
        if (data.success) {
          setVersions(data.versions || []);
          const firstReady = (data.versions || []).find((v: YoelfriTrackVersion) => v.status === 'ready');
          if (firstReady && !activeTrack) {
            setActiveTrack(firstReady);
          }
        }
      } catch {
        // ignore poll failure
      }
    }, 2200);
    return () => clearInterval(timer);
  }, [versions, activeTrack]);

  // Reactive SQL Auto-Save whenever composition state changes
  useEffect(() => {
    setAutoSaveState('saving');
    const timer = window.setTimeout(async () => {
      try {
        await fetch('/api/yoelfri/projects/autosave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: projectId,
            title,
            mode,
            genres: selectedGenres,
            region: regionFilter,
            bpm,
            musicalKey,
            targetDurationSec,
            vocalType,
            language: songLanguage,
            prompt,
            lyrics,
            referenceId: activeRefId,
          }),
        });
        setAutoSaveState('saved');
      } catch {
        setAutoSaveState('idle');
      }
    }, 650);
    return () => clearTimeout(timer);
  }, [projectId, title, mode, selectedGenres, regionFilter, bpm, musicalKey, targetDurationSec, vocalType, songLanguage, prompt, lyrics, activeRefId]);

  // Sync URL & COEP state awareness when entering Studio view
  const switchSidebarView = (view: SidebarView) => {
    setSidebarView(view);
    if (typeof window !== 'undefined') {
      if (view === 'studio' && !window.location.pathname.startsWith('/studio')) {
        // Keep clean SPA state; direct visit to /studio loads COEP isolation headers from Express
        window.history.replaceState(null, '', '/studio');
      } else if (view !== 'studio' && window.location.pathname.startsWith('/studio')) {
        window.history.replaceState(null, '', '/');
      }
    }
  };

  // Toggle 1 to 3 simultaneous genres
  const toggleGenre = (genreName: string) => {
    setSelectedGenres((prev) => {
      if (prev.includes(genreName)) {
        return prev.length > 1 ? prev.filter((g) => g !== genreName) : prev;
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), genreName];
      }
      return [...prev, genreName];
    });
  };

  // AI Lyrics Structuring ([Intro], [Verso 1], [Pre-Coro], [Coro], [Puente], [Mambo/Solo], [Outro])
  const handleStructureLyrics = async () => {
    setIsStructuringLyrics(true);
    try {
      const res = await fetch('/api/yoelfri/lyrics-structure', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          prompt,
          rawLyrics: lyrics,
          genres: selectedGenres,
          region: regionFilter,
          language: songLanguage,
          vocalType,
          bpm,
          modelPreference: modelUsed.includes('Helium')
            ? 'gemini-helium'
            : modelUsed.includes('Hydrogen')
            ? 'gemini-4-hydrogen'
            : 'gemini-3.5-flash-lite',
        }),
      });
      const data = await res.json();
      if (data.success && data.lyrics) {
        setLyrics(data.lyrics);
        if (data.title) setTitle(data.title);
        notify(`✓ Letra estructurada con ${data.modelUsed}`);
      }
    } catch {
      notify('No se pudo conectar para estructurar la letra');
    } finally {
      setIsStructuringLyrics(false);
    }
  };

  // Upload Reference Audio (MP3/WAV)
  const handleReferenceFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = String(reader.result || '');
      try {
        const res = await fetch('/api/yoelfri/reference', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            filename: file.name,
            sourceType: 'upload',
            audioBase64: base64,
          }),
        });
        const data = await res.json();
        if (data.success && data.reference) {
          setReferences((prev) => [data.reference, ...prev]);
          setActiveRefId(data.reference.id);
          setBpm(data.reference.detectedBpm || bpm);
          notify(`✓ Referencia cargada (${data.reference.detectedBpm} BPM detectado)`);
        }
      } catch {
        notify('Error subiendo referencia');
      }
    };
    reader.readAsDataURL(file);
  };

  // 20-Second Microphone Humming Recorder
  const stopHumRecording = useCallback(() => {
    if (humTimerRef.current) {
      window.clearInterval(humTimerRef.current);
      humTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecordingHum(false);
  }, []);

  const startHumRecording = async () => {
    if (isRecordingHum) {
      stopHumRecording();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream);
      humChunksRef.current = [];
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) humChunksRef.current.push(ev.data);
      };

      mr.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const blob = new Blob(humChunksRef.current, { type: mr.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = async () => {
          const base64 = String(reader.result || '');
          const res = await fetch('/api/yoelfri/reference', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              filename: `tarareo_20s_${Date.now()}.webm`,
              sourceType: 'hum_20s',
              audioBase64: base64,
            }),
          });
          const data = await res.json();
          if (data.success && data.reference) {
            setReferences((prev) => [data.reference, ...prev]);
            setActiveRefId(data.reference.id);
            setBpm(data.reference.detectedBpm || bpm);
            notify(`✓ Tarareo capturado (${data.reference.durationSec}s · ${data.reference.detectedBpm} BPM)`);
          }
        };
        reader.readAsDataURL(blob);
      };

      mr.start();
      setIsRecordingHum(true);
      setHumSecondsLeft(20);
      setSidebarView('create');

      humTimerRef.current = window.setInterval(() => {
        setHumSecondsLeft((prev) => {
          if (prev <= 1) {
            stopHumRecording();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch {
      notify('Activa el permiso del micrófono para grabar tarareo');
    }
  };

  // Generate 3 Comparable Versions (Original, Acústica, Bailable)
  const handleGenerate = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    try {
      const res = await fetch('/api/yoelfri/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          title,
          mode,
          modelUsed,
          genres: selectedGenres,
          region: regionFilter,
          bpm,
          musicalKey,
          targetDurationSec,
          vocalType,
          language: songLanguage,
          prompt,
          lyrics,
          referenceId: activeRefId,
        }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.versions)) {
        setVersions((prev) => [...data.versions, ...prev]);
        notify('🎵 Generando 3 versiones: Original, Acústica y Bailable...');
        if (onSyncWithCatalog) {
          onSyncWithCatalog({
            titulo: title,
            genero: selectedGenres.join(' + '),
            protagonista: 'Lic. Pedro Baldera · YOELFRI STUDIO',
            lugar: regionFilter,
            bpm: `${bpm} BPM`,
            reproducciones: 1,
            letra: lyrics,
            promptSuno: prompt,
          });
        }
        loadBootstrap();
      }
    } catch {
      notify('Error iniciando generación');
    } finally {
      setIsGenerating(false);
    }
  };

  // Item Actions: Remix, Extend, Separate Stems, Create Video
  const handleTrackAction = async (
    version: YoelfriTrackVersion,
    action: 'remix' | 'extend' | 'separate-stems' | 'create-video'
  ) => {
    setMenuOpenId(null);
    setBusyActionId(version.id);
    try {
      const res = await fetch(`/api/yoelfri/track/${version.id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (data.success) {
        if (action === 'separate-stems') {
          setStudioTrackId(version.id);
          setStudioStems(version.stems || []);
          switchSidebarView('studio');
          notify(`✓ 5 Stems cargados en Studio (${version.title})`);
        } else if (action === 'create-video' && data.version) {
          setVersions((prev) => prev.map((v) => (v.id === data.version.id ? data.version : v)));
          setStudioTrackId(data.version.id);
          switchSidebarView('video');
          notify('✓ Video MP4 Studio renderizado con éxito');
        } else if (data.version) {
          setVersions((prev) => [data.version, ...prev]);
          notify(`✓ ${data.version.variantLabel} en cola de renderizado`);
        }
      }
    } catch {
      notify('No se pudo ejecutar la acción');
    } finally {
      setBusyActionId(null);
    }
  };

  // Bottom AudioPlayer Logic (preserves playback timestamp on Vocal <-> Instrumental switch)
  const playVersion = useCallback((v: YoelfriTrackVersion, stemMode?: 'vocal' | 'instrumental') => {
    if (v.status !== 'ready') return;
    const modeToUse = stemMode || playerStemMode;
    setActiveTrack(v);
    if (stemMode) setPlayerStemMode(stemMode);
    setTimeout(() => {
      const el = audioRef.current;
      if (!el) return;
      const src = modeToUse === 'instrumental' ? v.instrumentalUrl || v.masterMp3Url : v.masterMp3Url;
      if (el.getAttribute('data-src') !== src) {
        el.src = src;
        el.setAttribute('data-src', src);
      }
      el.play().then(() => setIsPlaying(true)).catch(() => {});
    }, 30);
  }, [playerStemMode]);

  const togglePlayerStemMode = () => {
    if (!activeTrack) return;
    const nextMode = playerStemMode === 'vocal' ? 'instrumental' : 'vocal';
    setPlayerStemMode(nextMode);
    const el = audioRef.current;
    if (!el) return;
    const savedTime = el.currentTime || 0;
    const wasPlaying = !el.paused;
    const nextSrc = nextMode === 'instrumental' ? activeTrack.instrumentalUrl || activeTrack.masterMp3Url : activeTrack.masterMp3Url;
    el.src = nextSrc;
    el.setAttribute('data-src', nextSrc);
    el.currentTime = savedTime;
    if (wasPlaying) {
      el.play().catch(() => {});
    }
  };

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = isMuted ? 0 : volume;
  }, [volume, isMuted]);

  // Multitrack DAW Studio Logic (5-Stem Synchronized Web Audio Engine)
  const studioTrack = useMemo(
    () => versions.find((v) => v.id === studioTrackId) || versions.find((v) => v.status === 'ready') || null,
    [versions, studioTrackId]
  );

  useEffect(() => {
    if (studioTrack) {
      setStudioStems(studioTrack.stems || []);
    }
  }, [studioTrack]);

  const stopDawPlayback = useCallback(() => {
    dawNodesRef.current.forEach(({ source }) => {
      try {
        source.stop();
      } catch {
        // ignore
      }
    });
    dawNodesRef.current.clear();
    setDawPlaying(false);
  }, []);

  const applyDawGains = useCallback((stemsList: YoelfriStemAsset[]) => {
    const anySolo = stemsList.some((s) => s.soloed);
    stemsList.forEach((s) => {
      const node = dawNodesRef.current.get(s.stemType);
      if (!node || !dawCtxRef.current) return;
      const audible = anySolo ? s.soloed : !s.muted;
      const linearGain = audible ? Math.pow(10, s.gainDb / 20) : 0;
      node.gain.gain.setTargetAtTime(linearGain, dawCtxRef.current.currentTime, 0.02);
    });
  }, []);

  const startDawPlayback = async (offsetSec = dawPosition) => {
    if (!studioTrack || studioStems.length === 0) return;
    stopDawPlayback();
    setDawLoadingStems(true);
    try {
      if (!dawCtxRef.current) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        dawCtxRef.current = new AudioCtx();
      }
      const ctx = dawCtxRef.current;
      if (ctx.state === 'suspended') await ctx.resume();

      // Pause bottom AudioPlayer to avoid double audio
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setIsPlaying(false);
      }

      // Fetch and decode any uncached stems
      await Promise.all(
        studioStems.map(async (st) => {
          const cacheKey = `${studioTrack.id}:${st.stemType}`;
          if (!dawBuffersRef.current.has(cacheKey)) {
            const resp = await fetch(st.fileUrl);
            const arr = await resp.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arr);
            dawBuffersRef.current.set(cacheKey, decoded);
          }
        })
      );

      const startTime = ctx.currentTime + 0.04;
      const anySolo = studioStems.some((s) => s.soloed);

      studioStems.forEach((st) => {
        const buf = dawBuffersRef.current.get(`${studioTrack.id}:${st.stemType}`);
        if (!buf) return;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        const audible = anySolo ? st.soloed : !st.muted;
        gain.gain.value = audible ? Math.pow(10, st.gainDb / 20) : 0;
        src.connect(gain);
        gain.connect(ctx.destination);
        const safeOffset = Math.max(0, Math.min(buf.duration - 0.1, offsetSec));
        src.start(startTime, safeOffset);
        dawNodesRef.current.set(st.stemType, { source: src, gain });
      });

      dawStartOffsetRef.current = offsetSec;
      dawStartClockRef.current = ctx.currentTime;
      setDawPlaying(true);
    } catch {
      notify('Error decodificando stems multipista');
    } finally {
      setDawLoadingStems(false);
    }
  };

  useEffect(() => {
    if (!dawPlaying || !dawCtxRef.current || !studioTrack) return;
    const raf = window.setInterval(() => {
      if (!dawCtxRef.current) return;
      const elapsed = dawCtxRef.current.currentTime - dawStartClockRef.current + dawStartOffsetRef.current;
      if (elapsed >= studioTrack.durationSec) {
        stopDawPlayback();
        setDawPosition(0);
      } else {
        setDawPosition(elapsed);
      }
    }, 100);
    return () => clearInterval(raf);
  }, [dawPlaying, studioTrack, stopDawPlayback]);

  useEffect(() => {
    return () => stopDawPlayback();
  }, [stopDawPlayback]);

  const updateStemConsole = (stemType: YoelfriStemAsset['stemType'], patch: Partial<YoelfriStemAsset>) => {
    setStudioStems((prev) => {
      const next = prev.map((s) => (s.stemType === stemType ? { ...s, ...patch } : s));
      applyDawGains(next);
      if (studioTrack) {
        fetch(`/api/yoelfri/stems/${studioTrack.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stems: next }),
        }).catch(() => {});
      }
      return next;
    });
  };

  const filteredVersions = useMemo(() => {
    return versions.filter((v) => {
      if (variantFilter !== 'all' && v.variantSlug !== variantFilter) return false;
      if (librarySearch.trim()) {
        const q = librarySearch.toLowerCase();
        return (
          v.title.toLowerCase().includes(q) ||
          v.genres.some((g) => g.toLowerCase().includes(q)) ||
          v.variantLabel.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [versions, variantFilter, librarySearch]);

  const readyVersions = useMemo(() => versions.filter((v) => v.status === 'ready'), [versions]);

  return (
    <div className="h-screen w-full overflow-hidden flex flex-col bg-[#000000] text-[#f5f7fa] font-body select-none">
      {/* 1. FIXED TOP HEADER */}
      <header className="h-14 shrink-0 bg-[#0d1112] border-b border-white/10 px-4 flex items-center justify-between gap-3 z-30">
        <div className="flex items-center gap-3 min-w-0">
          {onExitToBasa && (
            <button
              onClick={() => {
                stopDawPlayback();
                onExitToBasa();
              }}
              className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 border border-white/10"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-[#48e1eb]" />
              <span className="hidden sm:inline">{t.backBasa}</span>
            </button>
          )}
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#48e1eb]/15 border border-[#48e1eb]/50 flex items-center justify-center shrink-0">
              <Music className="w-4 h-4 text-[#48e1eb]" />
            </div>
            <div className="truncate">
              <div className="font-grotesk font-bold text-sm tracking-tight text-white truncate">
                YOELFRI <span className="text-[#48e1eb]">MUSIC AI STUDIO</span> FULL
              </div>
              <div className="text-[10px] font-mono text-zinc-400 truncate">
                Mureka Workflow · BASA AUDIO VISIÓN INTERNACIONAL
              </div>
            </div>
          </div>
        </div>

        {/* Center Quick Banner: Voz IA / Tarareo (20s) */}
        <button
          onClick={startHumRecording}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 border transition-colors ${
            isRecordingHum
              ? 'bg-red-500/20 border-red-400 text-red-200 animate-pulse'
              : 'bg-[#48e1eb]/12 border-[#48e1eb]/45 text-[#48e1eb] hover:bg-[#48e1eb]/20'
          }`}
        >
          {isRecordingHum ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5" />}
          <span>{isRecordingHum ? `${t.humRecording} (${humSecondsLeft}s)` : t.humBanner}</span>
        </button>

        {/* Right: Language ES/EN + Auto-Save + Session */}
        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden xl:inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-400 px-2 py-1 rounded bg-white/5 border border-white/10">
            <Check className="w-3 h-3 text-[#48e1eb]" />
            {autoSaveState === 'saving' ? 'Guardando...' : t.autoSaved}
          </span>

          <div className="flex items-center rounded-lg bg-black border border-white/15 p-0.5 text-[11px] font-semibold">
            <button
              onClick={() => setLang('es')}
              className={`px-2 py-1 rounded ${lang === 'es' ? 'bg-[#48e1eb] text-black' : 'text-zinc-400 hover:text-white'}`}
            >
              ES
            </button>
            <button
              onClick={() => setLang('en')}
              className={`px-2 py-1 rounded ${lang === 'en' ? 'bg-[#48e1eb] text-black' : 'text-zinc-400 hover:text-white'}`}
            >
              EN
            </button>
          </div>
        </div>
      </header>

      {/* Mobile View Switcher */}
      <div className="md:hidden shrink-0 bg-[#0d1112] border-b border-white/10 px-2 py-1.5 flex items-center gap-1 overflow-x-auto">
        {(
          [
            { id: 'explore', label: t.explore, icon: Compass },
            { id: 'create', label: t.createMusic, icon: Sparkles },
            { id: 'video', label: t.createVideo, icon: Video },
            { id: 'studio', label: t.studio, icon: Layers },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = sidebarView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => switchSidebarView(item.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                active ? 'bg-[#48e1eb] text-black font-bold' : 'text-zinc-400 bg-white/5'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 2. CENTER WORKSPACE (SIDEBAR + MAIN PANEL) */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* LEFT SIDEBAR */}
        <aside className="hidden md:flex w-56 shrink-0 bg-[#0d1112] border-r border-white/10 flex-col justify-between p-3 overflow-y-auto">
          <div className="space-y-1.5">
            {(
              [
                { id: 'explore', label: t.explore, icon: Compass },
                { id: 'create', label: t.createMusic, icon: Sparkles },
                { id: 'video', label: t.createVideo, icon: Video },
                { id: 'studio', label: t.studio, icon: Layers },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = sidebarView === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => switchSidebarView(item.id)}
                  className={`w-full px-3 py-2.5 rounded-lg text-xs font-grotesk font-semibold flex items-center gap-2.5 transition-colors ${
                    active
                      ? 'bg-[#48e1eb] text-black'
                      : 'text-zinc-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}

            {/* Recent Prompt History & Projects */}
            <div className="pt-5">
              <div className="px-2 text-[10px] font-mono uppercase tracking-wider text-zinc-500 mb-2">
                Historial SQL ({projects.length})
              </div>
              <div className="space-y-1 max-h-60 overflow-y-auto pr-1">
                {projects.slice(0, 6).map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      setProjectId(p.id);
                      setTitle(p.title);
                      setSelectedGenres(p.genres.length ? p.genres : ['Bachata Moderna / Urbana']);
                      setBpm(p.bpm);
                      setMusicalKey(p.musicalKey);
                      setPrompt(p.prompt);
                      setLyrics(p.lyrics);
                      setVocalType(p.vocalType);
                      setSidebarView('create');
                      notify(`Proyecto cargado: ${p.title}`);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg bg-black/50 hover:bg-white/5 border border-white/5 transition-colors"
                  >
                    <div className="text-[11px] font-medium text-zinc-200 truncate">{p.title}</div>
                    <div className="text-[10px] font-mono text-zinc-500 truncate">
                      {p.genres[0]} · {p.bpm} BPM
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-white/10 space-y-1.5 text-[10px] text-zinc-400 font-mono">
            <div className="flex items-center gap-1.5 text-[#48e1eb]">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{t.lufsBadge}</span>
            </div>
            <div className="truncate text-zinc-500" title={engineLabel}>
              {engineLabel}
            </div>
          </div>
        </aside>

        {/* CENTER CONTENT VIEWPORT */}
        <section className="flex-1 min-w-0 h-full overflow-hidden bg-[#000000]">
          {/* VIEW A: EXPLORE */}
          {sidebarView === 'explore' && (
            <div className="h-full overflow-y-auto p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-grotesk text-xl font-bold text-white">
                    Explorar Fusiones & Plantillas Globales
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Carga hasta 3 géneros simultáneos con parámetros de estudio y pasa directo al compositor.
                  </p>
                </div>
                <button
                  onClick={() => switchSidebarView('create')}
                  className="px-3.5 py-2 rounded-lg bg-[#48e1eb] text-black text-xs font-bold whitespace-nowrap"
                >
                  Ir a Create Music
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {FUSION_PRESETS.map((preset) => (
                  <div
                    key={preset.id}
                    className="bg-[#0d1112] border border-white/10 hover:border-[#48e1eb]/50 rounded-xl p-4 flex flex-col justify-between gap-3 transition-colors"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-grotesk font-bold text-base text-white">{preset.title}</span>
                        <span className="font-mono text-xs text-[#48e1eb] tabular-nums">
                          {preset.bpm} BPM · {preset.key}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mb-3">{preset.prompt}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {preset.genres.map((g) => (
                          <span
                            key={g}
                            className="text-[11px] font-mono text-zinc-300 bg-black px-2 py-0.5 rounded border border-white/10"
                          >
                            {g}
                          </span>
                        ))}
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setSelectedGenres(preset.genres);
                        setRegionFilter(preset.region);
                        setBpm(preset.bpm);
                        setMusicalKey(preset.key);
                        setPrompt(preset.prompt);
                        setTitle(preset.title.toUpperCase());
                        switchSidebarView('create');
                        notify(`✓ Fusión "${preset.title}" cargada en el compositor`);
                      }}
                      className="w-full py-2 rounded-lg bg-white/5 hover:bg-[#48e1eb] hover:text-black text-xs font-semibold text-[#48e1eb] border border-[#48e1eb]/30 transition-colors"
                    >
                      Usar Fusión en Create Music
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* VIEW B: CREATE MUSIC (DEFAULT 2-COLUMN SPLIT) */}
          {sidebarView === 'create' && (
            <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 overflow-y-auto lg:overflow-hidden">
              {/* LEFT COLUMN: COMPOSITION FORM */}
              <div className="lg:col-span-5 bg-[#0d1112] border border-white/10 rounded-xl p-4 flex flex-col gap-3.5 lg:h-full lg:overflow-y-auto">
                {/* Tabs: [Agent | Custom | Remix] + Engine Selector */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex bg-black border border-white/10 rounded-lg p-0.5">
                    {(['agent', 'custom', 'remix'] as YoelfriMode[]).map((m) => (
                      <button
                        key={m}
                        onClick={() => setMode(m)}
                        className={`px-3 py-1.5 rounded-md text-xs font-grotesk font-semibold capitalize transition-colors ${
                          mode === m ? 'bg-[#48e1eb] text-black' : 'text-zinc-400 hover:text-white'
                        }`}
                      >
                        {t[m]}
                      </button>
                    ))}
                  </div>

                  <select
                    value={modelUsed}
                    onChange={(e) => setModelUsed(e.target.value)}
                    className="bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-zinc-200 focus:border-[#48e1eb] outline-none"
                  >
                    <option value="Mureka/BASA V11 + Gemini 3.5 Flash Lite">Mureka/BASA V11 + Gemini 3.5 Flash Lite</option>
                    <option value="Mureka/BASA V11 + Gemini Helium">Mureka/BASA V11 + Gemini Helium (4 Flash)</option>
                    <option value="Mureka/BASA V11 + Gemini 4 Hydrogen">Mureka/BASA V11 + Gemini 4 Hydrogen</option>
                    <option value="External GPU / Adapter Engine">Adaptador Engine Externo / GPU</option>
                  </select>
                </div>

                {/* Title & Region */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Título de Obra</label>
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:border-[#48e1eb] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1 flex items-center gap-1">
                      <Globe className="w-3 h-3 text-[#48e1eb]" /> {t.regionLabel}
                    </label>
                    <select
                      value={regionFilter}
                      onChange={(e) => setRegionFilter(e.target.value)}
                      className="w-full bg-black border border-white/15 rounded-lg px-2.5 py-2 text-xs text-white focus:border-[#48e1eb] outline-none"
                    >
                      <option value="República Dominicana">República Dominicana</option>
                      <option value="Caribe / Latam">Caribe / Latam</option>
                      <option value="USA / UK">USA / UK</option>
                      <option value="Global">Global</option>
                    </select>
                  </div>
                </div>

                {/* 3-Genre Simultaneous Fusion Selector */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] text-zinc-400">{t.genresLabel}</span>
                    <span className="text-[11px] font-mono text-[#48e1eb] tabular-nums">
                      {selectedGenres.length}/3 activos
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-1 bg-black/60 rounded-lg border border-white/10">
                    {GENRE_OPTIONS.map((g) => {
                      const active = selectedGenres.includes(g.name);
                      return (
                        <button
                          key={g.name}
                          type="button"
                          onClick={() => toggleGenre(g.name)}
                          className={`px-2 py-1 rounded text-[11px] transition-colors ${
                            active
                              ? 'bg-[#48e1eb] text-black font-bold'
                              : 'bg-[#0d1112] text-zinc-300 hover:text-white border border-white/10'
                          }`}
                        >
                          {g.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Parameters Grid: BPM, Key, Duration, Vocal Type, Language */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[10px] text-zinc-400 mb-1">BPM</label>
                    <input
                      type="number"
                      min={68}
                      max={185}
                      value={bpm}
                      onChange={(e) => setBpm(Number(e.target.value) || 126)}
                      className="w-full bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:border-[#48e1eb] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-400 mb-1">Tonalidad</label>
                    <select
                      value={musicalKey}
                      onChange={(e) => setMusicalKey(e.target.value)}
                      className="w-full bg-black border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white focus:border-[#48e1eb] outline-none"
                    >
                      {MUSICAL_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-400 mb-1">Duración (s)</label>
                    <input
                      type="number"
                      min={24}
                      max={180}
                      value={targetDurationSec}
                      onChange={(e) => setTargetDurationSec(Number(e.target.value) || 44)}
                      className="w-full bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-white focus:border-[#48e1eb] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-zinc-400 mb-1">Idioma</label>
                    <select
                      value={songLanguage}
                      onChange={(e) => setSongLanguage(e.target.value)}
                      className="w-full bg-black border border-white/15 rounded-lg px-2 py-1.5 text-xs text-white focus:border-[#48e1eb] outline-none"
                    >
                      <option value="es">Español</option>
                      <option value="en">English</option>
                      <option value="fr">Français</option>
                      <option value="pt">Português</option>
                      <option value="it">Italiano</option>
                      <option value="de">Deutsch</option>
                      <option value="ja">日本語</option>
                      <option value="ko">한국어</option>
                    </select>
                  </div>
                </div>

                {/* Vocal Type Selector */}
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Tipo de Voz</label>
                  <div className="flex flex-wrap gap-1.5">
                    {VOCAL_TYPES.map((vt) => (
                      <button
                        key={vt.id}
                        type="button"
                        onClick={() => setVocalType(vt.id)}
                        className={`px-2.5 py-1 rounded text-[11px] transition-colors ${
                          vocalType === vt.id
                            ? 'bg-[#48e1eb]/20 text-[#48e1eb] border border-[#48e1eb]'
                            : 'bg-black text-zinc-400 border border-white/10 hover:text-white'
                        }`}
                      >
                        {lang === 'en' ? vt.en : vt.es}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Idea / Prompt */}
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">Idea Musical / Prompt</label>
                  <textarea
                    rows={2}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder={t.promptPlaceholder}
                    className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:border-[#48e1eb] outline-none resize-none"
                  />
                </div>

                {/* Lyrics Editor + Structure Tags + Gemini Button */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] text-zinc-400">{t.lyricsLabel}</span>
                    <button
                      type="button"
                      onClick={handleStructureLyrics}
                      disabled={isStructuringLyrics}
                      className="px-2.5 py-1 rounded bg-[#48e1eb]/15 hover:bg-[#48e1eb]/25 border border-[#48e1eb]/45 text-[#48e1eb] text-[11px] font-semibold flex items-center gap-1 disabled:opacity-50"
                    >
                      <Wand2 className="w-3 h-3" />
                      <span>{isStructuringLyrics ? 'Estructurando...' : t.structureBtn}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1 mb-1.5">
                    {LYRIC_SECTIONS.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setLyrics((prev) => `${prev.trimEnd()}\n\n${tag}\n`)}
                        className="px-1.5 py-0.5 rounded bg-black border border-white/10 hover:border-[#48e1eb]/50 text-[10px] font-mono text-zinc-300"
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={6}
                    value={lyrics}
                    onChange={(e) => setLyrics(e.target.value)}
                    className="w-full bg-black border border-white/15 rounded-lg px-3 py-2 text-xs font-mono text-zinc-200 focus:border-[#48e1eb] outline-none leading-relaxed"
                  />
                </div>

                {/* Reference Audio Upload (MP3/WAV) & 20s Hum Recorder */}
                <div className="bg-black/70 border border-white/10 rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-zinc-300 font-medium">{t.refTitle}</span>
                    {activeRefId && (
                      <span className="font-mono text-[#48e1eb]">Referencia Activa</span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="cursor-pointer px-2.5 py-2 rounded-lg bg-[#0d1112] hover:bg-white/5 border border-white/15 text-[11px] font-medium text-zinc-200 flex items-center justify-center gap-1.5">
                      <Upload className="w-3.5 h-3.5 text-[#48e1eb]" />
                      <span>{t.uploadRef}</span>
                      <input type="file" accept="audio/*" onChange={handleReferenceFileUpload} className="hidden" />
                    </label>
                    <button
                      type="button"
                      onClick={startHumRecording}
                      className={`px-2.5 py-2 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 border ${
                        isRecordingHum
                          ? 'bg-red-500/20 border-red-500 text-red-200'
                          : 'bg-[#0d1112] hover:bg-white/5 border-white/15 text-zinc-200'
                      }`}
                    >
                      {isRecordingHum ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-3.5 h-3.5 text-[#48e1eb]" />}
                      <span>{isRecordingHum ? `Detener (${humSecondsLeft}s)` : t.recordHum}</span>
                    </button>
                  </div>
                  {references.length > 0 && (
                    <select
                      value={activeRefId || ''}
                      onChange={(e) => setActiveRefId(e.target.value || null)}
                      className="w-full bg-[#0d1112] border border-white/10 rounded px-2 py-1 text-[11px] text-zinc-300 font-mono"
                    >
                      <option value="">Sin audio de referencia (melodía libre)</option>
                      {references.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.filename} · {r.durationSec}s · {r.detectedBpm} BPM
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* Generate CTA */}
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={isGenerating}
                  className="w-full py-3 rounded-xl bg-[#48e1eb] hover:bg-[#6eeaf2] text-black font-grotesk font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60 shrink-0"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{isGenerating ? 'Iniciando cola 3 versiones...' : t.generateBtn}</span>
                </button>
              </div>

              {/* RIGHT COLUMN: GENERATION QUEUE & TRACK LIBRARY */}
              <div className="lg:col-span-7 bg-[#0d1112] border border-white/10 rounded-xl p-4 flex flex-col lg:h-full overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10 shrink-0">
                  <div>
                    <h2 className="font-grotesk font-bold text-sm text-white">{t.queueTitle}</h2>
                    <div className="text-[11px] font-mono text-zinc-400 tabular-nums">
                      {versions.length} pistas · Salida calibrada -14 LUFS Stereo
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      value={librarySearch}
                      onChange={(e) => setLibrarySearch(e.target.value)}
                      placeholder="Buscar título o género..."
                      className="bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-[#48e1eb] outline-none w-40 sm:w-48"
                    />
                    <div className="inline-flex bg-black border border-white/10 rounded-lg p-0.5 text-[11px]">
                      {(['all', 'original', 'acustica', 'bailable'] as const).map((vf) => (
                        <button
                          key={vf}
                          onClick={() => setVariantFilter(vf)}
                          className={`px-2 py-1 rounded capitalize ${
                            variantFilter === vf ? 'bg-[#48e1eb] text-black font-bold' : 'text-zinc-400 hover:text-white'
                          }`}
                        >
                          {vf === 'all' ? 'Todos' : vf}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto pt-3 space-y-2.5 pr-1">
                  {filteredVersions.length === 0 ? (
                    <div className="h-full min-h-[260px] flex flex-col items-center justify-center text-center p-6 border border-dashed border-white/10 rounded-xl bg-black/40">
                      <Music className="w-8 h-8 text-[#48e1eb] mb-2" />
                      <div className="font-grotesk font-semibold text-sm text-white mb-1">
                        Tu biblioteca de pistas está lista
                      </div>
                      <p className="text-xs text-zinc-400 max-w-sm mb-3">
                        Configura tu fusión de hasta 3 géneros, estructura la letra con Gemini o graba un tarareo de 20s y genera tus 3 versiones comparables (Original, Acústica, Bailable).
                      </p>
                      <button
                        onClick={handleGenerate}
                        className="px-4 py-2 rounded-lg bg-[#48e1eb] text-black font-bold text-xs"
                      >
                        Generar Primera Producción (3 Versiones)
                      </button>
                    </div>
                  ) : (
                    filteredVersions.map((v) => {
                      const isCurrent = activeTrack?.id === v.id;
                      const isRendering = v.status === 'rendering' || v.status === 'queued';
                      return (
                        <div
                          key={v.id}
                          className={`rounded-xl border p-3 transition-colors ${
                            isCurrent
                              ? 'bg-[#48e1eb]/10 border-[#48e1eb]/50'
                              : 'bg-black/60 border-white/10 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            {/* Play Cover Button */}
                            <button
                              type="button"
                              disabled={isRendering || v.status === 'failed'}
                              onClick={() => playVersion(v)}
                              className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border border-white/15 bg-zinc-900 flex items-center justify-center group"
                            >
                              <img
                                src={v.coverUrl || '/src/assets/images/basa_studio_console_1794460217001.jpg'}
                                alt={v.title}
                                className="w-full h-full object-cover opacity-75 group-hover:opacity-45 transition-opacity"
                              />
                              <div className="absolute inset-0 flex items-center justify-center">
                                {isRendering ? (
                                  <RefreshCw className="w-4 h-4 text-[#48e1eb] animate-spin" />
                                ) : isCurrent && isPlaying ? (
                                  <Pause className="w-5 h-5 text-[#48e1eb]" />
                                ) : (
                                  <Play className="w-5 h-5 text-white fill-current" />
                                )}
                              </div>
                            </button>

                            {/* Metadata & Mini Waveform */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-grotesk font-bold text-xs sm:text-sm text-white truncate">
                                  {v.title}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-[#48e1eb]/15 text-[#48e1eb] border border-[#48e1eb]/35 text-[10px] font-mono">
                                  {v.variantLabel}
                                </span>
                                {isRendering && (
                                  <span className="text-[10px] font-mono text-amber-300">Renderizando 48kHz...</span>
                                )}
                                {v.status === 'failed' && (
                                  <span className="text-[10px] font-mono text-red-400">Error</span>
                                )}
                              </div>

                              <div className="text-[11px] font-mono text-zinc-400 truncate mt-0.5 tabular-nums">
                                {v.genres.join(' + ')} · {v.bpm} BPM · {v.musicalKey} · {fmtTime(v.durationSec)} · -14 LUFS
                              </div>

                              {/* Mini Waveform Bars */}
                              <div className="flex items-end gap-[2px] h-5 mt-1.5">
                                {(v.waveform || []).slice(0, 48).map((peak, idx) => (
                                  <span
                                    key={idx}
                                    style={{ height: `${Math.max(18, Math.round(peak * 100))}%` }}
                                    className={`flex-1 rounded-t-[1px] ${
                                      isCurrent ? 'bg-[#48e1eb]' : 'bg-zinc-700'
                                    }`}
                                  />
                                ))}
                              </div>
                            </div>

                            {/* Quick Action Menu */}
                            <div className="relative flex items-center gap-1 shrink-0">
                              {v.status === 'ready' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setStudioTrackId(v.id);
                                      setStudioStems(v.stems || []);
                                      switchSidebarView('studio');
                                    }}
                                    className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-[#48e1eb] hover:text-black text-[11px] font-semibold text-zinc-200 border border-white/10 items-center gap-1 whitespace-nowrap"
                                  >
                                    <Sliders className="w-3 h-3" />
                                    <span>Studio</span>
                                  </button>

                                  <a
                                    href={`/api/yoelfri/export/${v.id}?format=mp3`}
                                    download
                                    title="Descargar MP3 320 kbps"
                                    className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-200 border border-white/10"
                                  >
                                    <Download className="w-3.5 h-3.5 text-[#48e1eb]" />
                                  </a>
                                </>
                              )}

                              <button
                                type="button"
                                onClick={() => setMenuOpenId(menuOpenId === v.id ? null : v.id)}
                                disabled={busyActionId === v.id || isRendering}
                                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 border border-white/10"
                              >
                                <MoreHorizontal className="w-4 h-4" />
                              </button>

                              {menuOpenId === v.id && (
                                <div className="absolute right-0 top-10 z-40 w-48 bg-[#0d1112] border border-white/20 rounded-xl shadow-2xl p-1.5 text-xs space-y-0.5">
                                  <button
                                    onClick={() => handleTrackAction(v, 'remix')}
                                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-zinc-200 flex items-center gap-2"
                                  >
                                    <Sparkles className="w-3.5 h-3.5 text-[#48e1eb]" />
                                    <span>Remix Club</span>
                                  </button>
                                  <button
                                    onClick={() => handleTrackAction(v, 'extend')}
                                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-zinc-200 flex items-center gap-2"
                                  >
                                    <Scissors className="w-3.5 h-3.5 text-[#48e1eb]" />
                                    <span>Extender región</span>
                                  </button>
                                  <button
                                    onClick={() => handleTrackAction(v, 'separate-stems')}
                                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-zinc-200 flex items-center gap-2"
                                  >
                                    <Layers className="w-3.5 h-3.5 text-[#48e1eb]" />
                                    <span>Separar Stems (5 Pistas)</span>
                                  </button>
                                  <button
                                    onClick={() => handleTrackAction(v, 'create-video')}
                                    className="w-full text-left px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-zinc-200 flex items-center gap-2"
                                  >
                                    <Video className="w-3.5 h-3.5 text-[#48e1eb]" />
                                    <span>Crear Video MP4</span>
                                  </button>
                                  <div className="border-t border-white/10 my-1" />
                                  <a
                                    href={`/api/yoelfri/export/${v.id}?format=wav24`}
                                    download
                                    className="block px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-zinc-200"
                                  >
                                    Descargar WAV 24-bit/48kHz
                                  </a>
                                  <a
                                    href={`/api/yoelfri/export/${v.id}?format=zip`}
                                    download
                                    className="block px-2.5 py-1.5 rounded-lg hover:bg-white/10 text-[#48e1eb] font-medium"
                                  >
                                    Paquete ZIP (Stems + Letra)
                                  </a>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}

          {/* VIEW C: CREATE VIDEO */}
          {sidebarView === 'video' && (
            <div className="h-full overflow-y-auto p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-grotesk text-xl font-bold text-white">Create Video · MP4 con Portada & Waveform</h2>
                  <p className="text-xs text-zinc-400">
                    Genera videos 1280×720 H.264 / AAC directamente desde cualquier TrackVersion para descarga o emisión.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 bg-[#0d1112] border border-white/10 rounded-xl p-4 space-y-3">
                  <div className="text-xs font-grotesk font-bold text-white">Seleccionar Pista Master</div>
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                    {readyVersions.map((v) => (
                      <button
                        key={v.id}
                        onClick={() => setStudioTrackId(v.id)}
                        className={`w-full text-left p-2.5 rounded-lg border flex items-center justify-between gap-2 ${
                          studioTrack?.id === v.id
                            ? 'bg-[#48e1eb]/15 border-[#48e1eb] text-white'
                            : 'bg-black/60 border-white/10 text-zinc-300'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{v.title} ({v.variantLabel})</div>
                          <div className="text-[10px] font-mono text-zinc-400">{v.genres[0]} · {v.bpm} BPM</div>
                        </div>
                        {v.videoMp4Url && <span className="text-[10px] font-mono text-[#48e1eb] shrink-0">MP4 OK</span>}
                      </button>
                    ))}
                  </div>

                  {studioTrack && (
                    <div className="pt-2 flex flex-col gap-2">
                      <button
                        onClick={() => handleTrackAction(studioTrack, 'create-video')}
                        disabled={busyActionId === studioTrack.id}
                        className="w-full py-2.5 rounded-lg bg-[#48e1eb] text-black font-bold text-xs flex items-center justify-center gap-2 disabled:opacity-60"
                      >
                        <Video className="w-4 h-4" />
                        <span>
                          {busyActionId === studioTrack.id ? 'Renderizando MP4 HD...' : 'Renderizar MP4 con Portada'}
                        </span>
                      </button>
                      <a
                        href={`/api/yoelfri/export/${studioTrack.id}?format=mp4`}
                        download
                        className="w-full py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-center text-xs font-semibold text-zinc-200"
                      >
                        Descargar MP4 1280×720
                      </a>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-7 bg-[#0d1112] border border-white/10 rounded-xl p-4 flex flex-col items-center justify-center min-h-[320px]">
                  {studioTrack?.videoMp4Url ? (
                    <video
                      key={studioTrack.videoMp4Url}
                      src={studioTrack.videoMp4Url}
                      controls
                      className="w-full rounded-lg border border-white/15 bg-black max-h-[420px]"
                    />
                  ) : (
                    <div className="text-center space-y-2 max-w-sm">
                      <Video className="w-10 h-10 text-[#48e1eb] mx-auto" />
                      <div className="text-sm font-grotesk font-semibold text-white">Sin video generado para esta pista</div>
                      <p className="text-xs text-zinc-400">
                        Pulsa «Renderizar MP4 con Portada» para generar el video musical con espectro cian y ficha oficial.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* VIEW D: STUDIO (MULTITRACK DAW CONSOLE & EXPORTS) */}
          {sidebarView === 'studio' && (
            <div className="h-full overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Studio Control Header */}
              <div className="bg-[#0d1112] border border-white/10 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-lg bg-[#48e1eb]/15 border border-[#48e1eb]/40 flex items-center justify-center shrink-0">
                    <Layers className="w-5 h-5 text-[#48e1eb]" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-grotesk font-bold text-base text-white truncate">
                        Studio Multipista (5 Stems)
                      </h2>
                      <span className="text-[11px] font-mono text-[#48e1eb] bg-[#48e1eb]/10 px-2 py-0.5 rounded border border-[#48e1eb]/30">
                        COEP: require-corp · -14 LUFS
                      </span>
                    </div>
                    <div className="text-xs font-mono text-zinc-400 truncate tabular-nums">
                      {studioTrack
                        ? `${studioTrack.title} · ${studioTrack.variantLabel} · ${studioTrack.bpm} BPM · ${studioTrack.musicalKey}`
                        : 'Genera una pista primero para abrir sus 5 stems'}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={studioTrack?.id || ''}
                    onChange={(e) => {
                      stopDawPlayback();
                      setDawPosition(0);
                      setStudioTrackId(e.target.value);
                    }}
                    className="bg-black border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:border-[#48e1eb] outline-none max-w-[220px]"
                  >
                    {readyVersions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.title} ({v.variantLabel})
                      </option>
                    ))}
                  </select>

                  <button
                    onClick={() => (dawPlaying ? stopDawPlayback() : startDawPlayback(dawPosition))}
                    disabled={!studioTrack || dawLoadingStems}
                    className="px-4 py-1.5 rounded-lg bg-[#48e1eb] hover:bg-[#6eeaf2] text-black font-bold text-xs flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {dawPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                    <span>{dawLoadingStems ? 'Cargando Stems...' : dawPlaying ? 'Pausar DAW' : 'Reproducir Mezcla'}</span>
                  </button>
                </div>
              </div>

              {/* Playhead Scrubber */}
              {studioTrack && (
                <div className="bg-[#0d1112] border border-white/10 rounded-xl px-4 py-3 flex items-center gap-3">
                  <span className="font-mono text-xs text-[#48e1eb] tabular-nums w-12">
                    {fmtTime(dawPosition)}
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, studioTrack.durationSec)}
                    step={0.1}
                    value={dawPosition}
                    onChange={(e) => {
                      const nextPos = parseFloat(e.target.value);
                      setDawPosition(nextPos);
                      if (dawPlaying) startDawPlayback(nextPos);
                    }}
                    className="flex-1 accent-[#48e1eb] cursor-pointer"
                  />
                  <span className="font-mono text-xs text-zinc-400 tabular-nums w-12 text-right">
                    {fmtTime(studioTrack.durationSec)}
                  </span>
                </div>
              )}

              {/* 5 Separated Stems Console (Voz principal, Coros, Bajo, Percusión, Armonía/Guitarras) */}
              {studioTrack && studioStems.length > 0 ? (
                <div className="bg-[#0d1112] border border-white/10 rounded-xl overflow-hidden divide-y divide-white/10">
                  {studioStems.map((stem, idx) => (
                    <div
                      key={stem.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center gap-3 hover:bg-white/[0.02]"
                    >
                      <div className="sm:w-52 shrink-0 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-grotesk font-semibold text-xs sm:text-sm text-white">
                            0{idx + 1}. {stem.label}
                          </div>
                          <div className="text-[10px] font-mono text-zinc-500">48 kHz Stereo Stem</div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => updateStemConsole(stem.stemType, { muted: !stem.muted })}
                            className={`w-7 h-7 rounded text-[11px] font-mono font-bold border ${
                              stem.muted
                                ? 'bg-red-500/25 border-red-400 text-red-200'
                                : 'bg-black border-white/15 text-zinc-300 hover:border-white/30'
                            }`}
                            title="Mute"
                          >
                            M
                          </button>
                          <button
                            onClick={() => updateStemConsole(stem.stemType, { soloed: !stem.soloed })}
                            className={`w-7 h-7 rounded text-[11px] font-mono font-bold border ${
                              stem.soloed
                                ? 'bg-[#48e1eb] border-[#48e1eb] text-black'
                                : 'bg-black border-white/15 text-zinc-300 hover:border-white/30'
                            }`}
                            title="Solo"
                          >
                            S
                          </button>
                        </div>
                      </div>

                      {/* Stem Volume Fader */}
                      <div className="flex items-center gap-2 sm:w-48 shrink-0">
                        <Volume2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                        <input
                          type="range"
                          min={-24}
                          max={6}
                          step={0.5}
                          value={stem.gainDb}
                          onChange={(e) => updateStemConsole(stem.stemType, { gainDb: parseFloat(e.target.value) })}
                          className="flex-1 accent-[#48e1eb]"
                        />
                        <span className="font-mono text-[11px] text-zinc-300 tabular-nums w-12 text-right">
                          {stem.gainDb > 0 ? `+${stem.gainDb}` : stem.gainDb} dB
                        </span>
                      </div>

                      {/* Stem Lane Visualization */}
                      <div className="flex-1 h-9 rounded-lg bg-black border border-white/10 px-2 flex items-center gap-[2px] overflow-hidden">
                        {(studioTrack.waveform || []).slice(0, 48).map((pk, barIdx) => {
                          const scale =
                            stem.stemType === 'bass'
                              ? 0.9
                              : stem.stemType === 'percussion'
                              ? barIdx % 2 === 0
                                ? 1
                                : 0.45
                              : stem.stemType === 'lead_vocal'
                              ? barIdx > 8
                                ? 0.85
                                : 0.18
                              : 0.7;
                          return (
                            <span
                              key={barIdx}
                              style={{ height: `${Math.max(12, Math.round(pk * scale * 92))}%` }}
                              className={`flex-1 rounded-[1px] ${
                                stem.muted ? 'bg-zinc-800' : stem.soloed ? 'bg-[#FFD700]' : 'bg-[#48e1eb]/75'
                              }`}
                            />
                          );
                        })}
                      </div>

                      <a
                        href={stem.fileUrl}
                        download
                        className="px-2.5 py-1.5 rounded bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-mono text-zinc-300 whitespace-nowrap shrink-0 flex items-center gap-1"
                      >
                        <Download className="w-3 h-3 text-[#48e1eb]" />
                        <span>Stem</span>
                      </a>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bg-[#0d1112] border border-dashed border-white/15 rounded-xl p-8 text-center">
                  <Layers className="w-8 h-8 text-[#48e1eb] mx-auto mb-2" />
                  <div className="text-sm font-grotesk font-semibold text-white">No hay stems activos seleccionados</div>
                  <p className="text-xs text-zinc-400 mt-1">
                    Ve a «Create Music» y genera una producción para cargar automáticamente sus 5 pistas separadas aquí.
                  </p>
                </div>
              )}

              {/* EXPORT SUITE (-14 LUFS Streaming Exports) */}
              {studioTrack && (
                <div className="bg-[#0d1112] border border-white/10 rounded-xl p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div>
                      <div className="font-grotesk font-bold text-sm text-white">
                        Exportación Máster Calibrada (-14 LUFS Streaming)
                      </div>
                      <div className="text-[11px] font-mono text-zinc-400">
                        {studioTrack.title} · {studioTrack.variantLabel}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <a
                      href={`/api/yoelfri/export/${studioTrack.id}?format=mp3`}
                      download
                      className="px-3 py-2.5 rounded-lg bg-black hover:bg-white/5 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-2"
                    >
                      <FileAudio className="w-4 h-4 text-[#48e1eb]" />
                      <span>MP3 (320 kbps)</span>
                    </a>
                    <a
                      href={`/api/yoelfri/export/${studioTrack.id}?format=wav24`}
                      download
                      className="px-3 py-2.5 rounded-lg bg-black hover:bg-white/5 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-2"
                    >
                      <FileAudio className="w-4 h-4 text-[#48e1eb]" />
                      <span>WAV (24-bit/48kHz)</span>
                    </a>
                    <a
                      href={`/api/yoelfri/export/${studioTrack.id}?format=mp4`}
                      download
                      className="px-3 py-2.5 rounded-lg bg-black hover:bg-white/5 border border-white/15 text-xs font-semibold text-white flex items-center justify-center gap-2"
                    >
                      <Video className="w-4 h-4 text-[#48e1eb]" />
                      <span>MP4 con Portada</span>
                    </a>
                    <a
                      href={`/api/yoelfri/export/${studioTrack.id}?format=zip`}
                      download
                      className="px-3 py-2.5 rounded-lg bg-[#48e1eb] hover:bg-[#6eeaf2] text-black text-xs font-bold flex items-center justify-center gap-2"
                    >
                      <Archive className="w-4 h-4" />
                      <span>ZIP (Stems + Letra)</span>
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* 3. FIXED BOTTOM AUDIOPLAYER BAR */}
      <footer className="h-20 shrink-0 bg-[#0d1112] border-t border-white/10 px-4 flex items-center justify-between gap-4 z-30">
        <audio
          ref={audioRef}
          onTimeUpdate={() => {
            if (audioRef.current) setCurrentTimeSec(audioRef.current.currentTime);
          }}
          onLoadedMetadata={() => {
            if (audioRef.current) setDurationSec(audioRef.current.duration);
          }}
          onEnded={() => setIsPlaying(false)}
          className="hidden"
        />

        {/* Track Info */}
        <div className="flex items-center gap-3 w-48 sm:w-64 min-w-0 shrink-0">
          <img
            src={activeTrack?.coverUrl || '/src/assets/images/basa_studio_console_1794460217001.jpg'}
            alt="cover"
            className="w-11 h-11 rounded-lg object-cover border border-white/15 shrink-0"
          />
          <div className="min-w-0">
            <div className="text-xs font-grotesk font-bold text-white truncate">
              {activeTrack ? activeTrack.title : 'YOELFRI STUDIO PLAYER'}
            </div>
            <div className="text-[11px] font-mono text-zinc-400 truncate">
              {activeTrack ? `${activeTrack.variantLabel} · ${activeTrack.bpm} BPM` : 'Selecciona o genera una pista'}
            </div>
          </div>
        </div>

        {/* Center Transport + Interactive Waveform Scrubber */}
        <div className="flex-1 max-w-2xl flex flex-col items-center gap-1.5 min-w-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (!activeTrack || readyVersions.length === 0) return;
                const idx = readyVersions.findIndex((v) => v.id === activeTrack.id);
                const prevIdx = (idx - 1 + readyVersions.length) % readyVersions.length;
                playVersion(readyVersions[prevIdx]);
              }}
              className="text-zinc-400 hover:text-white"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!activeTrack}
              onClick={() => {
                const el = audioRef.current;
                if (!el || !activeTrack) return;
                if (!el.src) {
                  playVersion(activeTrack);
                  return;
                }
                if (el.paused) {
                  el.play().then(() => setIsPlaying(true)).catch(() => {});
                } else {
                  el.pause();
                  setIsPlaying(false);
                }
              }}
              className="w-8 h-8 rounded-full bg-[#48e1eb] hover:bg-[#6eeaf2] text-black flex items-center justify-center disabled:opacity-40"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={() => {
                if (!activeTrack || readyVersions.length === 0) return;
                const idx = readyVersions.findIndex((v) => v.id === activeTrack.id);
                const nextIdx = (idx + 1) % readyVersions.length;
                playVersion(readyVersions[nextIdx]);
              }}
              className="text-zinc-400 hover:text-white"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          <div className="w-full flex items-center gap-2.5">
            <span className="text-[10px] font-mono text-zinc-400 tabular-nums w-10 text-right">
              {fmtTime(currentTimeSec)}
            </span>

            {/* Clickable Waveform Bar */}
            <div
              onClick={(e) => {
                const el = audioRef.current;
                if (!el || !durationSec) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                el.currentTime = ratio * durationSec;
                setCurrentTimeSec(el.currentTime);
              }}
              className="flex-1 h-5 flex items-center gap-[2px] cursor-pointer"
            >
              {(activeTrack?.waveform || Array.from({ length: 48 }, () => 0.35)).slice(0, 48).map((pk, idx, arr) => {
                const progress = durationSec > 0 ? currentTimeSec / durationSec : 0;
                const played = idx / arr.length <= progress;
                return (
                  <span
                    key={idx}
                    style={{ height: `${Math.max(20, Math.round(pk * 100))}%` }}
                    className={`flex-1 rounded-[1px] transition-colors ${played ? 'bg-[#48e1eb]' : 'bg-zinc-700'}`}
                  />
                );
              })}
            </div>

            <span className="text-[10px] font-mono text-zinc-400 tabular-nums w-10">
              {fmtTime(durationSec || activeTrack?.durationSec || 0)}
            </span>
          </div>
        </div>

        {/* Right Controls: Vocal/Instrumental Toggle, Volume, Quick Download */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={!activeTrack}
            onClick={togglePlayerStemMode}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold border flex items-center gap-1.5 whitespace-nowrap disabled:opacity-40 ${
              playerStemMode === 'instrumental'
                ? 'bg-[#48e1eb] text-black border-[#48e1eb]'
                : 'bg-black text-zinc-200 border-white/15 hover:border-[#48e1eb]/50'
            }`}
            title="Alternar Vocal Mix / Solo Instrumental"
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>{playerStemMode === 'instrumental' ? t.instrumentalToggle : t.vocalToggle}</span>
          </button>

          <div className="hidden md:flex items-center gap-1.5 w-24">
            <button onClick={() => setIsMuted(!isMuted)} className="text-zinc-400 hover:text-white">
              {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={(e) => {
                setIsMuted(false);
                setVolume(parseFloat(e.target.value));
              }}
              className="w-full accent-[#48e1eb]"
            />
          </div>

          {activeTrack && (
            <a
              href={`/api/yoelfri/export/${activeTrack.id}?format=mp3`}
              download
              className="p-2 rounded-lg bg-white/5 hover:bg-[#48e1eb] hover:text-black text-zinc-200 border border-white/10 transition-colors"
              title="Descarga rápida MP3 320 kbps"
            >
              <Download className="w-4 h-4" />
            </a>
          )}
        </div>
      </footer>

      {toast && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 bg-[#0d1112] text-[#48e1eb] border border-[#48e1eb]/50 px-4 py-2 rounded-lg shadow-2xl font-mono text-xs whitespace-nowrap">
          {toast}
        </div>
      )}
    </div>
  );
};
