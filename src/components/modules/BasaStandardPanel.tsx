import React, { useEffect, useState } from 'react';
import { Download, Music, Play, ShieldCheck, Globe2, Sliders, FileCode2 } from 'lucide-react';

interface GenreRule {
  id: string;
  name: string;
  timeSignature: '2/4' | '4/4';
  bpmMin: number;
  bpmMax: number;
  bpmDefault: number;
  wrongHalfTimeBpm: number;
  counting: string;
  keyPattern: string;
  structure: string[];
}

interface SpecPayload {
  genres: GenreRule[];
  instrumentChains: {
    instrument: string;
    pan: string;
    eq: string;
    dynamicsAndFx: string;
    goldenNote: string;
  }[];
  netflixQc: { item: string; standard: string }[];
  globalTech: { country: string; tech: string }[];
}

export const BasaStandardPanel: React.FC<{ onNotify?: (msg: string) => void }> = ({ onNotify }) => {
  const [spec, setSpec] = useState<SpecPayload | null>(null);
  const [selectedGenre, setSelectedGenre] = useState<string>('merengue_tipico');
  const [selectedBpm, setSelectedBpm] = useState<number>(145);
  const [masterProfile, setMasterProfile] = useState<'streaming' | 'netflix_qc'>('streaming');
  const [projectTitle, setProjectTitle] = useState<string>('Brindis de los Baldera');
  const [busyRender, setBusyRender] = useState(false);
  const [testResult, setTestResult] = useState<{
    audioUrl: string;
    title: string;
    bpm: number;
    bpmNote: string;
    timeSignature: string;
    durationSec: number;
    bitrateKbps: number;
    structure: string[];
    masterProfile: { label: string; lufs: number; truePeak: number };
  } | null>(null);

  useEffect(() => {
    fetch('/api/basa-spec/info')
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setSpec(d);
      })
      .catch(() => {});
  }, []);

  const currentRule = spec?.genres.find((g) => g.id === selectedGenre) || spec?.genres[0];

  const handleGenreChange = (id: string) => {
    setSelectedGenre(id);
    const rule = spec?.genres.find((g) => g.id === id);
    if (rule) setSelectedBpm(rule.bpmDefault);
  };

  const handleRenderTest = async () => {
    setBusyRender(true);
    try {
      const res = await fetch('/api/basa-spec/render-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          genre: selectedGenre,
          bpm: selectedBpm,
          masterProfile,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setTestResult(data);
        onNotify?.(`✓ "${data.title}" renderizada a ${data.bpm} BPM (${data.timeSignature}) · ${data.masterProfile.lufs} LUFS`);
      } else {
        onNotify?.(data.error || 'Error renderizando prueba oficial');
      }
    } catch {
      onNotify?.('No se pudo conectar con la consola FFmpeg');
    } finally {
      setBusyRender(false);
    }
  };

  const qBase = `/api/basa-spec/template?genre=${encodeURIComponent(selectedGenre)}&bpm=${encodeURIComponent(String(selectedBpm))}&project=${encodeURIComponent(projectTitle)}`;

  return (
    <div className="space-y-5 text-slate-100">
      {/* 1. Plantilla Pro Tools / Logic / MIDI + Prueba Oficial "Brindis de los Baldera" */}
      <div className="rounded-2xl border border-[#FFD700]/35 bg-gradient-to-br from-[#191406] via-[#0d1117] to-[#0a0c10] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-[10px] font-mono text-[#FFD700] uppercase tracking-wider font-black">
              BASA STUDIO · REGLA DE ORO · METRÓNOMO BLOQUEADO
            </div>
            <h2 className="text-lg sm:text-xl font-black text-white mt-0.5 font-display">
              Plantillas Pro Tools / Logic / MIDI & Prueba Oficial de Mezcla
            </h2>
            <p className="text-xs text-zinc-300 mt-1 max-w-3xl">
              Descarga la plantilla profesional con pistas nombradas, compás real (<strong className="text-[#48e1eb]">2/4</strong> Merengue, <strong className="text-[#FFD700]">4/4</strong> Bachata), marcadores de estructura y cadena de EQ por instrumento.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href={`${qBase}&format=txt`}
              className="px-3 py-2 rounded-lg bg-[#FFD700] text-black text-xs font-black hover:bg-[#FFE566] flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Plantilla .TXT</span>
            </a>
            <a
              href={`${qBase}&format=mid`}
              className="px-3 py-2 rounded-lg bg-[#48e1eb] text-black text-xs font-black hover:bg-[#7af0f8] flex items-center gap-1.5"
            >
              <Music className="w-3.5 h-3.5" />
              <span>Mapa Tempo .MID</span>
            </a>
            <a
              href={`${qBase}&format=json`}
              className="px-3 py-2 rounded-lg bg-zinc-900 border border-white/15 text-xs font-bold text-zinc-200 hover:bg-zinc-800 flex items-center gap-1.5"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>Blueprint .JSON</span>
            </a>
          </div>
        </div>

        {/* Interactive Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-2">
          <input
            value={projectTitle}
            onChange={(e) => setProjectTitle(e.target.value)}
            placeholder="Nombre del proyecto"
            className="bg-black/65 border border-white/15 rounded-lg px-3 py-2 text-xs text-white outline-none focus:border-[#FFD700]"
          />
          <select
            value={selectedGenre}
            onChange={(e) => handleGenreChange(e.target.value)}
            className="bg-black/70 border border-[#FFD700]/40 rounded-lg px-3 py-2 text-xs font-bold text-[#FFD700] outline-none"
          >
            {(spec?.genres || []).map((g) => (
              <option key={g.id} value={g.id}>
                {g.name} ({g.timeSignature})
              </option>
            ))}
          </select>
          <input
            type="number"
            min={50}
            max={180}
            value={selectedBpm}
            onChange={(e) => setSelectedBpm(Number(e.target.value))}
            title="Si escribes 70 o 64 (medio tiempo), el sistema lo corrige automáticamente al tiempo real"
            className="bg-black/65 border border-[#48e1eb]/40 rounded-lg px-3 py-2 text-xs font-mono font-bold text-[#48e1eb] outline-none"
          />
          <select
            value={masterProfile}
            onChange={(e) => setMasterProfile(e.target.value as 'streaming' | 'netflix_qc')}
            className="bg-black/70 border border-emerald-400/40 rounded-lg px-3 py-2 text-xs font-bold text-emerald-300 outline-none"
          >
            <option value="streaming">Streaming (-14 LUFS / -1 dBTP)</option>
            <option value="netflix_qc">Netflix QC (-27 LUFS / -2 dBTP)</option>
          </select>
          <button
            onClick={handleRenderTest}
            disabled={busyRender}
            className="px-3.5 py-2 rounded-lg bg-[#E50914] hover:bg-[#ff1c28] text-white text-xs font-black flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            <Play className="w-3.5 h-3.5 fill-white" />
            <span>{busyRender ? 'Mezclando 48kHz...' : 'Probar Brindis 320k'}</span>
          </button>
        </div>

        {/* Half-time Error Warning Banner */}
        {selectedBpm > 40 && selectedBpm < 96 && currentRule && (
          <div className="rounded-lg bg-amber-500/15 border border-amber-400/50 px-3 py-2 text-[11px] text-amber-200 font-semibold">
            ⚠ Error clásico detectado: {selectedBpm} BPM es medio tiempo (por compás, no por negra). Al exportar o mezclar se corregirá automáticamente a <strong className="text-white">{Math.max(currentRule.bpmMin, Math.min(currentRule.bpmMax, selectedBpm * 2))} BPM en {currentRule.timeSignature}</strong>.
          </div>
        )}

        {/* Structure Strip */}
        {currentRule && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span className="font-mono font-bold text-zinc-400">Estructura {currentRule.timeSignature}:</span>
            {currentRule.structure.map((s, idx) => (
              <span key={idx} className="px-2.5 py-1 rounded-lg bg-black/55 border border-white/10 text-zinc-200 font-semibold">
                {idx + 1}. {s}
              </span>
            ))}
          </div>
        )}

        {/* Live Rendered Test Audio Player */}
        {testResult && (
          <div className="rounded-xl bg-black/70 border border-emerald-400/40 p-3.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-black text-white">{testResult.title}</div>
              <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
                <span className="px-2 py-0.5 rounded bg-[#48e1eb]/20 text-[#48e1eb] font-bold">
                  {testResult.bpm} BPM · {testResult.timeSignature}
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                  {testResult.masterProfile.lufs} LUFS / {testResult.masterProfile.truePeak} dBTP
                </span>
                <span className="px-2 py-0.5 rounded bg-[#FFD700]/20 text-[#FFD700] font-bold">
                  {testResult.durationSec}s · {testResult.bitrateKbps} kbps · 48kHz
                </span>
              </div>
            </div>
            <audio key={testResult.audioUrl} src={testResult.audioUrl} controls className="w-full h-9" />
            <div className="text-[10px] text-zinc-400 font-mono">
              {testResult.bpmNote} · Consola aplicada: Tambora HP 65Hz / corte 350Hz, Bajo corte 250Hz / +850Hz, Armonía HP 160Hz, Bus Compressor.
            </div>
          </div>
        )}
      </div>

      {/* 2. Tempo & Compás Reference Table */}
      <div className="rounded-xl bg-[#0f1318] border border-white/10 overflow-hidden">
        <div className="px-4 py-3 border-b border-white/10 flex items-center gap-2 text-xs font-black text-[#FFD700] uppercase">
          <Music className="w-4 h-4" />
          <span>Tabla Oficial de Tempo y Compás Correcto</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-black/45 text-[10px] font-mono uppercase text-zinc-400">
              <tr>
                <th className="px-3.5 py-2.5">Género</th>
                <th className="px-3.5 py-2.5">Compás</th>
                <th className="px-3.5 py-2.5">BPM Correcto</th>
                <th className="px-3.5 py-2.5">Cómo contar</th>
                <th className="px-3.5 py-2.5">Patrón Clave</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {(spec?.genres || []).map((g) => (
                <tr key={g.id} className="hover:bg-white/5">
                  <td className="px-3.5 py-2.5 font-bold text-white">{g.name}</td>
                  <td className="px-3.5 py-2.5 font-mono text-[#48e1eb] font-bold">{g.timeSignature}</td>
                  <td className="px-3.5 py-2.5 font-mono text-[#FFD700] font-bold">
                    {g.bpmMin === g.bpmMax ? `${g.bpmDefault} BPM` : `${g.bpmMin}–${g.bpmMax} BPM`}
                  </td>
                  <td className="px-3.5 py-2.5 text-zinc-300">{g.counting}</td>
                  <td className="px-3.5 py-2.5 text-zinc-300">{g.keyPattern}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Per-Instrument Mixing Console Chains */}
      <div className="rounded-xl bg-[#0f1318] border border-white/10 p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-black text-[#48e1eb] uppercase">
          <Sliders className="w-4 h-4" />
          <span>Cadena de Mezcla Profesional por Instrumento (Pro Tools / Logic / Waves / Ozone)</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(spec?.instrumentChains || []).map((c) => (
            <div key={c.instrument} className="rounded-lg bg-black/45 border border-white/10 p-3 text-[11px] space-y-1">
              <div className="font-black text-white">{c.instrument}</div>
              <div className="text-[#48e1eb] font-mono text-[10px]">Pan: {c.pan}</div>
              <div className="text-zinc-200"><strong>EQ:</strong> {c.eq}</div>
              <div className="text-zinc-300"><strong>FX:</strong> {c.dynamicsAndFx}</div>
              <div className="text-[#FFD700] italic pt-0.5">{c.goldenNote}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Netflix / Apple TV+ QC + Global 5-Country Tech Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl bg-[#0f1318] border border-white/10 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-black text-[#E50914] uppercase">
            <ShieldCheck className="w-4 h-4" />
            <span>Estándar Cine Netflix / Apple TV+ QC</span>
          </div>
          {(spec?.netflixQc || []).map((q) => (
            <div key={q.item} className="text-[11px] border-l-2 border-[#E50914]/50 pl-2.5">
              <span className="font-bold text-white">{q.item}:</span>{' '}
              <span className="text-zinc-300">{q.standard}</span>
            </div>
          ))}
        </div>

        <div className="rounded-xl bg-[#0f1318] border border-white/10 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-black text-emerald-300 uppercase">
            <Globe2 className="w-4 h-4" />
            <span>Tecnología Mundial Incorporada (5 Países)</span>
          </div>
          {(spec?.globalTech || []).map((gt) => (
            <div key={gt.country} className="text-[11px] bg-black/40 border border-white/10 rounded-lg px-3 py-2">
              <div className="font-black text-[#FFD700]">{gt.country}</div>
              <div className="text-zinc-300 mt-0.5">{gt.tech}</div>
            </div>
          ))}
          <div className="text-[11px] text-emerald-300 font-semibold pt-1">
            Regla BASA STUDIO: la percusión dominicana se graba con músicos reales; la IA limpia, afina y mezcla — nunca inventa el groove.
          </div>
        </div>
      </div>
    </div>
  );
};
