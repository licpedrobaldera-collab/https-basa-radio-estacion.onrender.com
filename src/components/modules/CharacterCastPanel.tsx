import React, { useState, useEffect } from 'react';
import {
  Users,
  Plus,
  Sparkles,
  Upload,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  Check,
  Wand2,
  RefreshCw,
} from 'lucide-react';
import { CastMember, ChannelProduction, SavedMediaProject } from '../../types';
import { getCanvasSafeImageUrl, getOptionalGeminiKey, getPollinationsImageUrl } from '../../utils/freeAi';
import { saveProject } from '../../utils/projectDb';

interface CharacterCastPanelProps {
  productions: ChannelProduction[];
  selectedProductionId?: string;
  editingProject?: SavedMediaProject | null;
  onClearEditingProject?: () => void;
  onProductionCastUpdated?: (prod: ChannelProduction) => void;
  onProjectSaved?: (project: SavedMediaProject) => void;
  onOpenImageInEditor?: (photoUrl: string, name: string) => void;
}

const QUICK_CHARACTER_PRESETS = [
  {
    name: 'Lic. Pedro Aníbal Baldera Rondón',
    role: 'Actor Principal · Protagonista y Narrador',
    photoUrl: '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
    chapter: 'Capítulo 1 · Presentación',
    traits: 'Contable, Auditor Forense y Autor dominicano.',
  },
  {
    name: 'Masú (Madre)',
    role: '2do Personaje · Madre y Guía del Lápiz',
    photoUrl: '/assets/aistudio/Masu_y_Jhonelfri_33f19ff8.jpg',
    chapter: 'Capítulo 4 · El Consejo de Masú',
    traits: 'Madre abnegada cuyo consejo marcó el destino familiar.',
  },
  {
    name: 'Pedro · Mayor (Retrato Histórico)',
    role: 'Actor Principal · Etapa Madurez (Cap. 1)',
    photoUrl: '/assets/aistudio/4-MAYOR_226dbb65.jpg',
    chapter: 'Capítulo 1 · Presentación',
    traits: 'Retrato histórico del protagonista en su tierra natal.',
  },
  {
    name: 'El Forense',
    role: 'Coprotagonista · Productor Musical',
    photoUrl: '/src/assets/images/urban_producer_crew_1794460218771.jpg',
    chapter: 'Cabina BASA Los Frailes',
    traits: 'Ingeniero de sonido experto en ritmos urbanos RD.',
  },
];

