import React, { useState } from 'react';
import {
  FolderKanban,
  Edit3,
  Download,
  Trash2,
  Image as ImageIcon,
  Layers,
  Film,
  Music,
  Users,
  FileText,
  Sparkles,
} from 'lucide-react';
import { ProjectCategory, SavedMediaProject } from '../../types';
import { deleteProject, downloadProjectAsset } from '../../utils/projectDb';

interface ProjectsLibraryModuleProps {
  projects: SavedMediaProject[];
  onRefresh: () => Promise<void>;
  onEditProject: (project: SavedMediaProject) => void;
  onGoToStudio: (tab: string) => void;
}

const CATEGORY_LABELS: Record<ProjectCategory, string> = {
  image: 'Imagen HD',
  composition: 'Composición Escena',
  video: 'Video / Timeline',
  audio: 'Audio / Voz',
  script: 'Guion / Letra',
  character: 'Reparto / Personajes',
};

export const ProjectsLibraryModule: React.FC<ProjectsLibraryModuleProps> = ({
  projects,
  onRefresh,
  onEditProject,
  onGoToStudio,
}) => {
  const [filter, setFilter] = useState<'all' | ProjectCategory>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered =
    filter === 'all' ? projects : projects.filter((p) => p.type === filter);

  const handleConfirmDelete = async (id: string) => {
    await deleteProject(id);
    setConfirmDeleteId(null);
    await onRefresh();
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#121212] border border-[#FFD700]/30 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-[#FFD700] mb-1">
            ARCHIVO PERSISTENTE LOCAL (INDEXEDDB + DESCARGA DIRECTA)
          </div>
          <h2 className="text-2xl font-black text-white font-display">
            Mis Proyectos Guardados ({projects.length})
          </h2>
          <p className="text-xs text-zinc-400 mt-1">
            Edita o modifica cualquier proyecto en su editor original, descarga archivos en PNG/JPG/WAV/MP4/WEBM o elimina elementos con confirmación.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onGoToStudio('imagen')}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FFD700] hover:bg-[#FFE566] text-black text-xs font-black flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" />
            <span>Nuevo Diseño HD</span>
          </button>
          <button
            onClick={() => onGoToStudio('cinema')}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Film className="w-4 h-4 text-[#FFD700]" />
            <span>Nuevo Video / Timeline</span>
          </button>
        </div>
      </div>

      {/* Category Filter */}
      <div className="flex items-center gap-1 p-1 bg-[#141414] border border-zinc-800 rounded-xl overflow-x-auto">
        {(
          [
            { id: 'all', label: 'Todos', icon: FolderKanban },
            { id: 'image', label: 'Imágenes HD', icon: ImageIcon },
            { id: 'composition', label: 'Composiciones', icon: Layers },
            { id: 'video', label: 'Videos', icon: Film },
            { id: 'audio', label: 'Audios', icon: Music },
            { id: 'character', label: 'Personajes', icon: Users },
            { id: 'script', label: 'Guiones', icon: FileText },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                active ? 'bg-[#FFD700] text-black' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#121212] border border-zinc-800 rounded-2xl py-16 px-6 text-center space-y-3">
          <FolderKanban className="w-10 h-10 text-[#FFD700]/60 mx-auto" />
          <h3 className="text-base font-bold text-white">No hay proyectos en esta categoría todavía</h3>
          <p className="text-xs text-zinc-400 max-w-md mx-auto">
            Usa el botón &laquo;Guardar Proyecto&raquo; dentro del Estudio de Imagen HD, Compositor de Escenas, Reparto de Personajes o Estudio de Video para guardar tus creaciones aquí y editarlas cuando quieras.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((proj) => (
            <div
              key={proj.id}
              className="bg-[#121212] border border-zinc-800 hover:border-[#FFD700]/50 rounded-2xl overflow-hidden flex flex-col justify-between transition-colors"
            >
              {/* Media Preview */}
              <div className="aspect-video bg-[#08080A] relative overflow-hidden flex items-center justify-center border-b border-zinc-800">
                {proj.type === 'video' && (proj.mediaDataUrl || proj.previewUrl) ? (
                  <video
                    src={proj.mediaDataUrl || proj.previewUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full h-full object-contain bg-black"
                  />
                ) : proj.type === 'audio' && (proj.mediaDataUrl || proj.previewUrl) ? (
                  <div className="p-4 w-full space-y-2 text-center">
                    <Music className="w-8 h-8 text-[#FFD700] mx-auto" />
                    <audio src={proj.mediaDataUrl || proj.previewUrl} controls className="w-full h-9" />
                  </div>
                ) : proj.previewUrl || proj.mediaDataUrl ? (
                  <img
                    src={proj.previewUrl || proj.mediaDataUrl}
                    alt={proj.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="p-4 text-xs font-mono text-zinc-300 line-clamp-5 whitespace-pre-wrap">
                    {proj.textContent || proj.subtitle || proj.title}
                  </div>
                )}
              </div>

              {/* Metadata + CRUD Buttons */}
              <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                <div>
                  <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400">
                    <span className="text-[#FFD700] font-bold">{CATEGORY_LABELS[proj.type]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{new Date(proj.updatedAt).toLocaleDateString('es-DO')}</span>
                  </div>
                  <h3 className="text-sm font-black text-white truncate mt-0.5">{proj.title}</h3>
                  {proj.subtitle && (
                    <p className="text-xs text-zinc-400 truncate mt-0.5">{proj.subtitle}</p>
                  )}
                </div>

                {confirmDeleteId === proj.id ? (
                  <div className="p-2.5 rounded-xl bg-red-950/60 border border-red-700/60 flex items-center justify-between gap-2 text-xs">
                    <span className="text-red-200 font-bold">¿Borrar proyecto?</span>
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => handleConfirmDelete(proj.id)}
                        className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold"
                      >
                        Sí, Borrar
                      </button>
                      <button
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1 rounded-lg bg-zinc-800 text-zinc-200 font-bold"
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-800/80">
                    <button
                      onClick={() => onEditProject(proj)}
                      className="min-h-[38px] px-2 py-1.5 rounded-lg bg-[#FFD700] hover:bg-[#FFE566] text-black text-xs font-black flex items-center justify-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Editar</span>
                    </button>
                    <button
                      onClick={() => downloadProjectAsset(proj)}
                      className="min-h-[38px] px-2 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Guardar</span>
                    </button>
                    <button
                      onClick={() => setConfirmDeleteId(proj.id)}
                      className="min-h-[38px] px-2 py-1.5 rounded-lg bg-zinc-900 hover:bg-red-950 border border-zinc-700 hover:border-red-700 text-zinc-300 hover:text-red-300 text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Borrar</span>
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
