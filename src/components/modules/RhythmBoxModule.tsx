import React, { useState, useEffect } from 'react';
import { Play, Pause, Volume2, Sliders, Music } from 'lucide-react';
import { audioEngine } from '../../utils/audioEngine';
import { SynthPreset } from '../../types';

const PRESET_LIST: { id: SynthPreset; label: string }[] = [
  { id: 'dembow', label: '🔥 Dembow RD (128)' },
  { id: 'bachata', label: '🎸 Bachata Bongó (126)' },
  { id: 'ripiao', label: '🪗 Perico Ripiao (148)' },
  { id: 'mambo', label: '🎺 Mambo Calle (138)' },
  { id: 'salsa', label: '🥁 Salsa Clave (168)' },
  { id: 'reggaeton', label: '🔊 Reggaeton (96)' },
  { id: 'trap_drill', label: '⚡ Trap / Drill (140)' },
  { id: 'afrobeat', label: '🌍 Afrobeats (108)' },
  { id: 'rnb_jazz', label: '🎹 R&B / Jazz (88)' },
  { id: 'pop_rock', label: '🌟 Pop / Rock (118)' },
  { id: 'orchestral', label: '🎻 Cine Orquestal (92)' },
];

const KEYS = ['Am', 'Em', 'Cm', 'Dm', 'F#m', 'G'];

