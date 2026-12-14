import React, { useState } from 'react';
import {
  Sparkles,
  Music2,
  Play,
  Download,
  Copy,
  Check,
  ExternalLink,
  Video,
  Mic,
  Send,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import { GENEROS_RD } from '../../data/genres';
import { renderDominicanTrackWav } from '../../utils/musicRenderer';
import { renderCinemaVideoWebm } from '../../utils/videoRenderer';
import { ChannelProduction } from '../../types';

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
  bpm: string;
  tonalidad: string;
  chords: string[];
  synthPreset: 'dembow' | 'ripiao' | 'mambo' | 'bachata';
  sunoPrompt: string;
  geminiMusicPrompt: string;
  letra: string;
  djIntroScript: string;
  youtubeTitle: string;
  youtubeTags: string;
  protagonista: string;
  lugar: string;
}

export const SunoGeminiStudioModule: React.FC<SunoGeminiStudioModuleProps> = ({
  onPublishToChannel,
  onSaveToCatalog,
}) => {
  const [mode, setMode] = useState<'simple' | 'custom'>('simple');
  const [promptIdea, setPromptIdea] = useState(
    'Un dembow navideño prendío en Los Frailes sobre el doble sueldo, la vecina rulay y la freidora encendía'
  );
  const [customLyrics, setCustomLyrics] = useState('');
  const [genero, setGenero] = useState('Dembow Navidad + Perico Ripiao');
  const [vocalStyle, setVocalStyle] = useState('Voz masculina urbana RD con coro callejero');
  const [protagonista, setProtagonista] = useState('Lic. Pedro Baldera x El Forense');
  const [instrumentalOnly, setInstrumentalOnly] = useState(false);

  const [isComposing, setIsComposing] = useState(false);
  const [composedSong, setComposedSong] = useState<ComposedSong | null>(null);

  // Audio & Video Rendering States
  const [wavUrl, setWavUrl] = useState<string | null>(null);
  const [isRenderingWav, setIsRenderingWav] = useState(false);
  const [ttsUrl, setTtsUrl] = useState<string | null>(null);
  const [isGeneratingTts, setIsGeneratingTts] = useState(false);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16'>('16:9');
  const [isRenderingVideo, setIsRenderingVideo] = useState(false);
  const [renderPct, setRenderPct] = useState(0);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [publishedSuccess, setPublishedSuccess] = useState(false);

  const handleCompose = async () => {
    setIsComposing(true);
    setWavUrl(null);
    setTtsUrl(null);
    setVideoUrl(null);
    setPublishedSuccess(false);

    try {
      const res = await fetch('/api/suno-studio/compose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          promptIdea,
          customLyrics: mode === 'custom' ? customLyrics : '',
          genero,
          vocalStyle,
          protagonista,
          instrumentalOnly,
        }),
      });
      const data = await res.json();
      if (data.success && data.song) {
        setComposedSong(data.song);

        // Immediately synthesize real playable WAV track in browser
        setIsRenderingWav(true);
        const bpmNum = parseInt(data.song.bpm, 10) || 130;
        const { blobUrl } = await renderDominicanTrackWav({
          bpm: bpmNum,
          chords: data.song.chords,
          preset: data.song.synthPreset,
          bars: 8,
        });
        setWavUrl(blobUrl);
        setIsRenderingWav(false);
      }
    } catch (err) {
      console.error('Compose error:', err);
    } finally {
      setIsComposing(false);
      setIsRenderingWav(false);
    }
  };

  const handleGenerateVoiceIntro = async () => {
    if (!composedSong) return;
    setIsGeneratingTts(true);
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `${composedSong.djIntroScript}. ${composedSong.letra.slice(0, 260)}`,
          voice: 'Fenrir',
          style: 'Locutor y cantante urbano dominicano energético',
        }),
      });
      const data = await res.json();
      if (data.success && data.audioDataUrl) {
        setTtsUrl(data.audioDataUrl);
      } else if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(composedSong.djIntroScript);
        utter.lang = 'es-DO';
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
      synopsis: `Estreno musical compuesto en Suno + Gemini Music Studio (${composedSong.bpm} BPM, ${composedSong.tonalidad}).`,
      genre: composedSong.genero,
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

  const copyText = (txt: string, key: string) => {
    navigator.clipboard.writeText(txt);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Studio Banner */}
      <div className="bg-[#121212] border border-[#FFD700]/30 rounded-2xl p-5 sm:p-6 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-mono text-[#FFD700]">
            <span>SUNO.COM + GEMINI MUSIC STUDIO</span>
            <span>·</span>
            <span className="text-zinc-400">Producción Musical & Videoclips IA</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-white font-display">
            Estudio Musical IA (Estilo Suno & Gemini Music)
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl">
            Crea canciones completas con letra, progresión de acordes, audio WAV masterizado en vivo, voz locución IA y videoclip 16:9 o 9:16 listo para lanzar al canal.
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
            <span>Abrir Suno.com</span>
          </a>
          <a
            href="https://gemini.google.com"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-white flex items-center gap-1.5"
          >
            <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
            <span>Abrir Gemini Music</span>
          </a>
        </div>
      </div>

      {/* Suno-style Dual Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Composer Controls */}
        <div className="lg:col-span-5 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4">
          {/* Simple vs Custom Switch */}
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
              Describe tu canción (Tema, ritmo, barrio o historia):
            </label>
            <textarea
              rows={3}
              value={promptIdea}
              onChange={(e) => setPromptIdea(e.target.value)}
              className="w-full bg-[#181818] border border-zinc-700 rounded-xl p-3 text-sm text-white focus:outline-none focus:border-[#FFD700]"
              placeholder="Ej: Un dembow explosivo sobre el doble sueldo en Los Frailes..."
            />
          </div>

          {mode === 'custom' && !instrumentalOnly && (
            <div>
              <label className="block text-xs font-mono font-bold text-zinc-300 mb-1.5">
                Letra Propia (opcional — la IA la mejora y estructura):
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

          <div>
            <label className="block text-xs font-mono font-bold text-zinc-300 mb-1.5">
              Estilo Musical / Género RD:
            </label>
            <select
              value={genero}
              onChange={(e) => setGenero(e.target.value)}
              className="w-full bg-[#181818] border border-zinc-700 text-[#FFD700] rounded-xl p-2.5 text-xs font-bold focus:outline-none focus:border-[#FFD700]"
            >
              {Object.keys(GENEROS_RD).map((g) => (
                <option key={g} value={g}>
                  {g} ({GENEROS_RD[g].bpm} BPM)
                </option>
              ))}
            </select>
          </div>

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
                <span>Componiendo Audio & Letra IA...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-5 h-5" />
                <span>Crear Canción + Audio Master</span>
              </>
            )}
          </button>
        </div>

        {/* Right: Suno + Gemini Music Output Workspace */}
        <div className="lg:col-span-7 bg-[#121212] border border-zinc-800 rounded-2xl p-5 flex flex-col justify-between space-y-5">
          {!composedSong ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-16 space-y-3">
              <div className="w-16 h-16 rounded-2xl bg-zinc-900 border border-[#FFD700]/30 flex items-center justify-center">
                <Music2 className="w-8 h-8 text-[#FFD700]" />
              </div>
              <h3 className="text-lg font-bold text-white">Tu Cabina Suno & Gemini Music está lista</h3>
              <p className="text-xs text-zinc-400 max-w-md">
                Describe el tema en el panel izquierdo y presiona <strong>Crear Canción + Audio Master</strong> para generar letra, pista WAV reproducible, locución IA y videoclip descargable.
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Song Card Header */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800">
                <div>
                  <div className="text-[11px] font-mono text-[#FFD700]">
                    {composedSong.genero} · {composedSong.bpm} BPM · {composedSong.tonalidad} · Acordes: {composedSong.chords.join(' - ')}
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
                  <span>{publishedSuccess ? '¡Lanzado al Canal BASA!' : 'Lanzar a Mi Canal Online'}</span>
                </button>
              </div>

              {/* Audio Master WAV Player */}
              <div className="p-4 rounded-xl bg-zinc-900/90 border border-zinc-800 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-white flex items-center gap-2">
                    <Volume2 className="w-4 h-4 text-[#FFD700]" />
                    Pista Instrumental Master (Audio WAV Real)
                  </span>
                  {wavUrl && (
                    <a
                      href={wavUrl}
                      download={`${composedSong.titulo.replace(/\s+/g, '_')}.wav`}
                      className="text-emerald-400 hover:underline font-mono flex items-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Descargar .WAV</span>
                    </a>
                  )}
                </div>

                {isRenderingWav ? (
                  <div className="text-xs font-mono text-zinc-400">Renderizando audio estéreo...</div>
                ) : wavUrl ? (
                  <audio src={wavUrl} controls className="w-full h-10" />
                ) : null}

                {/* AI Voice Intro Button */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-zinc-800">
                  <button
                    onClick={handleGenerateVoiceIntro}
                    disabled={isGeneratingTts}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white flex items-center gap-1.5"
                  >
                    <Mic className="w-3.5 h-3.5 text-[#FFD700]" />
                    <span>{isGeneratingTts ? 'Generando Voz IA...' : 'Generar Voz Intro / Locución IA'}</span>
                  </button>
                  {ttsUrl && <audio src={ttsUrl} controls className="h-8 max-w-[240px]" />}
                </div>
              </div>

              {/* Prompts Bridge for Suno.com & Gemini Music */}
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
                    <span className="text-emerald-400 font-bold">PROMPT GEMINI MUSIC</span>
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

              {/* Video Generator Box (16:9 YouTube / 9:16 Reels-TikTok) */}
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
                  <span className="font-mono font-bold text-zinc-300">LETRA COMPLETA</span>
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
    </div>
  );
};
