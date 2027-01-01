// BASA STUDIO — Official Production Standard Specification
// Locked tempo & time signatures, per-instrument mixing chains, Streaming (-14 LUFS) vs Netflix QC (-27 LUFS)
// mastering profiles, 5-country global technology matrix, and real DAW template / binary MIDI (.mid) generators.

export interface BasaGenreRule {
  id: 'merengue_tipico' | 'merengue_orquesta' | 'merengue_pambiche' | 'bachata_tradicional' | 'bachata_moderna';
  name: string;
  timeSignature: '2/4' | '4/4';
  numerator: number;
  denominatorPow: number; // 2 = quarter note (4), 1 = half note (2)
  bpmMin: number;
  bpmMax: number;
  bpmDefault: number;
  wrongHalfTimeBpm: number;
  counting: string;
  keyPattern: string;
  structure: string[];
  presetKey: 'ripiao' | 'mambo' | 'bachata';
}

export const BASA_GENRE_RULES: BasaGenreRule[] = [
  {
    id: 'merengue_tipico',
    name: 'Merengue Típico / Perico Ripiao',
    timeSignature: '2/4',
    numerator: 2,
    denominatorPow: 2,
    bpmMin: 145,
    bpmMax: 172,
    bpmDefault: 145,
    wrongHalfTimeBpm: 72,
    counting: 'Negra = 1 pulso (1-2 | 1-2)',
    keyPattern: 'Tambora en tiempo 2, güira en semicorcheas constantes',
    structure: [
      'Paseo (acordeón solo)',
      'Merengue (verso cantado)',
      'Jaleo (coro + acordeón vs saxo)',
      'Cierre (redoble de tambora y corte en seco)',
    ],
    presetKey: 'ripiao',
  },
  {
    id: 'merengue_orquesta',
    name: 'Merengue de Orquesta / Mambo',
    timeSignature: '2/4',
    numerator: 2,
    denominatorPow: 2,
    bpmMin: 135,
    bpmMax: 145,
    bpmDefault: 140,
    wrongHalfTimeBpm: 70,
    counting: 'Negra = 1 pulso (NO contar a 70 BPM)',
    keyPattern: 'Tambora + conga + sección de metales L-C-R',
    structure: [
      'Intro de metales',
      'Cuerpo / Verso',
      'Mambo / Pregón de metales',
      'Cierre en seco con redoble',
    ],
    presetKey: 'mambo',
  },
  {
    id: 'merengue_pambiche',
    name: 'Merengue Pambiche',
    timeSignature: '2/4',
    numerator: 2,
    denominatorPow: 2,
    bpmMin: 124,
    bpmMax: 128,
    bpmDefault: 126,
    wrongHalfTimeBpm: 63,
    counting: 'Más lento y pesado, 2/4',
    keyPattern: 'Doble slap de tambora característico',
    structure: [
      'Intro / Paseo lento',
      'Verso Pambiche',
      'Jaleo cadencioso',
      'Cierre tradicional',
    ],
    presetKey: 'ripiao',
  },
  {
    id: 'bachata_tradicional',
    name: 'Bachata Tradicional',
    timeSignature: '4/4',
    numerator: 4,
    denominatorPow: 2,
    bpmMin: 126,
    bpmMax: 128,
    bpmDefault: 128,
    wrongHalfTimeBpm: 64,
    counting: '1-2-3-TAP, 5-6-7-TAP (NO contar a 64 BPM)',
    keyPattern: 'Bongó grave en 4 y 8, requinto limpio y segunda',
    structure: [
      'Derecho (estrofa)',
      'Majao (coro)',
      'Mambo (puente de requinto)',
      'Cierre suave',
    ],
    presetKey: 'bachata',
  },
  {
    id: 'bachata_moderna',
    name: 'Bachata Moderna / Urbana',
    timeSignature: '4/4',
    numerator: 4,
    denominatorPow: 2,
    bpmMin: 130,
    bpmMax: 134,
    bpmDefault: 132,
    wrongHalfTimeBpm: 66,
    counting: '4/4 moderno brillante',
    keyPattern: 'Requinto limpio + segunda rítmica + bajo corto',
    structure: [
      'Intro requinto limpio',
      'Derecho (verso moderno)',
      'Majao (coro con impacto)',
      'Mambo / Outro suave',
    ],
    presetKey: 'bachata',
  },
];