export const CharacterCastPanel: React.FC<CharacterCastPanelProps> = ({
  productions,
  selectedProductionId,
  editingProject,
  onClearEditingProject,
  onProductionCastUpdated,
  onProjectSaved,
  onOpenImageInEditor,
}) => {
  const [targetProdId, setTargetProdId] = useState<string>(
    selectedProductionId || productions[0]?.id || 'prod-doc-el-lapiz'
  );
  const [storyTitle, setStoryTitle] = useState('EL LÁPIZ PESA MÁS QUE EL PICO');
  const [storyGenre, setStoryGenre] = useState('Documental Biográfico / Motivación RD');
  const [storySynopsis, setStorySynopsis] = useState(
    'Historia real de superación desde cargar ladrillos a los 12 años en Pimentel hasta convertirse en profesional siguiendo el consejo de su madre Masú.'
  );

  const [castList, setCastList] = useState<CastMember[]>([]);

  // New Character Form
  const [newName, setNewName] = useState('');
  const [newRole, setNewRole] = useState('');
  const [newTraits, setNewTraits] = useState('');
  const [newPhotoUrl, setNewPhotoUrl] = useState('/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg');
  const [newAiPrompt, setNewAiPrompt] = useState('');

  const [isAssigningAi, setIsAssigningAi] = useState(false);
  const [isSavingCast, setIsSavingCast] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Sync with selected production from channel
  useEffect(() => {
    const prod = productions.find((p) => p.id === targetProdId) || productions[0];
    if (prod && !editingProject) {
      setTargetProdId(prod.id);
      setStoryTitle(prod.title);
      setStoryGenre(prod.genre);
      setStorySynopsis(prod.synopsis);
      setCastList(Array.isArray(prod.cast) ? prod.cast : []);
    }
  }, [targetProdId, productions, editingProject]);

  // Load saved character project if user clicked "Editar"
  useEffect(() => {
    if (!editingProject || editingProject.type !== 'character') return;
    const p = editingProject.payload || {};
    if (p.targetProdId) setTargetProdId(p.targetProdId);
    if (p.storyTitle) setStoryTitle(p.storyTitle);
    if (p.storySynopsis) setStorySynopsis(p.storySynopsis);
    if (Array.isArray(p.castList)) setCastList(p.castList);
    if (onClearEditingProject) onClearEditingProject();
  }, [editingProject, onClearEditingProject]);

  const handleUploadCharPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setNewPhotoUrl(reader.result);
        if (!newName.trim()) {
          setNewName(file.name.replace(/\.[^.]+$/, ''));
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAddCharacter = () => {
    if (!newName.trim()) return;
    const item: CastMember = {
      id: `cast-${Date.now()}`,
      name: newName.trim(),
      role: newRole.trim() || '', // Empty triggers AI auto-assignment if desired
      photoUrl: newPhotoUrl || '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
      chapter: `Capítulo ${castList.length + 1}`,
      traits: newTraits.trim(),
      assignedByAi: !newRole.trim(),
    };
    setCastList((prev) => [...prev, item]);
    setNewName('');
    setNewRole('');
    setNewTraits('');
  };

  const handleAutoAssignRolesWithAi = async () => {
    if (castList.length === 0) return;
    setIsAssigningAi(true);
    try {
      const res = await fetch('/api/ai/characters/assign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          storyTitle,
          storySynopsis,
          storyGenre,
          customGeminiKey: getOptionalGeminiKey(),
          characters: castList.map((c) => ({
            id: c.id,
            name: c.name,
            photoUrl: c.photoUrl,
            secondaryPhotoUrl: c.secondaryPhotoUrl,
            userRole: c.role,
            chapter: c.chapter,
            traits: c.traits,
          })),
        }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.cast)) {
        setCastList(data.cast);
        setFeedback('✓ Roles y características asignados por IA según la historia');
        setTimeout(() => setFeedback(null), 3200);
      }
    } finally {
      setIsAssigningAi(false);
    }
  };

  const handleSaveCastToProduction = async () => {
    setIsSavingCast(true);
    try {
      // 1. Auto-assign any missing blank roles first
      let finalCast = castList;
      if (castList.some((c) => !c.role.trim())) {
        const resAi = await fetch('/api/ai/characters/assign', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            storyTitle,
            storySynopsis,
            storyGenre,
            customGeminiKey: getOptionalGeminiKey(),
            characters: castList.map((c) => ({
              id: c.id,
              name: c.name,
              photoUrl: c.photoUrl,
              secondaryPhotoUrl: c.secondaryPhotoUrl,
              userRole: c.role,
              chapter: c.chapter,
              traits: c.traits,
            })),
          }),
        });
        const aiData = await resAi.json();
        if (aiData.success && Array.isArray(aiData.cast)) {
          finalCast = aiData.cast;
          setCastList(finalCast);
        }
      }

      // 2. Persist on server channel production
      if (targetProdId) {
        const res = await fetch(`/api/channel/${targetProdId}/characters`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cast: finalCast }),
        });
        const data = await res.json();
        if (data.success && data.production && onProductionCastUpdated) {
          onProductionCastUpdated(data.production);
        }
      }

      // 3. Persist locally in IndexedDB Mis Proyectos
      const saved = await saveProject({
        id: `char-${targetProdId || Date.now()}`,
        type: 'character',
        title: `Reparto: ${storyTitle}`,
        subtitle: `${finalCast.length} personajes asignados`,
        previewUrl: finalCast[0]?.photoUrl || '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
        textContent: finalCast
          .map((c, idx) => `${idx + 1}. ${c.name} — ${c.role} (${c.chapter || 'General'})\n   ${c.traits || ''}`)
          .join('\n\n'),
        payload: {
          targetProdId,
          storyTitle,
          storySynopsis,
          castList: finalCast,
        },
      });
      if (onProjectSaved) onProjectSaved(saved);

      setFeedback('✓ Reparto guardado en la producción y en Mis Proyectos');
      setTimeout(() => setFeedback(null), 3200);
    } finally {
      setIsSavingCast(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-[#121212] border border-[#FFD700]/30 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-[#FFD700] mb-1">
            CASTING &amp; PERSONAJES PARA SERIES, PELÍCULAS Y DOCUMENTALES
          </div>
          <h2 className="text-2xl font-black text-white font-display">
            Reparto Inteligente (Rol Manual o Asignado por IA)
          </h2>
          <p className="text-xs text-zinc-400 mt-1 max-w-2xl">
            Agrega fotos reales de personajes y elige su rol manualmente, o déjalo vacío para que la IA le asigne el papel ideal según la historia y sus rasgos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleAutoAssignRolesWithAi}
            disabled={isAssigningAi || castList.length === 0}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-[#FFD700]/50 text-[#FFD700] text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            {isAssigningAi ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            <span>Asignar Roles Vacíos con IA</span>
          </button>

          <button
            onClick={handleSaveCastToProduction}
            disabled={isSavingCast}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#FFD700] hover:bg-[#FFE566] text-black text-xs font-black flex items-center gap-1.5"
          >
            {isSavingCast ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Guardar Reparto en Producción</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="bg-emerald-950/70 border border-emerald-600/60 text-emerald-300 text-xs font-bold px-4 py-2.5 rounded-xl flex items-center gap-2">
          <Check className="w-4 h-4" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Production Selector & Add Character Form */}
        <div className="lg:col-span-5 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="space-y-2">
            <label className="block text-xs font-mono text-zinc-400">
              Serie / Película / Documental Destino:
            </label>
            <select
              value={targetProdId}
              onChange={(e) => setTargetProdId(e.target.value)}
              className="w-full bg-[#181818] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-[#FFD700] font-bold"
            >
              {productions.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.type === 'series' ? 'Serie' : p.type === 'movie' ? 'Película/Doc' : 'Videoclip'})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2 pt-2 border-t border-zinc-800">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Plus className="w-4 h-4 text-[#FFD700]" />
              <span>Agregar Nuevo Personaje al Elenco</span>
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CHARACTER_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  onClick={() => {
                    setCastList((prev) => [
                      ...prev,
                      {
                        id: `cast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                        ...preset,
                        assignedByAi: false,
                      },
                    ]);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-[11px] text-zinc-200 flex items-center gap-1.5"
                >
                  <img
                    src={preset.photoUrl}
                    alt={preset.name}
                    className="w-4 h-4 rounded-full object-cover"
                  />
                  <span className="truncate max-w-[130px]">+ {preset.name.split(' ')[0]}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 pt-1">
              <img
                src={getCanvasSafeImageUrl(newPhotoUrl)}
                alt="Vista personaje"
                className="w-16 h-16 rounded-xl object-cover border border-[#FFD700]/50 bg-zinc-900 shrink-0"
              />
              <div className="flex-1 space-y-1.5">
                <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FFD700] text-black text-xs font-bold">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Subir Foto Propia</span>
                  <input type="file" accept="image/*" onChange={handleUploadCharPhoto} className="hidden" />
                </label>
                <input
                  type="text"
                  value={newPhotoUrl.startsWith('data:') ? '' : newPhotoUrl}
                  onChange={(e) => setNewPhotoUrl(e.target.value)}
                  placeholder="O pega URL de imagen..."
                  className="w-full bg-[#181818] border border-zinc-700 rounded px-2.5 py-1.5 text-[11px] text-white"
                />
              </div>
            </div>

            {/* Free Pollinations portrait option */}
            <div className="flex gap-1.5">
              <input
                type="text"
                value={newAiPrompt}
                onChange={(e) => setNewAiPrompt(e.target.value)}
                placeholder="O describe un rostro para crear retrato IA gratis..."
                className="flex-1 bg-[#181818] border border-zinc-700 rounded-lg px-2.5 py-1.5 text-[11px] text-white"
              />
              <button
                onClick={() => {
                  if (!newAiPrompt.trim()) return;
                  setNewPhotoUrl(
                    getPollinationsImageUrl(
                      `cinematic portrait headshot of ${newAiPrompt}, realistic face, 8k`,
                      768,
                      768
                    )
                  );
                }}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-bold text-[#FFD700]"
              >
                Generar IA
              </button>
            </div>

            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nombre del personaje (ej. Lic. Pedro, Masú, Don José)..."
              className="w-full bg-[#181818] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
            />

            <input
              type="text"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value)}
              placeholder="Rol deseado (déjalo vacío para que la IA lo asigne)"
              className="w-full bg-[#181818] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
            />

            <input
              type="text"
              value={newTraits}
              onChange={(e) => setNewTraits(e.target.value)}
              placeholder="Características / Rasgos físicos o personalidad (opcional)..."
              className="w-full bg-[#181818] border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
            />

            <button
              onClick={handleAddCharacter}
              disabled={!newName.trim()}
              className="w-full min-h-[42px] py-2.5 rounded-xl bg-[#FFD700] hover:bg-[#FFE566] text-black font-black text-xs flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
              <span>Agregar Personaje al Reparto</span>
            </button>
          </div>
        </div>

        {/* Right: Active Cast List & Ordering */}
        <div className="lg:col-span-7 bg-[#121212] border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#FFD700]" />
              <span>Elenco de &laquo;{storyTitle}&raquo; ({castList.length})</span>
            </h3>
            <span className="text-[11px] font-mono text-zinc-400">
              Orden de aparición en capítulos
            </span>
          </div>

          {castList.length === 0 ? (
            <div className="py-16 text-center text-xs font-mono text-zinc-500">
              Aún no hay personajes en esta producción. Agrega uno desde el panel izquierdo.
            </div>
          ) : (
            <div className="space-y-3">
              {castList.map((member, idx) => (
                <div
                  key={member.id}
                  className="p-3.5 rounded-xl bg-[#0D0D0D] border border-zinc-800 flex flex-col sm:flex-row gap-3.5 items-start"
                >
                  <div className="flex items-center gap-2 shrink-0">
                    <img
                      src={getCanvasSafeImageUrl(member.photoUrl)}
                      alt={member.name}
                      referrerPolicy="no-referrer"
                      className="w-20 h-20 rounded-xl object-cover border border-[#FFD700]/60 bg-zinc-900"
                    />
                    {member.secondaryPhotoUrl && (
                      <img
                        src={getCanvasSafeImageUrl(member.secondaryPhotoUrl)}
                        alt={`${member.name} secundaria`}
                        referrerPolicy="no-referrer"
                        className="w-16 h-20 rounded-xl object-cover border border-zinc-700 bg-zinc-900"
                      />
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-2 w-full">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-mono text-[#FFD700]">
                          {idx === 0 ? '1° · Actor Principal' : idx === 1 ? '2do Personaje' : `${idx + 1}° Personaje`} ·{' '}
                          {member.chapter || `Capítulo ${idx + 1}`}
                        </div>
                        <h4 className="text-sm font-black text-white">{member.name}</h4>
                      </div>

                      <div className="flex items-center gap-1">
                        {onOpenImageInEditor && (
                          <button
                            onClick={() => onOpenImageInEditor(member.photoUrl, member.name)}
                            className="px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-[11px] font-bold text-[#FFD700] flex items-center gap-1"
                            title="Editar Foto HD"
                          >
                            <Wand2 className="w-3 h-3" />
                            <span>Editar Foto</span>
                          </button>
                        )}
                        <button
                          onClick={() => {
                            if (idx === 0) return;
                            setCastList((prev) => {
                              const next = [...prev];
                              [next[idx], next[idx - 1]] = [next[idx - 1], next[idx]];
                              return next;
                            });
                          }}
                          className="p-1.5 text-zinc-400 hover:text-[#FFD700]"
                          title="Subir orden"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => {
                            if (idx === castList.length - 1) return;
                            setCastList((prev) => {
                              const next = [...prev];
                              [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                              return next;
                            });
                          }}
                          className="p-1.5 text-zinc-400 hover:text-[#FFD700]"
                          title="Bajar orden"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setCastList((prev) => prev.filter((c) => c.id !== member.id))}
                          className="p-1.5 text-zinc-500 hover:text-red-400"
                          title="Quitar personaje"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={member.role}
                        onChange={(e) =>
                          setCastList((prev) =>
                            prev.map((c) =>
                              c.id === member.id
                                ? { ...c, role: e.target.value, assignedByAi: false }
                                : c
                            )
                          )
                        }
                        placeholder="Rol (vacío = IA asignará)"
                        className="bg-[#181818] border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-[#FFD700]"
                      />
                      <input
                        type="text"
                        value={member.chapter || ''}
                        onChange={(e) =>
                          setCastList((prev) =>
                            prev.map((c) => (c.id === member.id ? { ...c, chapter: e.target.value } : c))
                          )
                        }
                        placeholder="Capítulo / Aparición"
                        className="bg-[#181818] border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300 focus:outline-none focus:border-[#FFD700]"
                      />
                    </div>

                    <input
                      type="text"
                      value={member.traits || ''}
                      onChange={(e) =>
                        setCastList((prev) =>
                          prev.map((c) => (c.id === member.id ? { ...c, traits: e.target.value } : c))
                        )
                      }
                      placeholder="Características y descripción dramática del personaje..."
                      className="w-full bg-[#181818] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-[11px] text-zinc-300"
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
