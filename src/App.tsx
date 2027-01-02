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
import { YoelfriStudioModule } from './components/modules/YoelfriStudioModule';
import { Hollywood8kStudioModule } from './components/modules/Hollywood8kStudioModule';
import { MultiAiMirrorModule } from './components/modules/MultiAiMirrorModule';
import { NasaOmniSeriesModule } from './components/modules/NasaOmniSeriesModule';
import { NetflixRadarModule } from './components/modules/NetflixRadarModule';
import { PublicSeriesViewer } from './components/PublicSeriesViewer';
import {
  Track,
  MonitorStats,
  ChannelProduction,
  SavedMediaProject,
  FactoryState,
  FactoryProductionItem,
} from './types';
import { STATIONS } from './data/genres';
import { listProjects, saveProject } from './utils/projectDb';
import { getOptionalGeminiKey } from './utils/freeAi';

const INITIAL_FACTORY_STATE: FactoryState = {
  active: true,
  autoRotateTopic: true,
  autoPublishToChannel: true,
  intervalSec: 45,
  multiplier: 10,
  generoFocus: 'AUTOMATICO (Todos los Géneros RD + Mundiales)',
  currentTrend: 'Historias Reales de Superación & Ritmos Dominicanos Virales 2026',
  currentTemaBase: 'Del barrio al éxito mundial: ritmo, lápiz, calle y visión sin parar',
  totalProduced: 0,
  cycleCount: 0,
  lastCycleAt: new Date().toISOString(),
  trends: [],
  queue: [],
};