export function getBasaGenreRule(id: string): BasaGenreRule {
  return BASA_GENRE_RULES.find((r) => r.id === id) || BASA_GENRE_RULES[0];
}

// Guards against the #1 Dominican DAW mistake: counting Merengue at 70 BPM or Bachata at 64 BPM
export function fixHalfTimeBpm(genreId: string, bpm: number): { bpm: number; corrected: boolean; note: string } {
  const rule = getBasaGenreRule(genreId);
  const raw = Math.round(Number(bpm) || rule.bpmDefault);
  if (raw > 40 && raw < 96) {
    const doubled = raw * 2;
    const clamped = Math.max(rule.bpmMin, Math.min(rule.bpmMax, doubled));
    return {
      bpm: clamped,
      corrected: true,
      note: `Corregido de ${raw} BPM (medio tiempo) a ${clamped} BPM en compás ${rule.timeSignature}.`,
    };
  }
  const safe = Math.max(rule.bpmMin, Math.min(rule.bpmMax, raw));
  return { bpm: safe, corrected: safe !== raw, note: `Bloqueado a ${safe} BPM · ${rule.timeSignature}.` };
}

export interface InstrumentChainSpec {
  instrument: string;
  pan: string;
  eq: string;
  dynamicsAndFx: string;
  goldenNote: string;
}

export const BASA_INSTRUMENT_CHAINS: InstrumentChainSpec[] = [
  {
    instrument: '1. Güira',
    pan: 'Centro (0)',
    eq: 'High-pass 8 kHz · bajar -2 dB si choca con la voz',
    dynamicsAndFx: 'Compresión ligera (ratio 2:1)',
    goldenNote: 'Es el motor constante: no se tapa.',
  },
  {
    instrument: '2. Tambora',
    pan: 'Palo L/R 15–20% · Mano grave al centro',
    eq: 'High-pass 65 Hz · corte -3.2 dB en 300–400 Hz',
    dynamicsAndFx: 'Transiente firme sin sonido a caja',
    goldenNote: 'Grabar con músico dominicano real siempre que sea posible.',
  },
  {
    instrument: '3. Bajo',
    pan: 'Centro (mono < 120 Hz)',
    eq: 'Corte -3 dB en 250 Hz · realce +2.5 dB en 700 Hz–1 kHz',
    dynamicsAndFx: 'Corto, pegado a la tambora',
    goldenNote: 'Se entiende perfecto en bocinas pequeñas.',
  },
  {
    instrument: '4. Acordeón / Requinto',
    pan: 'Al frente (±18% L/R en estéreo)',
    eq: 'Brillante natural, limpiar graves < 160 Hz',
    dynamicsAndFx: 'Reverb corta; requinto limpio SIN distorsión',
    goldenNote: 'En bachata el requinto guía el sentimiento.',
  },
  {
    instrument: '5. Metales (Saxo / Trompeta / Trombón)',
    pan: 'En sección L · C · R',
    eq: 'Corte leve sub < 140 Hz',
    dynamicsAndFx: 'Poca sala · compresor Vari-Mu suave',
    goldenNote: 'Respuesta en bloque sin ahogar la voz.',
  },
  {
    instrument: '6. Voz Principal',
    pan: 'Centro (0)',
    eq: 'HP 85 Hz + EQ presencia + De-esser 6.5 kHz',
    dynamicsAndFx: 'Compresor FabFilter Pro-C 3 + Reverb Capitol Studios',
    goldenNote: 'La IA limpia y afina; el alma la pone el cantante.',
  },
];

