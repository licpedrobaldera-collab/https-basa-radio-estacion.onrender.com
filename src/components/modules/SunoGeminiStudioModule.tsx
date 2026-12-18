import React, { useState } from 'react';
import {
  Sparkles,
  Music2,
  Download,
  Copy,
  Check,
  ExternalLink,
  Video,
  Mic,
  Send,
  RefreshCw,
  Volume2,
  Languages,
  Wand2,
  Sliders,
  Upload,
  Image as ImageIcon,
  AlertCircle,
  Layers,
} from 'lucide-react';
import {
  ALL_GENRES,
  GENEROS_RD,
  GENEROS_MUNDIALES,
  SUPPORTED_LANGUAGES,
} from '../../data/genres';
import { renderDominicanTrackWav } from '../../utils/musicRenderer';
import { renderCinemaVideoWebm } from '../../utils/videoRenderer';
import { ChannelProduction, SynthPreset } from '../../types';

interface SunoGeminiStudioModuleProps {
  onPublishToChannel: (prod: Partial<ChannelProduction>) => Promise<void>;
  onSaveToCatalog: (track: {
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

interface ComposedSong {
  id: string;
  titulo: string;
  genero: string;
  language?: string;
  bpm: string;
  tonalidad: string;
  chords: string[];
  synthPreset: SynthPreset;
  sunoPrompt: string;
  geminiMusicPrompt: string;
  letra: string;
  djIntroScript: string;
  youtubeTitle: string;
  youtubeTags: string;
  protagonista: string;
  lugar: string;
}

interface LyriaTurn {
  interactionId: string;
  model: string;
  audioUrl: string;
  mimeType: string;
  lyrics: string;
  note: string;
}

export const SunoGeminiStudioModule: React.FC<SunoGeminiStudioModuleProps> = ({
  onPublishToChannel,
  onSaveToCatalog,
}) => {
  const [studioTab, setStudioTab] = useState<'free_pro' | 'lyria_cloud'>('free_pro');
  const [mode, setMode] = useState<'simple' | 'custom'>('simple');
  const [promptIdea, setPromptIdea] = useState(
    'Una bachata romántica inolvidable sobre un amor que cruza fronteras bajo la lluvia'
  );
  const [customLyrics, setCustomLyrics] = useState('');
  const [genero, setGenero] = useState('Bachata Tradicional');
  const [language, setLanguage] = useState('es');
  const [vocalStyle, setVocalStyle] = useState('Voz masculina melódica con armonía de estudio');
  const [protagonista, setProtagonista] = useState('Lic. Pedro Baldera x El Forense');
  const [instrumentalOnly, setInstrumentalOnly] = useState(false);

  const [isComposing, setIsComposing] = useState(false);
  const [composedSong, setComposedSong] = useState<ComposedSong | null>(null);

  // Language & Genre Transformer states
  const [transformLang, setTransformLang] = useState('en');
  const [transformGenre, setTransformGenre] = useState('__KEEP__');
  const [keepRhythmChords, setKeepRhythmChords] = useState(true);
  const [isTransforming, setIsTransforming] = useState(false);
  const [transformBadge, setTransformBadge] = useState<string | null>(null);

  // Audio & Video Rendering States
  const [wavUrl, setWavUrl] = useState<string | null>(null);
  const [masterMp3Url, setMasterMp3Url] = useState<string | null>(null);
  const [masterWavUrl, setMasterWavUrl] = useState<string | null>(null);
  const [masterHasVocals, setMasterHasVocals] = useState<boolean>(false);
  const [isRenderingWav, setIsRenderingWav] = useState(false);
  const [ttsUrl, setTtsUrl] = useState<string | null>(null);
  const [isGeneratingTts, setIsGeneratingTts] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const [isRenderingVideo, setIsRenderingVideo] = useState(false);
  const [renderPct, setRenderPct] = useState(0);

  // Lyria 4 / 3.5 / 3 Clip Cloud States
  const [lyriaModel, setLyriaModel] = useState<'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview'>('lyria-4');
  const [lyriaFormat, setLyriaFormat] = useState<'mp3' | 'wav'>('mp3');
  const [lyriaPrompt, setLyriaPrompt] = useState(
    'Create a 90-second crisp Dominican Bachata song at 126 BPM in English with sparkling requinto guitar, warm bass, and bongo percussion.'
  );
  const [lyriaImageB64, setLyriaImageB64] = useState<string>('');
  const [lyriaImageMime, setLyriaImageMime] = useState<string>('image/jpeg');
  const [lyriaAudioB64, setLyriaAudioB64] = useState<string>('');
  const [lyriaAudioMime, setLyriaAudioMime] = useState<string>('');
  const [lyriaAudioName, setLyriaAudioName] = useState<string>('');
  const [lyriaAudioMode, setLyriaAudioMode] = useState<'style' | 'arrange'>('style');
  const [isGeneratingLyria, setIsGeneratingLyria] = useState(false);
  const [lyriaError, setLyriaError] = useState<string | null>(null);
  const [lyriaHistory, setLyriaHistory] = useState<LyriaTurn[]>([]);
  const [lyriaEditPrompt, setLyriaEditPrompt] = useState('');
  const [isEditingLyria, setIsEditingLyria] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [publishedSuccess, setPublishedSuccess] = useState(false);

  const getLangOption = (code: string) =>
    SUPPORTED_LANGUAGES.find((l) => l.code === code) || SUPPORTED_LANGUAGES[0];

  const renderFullMasterSong = async (song: ComposedSong, isInstrOnly: boolean) => {
    setIsRenderingWav(true);
    try {
      const res = await fetch('/api/suno-studio/render-master', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          titulo: song.titulo,
          genero: song.genero,
          language: song.language || language,
          bpm: song.bpm,
          chords: song.chords,
          synthPreset: song.synthPreset,
          letra: song.letra,
          djIntroScript: song.djIntroScript,
          vocalStyle,
          instrumentalOnly: isInstrOnly,
        }),
      });
      const mData = await res.json();
      if (mData.success && (mData.audioUrl || mData.wavUrl)) {
        setWavUrl(mData.audioUrl || mData.wavUrl);
        setMasterMp3Url(mData.mp3Url || mData.audioUrl);
        setMasterWavUrl(mData.wavUrl || mData.audioUrl);
        setMasterHasVocals(Boolean(mData.hasVocals));
        return;
      }
    } catch (e) {
      console.warn('Master render fallback to browser synth:', e);
    }

    // Fallback to browser 48kHz synthesizer if server master fails
    const bpmNum = parseInt(song.bpm, 10) || 128;
    const { blobUrl } = await renderDominicanTrackWav({
      bpm: bpmNum,
      chords: song.chords,
      preset: song.synthPreset,
      bars: 8,
    });
    setWavUrl(blobUrl);
    setMasterMp3Url(null);
    setMasterWavUrl(blobUrl);
    setMasterHasVocals(false);
  };

