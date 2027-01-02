import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Upload,
  Sparkles,
  Play,
  Download,
  Trash2,
  Film,
  Users,
  Video,
  Image as ImageIcon,
  CheckCircle2,
  Volume2,
  Info,
  X,
} from 'lucide-react';

export interface CharacterActorRecord {
  id: string;
  name: string;
  role: string;
  description: string;
  traits: string;
  backstory: string;
  catchphrase: string;
  voiceName: 'Fenrir' | 'Aoede' | 'Puck' | 'Kore' | 'Charon' | 'Orus';
  pitchFactor: number;
  visualPrompt: string;
  mediaKind: 'photo' | 'video';
  mediaUrl: string;
  posterUrl: string;
  mediaSource: 'user_upload' | 'ai_flux' | 'real_photo';
  lastSpeakingVideoUrl?: string;
  lastSpokenLine?: string;
  injectedSeriesIds: string[];
  createdAt: string;
}

const VOICE_CHOICES: { value: CharacterActorRecord['voiceName']; label: string }[] = [
  { value: 'Charon', label: 'Charon · Grave / Líder' },
  { value: 'Fenrir', label: 'Fenrir · Intensa / Protagonista' },
  { value: 'Puck', label: 'Puck · Joven / Urbano' },
  { value: 'Aoede', label: 'Aoede · Femenina Cálida' },
  { value: 'Kore', label: 'Kore · Femenina Firme' },
  { value: 'Orus', label: 'Orus · Veterana / Narrador' },
];