export const BASA_MASTER_PROFILES = {
  streaming: {
    id: 'streaming' as const,
    label: 'Streaming Spotify / YouTube',
    lufs: -14,
    truePeak: -1.0,
    sampleRate: 48000,
    bitDepth: '24-bit WAV / MP3 320 kbps',
  },
  netflix_qc: {
    id: 'netflix_qc' as const,
    label: 'Video / Netflix QC (Dialog-Gated)',
    lufs: -27,
    truePeak: -2.0,
    sampleRate: 48000,
    bitDepth: '24-bit WAV / IMF 48kHz',
  },
};

export const BASA_NETFLIX_QC_SPEC = [
  { item: 'Cámara', standard: 'Mínimo 4K real: ARRI Alexa 35, RED V-Raptor 8K, Sony Venice 2, Blackmagic URSA Cine 12K' },
  { item: 'Codec / Bitrate', standard: 'RAW o ProRes 4444 XQ, mínimo 10-bit, 240 Mbit/s a 24fps' },
  { item: 'Frame Rate', standard: '24fps para cine / series (60fps solo deportes)' },
  { item: 'Color HDR', standard: 'Dolby Vision (master único que genera SDR, HDR10 y Dolby Vision) en DaVinci Resolve Studio' },
  { item: 'Audio Espacial', standard: 'Dolby Atmos 7.1.4 mínimo (objetos 3D, no estéreo con eco)' },
  { item: 'Entrega Master', standard: 'Paquete IMF (Interoperable Master Format) con video, audio, subtítulos y textless' },
  { item: 'Iluminación / Virtual', standard: 'LED alta CRI + producción virtual en Unreal Engine para fondos remotos' },
];

export const BASA_GLOBAL_TECH_COUNTRIES = [
  { country: '🇺🇸 USA · Hollywood', tech: 'Pro Tools Ultimate, Dolby Atmos 7.1.4, Dolby Vision, ARRI Alexa 35' },
  { country: '🇩🇪 Alemania · Berlín', tech: 'Steinberg Nuendo, mezcla cinematográfica, mastering WaveLab de precisión' },
  { country: '🇯🇵 Japón', tech: 'Sony Venice 2, cámaras 8K nativas, audio espacial de referencia' },
  { country: '🇰🇷 Corea del Sur', tech: 'Producción virtual LED (Virtual Production), mezcla vocal K-Pop milimétrica' },
  { country: '🇩🇴 Rep. Dominicana · Cibao', tech: 'El corazón: tambora real, güira real, acordeón real, requinto y voz humana' },
];

export function buildDawSessionTemplateTxt(genreId: string, projectTitle = 'Brindis de los Baldera'): string {
  const rule = getBasaGenreRule(genreId);
  const lines = [
    '========================================================================',
    `  BASA STUDIO — PLANTILLA OFICIAL PRO TOOLS / LOGIC PRO / DAVINCI`,
    '========================================================================',
    `Proyecto:          ${projectTitle}`,
    `Género:            ${rule.name}`,
    `Compás BLOQUEADO:  ${rule.timeSignature}`,
    `BPM BLOQUEADO:     ${rule.bpmDefault} BPM (rango correcto: ${rule.bpmMin}-${rule.bpmMax} BPM)`,
    `Cómo contar:       ${rule.counting}`,
    `ADVERTENCIA:       NUNCA programar a ${rule.wrongHalfTimeBpm} BPM (ese es el compás, no la negra).`,
    `Patrón clave:      ${rule.keyPattern}`,
    '',
    'ESTRUCTURA & MARCADORES:',
    ...rule.structure.map((st, i) => `  [M${i + 1}] Compás ${i * 16 + 1}: ${st}`),
    '',
    'PISTAS Y CADENA DE MEZCLA POR INSTRUMENTO (NO TODO PLANO):',
    ...BASA_INSTRUMENT_CHAINS.map(
      (ch) => `  • ${ch.instrument}\n      Pan: ${ch.pan}\n      EQ:  ${ch.eq}\n      FX:  ${ch.dynamicsAndFx}\n      Nota: ${ch.goldenNote}`
    ),
    '',
    'MASTERING & ENTREGA FINAL:',
    `  • Streaming (Spotify / YouTube):  -14 LUFS | True Peak -1.0 dBTP | WAV 48kHz/24-bit + MP3 320 kbps`,
    `  • Video / Netflix QC:             -27 LUFS dialog-gated | True Peak -2.0 dBTP | 48kHz/24-bit`,
    '',
    'CHECKLIST NETFLIX / APPLE TV+ QC:',
    ...BASA_NETFLIX_QC_SPEC.map((q) => `  [ ] ${q.item}: ${q.standard}`),
    '',
    'TECNOLOGÍA GLOBAL INTEGRADA:',
    ...BASA_GLOBAL_TECH_COUNTRIES.map((c) => `  • ${c.country}: ${c.tech}`),
    '',
    'REGLA BASA STUDIO:',
    '  La percusión dominicana se graba con músicos reales.',
    '  La IA solo se usa para limpiar, afinar y mezclar — nunca para inventar el groove.',
    '========================================================================',
  ];
  return lines.join('\n');
}