  const handleCompose = async () => {
    setIsComposing(true);
    setWavUrl(null);
    setMasterMp3Url(null);
    setMasterWavUrl(null);
    setMasterHasVocals(false);
    setTtsUrl(null);
    setVideoUrl(null);
    setPublishedSuccess(false);
    setTransformBadge(null);

    try {
      const res = await fetch('/api/suno-studio/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          promptIdea,
          customLyrics: mode === 'custom' ? customLyrics : '',
          genero,
          language,
          vocalStyle,
          protagonista,
          instrumentalOnly,
        }),
      });
      const data = await res.json();
      if (data.success && data.song) {
        setComposedSong(data.song);
        setLyriaPrompt(data.song.geminiMusicPrompt || data.song.sunoPrompt);
        await renderFullMasterSong(data.song, instrumentalOnly);
      }
    } catch (err) {
      console.error('Compose error:', err);
    } finally {
      setIsComposing(false);
      setIsRenderingWav(false);
    }
  };

  const handleTransformSong = async () => {
    if (!composedSong) return;
    setIsTransforming(true);
    setTransformBadge(null);
    setTtsUrl(null);
    setPublishedSuccess(false);

    try {
      const res = await fetch('/api/music/transform', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          song: composedSong,
          targetLanguage: transformLang,
          targetGenre: transformGenre === '__KEEP__' ? '' : transformGenre,
          keepRhythmAndChords: keepRhythmChords,
        }),
      });
      const data = await res.json();
      if (data.success && data.song) {
        setComposedSong(data.song);
        setLyriaPrompt(data.song.geminiMusicPrompt || data.song.sunoPrompt);

        const langLabel = getLangOption(transformLang).label;
        setTransformBadge(`Transformada 100/100 a ${langLabel} · ${data.song.genero}`);
        await renderFullMasterSong(data.song, instrumentalOnly);
      }
    } catch (err) {
      console.error('Transform error:', err);
    } finally {
      setIsTransforming(false);
      setIsRenderingWav(false);
    }
  };

  const handleGenerateVoiceIntro = async () => {
    if (!composedSong) return;
    setIsGeneratingTts(true);
    const activeLangCode = composedSong.language || language || 'es';
    const langMeta = getLangOption(activeLangCode);

    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `${composedSong.djIntroScript}. ${composedSong.letra.slice(0, 260)}`,
          voice: 'Fenrir',
          style: langMeta.voiceStyle,
          language: langMeta.ttsLang,
        }),
      });
      const data = await res.json();
      if (data.success && data.audioDataUrl) {
        setTtsUrl(data.audioDataUrl);
      } else if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(
          `${composedSong.djIntroScript}. ${composedSong.letra.replace(/\[[^\]]+\]/g, '').slice(0, 280)}`
        );
        utter.lang = langMeta.ttsLang;
        window.speechSynthesis.speak(utter);
      }
    } finally {
      setIsGeneratingTts(false);
    }
  };

  const handleRenderMusicVideo = async () => {
    if (!composedSong) return;
    setIsRenderingVideo(true);
    setRenderPct(0);
    try {
      const { videoUrl: outUrl } = await renderCinemaVideoWebm({
        title: composedSong.titulo,
        subtitle: `${composedSong.genero} · ${composedSong.protagonista}`,
        posterUrl: '/src/assets/images/cover_dembow_navidad_album_1796523356111.jpg',
        lyricsOrNarration: composedSong.letra,
        moodColor: '#FFD700',
        durationMs: 7000,
        aspect: videoAspect,
        onProgress: setRenderPct,
      });
      setVideoUrl(outUrl);
    } finally {
      setIsRenderingVideo(false);
    }
  };

  const handleLaunchToChannel = async () => {
    if (!composedSong) return;
    await onPublishToChannel({
      type: 'music_video',
      title: composedSong.titulo,
      subtitle: `${composedSong.genero} · ${composedSong.protagonista}`,
      synopsis: `Estreno musical (${getLangOption(composedSong.language || 'es').nativeName}) compuesto en BASA Music Studio (${composedSong.bpm} BPM, ${composedSong.tonalidad}).`,
      genre: composedSong.genero,
      language: composedSong.language || language,
      duration: '3:12',
      posterUrl: '/src/assets/images/cover_dembow_navidad_album_1796523356111.jpg',
      backdropUrl: '/src/assets/images/basa_studio_console_1794460217001.jpg',
      bpm: composedSong.bpm,
      tonalidad: composedSong.tonalidad,
      chords: composedSong.chords,
      synthPreset: composedSong.synthPreset,
      protagonista: composedSong.protagonista,
      lugar: composedSong.lugar,
      lyrics: composedSong.letra,
      audioDataUrl: masterMp3Url || wavUrl || '',
      sunoPrompt: composedSong.sunoPrompt,
      geminiMusicPrompt: composedSong.geminiMusicPrompt,
      youtubeTitle: composedSong.youtubeTitle,
      youtubeDescription: `${composedSong.letra}\n\n${composedSong.youtubeTags}`,
    });

    onSaveToCatalog({
      titulo: composedSong.titulo,
      genero: composedSong.genero,
      protagonista: composedSong.protagonista,
      lugar: composedSong.lugar,
      bpm: `${composedSong.bpm} BPM`,
      reproducciones: 1200,
      letra: composedSong.letra,
      promptSuno: composedSong.sunoPrompt,
    });

    setPublishedSuccess(true);
  };

  const handleFileToBase64 = (file: File, cb: (b64: string, mime: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        cb(reader.result, file.type);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLyriaGenerate = async () => {
    setIsGeneratingLyria(true);
    setLyriaError(null);
    try {
      const res = await fetch('/api/lyria/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: lyriaModel,
          prompt: lyriaPrompt,
          outputFormat: lyriaFormat,
          imageBase64: lyriaModel !== 'lyria-4' ? lyriaImageB64 : '',
          imageMimeType: lyriaImageMime,
          instrumentalBase64: lyriaModel === 'lyria-4' ? lyriaAudioB64 : '',
          instrumentalMimeType: lyriaAudioMime,
          instrumentalMode: lyriaAudioMode,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setLyriaError(data.error || `Error ${res.status} al generar con Lyria`);
        return;
      }
      setLyriaHistory((prev) => [
        {
          interactionId: data.interactionId || `turn-${Date.now()}`,
          model: data.model,
          audioUrl: data.audioUrl,
          mimeType: data.mimeType,
          lyrics: data.lyrics || '',
          note: `Generación inicial (${data.model})`,
        },
        ...prev,
      ]);
    } catch (err) {
      setLyriaError(err instanceof Error ? err.message : 'Error de red conectando con Lyria');
    } finally {
      setIsGeneratingLyria(false);
    }
  };

  const handleLyriaEdit = async (customInstruction?: string) => {
    const latest = lyriaHistory[0];
    const instruction = (customInstruction ?? lyriaEditPrompt).trim();
    if (!latest?.interactionId || !instruction) return;

    setIsEditingLyria(true);
    setLyriaError(null);
    try {
      const res = await fetch('/api/lyria/edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previousInteractionId: latest.interactionId,
          editInstruction: instruction,
          outputFormat: lyriaFormat,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setLyriaError(data.error || `Error ${res.status} editando pista en Lyria 4`);
        return;
      }
      setLyriaHistory((prev) => [
        {
          interactionId: data.interactionId || latest.interactionId,
          model: 'lyria-4',
          audioUrl: data.audioUrl,
          mimeType: data.mimeType,
          lyrics: data.lyrics || latest.lyrics,
          note: `Edición: ${instruction.slice(0, 60)}`,
        },
        ...prev,
      ]);
      if (!customInstruction) setLyriaEditPrompt('');
    } catch (err) {
      setLyriaError(err instanceof Error ? err.message : 'Error editando con Lyria 4');
    } finally {
      setIsEditingLyria(false);
    }
  };

  const copyText = (txt: string, key: string) => {
    navigator.clipboard.writeText(txt);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const activeGenreMeta = ALL_GENRES[genero];

  return (
    <div className="space-y-6">
      {/* Studio Banner */}
      <div className="bg-[#121212] border border-[#FFD700]/30 rounded-2xl p-5 sm:p-6 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono text-[#FFD700]">
            <span>SUNO.COM + GEMINI MUSIC + LYRIA 4 STUDIO</span>
            <span>·</span>
            <span className="text-zinc-400">Producción Global Multi-Idioma 44.1 / 48 kHz</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white font-display">
            Estudio Musical IA Global & Traductor de Voz
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
            Instrumentos coordinados en escala exacta (compresor maestro, bajo, guitarra/acordeón, bongó/tambora), todos los ritmos del mundo y conversión instantánea entre idiomas (ej. Bachata Español → Inglés 100/100).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="https://suno.com/create"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-white flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5 text-[#FFD700]" />
            <span>Suno.com</span>
          </a>
          <a
            href="https://gemini.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-white flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
            <span>Gemini Music</span>
          </a>
        </div>
      </div>

      {/* Engine Tabs: Free Pro Studio vs Lyria 4/3.5 Cloud */}
      <div className="flex flex-wrap gap-2 bg-[#121212] border border-zinc-800 p-1.5 rounded-xl w-fit">
        <button
          onClick={() => setStudioTab('free_pro')}
          className={`px-4 py-2 rounded-lg text-xs font-black flex items-center gap-2 transition-colors ${
            studioTab === 'free_pro'
              ? 'bg-[#FFD700] text-black shadow'
              : 'text-zinc-300 hover:text-white hover:bg-zinc-900'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Motor Estudio PRO Gratis (44.1 kHz + Traductor IA)</span>
        </button>
        <button
          onClick={() => setStudioTab('lyria_cloud')}
          className={`px-4 py-2 rounded-lg text-xs font-black flex items-center gap-2 transition-colors ${
            studioTab === 'lyria_cloud'
              ? 'bg-emerald-500 text-black shadow'
              : 'text-zinc-300 hover:text-white hover:bg-zinc-900'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Lyria 4 / 3.5 / 3 Clip (Google Paid API)</span>
        </button>
      </div>

      {studioTab === 'lyria_cloud' ? (
        /* LYRIA 4 / 3.5 / 3 CLIP INTERACTIONS STUDIO PANEL */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-[#121212] border border-emerald-500/30 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h3 className="text-base font-black text-white">Generador Lyria Interactions API</h3>
                <p className="text-[11px] text-zinc-400">
                  Requiere clave Paid Tier activa en Google AI Studio.
                </p>
              </div>
              <select
                value={lyriaFormat}
                onChange={(e) => setLyriaFormat(e.target.value as 'mp3' | 'wav')}
                className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-emerald-400"
              >
                <option value="mp3">MP3 Estéreo</option>
                <option value="wav">WAV Sin Compresión</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono font-bold text-zinc-300 mb-1.5">
                Modelo Lyria:
              </label>
              <select
                value={lyriaModel}
                onChange={(e) =>
                  setLyriaModel(e.target.value as 'lyria-4' | 'lyria-3.5' | 'lyria-3-clip-preview')
                }
                className="w-full bg-[#181818] border border-zinc-700 rounded-xl p-2.5 text-xs font-bold text-white"
              >
                <option value="lyria-4">
                  lyria-4 — Canción Completa 48kHz (45s–5m, Audio Ref & Edits)
                </option>
                <option value="lyria-3.5">
                  lyria-3.5 — Canción desde Texto o Imagen (hasta 3m, 44.1kHz)
                </option>
                <option value="lyria-3-clip-preview">
                  lyria-3-clip-preview — Clip/Loop Rápido 30s (Texto o Imagen)
                </option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-mono font-bold text-zinc-300 mb-1.5">
                Prompt Musical Detallado (Idioma, Género, BPM, Instrumentos, Letra):
              </label>
              <textarea
                rows={4}
                value={lyriaPrompt}
                onChange={(e) => setLyriaPrompt(e.target.value)}
                className="w-full bg-[#181818] border border-zinc-700 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-400"
                placeholder="Ej: Create a 2-minute romantic Dominican Bachata sung in English, 126 BPM, requinto guitar, bongo martillo, warm bass..."
              />
            </div>

            {lyriaModel === 'lyria-4' ? (
              <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-zinc-200">
                  <span className="flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5 text-emerald-400" />
                    Referencia Instrumental Pura (MP3 / WAV)
                  </span>
                  {lyriaAudioName && (
                    <button
                      onClick={() => {
                        setLyriaAudioB64('');
                        setLyriaAudioName('');
                        setLyriaAudioMime('');
                      }}
                      className="text-[11px] text-red-400 hover:underline"
                    >
                      Quitar
                    </button>
                  )}
                </div>
                <p className="text-[11px] text-zinc-400">
                  Sube solo pistas instrumentales (sin voz) para condicionar estilo o arreglar banda sobre tu pista.
                </p>
                <input
                  type="file"
                  accept="audio/mpeg,audio/mp3,audio/wav"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setLyriaAudioName(f.name);
                      handleFileToBase64(f, (b64, mime) => {
                        setLyriaAudioB64(b64);
                        setLyriaAudioMime(mime || 'audio/mpeg');
                      });
                    }
                  }}
                  className="text-[11px] text-zinc-300 w-full"
                />
                {lyriaAudioB64 && (
                  <div className="flex gap-2 pt-1">
                    <button
                      onClick={() => setLyriaAudioMode('style')}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                        lyriaAudioMode === 'style' ? 'bg-emerald-500 text-black' : 'bg-zinc-800 text-zinc-300'
                      }`}
                    >
                      Inspiración de Estilo
                    </button>
                    <button
                      onClick={() => setLyriaAudioMode('arrange')}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold ${
                        lyriaAudioMode === 'arrange' ? 'bg-emerald-500 text-black' : 'bg-zinc-800 text-zinc-300'
                      }`}
                    >
                      Arreglar Banda sobre Pista
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-zinc-200">
                  <span className="flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                    Imagen de Portada para Música ({lyriaModel})
                  </span>
                  {lyriaImageB64 && (
                    <button
                      onClick={() => setLyriaImageB64('')}
                      className="text-[11px] text-red-400 hover:underline"
                    >
                      Quitar
                    </button>
                  )}
                </div>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      handleFileToBase64(f, (b64, mime) => {
                        setLyriaImageB64(b64);
                        setLyriaImageMime(mime || 'image/jpeg');
                      });
                    }
                  }}
                  className="text-[11px] text-zinc-300 w-full"
                />
                {lyriaImageB64 && (
                  <img src={lyriaImageB64} alt="Ref" className="h-24 rounded-lg object-cover border border-zinc-700" />
                )}
              </div>
            )}

            <button
              onClick={handleLyriaGenerate}
              disabled={isGeneratingLyria}
              className="w-full py-3.5 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-black text-sm flex items-center justify-center gap-2 transition-transform active:scale-98 disabled:opacity-50"
            >
              {isGeneratingLyria ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>Generando Audio Estéreo en Lyria...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5" />
                  <span>Generar Canción con {lyriaModel}</span>
                </>
              )}
            </button>
          </div>

          <div className="lg:col-span-7 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-5">
            {lyriaError && (
              <div className="p-4 rounded-xl bg-amber-950/50 border border-amber-500/40 space-y-2.5">
                <div className="flex items-start gap-2 text-amber-300 text-xs font-bold">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{lyriaError}</span>
                </div>
                <button
                  onClick={() => setStudioTab('free_pro')}
                  className="px-3 py-1.5 rounded-lg bg-[#FFD700] text-black text-xs font-black"
                >
                  Cambiar al Motor Estudio PRO Gratis (Funciona Ahora 100%)
                </button>
              </div>
            )}

            {lyriaHistory.length === 0 ? (
              <div className="py-16 text-center space-y-3">
                <div className="w-16 h-16 mx-auto rounded-2xl bg-zinc-900 border border-emerald-500/30 flex items-center justify-center">
                  <Music2 className="w-8 h-8 text-emerald-400" />
                </div>
                <h3 className="text-lg font-bold text-white">Estudio Multi-Turno Lyria 4 / 3.5</h3>
                <p className="text-xs text-zinc-400 max-w-md mx-auto">
                  Cuando tengas una clave Paid Tier activa en Google AI Studio, aquí podrás generar canciones de 48 kHz hasta 5 minutos, editar secciones por minuto/segundo (`0:30 - 0:45`), extender duración, traducir voces o cambiar instrumentos paso a paso.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-4 rounded-xl bg-zinc-900 border border-emerald-500/30 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-black text-emerald-400">{lyriaHistory[0].note}</span>
                    <a
                      href={lyriaHistory[0].audioUrl}
                      download={`lyria_master.${lyriaHistory[0].mimeType.includes('wav') ? 'wav' : 'mp3'}`}
                      className="text-white hover:text-emerald-400 flex items-center gap-1 font-mono"
                    >
                      <Download className="w-3.5 h-3.5" /> Descargar Master
                    </a>
                  </div>
                  <audio src={lyriaHistory[0].audioUrl} controls className="w-full h-10" />
                  {lyriaHistory[0].lyrics && (
                    <pre className="p-3 rounded-lg bg-black/60 text-xs font-mono text-zinc-300 whitespace-pre-wrap max-h-40 overflow-y-auto">
                      {lyriaHistory[0].lyrics}
                    </pre>
                  )}
                </div>

                {/* Multi-turn Editor for Lyria 4 */}
                {lyriaHistory[0].model === 'lyria-4' && (
                  <div className="p-4 rounded-xl bg-zinc-900/60 border border-zinc-800 space-y-3">
                    <div className="text-xs font-black text-white">
                      Edición Multi-Turno Lyria 4 (Conserva melodía y groove)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Translate all lyrics and vocals to English while keeping the exact Bachata guitar groove',
                        'Between 0:30 and 0:50, replace the lead instrument with an expressive requinto guitar solo',
                        'Extend the ending by 45 seconds with an energetic mambo horn climax',
                        'Keep the vocals and drums but switch the genre into smooth R&B chords',
                      ].map((tpl) => (
                        <button
                          key={tpl}
                          onClick={() => handleLyriaEdit(tpl)}
                          disabled={isEditingLyria}
                          className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] text-zinc-200 text-left"
                        >
                          {tpl}
                        </button>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={lyriaEditPrompt}
                        onChange={(e) => setLyriaEditPrompt(e.target.value)}
                        placeholder="Ej: Entre 0:40 y 1:00 cambia la voz al inglés y sube el bajo..."
                        className="flex-1 bg-[#181818] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white"
                      />
                      <button
                        onClick={() => handleLyriaEdit()}
                        disabled={isEditingLyria || !lyriaEditPrompt.trim()}
                        className="px-4 py-2 rounded-lg bg-emerald-500 text-black text-xs font-black disabled:opacity-50"
                      >
                        {isEditingLyria ? 'Editando...' : 'Aplicar Turno'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* FREE PRO STUDIO + MULTI-LANGUAGE SONG TRANSFORMER */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Composer Controls */}
          <div className="lg:col-span-5 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-800">
              <div className="flex items-center gap-1 p-1 bg-zinc-900 rounded-lg">
                <button
                  onClick={() => setMode('simple')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                    mode === 'simple' ? 'bg-[#FFD700] text-black' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Modo Sencillo
                </button>
                <button
                  onClick={() => setMode('custom')}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors ${
                    mode === 'custom' ? 'bg-[#FFD700] text-black' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  Personalizado
                </button>
              </div>

              <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={instrumentalOnly}
                  onChange={(e) => setInstrumentalOnly(e.target.checked)}
                  className="accent-[#FFD700] w-3.5 h-3.5"
                />
                <span>Instrumental</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-mono font-bold text-zinc-300 mb-1.5">
                Describe tu canción (Tema, ritmo, historia o vibe):
              </label>
              <textarea
                rows={3}
                value={promptIdea}
                onChange={(e) => setPromptIdea(e.target.value)}
                className="w-full bg-[#181818] border border-zinc-700 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-[#FFD700]"
                placeholder="Ej: Una bachata romántica o un dembow navideño para todo el mundo..."
              />
            </div>

            {mode === 'custom' && !instrumentalOnly && (
              <div>
                <label className="block text-xs font-mono font-bold text-zinc-300 mb-1.5">
                  Letra Propia (opcional — la IA la estructura y afina):
                </label>
                <textarea
                  rows={4}
                  value={customLyrics}
                  onChange={(e) => setCustomLyrics(e.target.value)}
                  className="w-full bg-[#181818] border border-zinc-700 rounded-xl p-3 text-xs text-white font-mono focus:outline-none focus:border-[#FFD700]"
                  placeholder="[Verso 1] Escribe tus barras aquí..."
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono font-bold text-zinc-300 mb-1.5">
                  Género (RD + Mundial):
                </label>
                <select
                  value={genero}
                  onChange={(e) => setGenero(e.target.value)}
                  className="w-full bg-[#181818] border border-zinc-700 text-[#FFD700] rounded-xl p-2.5 text-xs font-bold focus:outline-none focus:border-[#FFD700]"
                >
                  <optgroup label="🇩🇴 República Dominicana & Caribe">
                    {Object.keys(GENEROS_RD).map((g) => (
                      <option key={g} value={g}>
                        {g} ({GENEROS_RD[g].bpm} BPM)
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="🌍 Géneros Mundiales">
                    {Object.keys(GENEROS_MUNDIALES).map((g) => (
                      <option key={g} value={g}>
                        {g} ({GENEROS_MUNDIALES[g].bpm} BPM)
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div>
                <label className="block text-xs font-mono font-bold text-zinc-300 mb-1.5">
                  Idioma de Voz y Letra:
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full bg-[#181818] border border-zinc-700 text-emerald-400 rounded-xl p-2.5 text-xs font-bold focus:outline-none focus:border-emerald-400"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeGenreMeta && (
              <div className="p-2.5 rounded-lg bg-zinc-900/70 border border-zinc-800 text-[11px] font-mono text-zinc-300">
                <span className="text-[#FFD700] font-bold">Coordinación Instrumental:</span> {activeGenreMeta.base} · Tonalidad base: {activeGenreMeta.key}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono text-zinc-400 mb-1">Artista / Canal:</label>
                <input
                  type="text"
                  value={protagonista}
                  onChange={(e) => setProtagonista(e.target.value)}
                  className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-zinc-400 mb-1">Estilo Vocal:</label>
                <input
                  type="text"
                  value={vocalStyle}
                  onChange={(e) => setVocalStyle(e.target.value)}
                  className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                />
              </div>
            </div>

            <button
              onClick={handleCompose}
              disabled={isComposing}
              className="w-full py-3.5 px-5 rounded-xl bg-[#FFD700] hover:bg-[#FFE566] text-black font-black text-sm flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(255,215,0,0.35)] transition-transform active:scale-98 disabled:opacity-50"
            >
              {isComposing ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>Componiendo Audio Coordinado 44.1 kHz...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-5 h-5" />
                  <span>Crear Canción + Audio Master</span>
                </>
              )}
            </button>
          </div>

          {/* Right: Output + Multi-Language Song Transformer */}
          <div className="lg:col-span-7 bg-[#121212] border border-zinc-800 rounded-2xl p-5 flex flex-col justify-between space-y-5">
            {!composedSong ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-16 space-y-3">
                <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-[#FFD700]/30 flex items-center justify-center">
                  <Music2 className="w-8 h-8 text-[#FFD700]" />
                </div>
                <h3 className="text-lg font-bold text-white">Cabina Musical Mundial Lista</h3>
                <p className="text-xs text-zinc-400 max-w-md">
                  Elige cualquier género dominicano o mundial y tu idioma favorito. El motor sincroniza bajo, percusión, acordes y melodía en 44.1 kHz estéreo, y te permite traducir cualquier canción (ej. Bachata de Español a Inglés) en un clic.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Song Card Header */}
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800">
                  <div>
                    <div className="text-[11px] font-mono text-[#FFD700]">
                      {composedSong.genero} · {getLangOption(composedSong.language || 'es').nativeName} · {composedSong.bpm} BPM · {composedSong.tonalidad} · [{composedSong.chords.join(' - ')}]
                    </div>
                    <h3 className="text-xl font-black text-white font-display">{composedSong.titulo}</h3>
                  </div>

                  <button
                    onClick={handleLaunchToChannel}
                    className={`px-4 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-colors ${
                      publishedSuccess
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#FFD700] hover:bg-[#FFE566] text-black shadow-[0_0_15px_rgba(255,215,0,0.3)]'
                    }`}
                  >
                    {publishedSuccess ? <Check className="w-4 h-4" /> : <Send className="w-4 h-4" />}
                    <span>{publishedSuccess ? '¡Lanzado al Canal!' : 'Lanzar a Mi Canal'}</span>
                  </button>
                </div>

                {/* LANGUAGE, VOICE & GENRE TRANSFORMER 100/100 */}
                <div className="p-4 rounded-xl bg-gradient-to-r from-emerald-950/40 via-zinc-900 to-zinc-900 border border-emerald-500/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-black text-emerald-400">
                      <Languages className="w-4 h-4" />
                      <span>Transformar Idioma, Voz y Género (100/100 Global)</span>
                    </div>
                    {transformBadge && (
                      <span className="text-[11px] font-mono bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded">
                        {transformBadge}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-zinc-400">
                    Ejemplo: pasa tu Bachata o Dembow de Español a Inglés, Francés, Portugués o cambia a otro ritmo mundial manteniendo la armonía.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={transformLang}
                      onChange={(e) => setTransformLang(e.target.value)}
                      className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-2 text-xs font-bold text-white"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          Idioma → {l.label}
                        </option>
                      ))}
                    </select>

                    <select
                      value={transformGenre}
                      onChange={(e) => setTransformGenre(e.target.value)}
                      className="bg-zinc-950 border border-zinc-700 rounded-lg px-2.5 py-2 text-xs font-bold text-zinc-200"
                    >
                      <option value="__KEEP__">Mantener ritmo ({composedSong.genero})</option>
                      {Object.keys(ALL_GENRES).map((g) => (
                        <option key={g} value={g}>
                          Cambiar a {g}
                        </option>
                      ))}
                    </select>

                    <button
                      onClick={handleTransformSong}
                      disabled={isTransforming}
                      className="px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {isTransforming ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wand2 className="w-3.5 h-3.5" />
                      )}
                      <span>{isTransforming ? 'Transformando...' : 'Transformar 100/100'}</span>
                    </button>
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={keepRhythmChords}
                      onChange={(e) => setKeepRhythmChords(e.target.checked)}
                      className="accent-emerald-400"
                    />
                    <span>Conservar progresión de acordes ({composedSong.chords.join(' - ')}) y BPM ({composedSong.bpm})</span>
                  </label>
                </div>

                {/* Audio Master 48kHz Player (Full Vocal + Band) */}
                <div className="p-4 rounded-xl bg-zinc-900/90 border border-[#FFD700]/30 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-white flex items-center gap-2">
                      <Volume2 className="w-4 h-4 text-[#FFD700]" />
                      {masterHasVocals
                        ? 'Master 48 kHz Estéreo (Voz Cantada + Banda Física Real)'
                        : 'Master 48 kHz Estéreo (Instrumentación Física Real)'}
                    </span>
                    <div className="flex items-center gap-3">
                      {masterMp3Url && (
                        <a
                          href={masterMp3Url}
                          download={`${composedSong.titulo.replace(/\s+/g, '_')}_320k.mp3`}
                          className="text-[#FFD700] hover:underline font-mono flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>.MP3 (320k)</span>
                        </a>
                      )}
                      {(masterWavUrl || wavUrl) && (
                        <a
                          href={masterWavUrl || wavUrl || '#'}
                          download={`${composedSong.titulo.replace(/\s+/g, '_')}_48kHz.wav`}
                          className="text-emerald-400 hover:underline font-mono flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>.WAV (48kHz)</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {isRenderingWav ? (
                    <div className="text-xs font-mono text-[#FFD700] flex items-center gap-2 py-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Mezclando voz en {getLangOption(composedSong.language || 'es').nativeName} + banda física 48 kHz con sidechain & mastering...</span>
                    </div>
                  ) : wavUrl ? (
                    <audio src={wavUrl} controls className="w-full h-10" />
                  ) : null}

                  {/* Standalone AI Voice / Intro Button */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
                    <button
                      onClick={handleGenerateVoiceIntro}
                      disabled={isGeneratingTts}
                      className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white flex items-center gap-1.5"
                    >
                      <Mic className="w-3.5 h-3.5 text-[#FFD700]" />
                      <span>
                        {isGeneratingTts
                          ? 'Generando Voz IA...'
                          : `Voz A Capella / Locución (${getLangOption(composedSong.language || 'es').nativeName})`}
                      </span>
                    </button>
                    {ttsUrl && <audio src={ttsUrl} controls className="h-8 max-w-[240px]" />}
                  </div>
                </div>

                {/* Prompts Bridge for Suno.com & Lyria */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3 rounded-xl bg-[#0D0D0D] border border-zinc-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-[#FFD700] font-bold">PROMPT SUNO.COM</span>
                      <button
                        onClick={() => copyText(composedSong.sunoPrompt, 'suno')}
                        className="text-zinc-400 hover:text-white flex items-center gap-1"
                      >
                        {copiedKey === 'suno' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>Copiar</span>
                      </button>
                    </div>
                    <p className="text-[11px] font-mono text-zinc-300 leading-relaxed">{composedSong.sunoPrompt}</p>
                  </div>

                  <div className="p-3 rounded-xl bg-[#0D0D0D] border border-zinc-800 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-emerald-400 font-bold">PROMPT LYRIA / GEMINI</span>
                      <button
                        onClick={() => copyText(composedSong.geminiMusicPrompt, 'gemini')}
                        className="text-zinc-400 hover:text-white flex items-center gap-1"
                      >
                        {copiedKey === 'gemini' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>Copiar</span>
                      </button>
                    </div>
                    <p className="text-[11px] font-mono text-zinc-300 leading-relaxed">{composedSong.geminiMusicPrompt}</p>
                  </div>
                </div>

                {/* Video Generator Box */}
                <div className="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-white flex items-center gap-1.5">
                      <Video className="w-4 h-4 text-[#FFD700]" />
                      <span>Renderizador de Videoclip Oficial (.WEBM)</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={videoAspect}
                        onChange={(e) => setVideoAspect(e.target.value as '16:9' | '9:16')}
                        className="bg-zinc-950 border border-zinc-700 rounded px-2 py-1 text-xs text-zinc-200"
                      >
                        <option value="16:9">16:9 Horizontal (YouTube / TV)</option>
                        <option value="9:16">9:16 Vertical (TikTok / Reels)</option>
                      </select>
                      <button
                        onClick={handleRenderMusicVideo}
                        disabled={isRenderingVideo}
                        className="px-3 py-1.5 rounded-lg bg-[#FFD700] hover:bg-[#FFE566] text-black text-xs font-bold"
                      >
                        {isRenderingVideo ? `Grabando ${renderPct}%` : 'Crear Video'}
                      </button>
                    </div>
                  </div>

                  {videoUrl && (
                    <div className="space-y-2">
                      <video src={videoUrl} controls playsInline className="w-full max-h-64 rounded-lg bg-black" />
                      <a
                        href={videoUrl}
                        download={`${composedSong.titulo.replace(/\s+/g, '_')}_videoclip.webm`}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 hover:underline"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Descargar Videoclip para YouTube / TikTok</span>
                      </a>
                    </div>
                  )}
                </div>

                {/* Lyrics Preview */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-bold text-zinc-300">
                      LETRA COMPLETA ({getLangOption(composedSong.language || 'es').nativeName.toUpperCase()})
                    </span>
                    <button
                      onClick={() => copyText(composedSong.letra, 'letra')}
                      className="text-zinc-400 hover:text-[#FFD700] flex items-center gap-1"
                    >
                      {copiedKey === 'letra' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>Copiar Letra</span>
                    </button>
                  </div>
                  <pre className="p-3.5 rounded-xl bg-[#0D0D0D] border border-zinc-800 text-xs font-mono text-zinc-200 whitespace-pre-wrap max-h-56 overflow-y-auto leading-relaxed">
                    {composedSong.letra}
                  </pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
