import React, { useState, useEffect, useRef } from 'react';
import {
  Film,
  Tv,
  Sparkles,
  Bot,
  Play,
  Pause,
  Send,
  Check,
  RefreshCw,
  Download,
  Volume2,
  VolumeX,
  Zap,
  Clapperboard,
  Upload,
  Plus,
  Trash2,
  Smartphone,
  Monitor,
  Mic,
  Users,
  Save,
  ArrowUp,
  ArrowDown,
  Video as VideoIcon,
  Wand2,
} from 'lucide-react';
import { ChannelProduction, SavedMediaProject } from '../../types';
import { GENEROS_RD } from '../../data/genres';
import { renderCinemaVideoWebm } from '../../utils/videoRenderer';
import {
  BrowserVoiceOption,
  generateFreeAiText,
  getCanvasSafeImageUrl,
  getOptionalGeminiKey,
  getPollinationsImageUrl,
  listSpanishVoices,
  speakWithBrowserTts,
  stopBrowserTts,
} from '../../utils/freeAi';
import { saveProject } from '../../utils/projectDb';
import { CharacterCastPanel } from './CharacterCastPanel';

interface CinemaAutonomousModuleProps {
  productions?: ChannelProduction[];
  incomingMedia?: { url: string; title?: string } | null;
  onClearIncomingMedia?: () => void;
  editingProject?: SavedMediaProject | null;
  onClearEditingProject?: () => void;
  onProductionCastUpdated?: (prod: ChannelProduction) => void;
  onProjectSaved?: (project: SavedMediaProject) => void;
  onOpenImageInEditor?: (photoUrl: string, name: string) => void;
  onPublishToChannel: (prod: Partial<ChannelProduction>) => Promise<void>;
  onAutonomousCycle: (params: {
    contentType: 'music_video' | 'movie' | 'series';
    tema: string;
    genero: string;
  }) => Promise<void>;
  autonomousLog: { id: string; time: string; title: string; type: string; genre: string; status: string }[];
}

type MotionType = 'ken_burns' | 'zoom_in' | 'zoom_out' | 'pan_left' | 'pan_right' | 'static';
type TransitionType = 'fade' | 'slideleft' | 'wipeleft' | 'dissolve';

interface NarratedSceneDraft {
  id: string;
  clipType: 'image' | 'video';
  imageUrl: string;
  imageDataUrl?: string;
  videoUrl?: string;
  videoDataUrl?: string;
  videoName?: string;
  trimStartSec?: number;
  trimEndSec?: number;
  motion: MotionType;
  transition: TransitionType;
  badge: string;
  caption: string;
  durationSec: number;
}

const STUDIO_LIBRARY_IMAGES = [
  {
    label: 'Lic. Pedro Baldera (Actor Principal · Cap. 1)',
    url: '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
  },
  {
    label: 'Pedro Mayor (Retrato Histórico · Cap. 1)',
    url: '/assets/aistudio/4-MAYOR_226dbb65.jpg',
  },
  {
    label: '12 Años Cargando Ladrillos (Cementerio)',
    url: '/assets/aistudio/1-_12_A_OS_CARGANDO_LADRILLOS_f0e3ea17.jpg',
  },
  {
    label: 'En la Noche el Lápiz (Estudio)',
    url: '/assets/aistudio/3-EN_LA_NOCHE_EL_LAPIZ_3d9294d8.jpg',
  },
  {
    label: 'Masú (2do Personaje · Madre)',
    url: '/assets/aistudio/Masu_y_Jhonelfri_33f19ff8.jpg',
  },
  {
    label: 'Consejo de Masú (Ilustración)',
    url: '/assets/aistudio/2-CONSEJO_MADRE_6abd3218.jpg',
  },
  {
    label: '¿Tú Qué Decides? (Lápiz Iluminado · Cierre)',
    url: '/assets/aistudio/y_tu_que_decides__2__2e5cf85b.jpeg',
  },
  {
    label: '¿Tú Qué Decides? (Clásico Dorado)',
    url: '/assets/aistudio/y_tu_que_decides__1__29929617.jpeg',
  },
  {
    label: 'Consola BASA Studio Master',
    url: '/src/assets/images/basa_studio_console_1794460217001.jpg',
  },
  {
    label: 'Crew Urbano Los Frailes',
    url: '/src/assets/images/urban_producer_crew_1794460218771.jpg',
  },
];

const STUDIO_LIBRARY_VIDEOS = [
  {
    label: 'Documental Master 16:9 (El Lápiz)',
    url: '/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4',
  },
  {
    label: 'Reel Motivación 9:16 (El Lápiz)',
    url: '/media/el_lapiz_video1_motivacion_9x16.mp4',
  },
];

const PEDRO_DEFAULT_SCENES: NarratedSceneDraft[] = [
  {
    id: 'sc-1',
    clipType: 'image',
    imageUrl: '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
    motion: 'zoom_in',
    transition: 'fade',
    badge: 'ACTOR PRINCIPAL · CAPÍTULO 1',
    caption: 'Soy Pedro Aníbal Baldera Rondón, de Pimentel, provincia Duarte.',
    durationSec: 12,
  },
  {
    id: 'sc-2',
    clipType: 'image',
    imageUrl: '/assets/aistudio/1-_12_A_OS_CARGANDO_LADRILLOS_f0e3ea17.jpg',
    motion: 'ken_burns',
    transition: 'dissolve',
    badge: 'LOS 12 AÑOS · MATUÁN',
    caption: 'Salir del cementerio con las manos blancas de cal y pensar: Yo no quiero construir tumbas.',
    durationSec: 18,
  },
  {
    id: 'sc-3',
    clipType: 'image',
    imageUrl: '/assets/aistudio/3-EN_LA_NOCHE_EL_LAPIZ_3d9294d8.jpg',
    motion: 'pan_left',
    transition: 'fade',
    badge: 'POR LA NOCHE, EL LÁPIZ',
    caption: 'El pico me enseñó a resistir, y el lápiz a trascender.',
    durationSec: 16,
  },
  {
    id: 'sc-4',
    clipType: 'image',
    imageUrl: '/assets/aistudio/Masu_y_Jhonelfri_33f19ff8.jpg',
    motion: 'zoom_in',
    transition: 'dissolve',
    badge: '2DO PERSONAJE · MASÚ',
    caption: '«Estudie, mijo, no suelte el lápiz.» — El consejo de mi madre Masú.',
    durationSec: 15,
  },
  {
    id: 'sc-5',
    clipType: 'image',
    imageUrl: '/assets/aistudio/y_tu_que_decides__2__2e5cf85b.jpeg',
    motion: 'zoom_out',
    transition: 'fade',
    badge: 'CIERRE · ¿EL PICO O EL LÁPIZ?',
    caption: 'No heredé un futuro distinto, lo escribí. ¿Tú qué decides?',
    durationSec: 14,
  },
];