export const CharacterActorsPanel: React.FC<{
  seriesList: { id: string; title: string }[];
  onNotify?: (msg: string) => void;
  onUpdated?: () => void;
}> = ({ seriesList, onNotify, onUpdated }) => {
  const [actors, setActors] = useState<CharacterActorRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Create form state
  const [customName, setCustomName] = useState('');
  const [description, setDescription] = useState('');
  const [voiceName, setVoiceName] = useState<CharacterActorRecord['voiceName']>('Fenrir');
  const [uploadedDataUrl, setUploadedDataUrl] = useState<string>('');
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [uploadedKind, setUploadedKind] = useState<'photo' | 'video' | ''>('');
  const [creating, setCreating] = useState(false);

  // Dictation state
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Speaking cameo state
  const [lineByActor, setLineByActor] = useState<Record<string, string>>({});
  const [speakingActorId, setSpeakingActorId] = useState<string>('');
  const [activeVideo, setActiveVideo] = useState<{
    actorName: string;
    url: string;
    line: string;
    durationSec: number;
  } | null>(null);

  // Injection state
  const [selectedSeriesByActor, setSelectedSeriesByActor] = useState<Record<string, string>>({});
  const [injectingActorId, setInjectingActorId] = useState<string>('');
  const [deletingActorId, setDeletingActorId] = useState<string>('');

  const loadActors = useCallback(async () => {
    try {
      const r = await fetch('/api/actors/list');
      const d = await r.json();
      if (d?.success && Array.isArray(d.actors)) {
        setActors(d.actors);
        const latestWithVid = d.actors.find((a: CharacterActorRecord) => a.lastSpeakingVideoUrl);
        if (latestWithVid && !activeVideo) {
          setActiveVideo({
            actorName: latestWithVid.name,
            url: latestWithVid.lastSpeakingVideoUrl!,
            line: latestWithVid.lastSpokenLine || latestWithVid.catchphrase,
            durationSec: 0,
          });
        }
      }
    } catch {
      // ignore transient error
    } finally {
      setLoading(false);
    }
  }, [activeVideo]);

  useEffect(() => {
    loadActors();
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleDictation = () => {
    if (listening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }

    const SpeechRecognitionCtor =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognitionCtor) {
      onNotify?.('Tu navegador no admite dictado por voz. Escribe la descripción del personaje.');
      return;
    }

    const rec = new SpeechRecognitionCtor();
    rec.lang = 'es-DO';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event: any) => {
      let chunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        if (event.results[i].isFinal) {
          chunk += event.results[i][0].transcript + ' ';
        }
      }
      if (chunk.trim()) {
        setDescription((prev) => `${prev} ${chunk.trim()}`.trim());
      }
    };
    rec.onerror = () => {
      setListening(false);
    };
    rec.onend = () => {
      setListening(false);
    };
    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 11.5 * 1024 * 1024) {
      onNotify?.('El archivo supera 11 MB. Sube una foto o video corto más ligero.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (dataUrl.startsWith('data:')) {
        setUploadedDataUrl(dataUrl);
        setUploadedFileName(file.name);
        setUploadedKind(file.type.startsWith('video/') ? 'video' : 'photo');
      }
    };
    reader.readAsDataURL(file);
  };

  const clearUpload = () => {
    setUploadedDataUrl('');
    setUploadedFileName('');
    setUploadedKind('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleCreate = async () => {
    if (!description.trim()) {
      onNotify?.('Describe tu personaje con texto o usando el micrófono.');
      return;
    }
    setCreating(true);
    try {
      const r = await fetch('/api/actors/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customName: customName.trim() || undefined,
          description: description.trim(),
          voiceName,
          uploadedDataUrl: uploadedDataUrl || undefined,
          uploadedFileName: uploadedFileName || undefined,
        }),
      });
      const d = await r.json();
      if (!r.ok || !d?.success) {
        onNotify?.(d?.error || 'No se pudo crear el personaje.');
        return;
      }
      setActors(d.actors || []);
      setCustomName('');
      setDescription('');
      clearUpload();
      onNotify?.(`Personaje "${d.actor?.name}" creado y listo para hablar e inyectarse en series.`);
    } catch (err: any) {
      onNotify?.(err?.message || 'Error de red creando el personaje.');
    } finally {
      setCreating(false);
    }
  };

  const handleSpeak = async (actor: CharacterActorRecord) => {
    const line = (lineByActor[actor.id] ?? actor.catchphrase).trim();
    if (!line) {
      onNotify?.('Escribe una línea de diálogo para que el personaje hable.');
      return;
    }
    setSpeakingActorId(actor.id);
    try {
      const r = await fetch('/api/actors/speak', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actorId: actor.id,
          line,
          emotion: 'cinematográfica natural',
        }),
      });
      const d = await r.json();
      if (!r.ok || !d?.success) {
        onNotify?.(d?.error || 'No se pudo renderizar el video parlante.');
        return;
      }
      if (Array.isArray(d.actors)) setActors(d.actors);
      setActiveVideo({
        actorName: actor.name,
        url: `${d.videoUrl}?t=${Date.now()}`,
        line,
        durationSec: d.durationSec || 0,
      });
      onNotify?.(`Escena parlante de "${actor.name}" renderizada (${d.durationSec || 0}s · 1280×720 48kHz).`);
    } catch (err: any) {
      onNotify?.(err?.message || 'Error renderizando escena parlante.');
    } finally {
      setSpeakingActorId('');
    }
  };

  const handleInjectSeries = async (actor: CharacterActorRecord) => {
    const seriesId = selectedSeriesByActor[actor.id] || seriesList[0]?.id || '';
    if (!seriesId) {
      onNotify?.('Primero crea o selecciona una serie para inyectar este personaje.');
      return;
    }
    setInjectingActorId(actor.id);
    try {
      const r = await fetch('/api/actors/inject-series', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actorId: actor.id, seriesId }),
      });
      const d = await r.json();
      if (!r.ok || !d?.success) {
        onNotify?.(d?.error || 'No se pudo inyectar en la serie.');
        return;
      }
      if (Array.isArray(d.actors)) setActors(d.actors);
      onUpdated?.();
      const targetTitle = seriesList.find((s) => s.id === seriesId)?.title || 'la serie';
      onNotify?.(`"${actor.name}" integrado al reparto y diálogo de "${targetTitle}".`);
    } catch (err: any) {
      onNotify?.(err?.message || 'Error inyectando personaje en serie.');
    } finally {
      setInjectingActorId('');
    }
  };

  const handleDelete = async (actor: CharacterActorRecord) => {
    setDeletingActorId(actor.id);
    try {
      const r = await fetch(`/api/actors/${encodeURIComponent(actor.id)}`, { method: 'DELETE' });
      const d = await r.json();
      if (d?.success && Array.isArray(d.actors)) {
        setActors(d.actors);
        onNotify?.(`Personaje "${actor.name}" eliminado.`);
      }
    } catch {
      onNotify?.('No se pudo eliminar el personaje.');
    } finally {
      setDeletingActorId('');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Honest Capability Note */}
      <div className="rounded-2xl bg-gradient-to-br from-[#141923] via-[#0e1218] to-[#1a1409] border border-[#FFD700]/30 p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#FFD700]/15 border border-[#FFD700]/40 text-[#FFD700] text-[10px] font-mono font-bold uppercase tracking-wider mb-2">
              <Users className="w-3 h-3" />
              Estudio de Actores IA · Voz, Foto y Video Real
            </div>
            <h3 className="text-lg font-black text-white">
              Crea Personajes Reales por Voz o Texto e Inyéctalos en Cada Serie
            </h3>
            <p className="text-xs text-zinc-300 mt-1 max-w-3xl">
              Describe tu personaje hablando por micrófono o escribiendo, o sube tu propia foto o video. La IA arma su perfil, voz y frase icónica, genera su escena parlante HD y lo integra directo al reparto y guion de cualquier serie.
            </p>
          </div>
          <div className="bg-black/50 border border-white/10 rounded-xl px-3.5 py-2.5 text-[11px] text-zinc-300 max-w-sm flex items-start gap-2">
            <Info className="w-4 h-4 text-[#48e1eb] shrink-0 mt-0.5" />
            <span>
              Modo real integrado: usa tu <strong>foto o video original + voz real 48 kHz + onda reactiva y subtítulos</strong>. La sincronía labial fotorrealista de cine (tipo Hollywood) requiere un motor externo de video pago.
            </span>
          </div>
        </div>
      </div>

      {/* Create Character Builder + Live Speaking Player */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 rounded-2xl bg-[#0f1318] border border-white/10 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-black text-[#FFD700] flex items-center gap-2">
              <Sparkles className="w-4 h-4" />
              Nuevo Personaje desde tu Imaginación
            </h4>
            <button
              type="button"
              onClick={toggleDictation}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                listening
                  ? 'bg-red-600 text-white border-red-400 animate-pulse'
                  : 'bg-white/5 text-zinc-200 border-white/15 hover:border-[#FFD700]'
              }`}
            >
              {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-[#FFD700]" />}
              {listening ? 'Escuchando... Detener' : 'Dictar por Voz'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Nombre (opcional)</label>
              <input
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Ej. Capitán Marcos Lora"
                className="w-full bg-black/60 border border-white/15 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#FFD700] outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] text-zinc-400 mb-1">Timbre de Voz IA</label>
              <select
                value={voiceName}
                onChange={(e) => setVoiceName(e.target.value as CharacterActorRecord['voiceName'])}
                className="w-full bg-black/60 border border-white/15 rounded-lg px-3 py-2 text-xs font-bold text-[#48e1eb] focus:border-[#FFD700] outline-none"
              >
                {VOICE_CHOICES.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-zinc-400 mb-1">
              Descripción del personaje (escribe o dicta por micrófono)
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej. Detective caribeño de 45 años, voz serena, chaqueta oscura, brillante leyendo pistas ocultas en la ciudad de noche..."
              className="w-full bg-black/60 border border-white/15 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#FFD700] outline-none resize-none"
            />
          </div>

          {/* Photo / Video upload */}
          <div className="rounded-xl border border-dashed border-white/20 bg-black/40 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {uploadedDataUrl ? (
                uploadedKind === 'video' ? (
                  <video
                    src={uploadedDataUrl}
                    className="w-16 h-16 rounded-lg object-cover border border-[#FFD700]/50 shrink-0"
                    muted
                  />
                ) : (
                  <img
                    src={uploadedDataUrl}
                    alt="Vista previa"
                    className="w-16 h-16 rounded-lg object-cover border border-[#FFD700]/50 shrink-0"
                  />
                )
              ) : (
                <div className="w-14 h-14 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                  <Upload className="w-5 h-5 text-zinc-400" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {uploadedFileName || 'Sube una foto o video real (opcional)'}
                </div>
                <div className="text-[11px] text-zinc-400">
                  {uploadedDataUrl
                    ? `Usaremos tu ${uploadedKind === 'video' ? 'video' : 'foto'} real en cada aparición parlante.`
                    : 'Si no subes archivo, la IA genera el retrato cinematográfico automáticamente.'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {uploadedDataUrl && (
                <button
                  type="button"
                  onClick={clearUpload}
                  className="p-2 rounded-lg bg-white/5 text-zinc-300 hover:text-white border border-white/15"
                  title="Quitar archivo"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                onChange={handleFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-3 py-2 rounded-lg text-xs font-bold bg-white/10 hover:bg-white/15 text-white border border-white/15 flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Foto / Video
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCreate}
            disabled={creating}
            className="w-full py-2.5 rounded-xl bg-[#FFD700] hover:bg-[#ffe44d] text-black font-black text-xs flex items-center justify-center gap-2 disabled:opacity-60"
          >
            <Sparkles className="w-4 h-4" />
            {creating ? 'Creando personaje con IA...' : 'Crear Personaje y Preparar Voz IA'}
          </button>
        </div>

        {/* Live Speaking Cameo Preview */}
        <div className="lg:col-span-5 rounded-2xl bg-[#0f1318] border border-white/10 p-5 flex flex-col">
          <h4 className="text-sm font-black text-[#48e1eb] flex items-center gap-2 mb-3">
            <Volume2 className="w-4 h-4" />
            Reproductor de Escena Parlante HD
          </h4>
          {activeVideo ? (
            <div className="space-y-3 flex-1 flex flex-col">
              <div className="rounded-xl overflow-hidden border border-[#FFD700]/35 bg-black aspect-video">
                <video
                  key={activeVideo.url}
                  src={activeVideo.url}
                  controls
                  playsInline
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-bold text-white">{activeVideo.actorName}</div>
                  <div className="text-[11px] text-zinc-400 italic truncate">
                    “{activeVideo.line}”
                  </div>
                </div>
                <a
                  href={activeVideo.url}
                  download
                  className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#FFD700] text-[11px] font-bold flex items-center gap-1 shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  MP4
                </a>
              </div>
            </div>
          ) : (
            <div className="flex-1 rounded-xl border border-dashed border-white/15 bg-black/40 flex flex-col items-center justify-center p-6 text-center text-xs text-zinc-400">
              <Video className="w-8 h-8 text-zinc-600 mb-2" />
              Pulsa <span className="text-[#FFD700] font-bold">“Hacerlo Hablar (MP4)”</span> en cualquier personaje abajo para generar y reproducir su aparición real con voz 48 kHz.
            </div>
          )}
        </div>
      </div>

      {/* Actors Roster Grid */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h4 className="text-sm font-black text-white">
            Elenco Activo de BASA Studio ({actors.length})
          </h4>
        </div>

        {loading ? (
          <div className="text-xs text-zinc-400 p-6 text-center">Cargando elenco...</div>
        ) : actors.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/15 p-8 text-center text-xs text-zinc-400">
            Aún no hay personajes creados. Usa el formulario arriba para crear el primero.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {actors.map((actor) => {
              const targetSeriesId = selectedSeriesByActor[actor.id] || seriesList[0]?.id || '';
              return (
                <article
                  key={actor.id}
                  className="rounded-2xl bg-[#0f1318] border border-white/10 hover:border-[#FFD700]/40 transition-colors p-4 space-y-3"
                >
                  <div className="flex gap-3.5">
                    <div className="relative w-24 h-24 rounded-xl overflow-hidden bg-black border border-white/15 shrink-0">
                      <img
                        src={actor.posterUrl || actor.mediaUrl}
                        alt={actor.name}
                        className="w-full h-full object-cover object-top"
                      />
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-mono font-bold text-[#FFD700] flex items-center gap-0.5">
                        {actor.mediaKind === 'video' ? (
                          <Video className="w-2.5 h-2.5" />
                        ) : (
                          <ImageIcon className="w-2.5 h-2.5" />
                        )}
                        {actor.mediaKind === 'video' ? 'VIDEO' : 'FOTO'}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h5 className="text-sm font-black text-white truncate">{actor.name}</h5>
                          <div className="text-[11px] font-bold text-[#48e1eb] truncate">{actor.role}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDelete(actor)}
                          disabled={deletingActorId === actor.id}
                          title="Eliminar personaje"
                          className="p-1.5 rounded-lg text-zinc-500 hover:text-red-400 hover:bg-red-500/10"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[11px] text-zinc-300 mt-1 line-clamp-2">{actor.traits}</p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-mono text-[#FFD700]">
                          Voz: {actor.voiceName}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-mono text-zinc-300">
                          {actor.mediaSource === 'user_upload'
                            ? 'Archivo del usuario'
                            : actor.mediaSource === 'ai_flux'
                            ? 'Retrato IA'
                            : 'Foto real'}
                        </span>
                        {actor.injectedSeriesIds.length > 0 && (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[10px] font-bold text-emerald-300 flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            En {actor.injectedSeriesIds.length} serie(s)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Speaking dialogue control */}
                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <div className="flex gap-2">
                      <input
                        value={lineByActor[actor.id] ?? actor.catchphrase}
                        onChange={(e) =>
                          setLineByActor((prev) => ({ ...prev, [actor.id]: e.target.value }))
                        }
                        placeholder="Escribe lo que dirá en escena..."
                        className="flex-1 bg-black/60 border border-white/15 rounded-lg px-2.5 py-1.5 text-[11px] text-white outline-none focus:border-[#FFD700]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSpeak(actor)}
                        disabled={speakingActorId === actor.id}
                        className="px-3 py-1.5 rounded-lg bg-[#FFD700] hover:bg-[#ffe44d] text-black text-[11px] font-black flex items-center gap-1 whitespace-nowrap disabled:opacity-60"
                      >
                        <Play className="w-3 h-3" />
                        {speakingActorId === actor.id ? 'Render...' : 'Hacerlo Hablar (MP4)'}
                      </button>
                    </div>

                    {/* Inject into series */}
                    <div className="flex gap-2">
                      <select
                        value={targetSeriesId}
                        onChange={(e) =>
                          setSelectedSeriesByActor((prev) => ({
                            ...prev,
                            [actor.id]: e.target.value,
                          }))
                        }
                        className="flex-1 bg-black/60 border border-white/15 rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-200 outline-none"
                      >
                        {seriesList.length === 0 ? (
                          <option value="">Sin series disponibles</option>
                        ) : (
                          seriesList.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.title}
                            </option>
                          ))
                        )}
                      </select>
                      <button
                        type="button"
                        onClick={() => handleInjectSeries(actor)}
                        disabled={injectingActorId === actor.id || seriesList.length === 0}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600/85 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap disabled:opacity-50"
                      >
                        <Film className="w-3 h-3" />
                        {injectingActorId === actor.id ? 'Inyectando...' : 'Inyectar en Serie'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
