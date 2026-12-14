import React, { useState, useEffect, useCallback } from 'react';
import { Tv, Radio, Film, Wand2, FolderKanban } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { GlobalPlayer } from './components/GlobalPlayer';
import { OfflineIndicator } from './components/PWAInstallButton';
import { NetflixChannelModule } from './components/modules/NetflixChannelModule';
import { RadioModule } from './components/modules/RadioModule';
import { SunoGeminiStudioModule } from './components/modules/SunoGeminiStudioModule';
import { CinemaAutonomousModule } from './components/modules/CinemaAutonomousModule';
import { ImageStudioModule } from './components/modules/ImageStudioModule';
import { CharacterCastPanel } from './components/modules/CharacterCastPanel';
import { ProjectsLibraryModule } from './components/modules/ProjectsLibraryModule';
import { GeneratorCrewModule } from './components/modules/GeneratorCrewModule';
import { RhythmBoxModule } from './components/modules/RhythmBoxModule';
import { CatalogModule } from './components/modules/CatalogModule';
import { MonitorModule } from './components/modules/MonitorModule';
import { DistributionModule } from './components/modules/DistributionModule';
import { FactoryModule } from './components/modules/FactoryModule';
import { Track, MonitorStats, ChannelProduction, SavedMediaProject } from './types';
import { STATIONS } from './data/genres';
import { listProjects } from './utils/projectDb';

