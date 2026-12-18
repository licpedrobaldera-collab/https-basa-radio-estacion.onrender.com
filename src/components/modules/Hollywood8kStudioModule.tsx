import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BroadcastLineState,
  BroadcastOperationMode,
  Cinema8kCharacter,
  Cinema8kFormat,
  Cinema8kProject,
  Cinema8kScene,
  DualBroadcastSnapshot,
} from '../../types';
import {
  Clapperboard,
  Users,
  Camera,
  Cpu,
  Mic,
  Music,
  Sparkles,
  Film,
  Radio,
  ShieldAlert,
  CheckCircle2,
  Play,
  Pause,
  CircleDot,
  Download,
  Plus,
  Trash2,
  RefreshCw,
  Upload,
  FileArchive,
  Save,
} from 'lucide-react';

interface ConnectorInfo {
  id: 'builtin_8k' | 'veo' | 'kling' | 'runway' | 'comfyui';
  name: string;
  configured: boolean;
  mode: string;
}

interface CatalogsData {
  formats: Cinema8kFormat[];
  styles: string[];
  lenses: string[];
  cameraMoves: string[];
  luts: string[];
  musicMoods: string[];
  languages: { code: string; label: string }[];
}

type StudioBranchId =
  | 'script'
  | 'casting'
  | 'storyboard'
  | 'engine'
  | 'voices'
  | 'soundtrack'
  | 'upscale'
  | 'timeline';

const BRANCH_TABS: { id: StudioBranchId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'script', label: '1. Guionista & Biblia IA', icon: Clapperboard },
  { id: 'casting', label: '2. Casting & Lock', icon: Users },
  { id: 'storyboard', label: '3. Storyboard & Óptica', icon: Camera },
  { id: 'engine', label: '4. Motor Video / 3D', icon: Cpu },
  { id: 'voices', label: '5. Voces & Lip-Sync', icon: Mic },
  { id: 'soundtrack', label: '6. Banda Sonora & Foley', icon: Music },
  { id: 'upscale', label: '7. Postproducción 8K', icon: Sparkles },
  { id: 'timeline', label: '8. Timeline NLE & Export', icon: Film },
];

