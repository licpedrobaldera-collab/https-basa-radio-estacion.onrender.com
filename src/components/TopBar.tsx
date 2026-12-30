import React from 'react';
import {
  Tv,
  Radio,
  Sparkles,
  Film,
  FolderArchive,
  Sliders,
  Activity,
  Video,
  Cog,
  RefreshCw,
  Wand2,
  Users,
  FolderKanban,
  Cpu,
  Rocket,
  Clapperboard,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface TopBarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  autoRefresh: boolean;
  setAutoRefresh: (val: boolean) => void;
  countdown: number;
  onManualRefresh: () => void;
  currentTime: string;
  isPlayingRadio: boolean;
  stationName: string;
  projectsCount?: number;
  factoryActive?: boolean;
  factoryProduced?: number;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  setActiveTab,
  autoRefresh,
  setAutoRefresh,
  countdown,
  onManualRefresh,
  currentTime,
  projectsCount = 0,
  factoryActive = true,
  factoryProduced = 0,
}) => {
  const primaryNav = [
    { id: 'canal', label: 'Canal TV', icon: Tv },
    { id: 'radio', label: 'Radio 24/7', icon: Radio },
    { id: 'suno', label: 'Suno & Music', icon: Sparkles },
    { id: 'cinema', label: 'Cine & Video', icon: Film },
    { id: 'imagen', label: 'Estudio HD', icon: Wand2 },
  ];

  const studioTools = [
    { id: 'netflix_radar', label: 'Radar Netflix 10X', icon: Clapperboard },
    { id: 'omni', label: 'NASA & Series IA 10X', icon: Rocket },
    { id: 'orquestador', label: 'Espejo Multi-IA', icon: Cpu },
    { id: 'studio8k', label: 'Studio B 8K (Cine/Dual)', icon: Film },
    { id: 'yoelfri', label: 'Yoelfri Studio DAW', icon: Sliders },
    { id: 'personajes', label: 'Personajes IA', icon: Users },
    {
      id: 'proyectos',
      label: projectsCount > 0 ? `Mis Proyectos (${projectsCount})` : 'Mis Proyectos',
      icon: FolderKanban,
    },
    { id: 'catalog', label: 'Catálogo', icon: FolderArchive },
    { id: 'generator', label: 'Crew 4 IA', icon: Sparkles },
    { id: 'ritmo', label: 'Ritmo RD', icon: Sliders },
    { id: 'monitor', label: 'Monitor 5 Min', icon: Activity },
    { id: 'youtube', label: 'YouTube & DSPs', icon: Video },
    {
      id: 'factory',
      label: factoryActive ? `Fábrica 24/7 ON (${factoryProduced})` : 'Modo Fábrica',
      icon: Cog,
    },
  ];

  return (
    <header className="sticky top-0 z-40 bg-[#0A0A0A]/95 backdrop-blur-md border-b border-[#FFD700]/25">
      {/* 3-Zone Top Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <a
          href="#canal"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('canal');
          }}
          className="text-lg sm:text-xl font-black tracking-tight text-[#FFD700] hover:text-[#FFE566] transition-colors whitespace-nowrap shrink-0 font-display"
        >
          BASA V11 ULTRA
        </a>

        {/* Zone 2: 5 Primary Navigation Links */}
        <nav className="hidden md:flex items-center gap-2 lg:gap-4">
          {primaryNav.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-1.5 text-xs lg:text-sm font-medium rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#FFD700] text-black font-bold'
                    : 'text-zinc-300 hover:text-white hover:bg-zinc-900'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-black' : 'text-[#FFD700]'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Zone 3: PWA Install + Studio B 8K + Yoelfri DAW + Studio Action */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          <button
            onClick={() => setActiveTab('studio8k')}
            className={`px-3 py-1.5 text-xs font-bold border rounded-lg transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
              activeTab === 'studio8k'
                ? 'bg-[#FFD700] text-black border-[#FFD700]'
                : 'bg-[#090b0e] text-[#FFD700] border-[#FFD700]/50 hover:bg-[#FFD700]/15'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Studio B 8K</span>
          </button>
          <button
            onClick={() => setActiveTab('yoelfri')}
            className="px-3 py-1.5 text-xs font-bold bg-[#0d1112] text-[#48e1eb] border border-[#48e1eb]/50 rounded-lg hover:bg-[#48e1eb]/15 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5"
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>Yoelfri DAW</span>
          </button>
          <button
            onClick={() => setActiveTab('orquestador')}
            className={`hidden sm:flex px-3 py-1.5 text-xs font-bold border rounded-lg transition-colors whitespace-nowrap shrink-0 items-center gap-1.5 ${
              activeTab === 'orquestador'
                ? 'bg-[#48e1eb] text-black border-[#48e1eb]'
                : 'bg-[#090b0e] text-[#48e1eb] border-[#48e1eb]/50 hover:bg-[#48e1eb]/15'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span>Espejo IA</span>
          </button>
          <button
            onClick={() => setActiveTab('suno')}
            className="hidden sm:flex px-3.5 py-1.5 text-xs font-bold bg-[#FFD700] text-black rounded-lg hover:bg-[#FFE566] transition-colors whitespace-nowrap shrink-0 items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Estudio IA</span>
          </button>
        </div>
      </div>

      {/* Secondary Studio Toolbar & Live Credits (Desktop + Scrollable Mobile) */}
      <div className="bg-[#111111] border-t border-zinc-900 px-4 sm:px-6 lg:px-8 py-1.5">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <span className="text-[11px] font-mono text-zinc-500 whitespace-nowrap shrink-0 mr-1">
              Herramientas:
            </span>
            {studioTools.map((tool) => {
              const Icon = tool.icon;
              const active = activeTab === tool.id;
              return (
                <button
                  key={tool.id}
                  onClick={() => setActiveTab(tool.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 flex items-center gap-1 transition-colors ${
                    active
                      ? 'bg-[#FFD700]/20 text-[#FFD700] border border-[#FFD700]/40 font-bold'
                      : 'text-zinc-400 hover:text-white hover:bg-zinc-900'
                  }`}
                >
                  <Icon className="w-3 h-3" />
                  <span>{tool.label}</span>
                </button>
              );
            })}
          </div>

          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <label className="flex items-center gap-1.5 cursor-pointer text-zinc-400 select-none hover:text-white text-[11px]">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="w-3 h-3 accent-[#FFD700] rounded"
              />
              <span>Refresco {autoRefresh ? `${countdown}s` : 'Off'}</span>
            </label>

            <button
              onClick={onManualRefresh}
              title="Actualizar métricas"
              className="p-1 text-zinc-400 hover:text-[#FFD700] rounded hover:bg-zinc-800"
            >
              <RefreshCw className="w-3 h-3" />
            </button>

            <span className="font-mono text-zinc-400 text-[11px]">{currentTime}</span>
          </div>
        </div>
      </div>
    </header>
  );
};