// Helper for Variable-Length Quantity in Standard MIDI Files
function writeVlq(value: number): number[] {
  let buffer = value & 0x7f;
  const out: number[] = [];
  while ((value >>= 7) > 0) {
    buffer <<= 8;
    buffer |= (value & 0x7f) | 0x80;
  }
  while (true) {
    out.push(buffer & 0xff);
    if (buffer & 0x80) buffer >>= 8;
    else break;
  }
  return out;
}

// Builds a REAL valid binary Standard MIDI File (.mid) with locked BPM, 2/4 or 4/4 Time Signature,
// and exact song-structure cue markers ready to drag straight into Pro Tools, Logic Pro, FL Studio, or Ableton!
export function buildLockedTempoMidiBuffer(genreId: string, bpmOverride?: number): Buffer {
  const rule = getBasaGenreRule(genreId);
  const { bpm } = fixHalfTimeBpm(genreId, bpmOverride ?? rule.bpmDefault);
  const ppq = 480;
  const microsecPerQuarter = Math.round(60000000 / bpm);
  const beatsPerBar = rule.numerator;

  const events: number[] = [];
  // Time Signature Meta Event (FF 58 04 nn dd cc bb)
  events.push(0x00, 0xff, 0x58, 0x04, rule.numerator, rule.denominatorPow, 24, 8);
  // Set Tempo Meta Event (FF 51 03 tt tt tt)
  events.push(
    0x00, 0xff, 0x51, 0x03,
    (microsecPerQuarter >> 16) & 0xff,
    (microsecPerQuarter >> 8) & 0xff,
    microsecPerQuarter & 0xff
  );
  // Track Name
  const trackName = Buffer.from(`BASA ${rule.name} ${bpm}BPM ${rule.timeSignature}`, 'utf-8');
  events.push(0x00, 0xff, 0x03, ...writeVlq(trackName.length), ...Array.from(trackName));

  // Structure markers spaced 16 bars apart on exact compás grid!
  const ticksPerSection = ppq * beatsPerBar * 16;
  rule.structure.forEach((label, idx) => {
    const delta = idx === 0 ? 0 : ticksPerSection;
    const textBytes = Buffer.from(label, 'utf-8');
    events.push(...writeVlq(delta), 0xff, 0x06, ...writeVlq(textBytes.length), ...Array.from(textBytes));
  });

  // End of Track
  events.push(0x00, 0xff, 0x2f, 0x00);

  const trackData = Buffer.from(events);
  const header = Buffer.alloc(14);
  header.write('MThd', 0);
  header.writeUInt32BE(6, 4);
  header.writeUInt16BE(0, 8); // Format 0 single conductor/tempo track
  header.writeUInt16BE(1, 10); // 1 track
  header.writeUInt16BE(ppq, 12);

  const trkHeader = Buffer.alloc(8);
  trkHeader.write('MTrk', 0);
  trkHeader.writeUInt32BE(trackData.length, 4);

  return Buffer.concat([header, trkHeader, trackData]);
}