export const Hollywood8kStudioModule: React.FC<{
  onNotify?: (msg: string) => void;
}> = ({ onNotify }) => {
  const [projects, setProjects] = useState<Cinema8kProject[]>([]);
  const [activeProject, setActiveProject] = useState<Cinema8kProject | null>(null);
  const [characters, setCharacters] = useState<Cinema8kCharacter[]>([]);
  const [scenes, setScenes] = useState<Cinema8kScene[]>([]);
  const [broadcast, setBroadcast] = useState<DualBroadcastSnapshot | null>(null);
  const [connectors, setConnectors] = useState<ConnectorInfo[]>([]);
  const [catalogs, setCatalogs] = useState<CatalogsData>({
    formats: ['Película', 'Serie', 'Telenovela', 'Muñequitos 2D/3D/Anime'],
    styles: ['Cine Fotorrealista IMAX 70mm', 'Pixar / Disney 3D Ultra HD', 'Anime Cinematográfico Makoto Style'],
    lenses: ['24mm Gran Angular IMAX', '35mm Anamórfico', '50mm Cine Prime', '85mm Retrato Bokeh'],
    cameraMoves: ['Travelling Frontal', 'Dolly In Lento', 'Drone 360 Aéreo', 'Orbit 180 Tensión'],
    luts: ['Hollywood Teal & Gold', 'Noir Dramático', 'Anime Vibrante', 'Telenovela Cálida'],
    musicMoods: ['Orquesta Sinfónica Épica', 'Aventura Animada Vibrante', 'Tensión Cuerdas & Sub-Bass'],
    languages: [
      { code: 'es', label: 'Español' },
      { code: 'en', label: 'English' },
      { code: 'fr', label: 'Français' },
      { code: 'pt', label: 'Português' },
    ],
  });

  const [activeBranch, setActiveBranch] = useState<StudioBranchId>('script');
  const [selectedConnector, setSelectedConnector] = useState<ConnectorInfo['id']>('builtin_8k');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Script generator form
  const [newProjTitle, setNewProjTitle] = useState('');
  const [showNewProj, setShowNewProj] = useState(false);
  const [ideaPrompt, setIdeaPrompt] = useState('');
  const [chaptersCount, setChaptersCount] = useState(1);
  const [shotsPerChapter, setShotsPerChapter] = useState(4);

  // Add character quick state
  const [newCharName, setNewCharName] = useState('');
  const [newCharRole, setNewCharRole] = useState('Reparto Estelar');
  const [newCharAppearance, setNewCharAppearance] = useState('');
  const [newCharVoice, setNewCharVoice] = useState('Barítono Cinematográfico');

  // Continuous NLE preview index
  const [timelinePlayIdx, setTimelinePlayIdx] = useState<number>(0);
  const timelineVideoRef = useRef<HTMLVideoElement | null>(null);

  const notify = (msg: string) => {
    if (onNotify) onNotify(msg);
  };

  const applyDetails = useCallback(
    (details: { project: Cinema8kProject; characters: Cinema8kCharacter[]; scenes: Cinema8kScene[] } | null) => {
      if (!details) return;
      setActiveProject(details.project);
      setCharacters(details.characters || []);
      setScenes(details.scenes || []);
      setIdeaPrompt(details.project.synopsis || '');
    },
    []
  );

  const loadBootstrap = useCallback(
    async (projectId?: number) => {
      try {
        const qs = projectId ? `?projectId=${projectId}` : '';
        const res = await fetch(`/api/cinema8k/bootstrap${qs}`);
        const data = await res.json();
        if (data.success) {
          setProjects(data.projects || []);
          if (data.activeProjectDetails) applyDetails(data.activeProjectDetails);
          if (data.broadcast) setBroadcast(data.broadcast);
          if (data.connectors) setConnectors(data.connectors);
          if (data.catalogs) setCatalogs(data.catalogs);
        }
      } catch (err) {
        console.warn('Bootstrap Cinema 8K error:', err);
      }
    },
    [applyDetails]
  );

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  // Poll Dual Broadcast status every 5 seconds so Line A & Line B stay live in sync
  useEffect(() => {
    const timer = setInterval(async () => {
      try {
        const res = await fetch('/api/broadcast/dual/status');
        const data = await res.json();
        if (data.success && data.broadcast) setBroadcast(data.broadcast);
      } catch {
        // ignore transient poll error
      }
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const handleSelectProject = async (id: number) => {
    const res = await fetch(`/api/cinema8k/projects/${id}`);
    const data = await res.json();
    if (data.success) applyDetails(data);
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProjTitle.trim()) return;
    setBusyAction('creating');
    try {
      const res = await fetch('/api/cinema8k/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newProjTitle.trim().toUpperCase(),
          studioLine: 'B',
          formatType: activeProject?.formatType || 'Película',
          visualStyle: activeProject?.visualStyle || catalogs.styles[0],
        }),
      });
      const data = await res.json();
      if (data.success) {
        setNewProjTitle('');
        setShowNewProj(false);
        await loadBootstrap(data.project.id);
        notify('✓ Proyecto 8K creado y guardado en SQLite + JSON');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handlePatchProject = async (patch: Partial<Cinema8kProject>) => {
    if (!activeProject) return;
    const res = await fetch(`/api/cinema8k/projects/${activeProject.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (data.success && data.details) {
      applyDetails(data.details);
      setProjects((prev) => prev.map((p) => (p.id === data.details.project.id ? data.details.project : p)));
    }
  };

  const handleGenerateScript = async () => {
    if (!activeProject) return;
    setBusyAction('script');
    try {
      const res = await fetch(`/api/cinema8k/projects/${activeProject.id}/generate-script`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idea: ideaPrompt,
          formatType: activeProject.formatType,
          visualStyle: activeProject.visualStyle,
          chapters: chaptersCount,
          shotsPerChapter,
        }),
      });
      const data = await res.json();
      if (data.success && data.details) {
        applyDetails(data.details);
        notify('✓ Biblia, Personajes Lock y Storyboard generados');
        setActiveBranch('storyboard');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddCharacter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProject || !newCharName.trim()) return;
    const res = await fetch(`/api/cinema8k/projects/${activeProject.id}/characters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newCharName.trim(),
        role: newCharRole,
        appearance: newCharAppearance || 'Rasgos cinematográficos consistentes',
        voiceProfile: newCharVoice,
      }),
    });
    const data = await res.json();
    if (data.success && data.details) {
      applyDetails(data.details);
      setNewCharName('');
      setNewCharAppearance('');
      notify('✓ Personaje bloqueado añadido al reparto');
    }
  };

  const handleUploadCharReference = async (charId: number, file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const res = await fetch(`/api/cinema8k/characters/${charId}/reference`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: reader.result, filename: file.name }),
      });
      const data = await res.json();
      if (data.success && activeProject) {
        await handleSelectProject(activeProject.id);
        notify('✓ Foto / Dibujo real vinculado al Character Lock');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleUpdateScene = async (sceneId: number, patch: Partial<Cinema8kScene>) => {
    const res = await fetch(`/api/cinema8k/scenes/${sceneId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (data.success && data.details) applyDetails(data.details);
  };

  const handleAddScene = async () => {
    if (!activeProject) return;
    const res = await fetch(`/api/cinema8k/projects/${activeProject.id}/scenes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chapterNum: 1,
        shotOrder: scenes.length + 1,
        title: `Toma Nueva #${scenes.length + 1}`,
        speakerName: characters[0]?.name || 'Protagonista',
      }),
    });
    const data = await res.json();
    if (data.success && data.details) {
      applyDetails(data.details);
      notify('✓ Nueva toma añadida al Timeline NLE');
    }
  };

  const handleDeleteScene = async (sceneId: number) => {
    await fetch(`/api/cinema8k/scenes/${sceneId}`, { method: 'DELETE' });
    if (activeProject) await handleSelectProject(activeProject.id);
  };

  const handleGenerateStoryboard = async (sceneId: number) => {
    setBusyAction(`sb-${sceneId}`);
    try {
      const res = await fetch(`/api/cinema8k/scenes/${sceneId}/storyboard`, { method: 'POST' });
      const data = await res.json();
      if (data.success && activeProject) {
        await handleSelectProject(activeProject.id);
        notify('✓ Frame de Storyboard regenerado');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRenderScene = async (sceneId: number) => {
    setBusyAction(`render-${sceneId}`);
    try {
      const res = await fetch(`/api/cinema8k/scenes/${sceneId}/render`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connector: selectedConnector }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.details) applyDetails(data.details);
        if (data.broadcast) setBroadcast(data.broadcast);
        notify('✓ Toma grabada, doblada y lanzada al aire en tiempo real');
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleRenderAll = async () => {
    if (!activeProject) return;
    setBusyAction('render-all');
    try {
      const res = await fetch(`/api/cinema8k/projects/${activeProject.id}/render-all`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ connector: selectedConnector }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.details) applyDetails(data.details);
        if (data.broadcast) setBroadcast(data.broadcast);
        notify(`✓ ${data.renderedShots} tomas renderizadas y emitidas en vivo`);
      }
    } finally {
      setBusyAction(null);
    }
  };

  // Dual Broadcast Controls
  const handleBroadcastMode = async (mode: BroadcastOperationMode) => {
    const res = await fetch('/api/broadcast/dual/mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode }),
    });
    const data = await res.json();
    if (data.success) {
      setBroadcast(data.broadcast);
      notify(`✓ Modo Dual Broadcast actualizado: ${mode}`);
    }
  };

  const handleToggleFault = async (lineId: 'A' | 'B', fault: boolean) => {
    const res = await fetch('/api/broadcast/dual/fault', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lineId, fault }),
    });
    const data = await res.json();
    if (data.success) {
      setBroadcast(data.broadcast);
      notify(fault ? `⚠ Simulación caída Línea ${lineId} -> Respaldo Autónomo activo` : `✓ Línea ${lineId} recuperada en línea`);
    }
  };

  const handleToggleLineControl = async (line: BroadcastLineState, field: 'isPlaying' | 'isRecording') => {
    const res = await fetch(`/api/broadcast/dual/line/${line.lineId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ [field]: !line[field] }),
    });
    const data = await res.json();
    if (data.success) setBroadcast(data.broadcast);
  };

  const renderedClips = scenes.filter((s) => Boolean(s.clipPath));
  const currentPreviewClip = renderedClips[timelinePlayIdx] || renderedClips[0] || null;

  const renderBroadcastCard = (line: BroadcastLineState) => {
    const isLineA = line.lineId === 'A';
    const borderColor = !line.healthy
      ? 'border-red-500/70 bg-red-950/20'
      : isLineA
      ? 'border-[#FFD700]/45 bg-[#0f1318]'
      : 'border-[#48e1eb]/45 bg-[#0f1318]';

    const statusBadge = !line.healthy
      ? 'FUERA DE LÍNEA · RESPALDO ACTIVO'
      : line.isRecording
      ? 'GRABANDO + EMITIENDO AL AIRE'
      : line.isPlaying
      ? 'EN VIVO AL AIRE'
      : 'EN ESPERA';

    return (
      <div key={line.lineId} className={`rounded-xl border ${borderColor} p-3.5 flex flex-col gap-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`inline-block w-2.5 h-2.5 rounded-full ${
                  !line.healthy ? 'bg-red-500' : 'bg-emerald-400 animate-pulse'
                }`}
              />
              <h3 className="text-sm font-black tracking-wide text-white font-display">{line.name}</h3>
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5">{line.studioLabel}</p>
          </div>

          <span
            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${
              !line.healthy
                ? 'bg-red-500/20 text-red-300 border border-red-500/40'
                : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
            }`}
          >
            {statusBadge}
          </span>
        </div>

        {/* Live Monitor */}
        <div className="relative rounded-lg overflow-hidden bg-black border border-zinc-800 aspect-video flex items-center justify-center">
          {line.healthy && line.currentMediaType === 'video' ? (
            <video
              key={line.currentMediaUrl}
              src={line.currentMediaUrl}
              poster={line.posterUrl}
              controls
              playsInline
              muted
              autoPlay={line.isPlaying}
              loop
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 bg-gradient-to-br from-[#090b0e] via-[#121821] to-black text-center">
              <img
                src={line.posterUrl || '/src/assets/images/basa_studio_console_1794460217001.jpg'}
                alt={line.currentTitle}
                className="w-24 h-16 object-cover rounded border border-zinc-700 mb-2 opacity-90"
              />
              <p className="text-xs font-bold text-[#FFD700] truncate max-w-full">{line.currentTitle}</p>
              {line.healthy && line.currentMediaUrl && (
                <audio
                  key={line.currentMediaUrl}
                  src={line.currentMediaUrl}
                  controls
                  className="mt-2 h-8 w-full max-w-xs"
                />
              )}
              {!line.healthy && (
                <span className="mt-2 text-[11px] font-mono text-red-300">
                  Señal conmutada automáticamente al estudio de respaldo
                </span>
              )}
            </div>
          )}
          <div className="absolute top-2 left-2 bg-black/75 border border-zinc-700 px-2 py-0.5 rounded text-[10px] font-mono text-zinc-200">
            LÍNEA {line.lineId} · Ciclos: {line.cyclesCompleted}
          </div>
        </div>

        {/* Line Title + Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="min-w-0 flex-1">
            <div className="font-bold text-white truncate">{line.currentTitle}</div>
            <div className="text-[11px] text-zinc-400 truncate">{line.currentFormat}</div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => handleToggleLineControl(line, 'isPlaying')}
              className="px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-white font-semibold flex items-center gap-1"
            >
              {line.isPlaying ? <Pause className="w-3.5 h-3.5 text-[#48e1eb]" /> : <Play className="w-3.5 h-3.5 text-emerald-400" />}
              <span>{line.isPlaying ? 'Pausa' : 'Aire'}</span>
            </button>
            <button
              onClick={() => handleToggleLineControl(line, 'isRecording')}
              className={`px-2.5 py-1.5 rounded font-semibold flex items-center gap-1 ${
                line.isRecording
                  ? 'bg-rose-600/25 text-rose-300 border border-rose-500/40'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              <CircleDot className="w-3.5 h-3.5" />
              <span>{line.isRecording ? 'REC ON' : 'REC OFF'}</span>
            </button>
            <button
              onClick={() => handleToggleFault(line.lineId, line.healthy)}
              className={`px-2.5 py-1.5 rounded font-bold flex items-center gap-1 ${
                line.healthy
                  ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35'
                  : 'bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40'
              }`}
            >
              {line.healthy ? <ShieldAlert className="w-3.5 h-3.5" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
              <span>{line.healthy ? `Simular Caída ${line.lineId}` : `Recuperar ${line.lineId}`}</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="bg-[#090b0e] text-slate-100 rounded-2xl border border-[#FFD700]/25 p-4 sm:p-6 space-y-6 shadow-2xl">
      {/* HEADER BAR */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Film className="w-6 h-6 text-[#FFD700]" />
            <h1 className="text-xl sm:text-2xl font-black tracking-tight text-white font-display">
              BASA HOLLYWOOD <span className="text-[#FFD700]">ULTRA 8K</span> STUDIO
            </h1>
          </div>
          <p className="text-xs text-zinc-400 mt-1">
            Cine, Series, Telenovelas & Muñequitos IA · Doble Línea de Transmisión Simultánea A+B con Respaldo Autónomo
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href="/api/cinema8k/python-suite-zip"
            className="px-3 py-2 rounded-lg bg-[#0f1318] border border-[#48e1eb]/45 text-[#48e1eb] hover:bg-[#48e1eb]/10 text-xs font-bold flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Suite Python 8K + .BAT (.ZIP)</span>
          </a>
          <button
            onClick={handleRenderAll}
            disabled={!activeProject || busyAction === 'render-all'}
            className="px-3.5 py-2 rounded-lg bg-[#FFD700] hover:bg-[#FFE566] text-black text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'render-all' ? 'animate-spin' : ''}`} />
            <span>{busyAction === 'render-all' ? 'Grabando & Emitiendo...' : 'Grabar Todo & Lanzar al Aire'}</span>
          </button>
        </div>
      </div>

      {/* DUAL-LINE LIVE BROADCAST DECK (ESTUDIO A + ESTUDIO B SIMULTANEOUSLY) */}
      {broadcast && (
        <section className="bg-[#0d1015] border border-zinc-800 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Radio className="w-5 h-5 text-[#48e1eb]" />
              <div>
                <h2 className="text-sm font-black uppercase tracking-wider text-white">
                  Control Dual En Vivo · Estudio A + Estudio B (Grabando y Reproduciendo Al Aire)
                </h2>
                <p className="text-[11px] text-zinc-400">
                  Máster Activo:{' '}
                  <strong className="text-[#FFD700]">
                    {broadcast.activeMasterLine === 'BOTH'
                      ? 'ESTUDIO A + ESTUDIO B SIMULTÁNEOS'
                      : `LÍNEA ${broadcast.activeMasterLine} (CONMUTACIÓN AUTOMÁTICA)`}
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'simultaneous', label: 'Simultáneo A+B' },
                  { id: 'independent', label: 'Independiente' },
                  { id: 'auto_failover', label: 'Automático + Failover' },
                ] as { id: BroadcastOperationMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => handleBroadcastMode(m.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                    broadcast.operationMode === m.id
                      ? 'bg-[#48e1eb] text-black'
                      : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 border border-zinc-800'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {renderBroadcastCard(broadcast.lineA)}
            {renderBroadcastCard(broadcast.lineB)}
          </div>

          {/* Live Failover / On-Air Event Log */}
          <div className="bg-black/60 border border-zinc-800/80 rounded-lg p-2.5 max-h-28 overflow-y-auto space-y-1 font-mono text-[11px]">
            {broadcast.events.slice(0, 6).map((evt) => (
              <div key={evt.id} className="flex items-start gap-2">
                <span className="text-zinc-500 shrink-0">{new Date(evt.timestamp).toLocaleTimeString()}</span>
                <span
                  className={
                    evt.type === 'failover'
                      ? 'text-amber-300 font-bold'
                      : evt.type === 'recovery'
                      ? 'text-emerald-400'
                      : 'text-[#48e1eb]'
                  }
                >
                  [{evt.type.toUpperCase()}]
                </span>
                <span className="text-zinc-200">{evt.message}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* PROJECT SELECTOR + STUDIO ASSIGNMENT */}
      <div className="bg-[#0f1318] border border-zinc-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <label className="text-xs font-mono text-zinc-400">Proyecto 8K:</label>
          <select
            value={activeProject?.id || ''}
            onChange={(e) => handleSelectProject(Number(e.target.value))}
            className="bg-black border border-zinc-700 rounded-lg px-3 py-1.5 text-sm font-bold text-[#FFD700] min-w-[240px]"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                #{p.id} · {p.title} ({p.formatType} · Línea {p.studioLine})
              </option>
            ))}
          </select>

          {activeProject && (
            <select
              value={activeProject.studioLine}
              onChange={(e) => handlePatchProject({ studioLine: e.target.value as 'A' | 'B' })}
              className="bg-black border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#48e1eb]"
            >
              <option value="B">Asignado a Estudio B (Hollywood 8K)</option>
              <option value="A">Asignado a Estudio A (Principal)</option>
            </select>
          )}

          <button
            onClick={() => setShowNewProj((v) => !v)}
            className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5 text-[#FFD700]" />
            <span>Nuevo Proyecto</span>
          </button>
        </div>

        <span className="text-[11px] font-mono text-emerald-400 flex items-center gap-1">
          <Save className="w-3.5 h-3.5" />
          <span>SQLite + Snapshot JSON Autoguardado</span>
        </span>
      </div>

      {showNewProj && (
        <form onSubmit={handleCreateProject} className="bg-[#0f1318] border border-[#FFD700]/40 rounded-xl p-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={newProjTitle}
            onChange={(e) => setNewProjTitle(e.target.value)}
            placeholder="Título del proyecto (ej. LA LEYENDA DE QUISQUEYA 3D)"
            className="flex-1 min-w-[240px] bg-black border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white"
            required
          />
          <button
            type="submit"
            disabled={busyAction === 'creating'}
            className="px-4 py-2 rounded-lg bg-[#FFD700] text-black font-black text-xs"
          >
            Crear Proyecto 8K
          </button>
        </form>
      )}

      {/* 8 PRODUCTION BRANCH NAVIGATION */}
      <nav className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {BRANCH_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeBranch === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveBranch(tab.id)}
              className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                isActive
                  ? 'bg-[#FFD700] text-black shadow-lg'
                  : 'bg-[#0f1318] text-zinc-300 hover:text-white border border-zinc-800'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-black' : 'text-[#48e1eb]'}`} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* ACTIVE BRANCH CONTENT */}
      {activeProject && (
        <div className="bg-[#0f1318] border border-zinc-800 rounded-xl p-4 sm:p-5 space-y-5">
          {/* BRANCH 1: GUIONISTA & BIBLIA IA */}
          {activeBranch === 'script' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Formato Audiovisual</label>
                  <select
                    value={activeProject.formatType}
                    onChange={(e) => handlePatchProject({ formatType: e.target.value as Cinema8kFormat })}
                    className="w-full bg-black border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white"
                  >
                    {catalogs.formats.map((f) => (
                      <option key={f} value={f}>{f}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Estilo Visual / Motor Estético</label>
                  <select
                    value={activeProject.visualStyle}
                    onChange={(e) => handlePatchProject({ visualStyle: e.target.value })}
                    className="w-full bg-black border border-zinc-700 rounded-lg px-3 py-2 text-sm text-white"
                  >
                    {catalogs.styles.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Aspecto</label>
                    <select
                      value={activeProject.aspectRatio}
                      onChange={(e) => handlePatchProject({ aspectRatio: e.target.value as '16:9' | '9:16' })}
                      className="w-full bg-black border border-zinc-700 rounded-lg px-2 py-2 text-xs text-white"
                    >
                      <option value="16:9">16:9 Cine</option>
                      <option value="9:16">9:16 Vertical</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Capítulos</label>
                    <input
                      type="number"
                      min={1}
                      max={4}
                      value={chaptersCount}
                      onChange={(e) => setChaptersCount(Number(e.target.value))}
                      className="w-full bg-black border border-zinc-700 rounded-lg px-2 py-2 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400 block mb-1">Tomas/Cap</label>
                    <input
                      type="number"
                      min={2}
                      max={6}
                      value={shotsPerChapter}
                      onChange={(e) => setShotsPerChapter(Number(e.target.value))}
                      className="w-full bg-black border border-zinc-700 rounded-lg px-2 py-2 text-xs text-white"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="text-xs text-zinc-400 block mb-1">Premisa / Idea Maestra para Biblia y Guion Técnico</label>
                <textarea
                  rows={3}
                  value={ideaPrompt}
                  onChange={(e) => setIdeaPrompt(e.target.value)}
                  className="w-full bg-black border border-zinc-700 rounded-lg p-3 text-sm text-white"
                  placeholder="Describe la historia, conflicto dramático o aventura animada..."
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  onClick={handleGenerateScript}
                  disabled={busyAction === 'script'}
                  className="px-4 py-2.5 rounded-lg bg-[#48e1eb] hover:bg-[#70eaf2] text-black font-black text-xs flex items-center gap-2 disabled:opacity-50"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{busyAction === 'script' ? 'Escribiendo Biblia + Storyboards...' : 'Generar Biblia, Reparto y Guion IA'}</span>
                </button>
                {activeProject.bible?.arcThreeActs && (
                  <p className="text-xs text-zinc-300 bg-black/60 border border-zinc-800 rounded-lg px-3 py-2 flex-1">
                    <strong className="text-[#FFD700]">Arco Dramático:</strong> {activeProject.bible.arcThreeActs}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* BRANCH 2: CASTING & CHARACTER LOCK */}
          {activeBranch === 'casting' && (
            <div className="space-y-4">
              <form onSubmit={handleAddCharacter} className="grid grid-cols-1 sm:grid-cols-5 gap-2 bg-black/50 p-3 rounded-lg border border-zinc-800">
                <input
                  type="text"
                  value={newCharName}
                  onChange={(e) => setNewCharName(e.target.value)}
                  placeholder="Nombre del personaje"
                  className="bg-black border border-zinc-700 rounded px-2.5 py-1.5 text-xs text-white"
                  required
                />
                <input
                  type="text"
                  value={newCharRole}
                  onChange={(e) => setNewCharRole(e.target.value)}
                  placeholder="Rol"
                  className="bg-black border border-zinc-700 rounded px-2.5 py-1.5 text-xs text-white"
                />
                <input
                  type="text"
                  value={newCharAppearance}
                  onChange={(e) => setNewCharAppearance(e.target.value)}
                  placeholder="Rasgos físicos y vestuario"
                  className="sm:col-span-2 bg-black border border-zinc-700 rounded px-2.5 py-1.5 text-xs text-white"
                />
                <button type="submit" className="bg-[#FFD700] text-black font-black text-xs rounded px-3 py-1.5">
                  + Bloquear Personaje
                </button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {characters.map((ch) => (
                  <div key={ch.id} className="bg-black/70 border border-zinc-800 rounded-xl p-3 space-y-2.5">
                    <div className="flex items-start gap-3">
                      <img
                        src={ch.refImagePath || '/src/assets/images/poster_el_forense_film_1796523355870.jpg'}
                        alt={ch.name}
                        className="w-16 h-16 rounded-lg object-cover border border-[#FFD700]/40 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <h4 className="font-bold text-white text-sm truncate">{ch.name}</h4>
                        <p className="text-[11px] text-[#48e1eb]">{ch.role}</p>
                        <span className="text-[10px] font-mono text-zinc-400">SeedLock #{ch.seedLock}</span>
                      </div>
                    </div>
                    <p className="text-xs text-zinc-300">{ch.appearance}</p>
                    <p className="text-[11px] text-zinc-400"><strong>Vestuario:</strong> {ch.wardrobe}</p>
                    <p className="text-[11px] text-zinc-400"><strong>Voz Fija:</strong> {ch.voiceProfile}</p>
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[11px] font-semibold text-white">
                      <Upload className="w-3 h-3 text-[#48e1eb]" />
                      <span>Cargar Foto / Dibujo Real</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleUploadCharReference(ch.id, file);
                        }}
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* BRANCH 3: STORYBOARD & ÓPTICA */}
          {activeBranch === 'storyboard' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {scenes.map((sc) => (
                <div key={sc.id} className="bg-black/70 border border-zinc-800 rounded-xl p-3 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-black text-[#FFD700]">
                      CAP {sc.chapterNum} · TOMA {sc.shotOrder} — {sc.title}
                    </span>
                    <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-zinc-900 text-[#48e1eb]">
                      {sc.status}
                    </span>
                  </div>

                  {sc.storyboardPath ? (
                    <img
                      src={sc.storyboardPath}
                      alt={sc.title}
                      className="w-full rounded-lg border border-zinc-800 aspect-video object-cover"
                    />
                  ) : (
                    <div className="w-full aspect-video rounded-lg bg-zinc-950 border border-dashed border-zinc-800 flex items-center justify-center text-xs text-zinc-500">
                      Haz clic en "Generar Frame PNG" para previsualizar el plano
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <select
                      value={sc.cameraLens}
                      onChange={(e) => handleUpdateScene(sc.id, { cameraLens: e.target.value })}
                      className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-white"
                    >
                      {catalogs.lenses.map((l) => <option key={l} value={l}>{l}</option>)}
                    </select>
                    <select
                      value={sc.cameraMove}
                      onChange={(e) => handleUpdateScene(sc.id, { cameraMove: e.target.value })}
                      className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-white"
                    >
                      {catalogs.cameraMoves.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => handleGenerateStoryboard(sc.id)}
                      disabled={busyAction === `sb-${sc.id}`}
                      className="px-3 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-xs font-bold text-white"
                    >
                      {busyAction === `sb-${sc.id}` ? 'Creando PNG...' : 'Generar Frame PNG'}
                    </button>
                    <button
                      onClick={() => handleRenderScene(sc.id)}
                      disabled={busyAction === `render-${sc.id}`}
                      className="px-3 py-1.5 rounded bg-[#FFD700] hover:bg-[#FFE566] text-black text-xs font-black"
                    >
                      {busyAction === `render-${sc.id}` ? 'Grabando MP4...' : 'Grabar & Emitir Toma MP4'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* BRANCH 4: MOTOR DE VIDEO & ANIMACIÓN */}
          {activeBranch === 'engine' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {connectors.map((conn) => {
                  const selected = selectedConnector === conn.id;
                  return (
                    <button
                      key={conn.id}
                      onClick={() => setSelectedConnector(conn.id)}
                      className={`text-left p-3.5 rounded-xl border transition-all ${
                        selected
                          ? 'border-[#FFD700] bg-[#FFD700]/10'
                          : 'border-zinc-800 bg-black/60 hover:border-zinc-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-white">{conn.name}</span>
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                            conn.configured ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {conn.configured ? 'ACTIVO' : 'ABIERTO'}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 mt-1">{conn.mode}</p>
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-black/50 p-3 rounded-lg border border-zinc-800 text-xs">
                <div>
                  <label className="text-zinc-400 block mb-1">Cuadros por Segundo (FPS)</label>
                  <select
                    value={activeProject.fps}
                    onChange={(e) => handlePatchProject({ fps: Number(e.target.value) as 24 | 30 | 60 })}
                    className="w-full bg-black border border-zinc-700 rounded px-3 py-2 text-white"
                  >
                    <option value={24}>24 FPS · Estándar Cine Hollywood</option>
                    <option value={30}>30 FPS · Broadcast TV / Telenovela</option>
                    <option value={60}>60 FPS · Animación Ultra Fluida</option>
                  </select>
                </div>
                <div>
                  <label className="text-zinc-400 block mb-1">Arquitectura de Conectores</label>
                  <div className="p-2 bg-zinc-900/70 rounded text-zinc-300">
                    Conectores externos configurables mediante variables de entorno del servidor (.env) sin claves fijas en pantalla.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* BRANCH 5: VOCES, DOBLAJE & LIP-SYNC */}
          {activeBranch === 'voices' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 bg-black/50 p-3 rounded-lg border border-zinc-800">
                <label className="text-xs font-bold text-zinc-300">Idioma de Doblaje Maestro:</label>
                <select
                  value={activeProject.dubbingLanguage}
                  onChange={(e) => handlePatchProject({ dubbingLanguage: e.target.value })}
                  className="bg-black border border-zinc-700 rounded px-3 py-1.5 text-xs text-[#48e1eb] font-bold"
                >
                  {catalogs.languages.map((l) => (
                    <option key={l.code} value={l.code}>{l.label}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2.5">
                {scenes.map((sc) => (
                  <div key={sc.id} className="bg-black/60 border border-zinc-800 rounded-lg p-3 grid grid-cols-1 md:grid-cols-4 gap-2 items-center">
                    <select
                      value={sc.speakerName}
                      onChange={(e) => handleUpdateScene(sc.id, { speakerName: e.target.value })}
                      className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-[#FFD700] font-bold"
                    >
                      {characters.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
                    </select>
                    <input
                      type="text"
                      value={sc.vocalEmotion}
                      onChange={(e) => handleUpdateScene(sc.id, { vocalEmotion: e.target.value })}
                      className="bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white"
                      placeholder="Emoción vocal"
                    />
                    <input
                      type="text"
                      value={sc.dialogue}
                      onChange={(e) => handleUpdateScene(sc.id, { dialogue: e.target.value })}
                      className="md:col-span-2 bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-white"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* BRANCH 6: BANDA SONORA & FOLEY */}
          {activeBranch === 'soundtrack' && (
            <div className="space-y-3">
              {scenes.map((sc) => (
                <div key={sc.id} className="bg-black/60 border border-zinc-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-[180px]">
                    <div className="text-xs font-bold text-[#FFD700]">Cap {sc.chapterNum} Toma {sc.shotOrder} · {sc.title}</div>
                    <div className="text-[11px] text-zinc-400">Foley: {sc.foleyFx}</div>
                  </div>
                  <select
                    value={sc.musicMood}
                    onChange={(e) => handleUpdateScene(sc.id, { musicMood: e.target.value })}
                    className="bg-zinc-900 border border-zinc-700 rounded px-2.5 py-1.5 text-xs text-white"
                  >
                    {catalogs.musicMoods.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                  {sc.audioPath ? (
                    <audio src={sc.audioPath} controls className="h-8 max-w-xs" />
                  ) : (
                    <button
                      onClick={() => handleRenderScene(sc.id)}
                      className="px-3 py-1.5 rounded bg-[#48e1eb] text-black font-bold text-xs"
                    >
                      Sintetizar Banda 48kHz
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* BRANCH 7: POSTPRODUCCIÓN, LUTS & ESCALADO 8K */}
          {activeBranch === 'upscale' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Perfil de Color LUT Cinematográfico</label>
                  <select
                    value={activeProject.lutProfile}
                    onChange={(e) => handlePatchProject({ lutProfile: e.target.value })}
                    className="w-full bg-black border border-zinc-700 rounded-lg px-3 py-2 text-sm text-[#FFD700] font-bold"
                  >
                    {catalogs.luts.map((lut) => <option key={lut} value={lut}>{lut}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-xs text-zinc-400 block mb-1">Resolución de Salida Maestra</label>
                  <select
                    value={activeProject.targetResolution}
                    onChange={(e) => handlePatchProject({ targetResolution: e.target.value })}
                    className="w-full bg-black border border-zinc-700 rounded-lg px-3 py-2 text-sm text-[#48e1eb] font-bold"
                  >
                    <option value="Full HD (1920x1080)">Full HD (1920×1080)</option>
                    <option value="4K UHD (3840x2160)">4K UHD (3840×2160)</option>
                    <option value="8K UHD (7680x4320)">8K UHD (7680×4320) · Lanczos Máster</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <a
                  href={`/api/cinema8k/projects/${activeProject.id}/export?format=mp4`}
                  className="p-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-center text-xs font-bold text-white"
                >
                  Descargar Máster HD MP4
                </a>
                <a
                  href={`/api/cinema8k/projects/${activeProject.id}/export?format=mp4_4k`}
                  className="p-3 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#48e1eb]/40 text-center text-xs font-bold text-[#48e1eb]"
                >
                  Escalar & Descargar 4K UHD MP4
                </a>
                <a
                  href={`/api/cinema8k/projects/${activeProject.id}/export?format=mp4_8k`}
                  className="p-3 rounded-xl bg-[#FFD700] hover:bg-[#FFE566] text-center text-xs font-black text-black"
                >
                  Escalar & Descargar 8K UHD (7680×4320)
                </a>
              </div>
            </div>
          )}

          {/* BRANCH 8: TIMELINE NLE, CRUD & EXPORTACIÓN */}
          {activeBranch === 'timeline' && (
            <div className="space-y-4">
              {currentPreviewClip && (
                <div className="bg-black border border-zinc-800 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#FFD700]">
                      Vista Previa Continua ({timelinePlayIdx + 1}/{renderedClips.length}): {currentPreviewClip.title}
                    </span>
                    <span className="font-mono text-zinc-400">{currentPreviewClip.cameraLens} · {currentPreviewClip.cameraMove}</span>
                  </div>
                  <video
                    ref={timelineVideoRef}
                    key={currentPreviewClip.clipPath}
                    src={currentPreviewClip.clipPath}
                    controls
                    autoPlay
                    onEnded={() => {
                      if (renderedClips.length > 0) {
                        setTimelinePlayIdx((idx) => (idx + 1) % renderedClips.length);
                      }
                    }}
                    className="w-full max-h-72 rounded-lg object-contain bg-black"
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  onClick={handleAddScene}
                  className="px-3 py-1.5 rounded-lg bg-[#48e1eb] text-black font-bold text-xs flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Añadir Toma al Timeline</span>
                </button>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={`/api/cinema8k/projects/${activeProject.id}/export?format=zip`}
                    className="px-3 py-1.5 rounded-lg bg-[#FFD700] text-black font-black text-xs flex items-center gap-1"
                  >
                    <FileArchive className="w-3.5 h-3.5" />
                    <span>Paquete Master .ZIP</span>
                  </a>
                  <a
                    href={`/api/cinema8k/projects/${activeProject.id}/export?format=script`}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold"
                  >
                    Guion .TXT
                  </a>
                  <a
                    href={`/api/cinema8k/projects/${activeProject.id}/export?format=srt`}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold"
                  >
                    Subtítulos .SRT
                  </a>
                  <a
                    href={`/api/cinema8k/projects/${activeProject.id}/export?format=json`}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white text-xs font-bold"
                  >
                    Snapshot .JSON
                  </a>
                </div>
              </div>

              <div className="space-y-2">
                {scenes.map((sc) => (
                  <div key={sc.id} className="bg-black/60 border border-zinc-800 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex-1 min-w-[220px] space-y-1">
                      <input
                        type="text"
                        value={sc.title}
                        onChange={(e) => handleUpdateScene(sc.id, { title: e.target.value })}
                        className="bg-transparent border-b border-zinc-800 focus:border-[#FFD700] font-bold text-white w-full outline-none"
                      />
                      <p className="text-[11px] text-zinc-400 truncate">{sc.visualPrompt}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleRenderScene(sc.id)}
                        disabled={busyAction === `render-${sc.id}`}
                        className="px-2.5 py-1.5 rounded bg-zinc-800 hover:bg-zinc-700 text-[#48e1eb] font-bold"
                      >
                        {busyAction === `render-${sc.id}` ? 'Renderizando...' : 'Regenerar Toma'}
                      </button>
                      <button
                        onClick={() => handleDeleteScene(sc.id)}
                        className="p-1.5 rounded bg-red-950/40 hover:bg-red-900/60 text-red-400"
                        title="Eliminar toma"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