export const CinemaAutonomousModule: React.FC<CinemaAutonomousModuleProps> = ({
  productions = [],
  incomingMedia,
  onClearIncomingMedia,
  editingProject,
  onClearEditingProject,
  onProductionCastUpdated,
  onProjectSaved,
  onOpenImageInEditor,
  onPublishToChannel,
  onAutonomousCycle,
  autonomousLog,
}) => {
  const [subTab, setSubTab] = useState<'narrated' | 'cinema' | 'cast' | 'autonomous'>('narrated');

  // === Narrated Documentary & Timeline Video Studio State ===
  const [docTitle, setDocTitle] = useState('EL LÁPIZ PESA MÁS QUE EL PICO');
  const [docSubtitle, setDocSubtitle] = useState('Lic. Pedro Aníbal Baldera Rondón · Pimentel, RD');
  const [docClosingQuote, setDocClosingQuote] = useState('No heredé un futuro distinto, lo escribí.');
  const [docAspect, setDocAspect] = useState<'16:9' | '9:16'>('16:9');
  const [voiceMode, setVoiceMode] = useState<'recorded' | 'free_tts' | 'tts'>('recorded');
  const [recordedAudioUrl, setRecordedAudioUrl] = useState('/assets/aistudio/AUDIO_1-2__2__fc8987f4.mp4');
  const [uploadedAudioName, setUploadedAudioName] = useState('Voz Original Pedro Baldera (82s)');
  const [uploadedAudioDataUrl, setUploadedAudioDataUrl] = useState('');
  const [ttsScript, setTtsScript] = useState(
    'Todavía recuerdo aquel día, al salir del cementerio con las manos blancas de cal y llenas de callos, y entender que el pico me enseñó a resistir, pero el lápiz me iba a enseñar a trascender. No heredé un futuro distinto, lo escribí.'
  );
  const [ttsVoice, setTtsVoice] = useState('Fenrir');

  // Free Browser SpeechSynthesis Controls
  const [browserVoices, setBrowserVoices] = useState<BrowserVoiceOption[]>([]);
  const [selectedBrowserVoiceUri, setSelectedBrowserVoiceUri] = useState('');
  const [voiceRate, setVoiceRate] = useState(1.0);
  const [voicePitch, setVoicePitch] = useState(1.0);
  const [isSpeakingPreview, setIsSpeakingPreview] = useState(false);
  const [isImprovingScript, setIsImprovingScript] = useState(false);

  const [includeMusic, setIncludeMusic] = useState(true);
  const [burnSubs, setBurnSubs] = useState(true);
  const [docScenes, setDocScenes] = useState<NarratedSceneDraft[]>(PEDRO_DEFAULT_SCENES);
  const [aiScenePrompt, setAiScenePrompt] = useState(
    'Estudio de cine dominicano con luz dorada, libros y lápiz brillante, fotografía realista 8K'
  );
  const [isRenderingMp4, setIsRenderingMp4] = useState(false);
  const [renderedMp4Url, setRenderedMp4Url] = useState<string>('/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4');
  const [renderedReelUrl, setRenderedReelUrl] = useState<string>('/media/el_lapiz_video1_motivacion_9x16.mp4');
  const [mp4Error, setMp4Error] = useState<string | null>(null);
  const [publishedDocOk, setPublishedDocOk] = useState(false);
  const [savedVideoFeedback, setSavedVideoFeedback] = useState<string | null>(null);

  // === Cinema Showrunner State ===
  const [format, setFormat] = useState<'series' | 'movie' | 'music_video'>('series');
  const [titleIdea, setTitleIdea] = useState('Los Reyes del Estudio: Noche de Estreno en Los Frailes');
  const [genre, setGenre] = useState('Drama Urbano / Musical RD');
  const [protagonista, setProtagonista] = useState('Lic. Pedro Baldera x Masú x El Forense');
  const [episodesCount, setEpisodesCount] = useState(3);
  const [isProducing, setIsProducing] = useState(false);
  const [produced, setProduced] = useState<ChannelProduction | null>(null);
  const [publishedOk, setPublishedOk] = useState(false);
  const [renderedTrailerUrl, setRenderedTrailerUrl] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [renderPct, setRenderPct] = useState(0);
  const [voicePreviewUrl, setVoicePreviewUrl] = useState<string | null>(null);

  // === Autonomous Pilot State (Active Permanently 24/7) ===
  const [autoActive, setAutoActive] = useState(true);
  const [autoIntervalSec, setAutoIntervalSec] = useState(45);
  const [autoCountdown, setAutoCountdown] = useState(45);
  const [autoType, setAutoType] = useState<'music_video' | 'movie' | 'series' | 'mix'>('mix');
  const [autoGenre, setAutoGenre] = useState('Dembow Navidad + Perico Ripiao');
  const [isRunningCycle, setIsRunningCycle] = useState(false);

  const autoTimerRef = useRef<number | null>(null);

  // Populate Browser SpeechSynthesis Spanish voices
  useEffect(() => {
    const loadVoices = () => {
      const list = listSpanishVoices();
      setBrowserVoices(list);
      if (list.length > 0 && !selectedBrowserVoiceUri) {
        setSelectedBrowserVoiceUri(list[0].voiceURI);
      }
    };
    loadVoices();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.onvoiceschanged = loadVoices;
    }
    return () => {
      stopBrowserTts();
    };
  }, [selectedBrowserVoiceUri]);

  // Accept incoming image from Image Studio ("Darle Vida en Video")
  useEffect(() => {
    if (!incomingMedia?.url) return;
    setSubTab('narrated');
    const isData = incomingMedia.url.startsWith('data:');
    setDocScenes((prev) => [
      {
        id: `sc-in-${Date.now()}`,
        clipType: 'image',
        imageUrl: isData ? '' : incomingMedia.url,
        imageDataUrl: isData ? incomingMedia.url : undefined,
        motion: 'ken_burns',
        transition: 'dissolve',
        badge: 'ESCENA ESTUDIO HD',
        caption: incomingMedia.title || 'Escena animada desde Estudio HD BASA',
        durationSec: 8,
      },
      ...prev,
    ]);
    if (onClearIncomingMedia) onClearIncomingMedia();
  }, [incomingMedia, onClearIncomingMedia]);

  // Load saved Video / Timeline project when clicked "Editar" in Mis Proyectos
  useEffect(() => {
    if (!editingProject || editingProject.type !== 'video') return;
    setSubTab('narrated');
    const p = editingProject.payload || {};
    if (p.docTitle) setDocTitle(p.docTitle);
    else setDocTitle(editingProject.title);
    if (p.docSubtitle) setDocSubtitle(p.docSubtitle);
    if (p.docClosingQuote) setDocClosingQuote(p.docClosingQuote);
    if (p.docAspect) setDocAspect(p.docAspect);
    if (Array.isArray(p.docScenes) && p.docScenes.length > 0) setDocScenes(p.docScenes);
    if (p.ttsScript) setTtsScript(p.ttsScript);
    if (p.voiceMode) setVoiceMode(p.voiceMode);
    if (p.renderedMp4Url) setRenderedMp4Url(p.renderedMp4Url);
    if (p.renderedReelUrl) setRenderedReelUrl(p.renderedReelUrl);
    if (onClearEditingProject) onClearEditingProject();
  }, [editingProject, onClearEditingProject]);

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedAudioDataUrl(reader.result);
        setRecordedAudioUrl('');
        setUploadedAudioName(file.name);
        setVoiceMode('recorded');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSceneImageUpload = (sceneId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDocScenes((prev) =>
          prev.map((s) =>
            s.id === sceneId
              ? { ...s, clipType: 'image', imageDataUrl: reader.result as string, imageUrl: '', videoDataUrl: undefined, videoUrl: undefined }
              : s
          )
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSceneVideoUpload = (sceneId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDocScenes((prev) =>
          prev.map((s) =>
            s.id === sceneId
              ? {
                  ...s,
                  clipType: 'video',
                  videoDataUrl: reader.result as string,
                  videoUrl: undefined,
                  videoName: file.name,
                  trimStartSec: 0,
                  trimEndSec: 12,
                }
              : s
          )
        );
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUploadNewVideoClip = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDocScenes((prev) => [
          ...prev,
          {
            id: `vid-${Date.now()}`,
            clipType: 'video',
            imageUrl: '',
            videoDataUrl: reader.result as string,
            videoName: file.name,
            trimStartSec: 0,
            trimEndSec: 10,
            motion: 'static',
            transition: 'fade',
            badge: `CLIP ${prev.length + 1}`,
            caption: file.name.replace(/\.[^.]+$/, ''),
            durationSec: 10,
          },
        ]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddAiScene = () => {
    if (!aiScenePrompt.trim()) return;
    const url = getPollinationsImageUrl(
      `${aiScenePrompt}, cinematic frame, dramatic gold rim light, ultra detailed 8k`,
      docAspect === '9:16' ? 720 : 1280,
      docAspect === '9:16' ? 1280 : 720
    );
    setDocScenes((prev) => [
      ...prev,
      {
        id: `ai-${Date.now()}`,
        clipType: 'image',
        imageUrl: url,
        motion: 'ken_burns',
        transition: 'dissolve',
        badge: `ESCENA IA ${prev.length + 1}`,
        caption: aiScenePrompt.slice(0, 95),
        durationSec: 7,
      },
    ]);
  };

  const handleImproveScriptWithFreeAi = async () => {
    setIsImprovingScript(true);
    try {
      const prompt = `Mejora y haz más emotivo este guion narrado en español dominicano para un video documental llamado "${docTitle}" (maximo 3 oraciones potentes): "${ttsScript}"`;
      const { text } = await generateFreeAiText(prompt, ttsScript);
      if (text) setTtsScript(text);
    } finally {
      setIsImprovingScript(false);
    }
  };

  const handleToggleBrowserSpeechPreview = () => {
    if (isSpeakingPreview) {
      stopBrowserTts();
      setIsSpeakingPreview(false);
      return;
    }
    setIsSpeakingPreview(true);
    speakWithBrowserTts(ttsScript, {
      voiceURI: selectedBrowserVoiceUri,
      rate: voiceRate,
      pitch: voicePitch,
      onEnd: () => setIsSpeakingPreview(false),
    });
  };

  const handleSaveVideoProject = async () => {
    const activeUrl = docAspect === '9:16' ? renderedReelUrl : renderedMp4Url;
    const firstPoster =
      docScenes.find((s) => s.imageDataUrl || s.imageUrl)?.imageDataUrl ||
      docScenes.find((s) => s.imageUrl)?.imageUrl ||
      '/assets/aistudio/y_tu_que_decides__2__2e5cf85b.jpeg';

    const saved = await saveProject({
      id: editingProject?.type === 'video' ? editingProject.id : `vid-${Date.now()}`,
      type: 'video',
      title: docTitle || 'Video Timeline BASA',
      subtitle: `${docAspect} · ${docScenes.length} clips · ${docSubtitle}`,
      previewUrl: firstPoster,
      mediaDataUrl: activeUrl,
      textContent: `${docTitle}\n${docSubtitle}\n\n${docScenes.map((s, i) => `${i + 1}. [${s.badge}] ${s.caption}`).join('\n')}`,
      payload: {
        docTitle,
        docSubtitle,
        docClosingQuote,
        docAspect,
        docScenes,
        ttsScript,
        voiceMode,
        renderedMp4Url,
        renderedReelUrl,
      },
    });
    if (onProjectSaved) onProjectSaved(saved);
    setSavedVideoFeedback('✓ Video y línea de tiempo guardados en Mis Proyectos');
    setTimeout(() => setSavedVideoFeedback(null), 3000);
  };

  const handleRenderMp4 = async () => {
    setIsRenderingMp4(true);
    setMp4Error(null);
    setPublishedDocOk(false);
    try {
      const res = await fetch('/api/cinema/render-mp4', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: docTitle,
          subtitle: docSubtitle,
          closingQuote: docClosingQuote,
          aspect: docAspect,
          scenes: docScenes.map((s) => ({
            clipType: s.clipType,
            imageUrl: s.imageUrl,
            imageDataUrl: s.imageDataUrl,
            videoUrl: s.videoUrl,
            videoDataUrl: s.videoDataUrl,
            trimStartSec: s.trimStartSec,
            trimEndSec: s.trimEndSec,
            motion: s.motion,
            transition: s.transition,
            badge: s.badge,
            caption: s.caption,
            durationSec: s.durationSec,
          })),
          narrationAudioUrl: voiceMode === 'recorded' ? recordedAudioUrl : '',
          narrationAudioDataUrl: voiceMode === 'recorded' ? uploadedAudioDataUrl : '',
          narrationScript: voiceMode !== 'recorded' ? ttsScript : '',
          voice: ttsVoice,
          includeEmotionalMusic: includeMusic,
          burnSubtitles: burnSubs,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Error renderizando MP4');
      }
      if (docAspect === '9:16') {
        setRenderedReelUrl(data.videoUrl);
      } else {
        setRenderedMp4Url(data.videoUrl);
      }
    } catch (err) {
      setMp4Error(err instanceof Error ? err.message : 'Error generando el video');
    } finally {
      setIsRenderingMp4(false);
    }
  };

  const handlePublishNarratedDoc = async () => {
    const activeUrl = docAspect === '9:16' ? renderedReelUrl : renderedMp4Url;
    if (!activeUrl) return;
    await onPublishToChannel({
      type: 'movie',
      title: docTitle,
      subtitle: docSubtitle,
      synopsis: docScenes.map((s) => s.caption).join(' '),
      genre: 'Documental Narrado / Motivación RD',
      duration: docAspect === '9:16' ? '0:30 · Reel 9:16' : 'Full HD MP4',
      rating: '10/10 · Video Narrado',
      posterUrl:
        docScenes[docScenes.length - 1]?.imageUrl ||
        docScenes[0]?.imageUrl ||
        '/assets/aistudio/y_tu_que_decides__2__2e5cf85b.jpeg',
      backdropUrl: docScenes[0]?.imageUrl || '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
      videoDataUrl: renderedMp4Url || activeUrl,
      verticalVideoUrl: renderedReelUrl || undefined,
      scriptText: voiceMode !== 'recorded' ? ttsScript : docScenes.map((s) => s.caption).join(' '),
      protagonista: docSubtitle,
      lugar: 'República Dominicana',
      featured: false,
    });
    setPublishedDocOk(true);
  };

  const handleProduceCinema = async () => {
    setIsProducing(true);
    setPublishedOk(false);
    setRenderedTrailerUrl(null);
    setVoicePreviewUrl(null);
    try {
      const res = await fetch('/api/cinema/produce', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          format,
          titleIdea,
          genre,
          protagonista,
          episodesCount,
          customGeminiKey: getOptionalGeminiKey(),
        }),
      });
      const data = await res.json();
      if (data.success && data.production) {
        setProduced(data.production);
      }
    } finally {
      setIsProducing(false);
    }
  };

  const handleGenerateDialogueVoice = async () => {
    if (!produced) return;
    const firstScene = produced.episodes?.[0]?.scenes?.[0] || produced.scenes?.[0];
    if (!firstScene) return;

    const res = await fetch('/api/ai/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: firstScene.narration,
        dialogue: firstScene.dialogue,
      }),
    });
    const data = await res.json();
    if (data.success && data.audioDataUrl) {
      setVoicePreviewUrl(data.audioDataUrl);
    } else {
      speakWithBrowserTts(firstScene.narration, {
        voiceURI: selectedBrowserVoiceUri,
        rate: voiceRate,
        pitch: voicePitch,
      });
    }
  };

  const handleRenderTrailer = async () => {
    if (!produced) return;
    setIsRendering(true);
    setRenderPct(0);
    try {
      const firstScene = produced.episodes?.[0]?.scenes?.[0] || produced.scenes?.[0];
      const { videoUrl } = await renderCinemaVideoWebm({
        title: produced.title,
        subtitle: produced.subtitle,
        posterUrl: produced.posterUrl,
        lyricsOrNarration: firstScene?.narration || produced.synopsis,
        moodColor: '#FFD700',
        durationMs: 7000,
        aspect: '16:9',
        onProgress: setRenderPct,
      });
      setRenderedTrailerUrl(videoUrl);
    } finally {
      setIsRendering(false);
    }
  };

  const handlePublish = async () => {
    if (!produced) return;
    await onPublishToChannel(produced);
    setPublishedOk(true);
  };

  const triggerSingleAutoCycle = async () => {
    if (isRunningCycle) return;
    setIsRunningCycle(true);
    try {
      const types: ('music_video' | 'movie' | 'series')[] = ['music_video', 'series', 'movie'];
      const chosenType =
        autoType === 'mix' ? types[Math.floor(Math.random() * types.length)] : autoType;

      let chosenTema = 'Tendencia Creativa 24/7 en Santo Domingo';
      let chosenGenero = autoGenre;
      try {
        const tRes = await fetch('/api/factory/trends', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ applyFreshTopic: true }),
        });
        const tData = await tRes.json();
        if (tData.success && Array.isArray(tData.trends) && tData.trends.length > 0) {
          const picked = tData.trends[Math.floor(Math.random() * Math.min(8, tData.trends.length))];
          if (picked?.title) chosenTema = picked.title;
          if (picked?.suggestedGenre) chosenGenero = picked.suggestedGenre;
        }
      } catch {
        // fallback below
      }

      await onAutonomousCycle({
        contentType: chosenType,
        tema: chosenTema,
        genero: chosenGenero,
      });
    } finally {
      setIsRunningCycle(false);
    }
  };

  useEffect(() => {
    if (!autoActive) {
      if (autoTimerRef.current) clearInterval(autoTimerRef.current);
      return;
    }

    autoTimerRef.current = window.setInterval(() => {
      setAutoCountdown((prev) => {
        if (prev <= 1) {
          triggerSingleAutoCycle();
          return autoIntervalSec;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (autoTimerRef.current) clearInterval(autoTimerRef.current);
    };
  }, [autoActive, autoIntervalSec, autoType, autoGenre]);

  const activePreviewUrl = docAspect === '9:16' ? renderedReelUrl : renderedMp4Url;

  return (
    <div className="space-y-6">
      {/* Mode Switch Header */}
      <div className="bg-[#121212] border border-[#FFD700]/30 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-[#FFD700] mb-1">
            ESTUDIO AUDIOVISUAL MP4 · DARLE VIDA · REPARTO &amp; PILOTO AUTÓNOMO
          </div>
          <h2 className="text-2xl font-black text-white font-display">
            Animación, Timeline de Video, Cine &amp; Canal Autónomo
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-900 border border-zinc-800 rounded-xl">
          <button
            onClick={() => setSubTab('narrated')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
              subTab === 'narrated' ? 'bg-[#FFD700] text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Clapperboard className="w-4 h-4" />
            <span>Darle Vida &amp; Timeline MP4</span>
          </button>
          <button
            onClick={() => setSubTab('cinema')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
              subTab === 'cinema' ? 'bg-[#FFD700] text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Film className="w-4 h-4" />
            <span>Cine &amp; Series</span>
          </button>
          <button
            onClick={() => setSubTab('cast')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
              subTab === 'cast' ? 'bg-[#FFD700] text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Reparto IA</span>
          </button>
          <button
            onClick={() => setSubTab('autonomous')}
            className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors ${
              subTab === 'autonomous' ? 'bg-[#FFD700] text-black' : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Bot className="w-4 h-4" />
            <span>Piloto 24/7</span>
          </button>
        </div>
      </div>

      {subTab === 'narrated' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Timeline, Clip Animator & Voice Controls */}
          <div className="lg:col-span-6 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Clapperboard className="w-4 h-4 text-[#FFD700]" />
                <span>Animador de Fotos &amp; Editor Timeline (.MP4)</span>
              </h3>
              <button
                onClick={() => {
                  setDocTitle('EL LÁPIZ PESA MÁS QUE EL PICO');
                  setDocSubtitle('Lic. Pedro Aníbal Baldera Rondón · Pimentel, RD');
                  setDocClosingQuote('No heredé un futuro distinto, lo escribí.');
                  setVoiceMode('recorded');
                  setRecordedAudioUrl('/assets/aistudio/AUDIO_1-2__2__fc8987f4.mp4');
                  setUploadedAudioName('Voz Original Pedro Baldera (82s)');
                  setUploadedAudioDataUrl('');
                  setDocScenes(PEDRO_DEFAULT_SCENES);
                  setRenderedMp4Url('/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4');
                  setRenderedReelUrl('/media/el_lapiz_video1_motivacion_9x16.mp4');
                }}
                className="text-[11px] font-mono text-[#FFD700] hover:underline"
              >
                Restaurar Master Pedro Baldera
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setDocAspect('16:9')}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 ${
                  docAspect === '16:9'
                    ? 'bg-[#FFD700] text-black border-[#FFD700]'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-800'
                }`}
              >
                <Monitor className="w-4 h-4" />
                <span>YouTube / TV (16:9)</span>
              </button>
              <button
                onClick={() => setDocAspect('9:16')}
                className={`py-2.5 px-3 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 ${
                  docAspect === '9:16'
                    ? 'bg-[#FFD700] text-black border-[#FFD700]'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-800'
                }`}
              >
                <Smartphone className="w-4 h-4" />
                <span>Reels / TikTok (9:16)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono text-zinc-400 mb-1">Título Principal:</label>
                <input
                  type="text"
                  value={docTitle}
                  onChange={(e) => setDocTitle(e.target.value)}
                  className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-zinc-400 mb-1">Autor / Subtítulo:</label>
                <input
                  type="text"
                  value={docSubtitle}
                  onChange={(e) => setDocSubtitle(e.target.value)}
                  className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono text-zinc-400 mb-1">Frase / Cierre Destacado:</label>
              <input
                type="text"
                value={docClosingQuote}
                onChange={(e) => setDocClosingQuote(e.target.value)}
                className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-[#FFD700]"
              />
            </div>

            {/* Voice Source (Real Audio + Free Browser TTS + Studio TTS) */}
            <div className="p-3.5 rounded-xl bg-[#0D0D0D] border border-zinc-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Mic className="w-4 h-4 text-[#FFD700]" />
                  <span>Pista de Voz / Narración</span>
                </span>
                <div className="flex flex-wrap items-center gap-1 bg-zinc-900 p-0.5 rounded-lg border border-zinc-800">
                  <button
                    onClick={() => setVoiceMode('recorded')}
                    className={`px-2 py-1 rounded text-[11px] font-bold ${
                      voiceMode === 'recorded' ? 'bg-[#FFD700] text-black' : 'text-zinc-400'
                    }`}
                  >
                    Audio Real
                  </button>
                  <button
                    onClick={() => setVoiceMode('free_tts')}
                    className={`px-2 py-1 rounded text-[11px] font-bold ${
                      voiceMode === 'free_tts' ? 'bg-[#FFD700] text-black' : 'text-zinc-400'
                    }`}
                  >
                    Voz Gratis Navegador
                  </button>
                  <button
                    onClick={() => setVoiceMode('tts')}
                    className={`px-2 py-1 rounded text-[11px] font-bold ${
                      voiceMode === 'tts' ? 'bg-[#FFD700] text-black' : 'text-zinc-400'
                    }`}
                  >
                    Voz IA Estudio
                  </button>
                </div>
              </div>

              {voiceMode === 'recorded' ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-mono text-emerald-400 truncate max-w-[260px]">
                    ✓ {uploadedAudioName}
                  </div>
                  <label className="cursor-pointer px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-bold text-white flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-[#FFD700]" />
                    <span>Subir Voz (MP4/WAV/MP3)</span>
                    <input
                      type="file"
                      accept="audio/*,video/mp4"
                      onChange={handleAudioUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              ) : voiceMode === 'free_tts' ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-zinc-400 font-mono">
                      Sin API Key · SpeechSynthesis en Español
                    </span>
                    <button
                      onClick={handleImproveScriptWithFreeAi}
                      disabled={isImprovingScript}
                      className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[#FFD700] text-[11px] font-bold flex items-center gap-1"
                    >
                      <Wand2 className="w-3 h-3" />
                      <span>{isImprovingScript ? 'Mejorando...' : 'Mejorar Guion Gratis IA'}</span>
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={ttsScript}
                    onChange={(e) => setTtsScript(e.target.value)}
                    placeholder="Escribe el texto para narración gratuita..."
                    className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={selectedBrowserVoiceUri}
                      onChange={(e) => setSelectedBrowserVoiceUri(e.target.value)}
                      className="bg-[#181818] border border-zinc-700 rounded-lg px-2 py-1.5 text-[11px] text-[#FFD700]"
                    >
                      {browserVoices.length === 0 ? (
                        <option value="">Voz Español Predeterminada</option>
                      ) : (
                        browserVoices.map((v) => (
                          <option key={v.voiceURI} value={v.voiceURI}>
                            {v.name}
                          </option>
                        ))
                      )}
                    </select>
                    <label className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5">
                      <span>Vel {voiceRate.toFixed(1)}x</span>
                      <input
                        type="range"
                        min="0.7"
                        max="1.4"
                        step="0.1"
                        value={voiceRate}
                        onChange={(e) => setVoiceRate(parseFloat(e.target.value))}
                        className="flex-1 accent-[#FFD700]"
                      />
                    </label>
                    <label className="text-[11px] font-mono text-zinc-400 flex items-center gap-1.5">
                      <span>Tono {voicePitch.toFixed(1)}</span>
                      <input
                        type="range"
                        min="0.6"
                        max="1.6"
                        step="0.1"
                        value={voicePitch}
                        onChange={(e) => setVoicePitch(parseFloat(e.target.value))}
                        className="flex-1 accent-[#FFD700]"
                      />
                    </label>
                  </div>
                  <button
                    onClick={handleToggleBrowserSpeechPreview}
                    className="px-3 py-1.5 rounded-lg bg-[#FFD700] text-black text-xs font-black flex items-center gap-1.5"
                  >
                    {isSpeakingPreview ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    <span>{isSpeakingPreview ? 'Detener Narración' : 'Escuchar Voz Gratis Ahora'}</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <textarea
                    rows={3}
                    value={ttsScript}
                    onChange={(e) => setTtsScript(e.target.value)}
                    placeholder="Escribe el guion completo que narrará la voz IA..."
                    className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                  />
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-mono text-zinc-400">Voz Locutor:</span>
                    <select
                      value={ttsVoice}
                      onChange={(e) => setTtsVoice(e.target.value)}
                      className="bg-[#181818] border border-zinc-700 rounded-lg px-2.5 py-1 text-xs text-[#FFD700]"
                    >
                      <option value="Fenrir">Fenrir (Profunda · Documental)</option>
                      <option value="Charon">Charon (Autoridad · Narrador)</option>
                      <option value="Puck">Puck (Cálida · Juvenil)</option>
                      <option value="Aoede">Aoede (Femenina · Emotiva)</option>
                    </select>
                  </div>
                </div>
              )}
            </div>

            {/* Free Pollinations AI Scene Generator Bar */}
            <div className="p-3 rounded-xl bg-[#0D0D0D] border border-zinc-800 space-y-2">
              <div className="text-[11px] font-mono text-[#FFD700] font-bold">
                GENERAR ESCENA VISUAL GRATIS CON IA (MODO LIBRE)
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={aiScenePrompt}
                  onChange={(e) => setAiScenePrompt(e.target.value)}
                  placeholder="Describe nueva escena para añadir al timeline..."
                  className="flex-1 bg-[#181818] border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white"
                />
                <button
                  onClick={handleAddAiScene}
                  className="px-3 py-1.5 rounded-lg bg-[#FFD700] text-black text-xs font-black flex items-center gap-1 shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Crear Escena</span>
                </button>
              </div>
            </div>

            {/* Timeline Clips Editor */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-mono text-zinc-300 font-bold">
                  Línea de Tiempo · Clips y Fotos Animadas ({docScenes.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <label className="cursor-pointer px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold flex items-center gap-1">
                    <VideoIcon className="w-3.5 h-3.5 text-[#FFD700]" />
                    <span>Subir Video Clip</span>
                    <input
                      type="file"
                      accept="video/mp4,video/webm,video/*"
                      onChange={handleUploadNewVideoClip}
                      className="hidden"
                    />
                  </label>
                  <button
                    onClick={() =>
                      setDocScenes((prev) => [
                        ...prev,
                        {
                          id: `sc-${Date.now()}`,
                          clipType: 'image',
                          imageUrl: STUDIO_LIBRARY_IMAGES[prev.length % STUDIO_LIBRARY_IMAGES.length].url,
                          motion: 'ken_burns',
                          transition: 'fade',
                          badge: `ESCENA ${prev.length + 1}`,
                          caption: 'Nueva escena narrativa BASA Studio.',
                          durationSec: 6,
                        },
                      ])
                    }
                    className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[#FFD700] text-xs font-bold flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>+ Foto</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {docScenes.map((sc, idx) => (
                  <div
                    key={sc.id}
                    className="p-3 rounded-xl bg-[#0D0D0D] border border-zinc-800 space-y-2"
                  >
                    <div className="flex items-start gap-2.5">
                      {sc.clipType === 'video' ? (
                        <div className="w-16 h-14 rounded-lg border border-[#FFD700]/40 bg-zinc-900 flex flex-col items-center justify-center shrink-0 text-[10px] font-mono text-[#FFD700]">
                          <VideoIcon className="w-4 h-4 mb-0.5" />
                          <span>CLIP MP4</span>
                        </div>
                      ) : (
                        <img
                          src={getCanvasSafeImageUrl(sc.imageDataUrl || sc.imageUrl)}
                          alt={sc.badge}
                          className="w-16 h-14 object-cover rounded-lg border border-zinc-700 shrink-0"
                        />
                      )}

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {sc.clipType === 'image' ? (
                            <select
                              value={sc.imageUrl}
                              onChange={(e) =>
                                setDocScenes((prev) =>
                                  prev.map((item) =>
                                    item.id === sc.id
                                      ? { ...item, imageUrl: e.target.value, imageDataUrl: undefined }
                                      : item
                                  )
                                )
                              }
                              className="bg-[#181818] border border-zinc-700 rounded px-2 py-1 text-[11px] text-zinc-200 max-w-[170px]"
                            >
                              <option value="">Foto / IA Personalizada</option>
                              {STUDIO_LIBRARY_IMAGES.map((lib) => (
                                <option key={lib.url} value={lib.url}>
                                  {lib.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <select
                              value={sc.videoUrl || ''}
                              onChange={(e) =>
                                setDocScenes((prev) =>
                                  prev.map((item) =>
                                    item.id === sc.id
                                      ? { ...item, videoUrl: e.target.value, videoDataUrl: undefined, videoName: 'Video Biblioteca' }
                                      : item
                                  )
                                )
                              }
                              className="bg-[#181818] border border-zinc-700 rounded px-2 py-1 text-[11px] text-[#FFD700] max-w-[170px]"
                            >
                              <option value="">{sc.videoName || 'Video Subido'}</option>
                              {STUDIO_LIBRARY_VIDEOS.map((vid) => (
                                <option key={vid.url} value={vid.url}>
                                  {vid.label}
                                </option>
                              ))}
                            </select>
                          )}

                          <label className="cursor-pointer px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] text-[#FFD700] font-bold">
                            Foto
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleSceneImageUpload(sc.id, e)}
                              className="hidden"
                            />
                          </label>

                          <label className="cursor-pointer px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[10px] text-zinc-200 font-bold">
                            Video
                            <input
                              type="file"
                              accept="video/*"
                              onChange={(e) => handleSceneVideoUpload(sc.id, e)}
                              className="hidden"
                            />
                          </label>

                          <div className="ml-auto flex items-center gap-0.5">
                            <button
                              onClick={() => {
                                if (idx === 0) return;
                                setDocScenes((prev) => {
                                  const next = [...prev];
                                  [next[idx], next[idx - 1]] = [next[idx - 1], next[idx]];
                                  return next;
                                });
                              }}
                              className="p-1 text-zinc-400 hover:text-[#FFD700]"
                              title="Subir"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => {
                                if (idx === docScenes.length - 1) return;
                                setDocScenes((prev) => {
                                  const next = [...prev];
                                  [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                                  return next;
                                });
                              }}
                              className="p-1 text-zinc-400 hover:text-[#FFD700]"
                              title="Bajar"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            {docScenes.length > 1 && (
                              <button
                                onClick={() => setDocScenes((prev) => prev.filter((item) => item.id !== sc.id))}
                                className="text-zinc-500 hover:text-red-400 p-1"
                                title="Eliminar escena"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={sc.badge}
                            onChange={(e) =>
                              setDocScenes((prev) =>
                                prev.map((item) =>
                                  item.id === sc.id ? { ...item, badge: e.target.value } : item
                                )
                              )
                            }
                            placeholder="Etiqueta capítulo..."
                            className="bg-[#181818] border border-zinc-800 rounded px-2 py-1 text-[11px] font-mono text-[#FFD700]"
                          />
                          <input
                            type="text"
                            value={sc.caption}
                            onChange={(e) =>
                              setDocScenes((prev) =>
                                prev.map((item) =>
                                  item.id === sc.id ? { ...item, caption: e.target.value } : item
                                )
                              )
                            }
                            placeholder={`Texto / Subtítulo escena ${idx + 1}...`}
                            className="bg-[#181818] border border-zinc-800 rounded px-2 py-1 text-xs text-white"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Motion, Transition & Trim / Duration Row */}
                    <div className="grid grid-cols-3 gap-2 pt-1 border-t border-zinc-900 text-[11px]">
                      <div>
                        <span className="text-zinc-500 font-mono block">Cámara ("Darle Vida")</span>
                        <select
                          value={sc.motion}
                          onChange={(e) =>
                            setDocScenes((prev) =>
                              prev.map((item) =>
                                item.id === sc.id ? { ...item, motion: e.target.value as MotionType } : item
                              )
                            )
                          }
                          className="w-full bg-[#181818] border border-zinc-800 rounded px-1.5 py-1 text-zinc-200"
                        >
                          <option value="ken_burns">Ken Burns (Zoom + Paneo)</option>
                          <option value="zoom_in">Zoom Lento Acercar</option>
                          <option value="zoom_out">Zoom Lento Alejar</option>
                          <option value="pan_left">Paneo Izquierda</option>
                          <option value="pan_right">Paneo Derecha</option>
                          <option value="static">Estático HD</option>
                        </select>
                      </div>

                      <div>
                        <span className="text-zinc-500 font-mono block">Transición</span>
                        <select
                          value={sc.transition}
                          onChange={(e) =>
                            setDocScenes((prev) =>
                              prev.map((item) =>
                                item.id === sc.id
                                  ? { ...item, transition: e.target.value as TransitionType }
                                  : item
                              )
                            )
                          }
                          className="w-full bg-[#181818] border border-zinc-800 rounded px-1.5 py-1 text-zinc-200"
                        >
                          <option value="fade">Fundido Suave</option>
                          <option value="dissolve">Disolvencia Cine</option>
                          <option value="slideleft">Deslizar Lateral</option>
                          <option value="wipeleft">Barrido Horizontal</option>
                        </select>
                      </div>

                      {sc.clipType === 'video' ? (
                        <div className="flex gap-1">
                          <div className="flex-1">
                            <span className="text-zinc-500 font-mono block">In(s)</span>
                            <input
                              type="number"
                              min={0}
                              max={300}
                              value={sc.trimStartSec ?? 0}
                              onChange={(e) =>
                                setDocScenes((prev) =>
                                  prev.map((item) =>
                                    item.id === sc.id
                                      ? { ...item, trimStartSec: Math.max(0, Number(e.target.value)) }
                                      : item
                                  )
                                )
                              }
                              className="w-full bg-[#181818] border border-zinc-800 rounded px-1.5 py-1 text-white"
                            />
                          </div>
                          <div className="flex-1">
                            <span className="text-zinc-500 font-mono block">Fin(s)</span>
                            <input
                              type="number"
                              min={1}
                              max={300}
                              value={sc.trimEndSec ?? 10}
                              onChange={(e) =>
                                setDocScenes((prev) =>
                                  prev.map((item) =>
                                    item.id === sc.id
                                      ? { ...item, trimEndSec: Math.max(1, Number(e.target.value)) }
                                      : item
                                  )
                                )
                              }
                              className="w-full bg-[#181818] border border-zinc-800 rounded px-1.5 py-1 text-white"
                            />
                          </div>
                        </div>
                      ) : (
                        <div>
                          <span className="text-zinc-500 font-mono block">Duración (seg)</span>
                          <input
                            type="number"
                            min={3}
                            max={45}
                            value={sc.durationSec}
                            onChange={(e) =>
                              setDocScenes((prev) =>
                                prev.map((item) =>
                                  item.id === sc.id
                                    ? { ...item, durationSec: Math.max(3, Math.min(45, Number(e.target.value))) }
                                    : item
                                )
                              )
                            }
                            className="w-full bg-[#181818] border border-zinc-800 rounded px-2 py-1 text-white"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-zinc-300">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeMusic}
                  onChange={(e) => setIncludeMusic(e.target.checked)}
                  className="accent-[#FFD700]"
                />
                <span>Piano Emocional + Ducking</span>
              </label>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={burnSubs}
                  onChange={(e) => setBurnSubs(e.target.checked)}
                  className="accent-[#FFD700]"
                />
                <span>Subtítulos &amp; Títulos Quemados HD</span>
              </label>
            </div>

            {mp4Error && (
              <div className="p-2.5 rounded-lg bg-red-950/60 border border-red-700 text-xs text-red-300">
                {mp4Error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                onClick={handleRenderMp4}
                disabled={isRenderingMp4}
                className="py-3.5 px-4 rounded-xl bg-[#FFD700] hover:bg-[#FFE566] text-black font-black text-xs sm:text-sm flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(255,215,0,0.3)] disabled:opacity-50"
              >
                {isRenderingMp4 ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Renderizando MP4 HD...</span>
                  </>
                ) : (
                  <>
                    <Clapperboard className="w-4 h-4" />
                    <span>Renderizar Video (.MP4 {docAspect})</span>
                  </>
                )}
              </button>

              <button
                onClick={handleSaveVideoProject}
                className="py-3.5 px-4 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#FFD700]/40 text-[#FFD700] font-bold text-xs sm:text-sm flex items-center justify-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>Guardar Timeline en Proyectos</span>
              </button>
            </div>

            {savedVideoFeedback && (
              <div className="p-2.5 rounded-lg bg-emerald-950/60 border border-emerald-600/60 text-xs text-emerald-300 font-bold">
                {savedVideoFeedback}
              </div>
            )}
          </div>

          {/* Right: Live MP4 Master Preview & Downloads */}
          <div className="lg:col-span-6 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
              <div>
                <div className="text-[11px] font-mono text-[#FFD700] uppercase">
                  MASTER LISTO PARA YOUTUBE, TV Y CELULAR
                </div>
                <h3 className="text-lg font-black text-white font-display">
                  Vista Previa ({docAspect})
                </h3>
              </div>

              <button
                onClick={handlePublishNarratedDoc}
                className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                  publishedDocOk ? 'bg-emerald-600 text-white' : 'bg-[#FFD700] hover:bg-[#FFE566] text-black'
                }`}
              >
                {publishedDocOk ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                <span>{publishedDocOk ? '¡Publicado en BASA TV!' : 'Publicar en Canal TV'}</span>
              </button>
            </div>

            <div className="rounded-xl overflow-hidden bg-black border border-zinc-800 flex items-center justify-center min-h-[280px]">
              {activePreviewUrl ? (
                <video
                  key={activePreviewUrl}
                  src={activePreviewUrl}
                  controls
                  playsInline
                  preload="metadata"
                  className={
                    docAspect === '9:16'
                      ? 'h-[480px] w-auto rounded-lg bg-black'
                      : 'w-full aspect-video object-contain bg-black'
                  }
                />
              ) : (
                <div className="text-xs text-zinc-500 font-mono p-8">
                  Presiona Renderizar para generar el archivo MP4
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {renderedMp4Url && (
                <a
                  href={renderedMp4Url}
                  download={`${docTitle.replace(/\s+/g, '_')}_16x9.mp4`}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" />
                  <span>Descargar Documental (16:9 .MP4)</span>
                </a>
              )}

              {renderedReelUrl && (
                <a
                  href={renderedReelUrl}
                  download={`${docTitle.replace(/\s+/g, '_')}_REEL_9x16.mp4`}
                  className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 border border-[#FFD700]/40 text-[#FFD700] text-xs font-bold flex items-center gap-1.5"
                >
                  <Smartphone className="w-4 h-4" />
                  <span>Descargar Reel (9:16 .MP4)</span>
                </a>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-[#0D0D0D] border border-zinc-800 space-y-1.5 text-xs text-zinc-400">
              <div className="font-bold text-white">Especificaciones Broadcast 10/10:</div>
              <p>
                • Animación automática en fotos (Zoom lento, Ken Burns, Paneo), recorte de clips MP4 subidos, transiciones de cine y texto quemado HD.
              </p>
              <p>
                • Video H.264 (`yuv420p`, `faststart`) + Audio AAC 48kHz listo para Android, iPhone, YouTube, Instagram Reels y Canal BASA TV.
              </p>
            </div>
          </div>
        </div>
      )}

      {subTab === 'cinema' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Showrunner Form */}
          <div className="lg:col-span-5 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Tv className="w-4 h-4 text-[#FFD700]" />
              Configuración de Producción Audiovisual
            </h3>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'series', label: 'Serie Episodios' },
                { id: 'movie', label: 'Película' },
                { id: 'music_video', label: 'Videoclip' },
              ].map((item) => (
                <button
                  key={item.id}
                  onClick={() => setFormat(item.id as typeof format)}
                  className={`py-2 px-2 rounded-lg text-xs font-bold border transition-colors ${
                    format === item.id
                      ? 'bg-[#FFD700] text-black border-[#FFD700]'
                      : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:border-zinc-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div>
              <label className="block text-xs font-mono text-zinc-300 mb-1">
                Idea o Premisa de la Historia:
              </label>
              <textarea
                rows={3}
                value={titleIdea}
                onChange={(e) => setTitleIdea(e.target.value)}
                className="w-full bg-[#181818] border border-zinc-700 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-[#FFD700]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono text-zinc-400 mb-1">Género:</label>
                <input
                  type="text"
                  value={genre}
                  onChange={(e) => setGenre(e.target.value)}
                  className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-zinc-400 mb-1">Protagonistas:</label>
                <input
                  type="text"
                  value={protagonista}
                  onChange={(e) => setProtagonista(e.target.value)}
                  className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>
            </div>

            {format === 'series' && (
              <div>
                <div className="flex justify-between text-xs mb-1 font-mono">
                  <span className="text-zinc-400">Episodios de Temporada:</span>
                  <span className="text-[#FFD700] font-bold">{episodesCount} Episodios</span>
                </div>
                <input
                  type="range"
                  min="2"
                  max="6"
                  value={episodesCount}
                  onChange={(e) => setEpisodesCount(parseInt(e.target.value, 10))}
                  className="w-full accent-[#FFD700]"
                />
              </div>
            )}

            <button
              onClick={handleProduceCinema}
              disabled={isProducing}
              className="w-full py-3.5 rounded-xl bg-[#FFD700] hover:bg-[#FFE566] text-black font-black text-sm flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(255,215,0,0.3)] disabled:opacity-50"
            >
              {isProducing ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>Escribiendo Guion &amp; Escenas IA...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5" />
                  <span>Producir {format === 'series' ? 'Serie Completa' : format === 'movie' ? 'Película' : 'Videoclip'}</span>
                </>
              )}
            </button>
          </div>

          {/* Right: Produced Movie / Series Preview */}
          <div className="lg:col-span-7 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4">
            {!produced ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-16 space-y-3">
                <Film className="w-12 h-12 text-[#FFD700]/70" />
                <h3 className="text-lg font-bold text-white">Showrunner IA Listo</h3>
                <p className="text-xs text-zinc-400 max-w-md">
                  Genera películas, series por capítulos y videoclips con guion completo, reparto asignado, diálogos hablados por IA gratuita y video renderizado listo para lanzar a tu canal estilo Netflix.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800">
                  <div>
                    <span className="text-[11px] font-mono text-[#FFD700] uppercase">
                      {produced.type} · {produced.duration}
                    </span>
                    <h3 className="text-xl font-black text-white font-display">{produced.title}</h3>
                  </div>

                  <button
                    onClick={handlePublish}
                    className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                      publishedOk ? 'bg-emerald-600 text-white' : 'bg-[#FFD700] hover:bg-[#FFE566] text-black'
                    }`}
                  >
                    {publishedOk ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                    <span>{publishedOk ? '¡Publicado en BASA TV!' : 'Publicar en Canal Netflix'}</span>
                  </button>
                </div>

                <p className="text-xs text-zinc-300 leading-relaxed">{produced.synopsis}</p>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    onClick={handleGenerateDialogueVoice}
                    className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#FFD700]" />
                    <span>Escuchar Diálogo / Voz IA</span>
                  </button>

                  <button
                    onClick={handleRenderTrailer}
                    disabled={isRendering}
                    className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-[#FFD700]/40 text-[#FFD700] text-xs font-bold flex items-center gap-1.5"
                  >
                    <Film className="w-3.5 h-3.5" />
                    <span>{isRendering ? `Renderizando ${renderPct}%` : 'Generar Trailer (.WEBM)'}</span>
                  </button>
                </div>

                {voicePreviewUrl && <audio src={voicePreviewUrl} controls className="w-full h-9" />}

                {renderedTrailerUrl && (
                  <div className="space-y-2">
                    <video src={renderedTrailerUrl} controls playsInline className="w-full max-h-60 rounded-xl bg-black" />
                    <a
                      href={renderedTrailerUrl}
                      download={`${produced.title.replace(/\s+/g, '_')}.webm`}
                      className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400 hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Descargar Video Renderizado</span>
                    </a>
                  </div>
                )}

                <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                  {(produced.episodes && produced.episodes.length > 0
                    ? produced.episodes
                    : [{ episodeNumber: 1, title: 'Guion de Escenas', duration: produced.duration, synopsis: produced.synopsis, scenes: produced.scenes || [] }]
                  ).map((ep, idx) => (
                    <div key={idx} className="p-3.5 rounded-xl bg-[#0D0D0D] border border-zinc-800 space-y-2">
                      <div className="flex justify-between text-xs font-bold text-[#FFD700]">
                        <span>{ep.title}</span>
                        <span className="font-mono text-zinc-500">{ep.duration}</span>
                      </div>
                      {ep.scenes.map((sc, sIdx) => (
                        <div key={sIdx} className="text-xs text-zinc-300 border-t border-zinc-800/80 pt-2">
                          <div className="font-semibold text-white">
                            Escena {sc.sceneNumber}: {sc.title} ({sc.location})
                          </div>
                          <div className="text-zinc-400 italic mt-0.5">{sc.narration}</div>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'cast' && (
        <CharacterCastPanel
          productions={productions}
          onProductionCastUpdated={onProductionCastUpdated}
          onProjectSaved={onProjectSaved}
          onOpenImageInEditor={onOpenImageInEditor}
        />
      )}

      {subTab === 'autonomous' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Bot className="w-5 h-5 text-[#FFD700]" />
                Motor Autónomo de Canal
              </h3>
              <span className={`text-xs font-mono font-bold ${autoActive ? 'text-emerald-400' : 'text-zinc-500'}`}>
                {autoActive ? `ACTIVO (${autoCountdown}s)` : 'EN ESPERA'}
              </span>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              Cuando activas el Piloto Automático, la IA crea de forma autónoma nueva música, videoclips, películas o episodios de series y los publica automáticamente en tu Canal Netflix BASA TV y en el Catálogo sin errores.
            </p>

            <div>
              <label className="block text-xs font-mono text-zinc-300 mb-1">Tipo de Lanzamiento Autónomo:</label>
              <select
                value={autoType}
                onChange={(e) => setAutoType(e.target.value as typeof autoType)}
                className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-xs text-[#FFD700] font-bold"
              >
                <option value="mix">Mix Inteligente (Música + Series + Películas)</option>
                <option value="music_video">Solo Videoclips &amp; Canciones</option>
                <option value="series">Solo Episodios de Series</option>
                <option value="movie">Solo Películas Cortas</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono text-zinc-300 mb-1">Género Base RD:</label>
              <select
                value={autoGenre}
                onChange={(e) => setAutoGenre(e.target.value)}
                className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-xs text-white"
              >
                {Object.keys(GENEROS_RD).map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono text-zinc-300 mb-1">
                Frecuencia de Publicación: {autoIntervalSec} segundos
              </label>
              <input
                type="range"
                min="15"
                max="120"
                step="15"
                value={autoIntervalSec}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setAutoIntervalSec(val);
                  setAutoCountdown(val);
                }}
                className="w-full accent-[#FFD700]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => setAutoActive(!autoActive)}
                className={`py-3 px-4 rounded-xl font-black text-xs flex items-center justify-center gap-2 transition-colors ${
                  autoActive
                    ? 'bg-red-600 hover:bg-red-500 text-white'
                    : 'bg-[#FFD700] hover:bg-[#FFE566] text-black'
                }`}
              >
                {autoActive ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-black" />}
                <span>{autoActive ? 'Detener Piloto' : 'Activar Piloto 24/7'}</span>
              </button>

              <button
                onClick={triggerSingleAutoCycle}
                disabled={isRunningCycle}
                className="py-3 px-4 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-bold text-xs flex items-center justify-center gap-2 border border-zinc-700 disabled:opacity-50"
              >
                <Zap className={`w-4 h-4 text-[#FFD700] ${isRunningCycle ? 'animate-spin' : ''}`} />
                <span>{isRunningCycle ? 'Lanzando...' : 'Lanzar Uno Ahora'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
              <h3 className="text-base font-bold text-white">Registro de Lanzamientos Autónomos</h3>
              <span className="text-xs font-mono text-zinc-400">{autonomousLog.length} publicados</span>
            </div>

            {autonomousLog.length === 0 ? (
              <div className="py-12 text-center text-xs font-mono text-zinc-500">
                Presiona &quot;Activar Piloto 24/7&quot; o &quot;Lanzar Uno Ahora&quot; para publicar estrenos autónomos directo al canal online.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto">
                {autonomousLog.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-[#181818] border border-zinc-800 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-white truncate">{item.title}</div>
                      <div className="text-[11px] font-mono text-zinc-400">
                        {item.type} · {item.genre} · {item.time}
                      </div>
                    </div>
                    <span className="text-[11px] font-mono text-emerald-400 shrink-0">{item.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