export default function App() {
  const [publicWatchId, setPublicWatchId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('view') === 'public' && sp.get('watch')) return String(sp.get('watch'));
    return '';
  });

  // Default to Yoelfri DAW on /studio, Netflix Radar on ?admin=1&watch=..., otherwise Canal TV
  const [activeTab, setActiveTab] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('admin') === '1' && sp.get('watch')) return 'netflix_radar';
      if (window.location.pathname.startsWith('/studio') || window.location.hash === '#yoelfri') {
        return 'yoelfri';
      }
    }
    return 'canal';
  });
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

  // Permanent 24/7 10x Creative Factory State
  const [factoryState, setFactoryState] = useState<FactoryState>(INITIAL_FACTORY_STATE);
  const [isProducing10x, setIsProducing10x] = useState(false);
  const [isSearchingTrends, setIsSearchingTrends] = useState(false);
  const [factoryCountdown, setFactoryCountdown] = useState(45);

  const [stats, setStats] = useState<MonitorStats>({
    timestamp: new Date().toISOString(),
    formattedTime: new Date().toLocaleTimeString('es-DO', { hour12: false }),
    station: 'BASA AUDIO VISUAL V11 ULTRA',
    location: 'Los Frailes, Santo Domingo Este, RD 🇩🇴',
    producers: 'Lic. Pedro Baldera · El Forense de la Música',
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

  // Load persisted channel, catalog & 24/7 Factory state from server
  const loadServerData = useCallback(async () => {
    try {
      const [chanRes, catRes, facRes] = await Promise.all([
        fetch('/api/channel'),
        fetch('/api/catalog'),
        fetch('/api/factory/status'),
      ]);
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
      if (facRes.ok) {
        const fData = await facRes.json();
        if (fData.success && fData.factoryState) {
          setFactoryState(fData.factoryState);
          setFactoryCountdown(fData.factoryState.intervalSec || 45);
        }
      }
    } catch (err) {
      console.warn('Error loading initial channel/catalog data:', err);
    }
  }, []);

  useEffect(() => {
    loadServerData();
  }, [loadServerData]);

  const handleProduce10xNow = useCallback(
    async (opts?: { forceTrendSearch?: boolean }) => {
      if (isProducing10x) return;
      setIsProducing10x(true);
      try {
        const res = await fetch('/api/factory/produce-10x', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            forceTrendSearch: opts?.forceTrendSearch ?? true,
            multiplier: factoryState.multiplier || 10,
            customGeminiKey: getOptionalGeminiKey(),
          }),
        });
        const data = await res.json();
        if (data.success && data.factoryState) {
          setFactoryState(data.factoryState);
          setFactoryCountdown(data.factoryState.intervalSec || 45);
          // Sync updated Canal TV & Catálogo immediately
          const [chanRes, catRes] = await Promise.all([fetch('/api/channel'), fetch('/api/catalog')]);
          if (chanRes.ok) {
            const cData = await chanRes.json();
            if (cData.success && Array.isArray(cData.productions)) setChannelProductions(cData.productions);
            if (Array.isArray(cData.autonomousLog)) setAutonomousLog(cData.autonomousLog);
          }
          if (catRes.ok) {
            const catData = await catRes.json();
            if (catData.success && Array.isArray(catData.catalog)) setCatalog(catData.catalog);
          }
          showToast(`🔥 Lote ${data.batchCount}x generado · Tendencia: ${data.factoryState.currentTrend.slice(0, 38)}`);
        }
      } catch {
        // ignore transient network errors
      } finally {
        setIsProducing10x(false);
      }
    },
    [isProducing10x, factoryState.multiplier]
  );

  // Permanent 24/7 Global Background Loop across ALL tabs
  useEffect(() => {
    if (!factoryState.active) return;
    const timer = window.setInterval(() => {
      setFactoryCountdown((prev) => {
        if (prev <= 1) {
          handleProduce10xNow({ forceTrendSearch: factoryState.autoRotateTopic });
          return factoryState.intervalSec || 45;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [factoryState.active, factoryState.intervalSec, factoryState.autoRotateTopic, handleProduce10xNow]);

  const handleToggleFactoryActive = async () => {
    const nextActive = !factoryState.active;
    const res = await fetch('/api/factory/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: nextActive }),
    });
    const data = await res.json();
    if (data.success && data.factoryState) {
      setFactoryState(data.factoryState);
      showToast(nextActive ? '🔥 Producción Permanente 24/7 ACTIVADA' : 'Producción 24/7 pausada temporalmente');
    }
  };

  const handleUpdateFactoryConfig = async (patch: Partial<FactoryState> & { clearQueue?: boolean }) => {
    const res = await fetch('/api/factory/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (data.success && data.factoryState) {
      setFactoryState(data.factoryState);
      if (typeof patch.intervalSec === 'number') {
        setFactoryCountdown(patch.intervalSec);
      }
      showToast('✓ Configuración de Fábrica 24/7 actualizada');
    }
  };

  const handleSearchAndApplyTrend = async () => {
    setIsSearchingTrends(true);
    try {
      const res = await fetch('/api/factory/trends', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ applyFreshTopic: true }),
      });
      const data = await res.json();
      if (data.success && data.factoryState) {
        setFactoryState(data.factoryState);
        showToast(`📈 Nuevo tema aplicado: ${data.factoryState.currentTrend.slice(0, 42)}`);
      }
    } finally {
      setIsSearchingTrends(false);
    }
  };

  const handlePublishFactoryItemToChannel = async (item: FactoryProductionItem) => {
    await handlePublishToChannel({
      type: item.format === 'series' ? 'series' : item.format === 'movie' ? 'movie' : 'music_video',
      title: item.title,
      subtitle: `${item.genero} · Tendencia 24/7`,
      synopsis: `${item.temaBase}. ${item.visualConcept}`,
      genre: item.genero,
      duration: item.format === 'series' ? '2 Episodios' : item.format === 'movie' ? '1h 18m' : '3:12',
      rating: '10x Creativo · 24/7',
      posterUrl:
        item.format === 'series'
          ? '/src/assets/images/poster_el_doble_series_1796523354120.jpg'
          : item.format === 'movie'
          ? '/src/assets/images/poster_el_forense_film_1796523355870.jpg'
          : '/src/assets/images/cover_dembow_navidad_album_1796523356111.jpg',
      backdropUrl: '/src/assets/images/basa_studio_console_1794460217001.jpg',
      bpm: String(item.bpm).split('-')[0],
      tonalidad: item.tonalidad,
      protagonista: 'Lic. Pedro Baldera x El Forense',
      lugar: 'Los Frailes, RD',
      lyrics: item.lyrics,
      sunoPrompt: item.promptSuno,
    });
  };

  const handleSaveFactoryItemToProjects = async (item: FactoryProductionItem) => {
    const saved = await saveProject({
      id: `proj-fac-${item.id}`,
      type: 'script',
      title: item.title,
      subtitle: `${item.genero} · ${item.trendTopic}`,
      previewUrl: '/src/assets/images/cover_dembow_navidad_album_1796523356111.jpg',
      textContent: `TÍTULO: ${item.title}\nGÉNERO: ${item.genero} (${item.bpm} BPM)\nTENDENCIA: ${item.trendTopic}\nTEMA BASE: ${item.temaBase}\nHOOK: ${item.hook}\nCONCEPTO VISUAL: ${item.visualConcept}\n\nLETRA:\n${item.lyrics}\n\nPROMPT SUNO:\n${item.promptSuno}`,
      payload: item,
    });
    handleProjectSaved(saved);
  };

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

  if (publicWatchId) {
    return (
      <PublicSeriesViewer
        seriesId={publicWatchId}
        onExitToChannel={() => {
          if (typeof window !== 'undefined') {
            window.history.replaceState(null, '', '/');
          }
          setPublicWatchId('');
          setActiveTab('canal');
        }}
      />
    );
  }

  if (activeTab === 'yoelfri') {
    return (
      <YoelfriStudioModule
        onExitToBasa={() => {
          if (typeof window !== 'undefined' && window.location.pathname.startsWith('/studio')) {
            window.history.replaceState(null, '', '/');
          }
          setActiveTab('canal');
        }}
        onSyncWithCatalog={handleAddTrack}
      />
    );
  }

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
        factoryActive={factoryState.active}
        factoryProduced={factoryState.totalProduced}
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

        {activeTab === 'studio8k' && <Hollywood8kStudioModule onNotify={showToast} />}

        {activeTab === 'orquestador' && <MultiAiMirrorModule onNotify={showToast} />}

        {activeTab === 'omni' && (
          <NasaOmniSeriesModule
            onNotify={showToast}
            onSeriesPublished={loadServerData}
          />
        )}

        {activeTab === 'netflix_radar' && (
          <NetflixRadarModule
            onNotify={showToast}
            onSeriesPublished={loadServerData}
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
            onSyncAllData={loadServerData}
          />
        )}

        {activeTab === 'youtube' && <DistributionModule productions={channelProductions} />}

        {activeTab === 'factory' && (
          <FactoryModule
            factoryState={factoryState}
            isProducing10x={isProducing10x}
            isSearchingTrends={isSearchingTrends}
            nextCycleCountdown={factoryCountdown}
            onToggleActive={handleToggleFactoryActive}
            onUpdateConfig={handleUpdateFactoryConfig}
            onSearchAndApplyTrend={handleSearchAndApplyTrend}
            onProduce10xNow={handleProduce10xNow}
            onPublishItemToChannel={handlePublishFactoryItemToChannel}
            onSaveItemToProjects={handleSaveFactoryItemToProjects}
            onSyncAllData={loadServerData}
          />
        )}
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
            <strong className="text-[#FFD700]">BASA AUDIO VISIÓN INTERNACIONAL</strong> ·{' '}
            <strong className="text-zinc-300">Lic. Pedro Baldera · El Forense de la Música</strong>
          </span>
          <span>República Dominicana 🇩🇴 · Producción Autónoma 48 kHz, Cine 4K &amp; Sindicación Global</span>
        </div>
      </footer>
    </div>
  );
}