export const RhythmBoxModule: React.FC = () => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [bpm, setBpm] = useState(128);
  const [activePreset, setActivePreset] = useState<SynthPreset>('dembow');
  const [harmonicOn, setHarmonicOn] = useState(true);
  const [musicalKey, setMusicalKey] = useState('Am');
  const [patternState, setPatternState] = useState(audioEngine.pattern);

  useEffect(() => {
    return () => {
      audioEngine.stopSequencer();
    };
  }, []);

  const handleTogglePlay = () => {
    if (isPlaying) {
      audioEngine.stopSequencer();
      setIsPlaying(false);
      setCurrentStep(0);
    } else {
      audioEngine.setHarmonicAccompaniment(harmonicOn);
      audioEngine.setKey(musicalKey);
      audioEngine.startSequencer(bpm, (step) => {
        setCurrentStep(step);
      });
      setIsPlaying(true);
    }
  };

  const handleBpmChange = (newBpm: number) => {
    setBpm(newBpm);
    audioEngine.setBpm(newBpm);
    if (isPlaying) {
      audioEngine.stopSequencer();
      audioEngine.startSequencer(newBpm, (step) => setCurrentStep(step));
    }
  };

  const handlePresetChange = (preset: SynthPreset) => {
    setActivePreset(preset);
    const pBpm = audioEngine.setPreset(preset);
    setBpm(pBpm);
    setPatternState({ ...audioEngine.pattern });

    if (isPlaying) {
      audioEngine.stopSequencer();
      audioEngine.startSequencer(pBpm, (step) => setCurrentStep(step));
    }
  };

  const handleToggleHarmonic = (checked: boolean) => {
    setHarmonicOn(checked);
    audioEngine.setHarmonicAccompaniment(checked);
  };

  const handleKeyChange = (k: string) => {
    setMusicalKey(k);
    audioEngine.setKey(k);
  };

  const toggleStep = (track: 'kick808' | 'guira' | 'tambora' | 'snare', stepIndex: number) => {
    const updated = { ...patternState };
    updated[track][stepIndex] = updated[track][stepIndex] ? 0 : 1;
    audioEngine.pattern = updated;
    setPatternState({ ...updated });
  };

  const instruments = [
    {
      id: 'kick808' as const,
      name: 'Kick / 808 Sub',
      sub: 'Bombo afinado al tono',
      activeColor: 'bg-[#FFD700] text-black shadow-[0_0_8px_#FFD700]',
      playSample: () => audioEngine.playKick(),
    },
    {
      id: 'guira' as const,
      name: 'Güira / Hi-Hat / Shaker',
      sub: 'Brillo agudo rítmico',
      activeColor: 'bg-emerald-400 text-black shadow-[0_0_8px_#34d399]',
      playSample: () => audioEngine.playGuira(undefined, true),
    },
    {
      id: 'tambora' as const,
      name: 'Tambora / Bongó / Clave',
      sub: 'Percusión latina & global',
      activeColor: 'bg-blue-400 text-black shadow-[0_0_8px_#60a5fa]',
      playSample: () => audioEngine.playTambora(undefined, true),
    },
    {
      id: 'snare' as const,
      name: 'Snare / Rimshot',
      sub: 'Corte y pegada limpia',
      activeColor: 'bg-purple-400 text-black shadow-[0_0_8px_#c084fc]',
      playSample: () => audioEngine.playSnare(),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-[#121212] border border-[#FFD700]/30 rounded-xl p-5 sm:p-6 space-y-4 shadow-xl">
        {/* Header & Controls */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-zinc-800">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-mono font-bold bg-[#FFD700] text-black px-2 py-0.5 rounded">
                PRO MASTERING & ARMONÍA
              </span>
              <span className="text-xs font-mono text-zinc-400">Coordinación Rítmica Global + RD</span>
            </div>
            <h3 className="text-2xl font-black text-white font-display flex items-center gap-2">
              <Sliders className="w-6 h-6 text-[#FFD700]" />
              Caja de Ritmo Pro · RD & Géneros Mundiales
            </h3>
            <p className="text-xs sm:text-sm text-zinc-400">
              Compresor maestro en vivo, bajo afinado y acordes coordinados en escala exacta sin choques ni desafinación.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleTogglePlay}
              className={`px-5 py-2.5 rounded-lg font-bold text-sm flex items-center gap-2 transition-all active:scale-95 shadow-lg ${
                isPlaying
                  ? 'bg-red-500 hover:bg-red-600 text-white shadow-red-500/30'
                  : 'bg-[#FFD700] hover:bg-[#FFE566] text-black shadow-[#FFD700]/30'
              }`}
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-white" />
                  <span>Detener Ritmo</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-black ml-0.5" />
                  <span>Reproducir Beat Pro</span>
                </>
              )}
            </button>

            {/* BPM control */}
            <div className="flex items-center gap-2 bg-zinc-900 border border-zinc-800 px-3 py-1.5 rounded-lg">
              <span className="text-xs font-mono text-zinc-400">BPM:</span>
              <span className="text-sm font-mono font-black text-[#FFD700] tabular-nums w-8">
                {bpm}
              </span>
              <input
                type="range"
                min="75"
                max="180"
                value={bpm}
                onChange={(e) => handleBpmChange(parseInt(e.target.value, 10))}
                className="w-24 accent-[#FFD700] h-1.5 bg-zinc-700 rounded cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Harmonic Coordination Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-900/70 border border-zinc-800 rounded-xl px-4 py-2.5">
          <label className="flex items-center gap-2 text-xs font-bold text-white cursor-pointer">
            <input
              type="checkbox"
              checked={harmonicOn}
              onChange={(e) => handleToggleHarmonic(e.target.checked)}
              className="accent-[#FFD700] w-4 h-4"
            />
            <Music className="w-4 h-4 text-[#FFD700]" />
            <span>Acompañamiento Armónico Sincronizado (Bajo + Acordes en Tono)</span>
          </label>

          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-zinc-400">Tonalidad:</span>
            <div className="flex gap-1">
              {KEYS.map((k) => (
                <button
                  key={k}
                  onClick={() => handleKeyChange(k)}
                  className={`px-2.5 py-1 rounded text-xs font-mono font-bold transition-colors ${
                    musicalKey === k
                      ? 'bg-[#FFD700] text-black'
                      : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Presets Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs font-mono text-zinc-400 mr-1">Ritmos:</span>
          {PRESET_LIST.map((pr) => (
            <button
              key={pr.id}
              onClick={() => handlePresetChange(pr.id)}
              className={`px-3 py-1 rounded text-xs font-bold transition-colors ${
                activePreset === pr.id
                  ? 'bg-[#FFD700] text-black'
                  : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700'
              }`}
            >
              {pr.label}
            </button>
          ))}
        </div>

        {/* 16-Step Sequencer Grid */}
        <div className="space-y-3 pt-3 overflow-x-auto">
          <div className="grid grid-cols-[160px_repeat(16,minmax(28px,1fr))] gap-1.5 min-w-[620px] text-center font-mono text-[10px] text-zinc-500">
            <div className="text-left pl-2">Instrumento</div>
            {Array.from({ length: 16 }).map((_, i) => (
              <div
                key={i}
                className={`py-1 rounded font-bold ${
                  currentStep === i && isPlaying
                    ? 'text-[#FFD700] bg-[#FFD700]/20'
                    : i % 4 === 0
                    ? 'text-zinc-300 bg-zinc-900/60'
                    : 'text-zinc-600'
                }`}
              >
                {i + 1}
              </div>
            ))}
          </div>

          {instruments.map((inst) => (
            <div
              key={inst.id}
              className="grid grid-cols-[160px_repeat(16,minmax(28px,1fr))] gap-1.5 min-w-[620px] items-center"
            >
              <button
                onClick={inst.playSample}
                className="flex flex-col text-left px-2.5 py-1.5 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 hover:border-zinc-700 rounded-lg transition-all active:scale-95 group"
                title="Tocar sonido de prueba"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-white group-hover:text-[#FFD700] truncate">
                    {inst.name}
                  </span>
                  <Volume2 className="w-3 h-3 text-zinc-500 group-hover:text-[#FFD700]" />
                </div>
                <span className="text-[10px] text-zinc-500 font-mono truncate">{inst.sub}</span>
              </button>

              {patternState[inst.id].map((active, stepIdx) => {
                const isCurrent = currentStep === stepIdx && isPlaying;
                const isDownbeat = stepIdx % 4 === 0;

                return (
                  <button
                    key={stepIdx}
                    onClick={() => toggleStep(inst.id, stepIdx)}
                    className={`h-9 rounded transition-all flex items-center justify-center font-mono text-[10px] ${
                      active
                        ? inst.activeColor
                        : isDownbeat
                        ? 'bg-zinc-800/80 hover:bg-zinc-700 border border-zinc-700'
                        : 'bg-zinc-900 hover:bg-zinc-800 border border-zinc-800'
                    } ${isCurrent ? 'ring-2 ring-white scale-105' : ''}`}
                    title={`Paso ${stepIdx + 1}`}
                  >
                    {active ? '●' : ''}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        <div className="pt-3 border-t border-zinc-800 flex flex-wrap items-center justify-between text-xs text-zinc-400 gap-2">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#FFD700]" />
            <span>Haz clic en cada paso para editar el ritmo o ajusta el BPM, tonalidad y patrón en vivo.</span>
          </div>
          <span className="font-mono text-zinc-500">
            Sintetizador Masterizado 44.1 kHz · Compresor Activo
          </span>
        </div>
      </div>
    </div>
  );
};