export default function App() {
  // Default to Netflix-style Public Streaming Channel ('canal') for listeners & viewers
  const [activeTab, setActiveTab] = useState<string>('canal');
  const [currentStationId, setCurrentStationId] = useState<string>('dembow');
  const [isPlayingRadio, setIsPlayingRadio] = useState<boolean>(false);

  const [autoRefresh, setAutoRefresh] = useState<boolean>(true);
  const [countdown, setCountdown] = useState<number>(45);
  const [currentTime, setCurrentTime] = useState<string>(
    new Date().toLocaleTimeString('es-DO', { hour12: false })
  );

  const [channelProductions, setChannelProductions] = useState<ChannelProduction[]>([]);
  const [autonomousLog, setAutonomousLog] = useState<
    { id: string; time: string; title: string; type: string; genre: string; status: string }[]
  >([]);

  // Saved Projects (IndexedDB + localStorage fallback) & Cross-Module Routing
  const [savedProjects, setSavedProjects] = useState<SavedMediaProject[]>([]);
  const [editingProject, setEditingProject] = useState<SavedMediaProject | null>(null);
  const [selectedCastProdId, setSelectedCastProdId] = useState<string | undefined>(undefined);
  const [incomingVideoMedia, setIncomingVideoMedia] = useState<{ url: string; title?: string } | null>(null);

  const [stats, setStats] = useState<MonitorStats>({
    timestamp: new Date().toISOString(),
    formattedTime: new Date().toLocaleTimeString('es-DO', { hour12: false }),
    station: 'BASA AUDIO VISUAL V11 ULTRA',
    location: 'Los Frailes, Santo Domingo Este, RD 🇩🇴',
    producers: 'Lic. Pedro Baldera x El Forense',
    listenersNow: 485,
    listenersDelta: '+18% vs hora previa',
    playsToday: 18450,
    playsDelta: '+24% tendencia alta',
    newFollowers: 94,
    estimatedRevenueUsd: 148.5,
    estimatedRevenueDop: 148.5 * 60.5,
    queueCount: 6,
    activeTransmission: '24/7 EN VIVO ININTERRUMPIDO',
    healthStatus: '100% OPERACIONAL - TASA DE BIT: 320 KBPS AAC+',
  });

  const [catalog, setCatalog] = useState<Track[]>([
    {
      id: 'track-1',
      ranking: 1,
      titulo: 'SE ACERCA EL DOBLE',
      genero: 'Dembow Navidad + Perico Ripiao',
      protagonista: 'Lic. Pedro Baldera x El Forense',
      lugar: 'Los Frailes, Santo Domingo Este',
      bpm: '132 BPM',
      reproducciones: 128400,
      likes: 15900,
      estado: 'ÉXITO 🔥 #1',
      distribuido: true,
      fecha: '2026-11-01',
    },
    {
      id: 'track-2',
      ranking: 2,
      titulo: 'DICIEMBRE RULAY',
      genero: 'Dembow Rulay / Bellaco',
      protagonista: 'El Forense',
      lugar: 'Los Frailes',
      bpm: '136 BPM',
      reproducciones: 24500,
      likes: 4100,
      estado: 'ÉXITO 🔥',
      distribuido: true,
      fecha: '2026-11-04',
    },
  ]);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3200);
  };

  const refreshSavedProjects = useCallback(async () => {
    const items = await listProjects();
    setSavedProjects(items);
  }, []);

  useEffect(() => {
    refreshSavedProjects();
  }, [refreshSavedProjects]);

  useEffect(() => {
    const clockInterval = setInterval(() => {
      setCurrentTime(new Date().toLocaleTimeString('es-DO', { hour12: false }));
    }, 1000);
    return () => clearInterval(clockInterval);
  }, []);

  const refreshTelemetry = useCallback(async () => {
    try {
      const res = await fetch('/api/monitor');
      if (res.ok) {
        const data = await res.json();
        setStats((prev) => ({
          ...prev,
          listenersNow: data.listenersNow || prev.listenersNow,
          playsToday: data.playsToday || prev.playsToday,
          newFollowers: data.newFollowers || prev.newFollowers,
          estimatedRevenueUsd: data.estimatedRevenueUsd || prev.estimatedRevenueUsd,
          estimatedRevenueDop: data.estimatedRevenueDop || prev.estimatedRevenueDop,
        }));
      }
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          refreshTelemetry();
          return 45;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [autoRefresh, refreshTelemetry]);

  // Load persisted channel & catalog from server
  const loadServerData = useCallback(async () => {
    try {
      const [chanRes, catRes] = await Promise.all([fetch('/api/channel'), fetch('/api/catalog')]);
      if (chanRes.ok) {
        const cData = await chanRes.json();
        if (cData.success && Array.isArray(cData.productions)) {
          setChannelProductions(cData.productions);
        }
        if (Array.isArray(cData.autonomousLog)) {
          setAutonomousLog(cData.autonomousLog);
        }
      }
      if (catRes.ok) {
        const catData = await catRes.json();
        if (catData.success && Array.isArray(catData.catalog) && catData.catalog.length > 0) {
          setCatalog(catData.catalog);
        }
      }
    } catch (err) {
      console.warn('Error loading initial channel/catalog data:', err);
    }
  }, []);

  useEffect(() => {
    loadServerData();
  }, [loadServerData]);

  const handleManualRefresh = () => {
    refreshTelemetry();
    loadServerData();
    refreshSavedProjects();
    setCountdown(45);
    showToast('✓ Canal y métricas sincronizadas');
  };

  const handleAddTrack = (newTrackData: {
    titulo: string;
    genero: string;
    protagonista: string;
    lugar: string;
    bpm: string;
    reproducciones: number;
    letra?: string;
    promptSuno?: string;
  }) => {
    const newTrack: Track = {
      id: `track-${Date.now()}`,
      ranking: catalog.length + 1,
      titulo: newTrackData.titulo,
      genero: newTrackData.genero,
      protagonista: newTrackData.protagonista,
      lugar: newTrackData.lugar,
      bpm: newTrackData.bpm,
      reproducciones: newTrackData.reproducciones,
      likes: Math.floor(Math.random() * 500) + 100,
      estado: 'Nuevo 🆕',
      distribuido: false,
      fecha: new Date().toISOString().split('T')[0],
      letra: newTrackData.letra,
      promptSuno: newTrackData.promptSuno,
    };

    setCatalog((prev) => [newTrack, ...prev]);
    showToast(`✓ "${newTrack.titulo}" guardado en el Catálogo`);

    fetch('/api/catalog', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newTrackData),
    }).catch(() => {});
  };

  const handleLikeTrack = (id: string) => {
    setCatalog((prev) => prev.map((t) => (t.id === id ? { ...t, likes: t.likes + 1 } : t)));
    fetch(`/api/catalog/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ like: true }),
    }).catch(() => {});
  };

  const handleToggleDistribute = (id: string) => {
    setCatalog((prev) =>
      prev.map((t) => (t.id === id ? { ...t, distribuido: !t.distribuido } : t))
    );
    showToast('✓ Estado de distribución actualizado');
  };

  const handlePublishToChannel = async (prod: Partial<ChannelProduction>) => {
    try {
      const res = await fetch('/api/channel/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(prod),
      });
      const data = await res.json();
      if (data.success && data.production) {
        setChannelProductions((prev) => [data.production, ...prev]);
        showToast(`🚀 "${data.production.title}" lanzado al Canal BASA TV`);
      }
    } catch {
      showToast('Error al publicar en el canal');
    }
  };

  const handleChannelInteract = (id: string, action: { like?: boolean; view?: boolean }) => {
    setChannelProductions((prev) =>
      prev.map((p) =>
        p.id === id
          ? {
              ...p,
              likes: action.like ? p.likes + 1 : p.likes,
              views: action.view ? p.views + 1 : p.views,
            }
          : p
      )
    );
    fetch(`/api/channel/${id}/interact`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(action),
    }).catch(() => {});
  };

  const handleProductionCastUpdated = (updatedProd: ChannelProduction) => {
    setChannelProductions((prev) =>
      prev.map((p) => (p.id === updatedProd.id ? updatedProd : p))
    );
    showToast(`✓ Reparto actualizado en "${updatedProd.title}"`);
  };

  const handleProjectSaved = (project: SavedMediaProject) => {
    setSavedProjects((prev) => {
      const exists = prev.some((p) => p.id === project.id);
      return exists ? prev.map((p) => (p.id === project.id ? project : p)) : [project, ...prev];
    });
    showToast(`✓ "${project.title}" guardado en Mis Proyectos`);
  };

  const handleEditSavedProject = (project: SavedMediaProject) => {
    setEditingProject(project);
    if (project.type === 'image' || project.type === 'composition') {
      setActiveTab('imagen');
    } else if (project.type === 'video') {
      setActiveTab('cinema');
    } else if (project.type === 'character') {
      setActiveTab('personajes');
    } else if (project.type === 'audio') {
      setActiveTab('suno');
    } else {
      setActiveTab('cinema');
    }
  };

  const handleOpenImageInEditor = (photoUrl: string, name: string) => {
    const now = new Date().toISOString();
    setEditingProject({
      id: `char-img-${Date.now()}`,
      type: 'image',
      title: `Retrato HD: ${name}`,
      previewUrl: photoUrl,
      mediaDataUrl: photoUrl,
      payload: { sourceUrl: photoUrl },
      createdAt: now,
      updatedAt: now,
    });
    setActiveTab('imagen');
  };

  const handleAutonomousCycle = async (params: {
    contentType: 'music_video' | 'movie' | 'series';
    tema: string;
    genero: string;
  }) => {
    const res = await fetch('/api/autonomous/cycle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (data.success) {
      if (data.production) setChannelProductions((prev) => [data.production, ...prev]);
      if (data.catalogEntry) setCatalog((prev) => [data.catalogEntry, ...prev]);
      if (data.logItem) setAutonomousLog((prev) => [data.logItem, ...prev]);
      showToast(`🤖 Estreno autónomo publicado: "${data.production?.title}"`);
    }
  };

  const activeStation = STATIONS.find((s) => s.id === currentStationId) || STATIONS[0];

  const mobileTabs = [
    { id: 'canal', label: 'Canal TV', icon: Tv },
    { id: 'cinema', label: 'Cine/Video', icon: Film },
    { id: 'imagen', label: 'Estudio HD', icon: Wand2 },
    { id: 'radio', label: 'Radio', icon: Radio },
    { id: 'proyectos', label: 'Proyectos', icon: FolderKanban },
  ];

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-slate-100 flex flex-col font-body pb-36 md:pb-24">
      <OfflineIndicator />

      <TopBar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        autoRefresh={autoRefresh}
        setAutoRefresh={setAutoRefresh}
        countdown={countdown}
        onManualRefresh={handleManualRefresh}
        currentTime={currentTime}
        isPlayingRadio={isPlayingRadio}
        stationName={activeStation.name}
        projectsCount={savedProjects.length}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-6">
        {activeTab === 'canal' && (
          <NetflixChannelModule
            productions={channelProductions}
            onInteract={handleChannelInteract}
            onGoToStudio={(tab) => setActiveTab(tab)}
            onManageCast={(prodId) => {
              setSelectedCastProdId(prodId);
              setActiveTab('personajes');
            }}
            onPlayRadio={() => {
              setIsPlayingRadio(true);
              setActiveTab('radio');
            }}
            onPauseRadio={() => setIsPlayingRadio(false)}
          />
        )}

        {activeTab === 'radio' && (
          <RadioModule
            currentStationId={currentStationId}
            onSelectStation={setCurrentStationId}
            isPlaying={isPlayingRadio}
            setIsPlaying={setIsPlayingRadio}
            listenersCount={stats.listenersNow}
          />
        )}

        {activeTab === 'suno' && (
          <SunoGeminiStudioModule
            onPublishToChannel={handlePublishToChannel}
            onSaveToCatalog={handleAddTrack}
          />
        )}

        {activeTab === 'cinema' && (
          <CinemaAutonomousModule
            productions={channelProductions}
            incomingMedia={incomingVideoMedia}
            onClearIncomingMedia={() => setIncomingVideoMedia(null)}
            editingProject={editingProject}
            onClearEditingProject={() => setEditingProject(null)}
            onProductionCastUpdated={handleProductionCastUpdated}
            onProjectSaved={handleProjectSaved}
            onOpenImageInEditor={handleOpenImageInEditor}
            onPublishToChannel={handlePublishToChannel}
            onAutonomousCycle={handleAutonomousCycle}
            autonomousLog={autonomousLog}
          />
        )}

        {activeTab === 'imagen' && (
          <ImageStudioModule
            editingProject={editingProject}
            onClearEditingProject={() => setEditingProject(null)}
            onSendToVideo={(imageDataUrl, title) => {
              setIncomingVideoMedia({ url: imageDataUrl, title });
              setActiveTab('cinema');
              showToast('✓ Imagen enviada a la línea de tiempo de Video');
            }}
            onProjectSaved={handleProjectSaved}
          />
        )}

        {activeTab === 'personajes' && (
          <CharacterCastPanel
            productions={channelProductions}
            selectedProductionId={selectedCastProdId}
            editingProject={editingProject}
            onClearEditingProject={() => setEditingProject(null)}
            onProductionCastUpdated={handleProductionCastUpdated}
            onProjectSaved={handleProjectSaved}
            onOpenImageInEditor={handleOpenImageInEditor}
          />
        )}

        {activeTab === 'proyectos' && (
          <ProjectsLibraryModule
            projects={savedProjects}
            onRefresh={refreshSavedProjects}
            onEditProject={handleEditSavedProject}
            onGoToStudio={(tab) => setActiveTab(tab)}
          />
        )}

        {activeTab === 'generator' && <GeneratorCrewModule onSaveToCatalog={handleAddTrack} />}

        {activeTab === 'ritmo' && <RhythmBoxModule />}

        {activeTab === 'catalog' && (
          <CatalogModule
            catalog={catalog}
            onAddTrack={handleAddTrack}
            onLikeTrack={handleLikeTrack}
            onToggleDistribute={handleToggleDistribute}
          />
        )}

        {activeTab === 'monitor' && (
          <MonitorModule
            stats={stats}
            autoRefresh={autoRefresh}
            setAutoRefresh={setAutoRefresh}
            countdown={countdown}
            onRefreshNow={handleManualRefresh}
          />
        )}

        {activeTab === 'youtube' && <DistributionModule />}

        {activeTab === 'factory' && <FactoryModule />}
      </main>

      {/* Persistent Global Audio Player */}
      <GlobalPlayer
        currentStationId={currentStationId}
        onSelectStation={setCurrentStationId}
        isPlaying={isPlayingRadio}
        setIsPlaying={setIsPlayingRadio}
      />

      {/* Mobile Bottom Thumb-Zone Navigation (Android & iPhone) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#0A0A0A]/95 backdrop-blur-md border-t border-zinc-800 grid grid-cols-5 h-16">
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                isActive ? 'text-[#FFD700]' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium mt-1">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notifications */}
      {toastMessage && (
        <div className="fixed bottom-32 md:bottom-20 left-1/2 -translate-x-1/2 z-50 bg-[#161616] text-[#FFD700] border border-[#FFD700]/50 px-4 py-2 rounded-lg shadow-2xl font-mono text-xs whitespace-nowrap">
          {toastMessage}
        </div>
      )}

      <footer className="border-t border-zinc-900 bg-[#080808] py-4 text-center text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto px-4 flex flex-wrap items-center justify-between gap-2">
          <span>
            BASA AUDIO VISUAL V11 ULTRA · <strong className="text-zinc-400">Lic. Pedro Baldera x El Forense</strong>
          </span>
          <span>Los Frailes, Santo Domingo Este, RD 🇩🇴 · Canal TV, Radio &amp; Estudio Audiovisual IA</span>
        </div>
      </footer>
    </div>
  );
}
