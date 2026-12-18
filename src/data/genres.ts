import { GenreInfo, LanguageOption, SynthPreset } from '../types';

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'es', label: 'Español (RD / Latino)', nativeName: 'Español', ttsLang: 'es-US', voiceStyle: 'Voz expresiva urbana y melódica en español' },
  { code: 'en', label: 'English (US / UK Global)', nativeName: 'English', ttsLang: 'en-US', voiceStyle: 'Smooth radio-ready English vocal delivery' },
  { code: 'fr', label: 'Français (France / Caribe)', nativeName: 'Français', ttsLang: 'fr-FR', voiceStyle: 'Voix mélodique et fluide en français' },
  { code: 'pt', label: 'Português (Brasil / Global)', nativeName: 'Português', ttsLang: 'pt-BR', voiceStyle: 'Vocal rítmico e envolvente em português' },
  { code: 'it', label: 'Italiano (Europa / Pop)', nativeName: 'Italiano', ttsLang: 'it-IT', voiceStyle: 'Voce melodica espressiva in italiano' },
  { code: 'de', label: 'Deutsch (Alemania / Club)', nativeName: 'Deutsch', ttsLang: 'de-DE', voiceStyle: 'Kraftvolle Studio-Gesangsstimme auf Deutsch' },
  { code: 'ja', label: '日本語 (J-Pop / Anime)', nativeName: '日本語', ttsLang: 'ja-JP', voiceStyle: 'Clear melodic Japanese studio vocals' },
  { code: 'ko', label: '한국어 (K-Pop / Global)', nativeName: '한국어', ttsLang: 'ko-KR', voiceStyle: 'Crisp modern K-Pop Korean vocals' },
  { code: 'ar', label: 'العربية (Árabe / Fusión)', nativeName: 'العربية', ttsLang: 'ar-XA', voiceStyle: 'Rich ornamental Arabic vocal delivery' },
];

export const GENEROS_RD: Record<string, GenreInfo> = {
  "Dembow Dominicano": {
    bpm: "120-135",
    base: "808 pesado, kick dembow, güira, tambora, flow callejero RD",
    prompt: "Dominican Dembow, 128 BPM, heavy 808, dembow riddim, guira, tambora, male RD flow, Los Frailes street energy",
    key: "F# Minor",
    category: "RD",
    preset: "dembow",
    description: "El sonido emblemático de los barrios de RD, bajo 808 demoledor y ritmo sincopado acelerado."
  },
  "Dembow Navidad + Perico Ripiao": {
    bpm: "125-140",
    base: "Dembow + merengue típico, acordeón, güira, tambora, campana navideña",
    prompt: "Dominican Dembow Christmas, perico ripiao accordion, guira, tambora, festive RD navidad, 130 BPM",
    key: "A Major",
    category: "RD",
    preset: "ripiao",
    description: "Fusión decembrina número uno: acordeón típico sabroso combinado con el bajo rulay del dembow."
  },
  "Perico Ripiao / Merengue Típico": {
    bpm: "140-160",
    base: "Acordeón, güira, tambora, marimba, típico Cibao",
    prompt: "Perico Ripiao tipico, accordion lead, guira, tambora, 150 BPM, Cibao Dominican folk",
    key: "D Major",
    category: "RD",
    preset: "ripiao",
    description: "La raíz campesina dominicana, repique furioso de tambora y destreza virtuosística de acordeón."
  },
  "Merengue Clásico": {
    bpm: "130-150",
    base: "Saxo, trompeta, tambora, güira, piano montuno",
    prompt: "Classic Dominican Merengue, brass section, tambora, guira, 140 BPM, danceable",
    key: "C Major",
    category: "RD",
    preset: "mambo",
    description: "Sección de metales dorados, tambora a golpe de maceta y güira de metal pulido."
  },
  "Merengue de Calle / Mambo": {
    bpm: "135-145",
    base: "Mambo callejero, sintetizadores, tambora electrónica",
    prompt: "Merengue de calle mambo, electronic synth, tambora, 138 BPM, urban RD",
    key: "G Minor",
    category: "RD",
    preset: "mambo",
    description: "Ritmo rápido urbano estilo Omega / El Sujeto, piano picado y campana agresiva."
  },
  "Bachata Tradicional": {
    bpm: "120-132",
    base: "Guitarra requinto, bongó, maracas, bajo, amargue",
    prompt: "Traditional Bachata, requinto guitar, bongo, maracas, romantic amargue, 126 BPM",
    key: "E Minor",
    category: "RD",
    preset: "bachata",
    description: "Puro amargue dominicano, requinto punteado con emoción y cadencia de barra o colmado."
  },
  "Bachata Moderna / Urbana": {
    bpm: "128-135",
    base: "Bachata + R&B + trap, guitarra eléctrica, 808 suave",
    prompt: "Modern Urban Bachata, R&B fusion, electric guitar, 808, 130 BPM, romantic",
    key: "B Minor",
    category: "RD",
    preset: "bachata",
    description: "Arreglos internacionales estilo Romeo y Prince Royce con sintetizadores sutiles."
  },
  "Bachata Navidad": {
    bpm: "125",
    base: "Bachata + villancicos, campana, requinto melancólico",
    prompt: "Bachata Christmas, villancico melody, guitar, bongo, festive RD",
    key: "G Major",
    category: "RD",
    preset: "bachata",
    description: "Nostalgia de fin de año, añoranza de la familia ausente y doble sueldo."
  },
  "Salsa Dominicana": {
    bpm: "170-190",
    base: "Congas, timbales, piano montuno, trompetas enérgicas",
    prompt: "Dominican Salsa, congas, timbales, piano montuno, brass, 180 BPM",
    key: "D Minor",
    category: "RD",
    preset: "salsa",
    description: "Salsa de golpe sabroso, coros picantes y piano montuno de alto nivel."
  },
  "Reggaeton RD": {
    bpm: "95-100",
    base: "Dembow beat + reggaeton, 808, dembow loop cadencioso",
    prompt: "Reggaeton RD, dembow loop, 95 BPM, urban Dominican flow",
    key: "A Minor",
    category: "RD",
    preset: "reggaeton",
    description: "El clásico beat de reggaetón con acento y jerga de Los Frailes."
  },
  "Trap Dominicano": {
    bpm: "140-150",
    base: "Trap 808, hi-hats rápidos, piano oscuro, flow RD",
    prompt: "Dominican Trap, 140 BPM, dark 808, fast hi-hats, RD trap flow",
    key: "C# Minor",
    category: "RD",
    preset: "trap_drill",
    description: "Crónica de calle pura, hi-hat rolls tripleteados y sub-graves profundos."
  },
  "Drill RD": {
    bpm: "140-145",
    base: "Drill UK + dembow, 808 deslizante con pitch bend",
    prompt: "RD Drill, sliding 808, dark drill, Dominican slang",
    key: "F Minor",
    category: "RD",
    preset: "trap_drill",
    description: "Bajo 808 que desliza sus octavas con letras crudas de la realidad urbana."
  },
  "Afrobeat RD / Afro-Dembow": {
    bpm: "105-115",
    base: "Afrobeat + dembow, log drum, percusión africana",
    prompt: "Afro-Dembow, afrobeat log drum, dembow, 110 BPM, dance",
    key: "G# Minor",
    category: "RD",
    preset: "afrobeat",
    description: "Fusión caliente de ritmos africanos Amapiano con la picardía de la güira dominicana."
  },
  "R&B Dominicano": {
    bpm: "80-95",
    base: "R&B suave, piano, guitarra, voz melódica RD",
    prompt: "Dominican R&B, smooth piano, 90 BPM, soulful RD vocals",
    key: "Eb Major",
    category: "RD",
    preset: "rnb_jazz",
    description: "Voz íntima y aterciopelada, armonías contemporáneas de neo-soul caribeño."
  },
  "Pop Urbano RD": {
    bpm: "100-110",
    base: "Pop + dembow suave, sintetizadores brillantes",
    prompt: "RD Urban Pop, bright synth, dembow light, 105 BPM, catchy",
    key: "F Major",
    category: "RD",
    preset: "pop_rock",
    description: "Ganchos comerciales radiales, guitarras funky y ritmo bailable apto para todo público."
  },
  "Gaga / Palo / Atabales": {
    bpm: "110-130",
    base: "Palos, atabales, tambores ancestrales, coro responsorial",
    prompt: "Dominican Palo Gaga, atabales drums, ancestral chant, 120 BPM",
    key: "D Minor",
    category: "RD",
    preset: "ripiao",
    description: "Herencia afrodominicana sagrada, percusión espiritual y cantos de cofradía."
  },
  "Son / Bolero RD": {
    bpm: "85-95",
    base: "Son cubano-dominicano, tres, maracas, bolero de serenata",
    prompt: "Dominican Son Bolero, tres guitar, maracas, romantic 90 BPM",
    key: "C Major",
    category: "RD",
    preset: "bachata",
    description: "El sabor del Club Nacional del Son de Manoguayabo y la serenata dominicana."
  },
  "Kizomba / Zouk RD": {
    bpm: "95-100",
    base: "Kizomba sensual, bajo suave, percusión envolvente",
    prompt: "Kizomba RD, sensual, 98 BPM, smooth bass",
    key: "Bb Minor",
    category: "RD",
    preset: "afrobeat",
    description: "Cadencia afro-caribeña para bailar pegado con armonías tropicales modernas."
  },
  "Kompa / Zouk": {
    bpm: "110-120",
    base: "Kompa haitiano-dominicano, guitarra, teclado arpegiado",
    prompt: "Kompa Zouk, guitar, keyboard, 115 BPM, Caribbean",
    key: "Ab Major",
    category: "RD",
    preset: "afrobeat",
    description: "Puente musical caribeño entre Quisqueya y las Antillas con guitarra rítmica incansable."
  },
  "Jazz Latino RD": {
    bpm: "90-120",
    base: "Jazz + merengue, saxo, piano jazz, tambora suave",
    prompt: "Latin Jazz RD, sax, piano, tambora soft, 110 BPM",
    key: "Eb Minor",
    category: "RD",
    preset: "rnb_jazz",
    description: "Sofisticación armónica fusionada con el pulso tradicional de la tambora dominicana."
  },
  "Dembow Romántico": {
    bpm: "110-120",
    base: "Dembow suave + bachata, piano, voz melódica enamorada",
    prompt: "Romantic Dembow, soft 808, piano, melodic RD love",
    key: "Db Major",
    category: "RD",
    preset: "dembow",
    description: "Letras dedicadas al amor de barrio con beat bailable sin perder la ternura."
  },
  "Dembow Rulay / Bellaco": {
    bpm: "130-140",
    base: "Dembow bellaco, 808 agresivo, flow rulay de discoteca",
    prompt: "Rulay Dembow bellaco, aggressive 808, 135 BPM, street RD",
    key: "G Minor",
    category: "RD",
    preset: "dembow",
    description: "Intensidad máxima para discoteca o car wash en Los Frailes, coro corto e hipnótico."
  },
  "Villancico RD / Aguinaldo": {
    bpm: "120",
    base: "Aguinaldo, tambora, güira, coro navideño dominicano",
    prompt: "Dominican Aguinaldo Villancico, tambora, guira, choir, Christmas",
    key: "G Major",
    category: "RD",
    preset: "ripiao",
    description: "Alegría tradicional del jengibre, chocolate caliente y parrandas de puerta en puerta."
  },
};

export const GENEROS_MUNDIALES: Record<string, GenreInfo> = {
  "Pop Internacional": {
    bpm: "115-124",
    base: "Batería pop, bajo eléctrico, sintetizador brillante, guitarra rítmica",
    prompt: "Modern International Pop, polished drums, electric bass, bright synths, radio hook, 118 BPM",
    key: "C Major",
    category: "Mundial",
    preset: "pop_rock",
    description: "Producción radial global con ganchos melódicos limpios y bajos coordinados."
  },
  "R&B / Neo-Soul Global": {
    bpm: "84-96",
    base: "Rhodes 7th chords, bajo profundo, snare suave, groove R&B",
    prompt: "Smooth Global R&B Neo-Soul, lush Rhodes piano chords, deep bassline, crisp pocket groove, 88 BPM",
    key: "Eb Major",
    category: "Mundial",
    preset: "rnb_jazz",
    description: "Armonías cálidas de teclado eléctrico Rhodes y percusión con cadencia soul."
  },
  "Hip-Hop / Trap Global": {
    bpm: "136-148",
    base: "808 afinado en tono, hi-hats en tresillo, piano oscuro, clap seco",
    prompt: "Global Trap Hip-Hop, tuned heavy 808 bass, rolling hi-hats, dark cinematic piano, 140 BPM",
    key: "C# Minor",
    category: "Mundial",
    preset: "trap_drill",
    description: "Producción urbana de alto impacto con 808 afinado armónicamente a los acordes."
  },
  "Reggaeton Internacional": {
    bpm: "92-98",
    base: "Kick dembow pesado, snare reggaetón, plucks sintéticos, bajo sub",
    prompt: "International Reggaeton, punchy dembow beat, warm sub bass, melodic synth plucks, 94 BPM",
    key: "A Minor",
    category: "Mundial",
    preset: "reggaeton",
    description: "Sonido comercial mundial para clubes y plataformas en cualquier idioma."
  },
  "Afrobeats / Amapiano": {
    bpm: "105-116",
    base: "Log drum afrobeats, shakers vivos, rimshot, guitarra cálida",
    prompt: "Global Afrobeats Amapiano, resonant log drum bass, crisp shakers, warm guitar plucks, 108 BPM",
    key: "G# Minor",
    category: "Mundial",
    preset: "afrobeat",
    description: "Ritmo internacional de África para el mundo con log drum y guitarras envolventes."
  },
  "Rock / Pop-Rock": {
    bpm: "120-132",
    base: "Batería acústica potente, bajo driving, guitarras armónicas, riff",
    prompt: "Arena Pop Rock, driving live drums, electric guitars, warm bassline, anthem chorus, 124 BPM",
    key: "E Minor",
    category: "Mundial",
    preset: "pop_rock",
    description: "Energía de banda en vivo con guitarra rítmica y batería de estadio."
  },
  "Jazz / Lo-Fi Chill": {
    bpm: "80-92",
    base: "Acordes de 7ma, bajo caminante, batería lo-fi suave, flauta",
    prompt: "Warm Jazz Lo-Fi Chill, 7th chord electric piano, soft brushed drums, upright bass, 84 BPM",
    key: "F Major",
    category: "Mundial",
    preset: "rnb_jazz",
    description: "Ideal para estudio, cine nocturno y narración relajada con acordes jazz."
  },
  "Country / Folk Acústico": {
    bpm: "100-112",
    base: "Guitarra acústica arpegiada, bajo folk, caja limpia, melodía cálida",
    prompt: "Modern Acoustic Country Folk, fingerpicked acoustic guitar, warm bass, storytelling vocals, 104 BPM",
    key: "G Major",
    category: "Mundial",
    preset: "bachata",
    description: "Narrativa acústica con guitarra arpegiada limpia y acompañamiento cálido."
  },
  "EDM / House Club": {
    bpm: "124-128",
    base: "Four-on-the-floor kick, bajo sidechain, supersaw, clap house",
    prompt: "Melodic Dance House EDM, four-on-the-floor kick, pumping bass, bright synth leads, 126 BPM",
    key: "D Minor",
    category: "Mundial",
    preset: "mambo",
    description: "Pulso de festival internacional con sintetizadores brillantes y bajos firmes."
  },
  "K-Pop / Dance Pop": {
    bpm: "120-130",
    base: "Kick punchy, bajo funky synth, acordes brillantes, plucks modernos",
    prompt: "Modern K-Pop Dance, tight punchy drums, funky synth bass, shimmering chords, dynamic chorus, 125 BPM",
    key: "F# Minor",
    category: "Mundial",
    preset: "pop_rock",
    description: "Producción pop coreana/global de alta precisión y transiciones dinámicas."
  },
  "Chanson Française / Balada": {
    bpm: "90-104",
    base: "Piano expresivo, acordeón suave, contrabajo, batería escobilla",
    prompt: "French Chanson Pop Ballad, expressive grand piano, warm upright bass, poetic vocal melody, 96 BPM",
    key: "Bb Major",
    category: "Mundial",
    preset: "rnb_jazz",
    description: "Estilo europeo elegante centrado en melodía, piano y letra poética."
  },
  "Cine Orquestal / Épico": {
    bpm: "86-100",
    base: "Cuerdas sinfónicas, timbales, trompas, arpa/piano cinematográfico",
    prompt: "Cinematic Orchestral Score, lush symphonic strings, deep timpani drums, brass swells, 92 BPM",
    key: "D Minor",
    category: "Mundial",
    preset: "orchestral",
    description: "Banda sonora de película estilo Hollywood/Netflix con cuerdas coordinadas."
  },
};

export const ALL_GENRES: Record<string, GenreInfo> = {
  ...GENEROS_RD,
  ...GENEROS_MUNDIALES,
};

export function inferPresetFromGenre(genreName: string): SynthPreset {
  const found = ALL_GENRES[genreName]?.preset;
  if (found) return found;
  const g = genreName.toLowerCase();
  if (g.includes('bachata') || g.includes('bolero') || g.includes('country') || g.includes('flamenco')) return 'bachata';
  if (g.includes('ripiao') || g.includes('palo') || g.includes('villancico')) return 'ripiao';
  if (g.includes('salsa')) return 'salsa';
  if (g.includes('reggaeton')) return 'reggaeton';
  if (g.includes('trap') || g.includes('drill') || g.includes('hip')) return 'trap_drill';
  if (g.includes('afro') || g.includes('kizomba') || g.includes('kompa')) return 'afrobeat';
  if (g.includes('r&b') || g.includes('jazz') || g.includes('chanson') || g.includes('lofi')) return 'rnb_jazz';
  if (g.includes('orquest') || g.includes('clásic') || g.includes('cine')) return 'orchestral';
  if (g.includes('pop') || g.includes('rock') || g.includes('k-pop')) return 'pop_rock';
  if (g.includes('mambo') || g.includes('merengue') || g.includes('edm') || g.includes('house')) return 'mambo';
  return 'dembow';
}

export const STATIONS = [
  {
    id: "dembow",
    name: "Dembow Dominicano 24/7",
    genre: "Dembow Dominicano",
    url: "https://stream.zeno.fm/f3wvbbqmdg8uv",
    description: "Bajo 808 al máximo volumen, calle pura desde Los Frailes",
    listeners: 580,
    featuredTrack: "El Forense - Flow Los Frailes"
  },
  {
    id: "navidad",
    name: "Ripiao Navideño & Típico",
    genre: "Dembow Navidad + Perico Ripiao",
    url: "https://stream.zeno.fm/54h0u1p1208uv",
    description: "Acordeón, doble sueldo, lechón asado y fiesta dominicana",
    listeners: 430,
    featuredTrack: "Lic. Pedro Baldera - Se Acerca el Doble"
  },
  {
    id: "bachata",
    name: "Bachata Amargue & Clásicos",
    genre: "Bachata Tradicional",
    url: "https://stream.zeno.fm/f3wvbbqmdg8uv",
    description: "Requinto, despecho de barra y sentimiento de colmado",
    listeners: 310,
    featuredTrack: "El Forense - La Vecina Rulay"
  },
  {
    id: "merengue",
    name: "Merengue Clásico & Mambo",
    genre: "Merengue Clásico",
    url: "https://stream.zeno.fm/54h0u1p1208uv",
    description: "Tambora, güira y metales dorados sin interrupción",
    listeners: 290,
    featuredTrack: "Crew 4 IA - Tambora de Oro"
  }
];

export const PARRILLA_SCHEDULE = [
  { hora: "00:00 - 04:00", bloque: "Dembow Trasnoche Rulay & Bellaco", dj: "El Forense Live", estado: "Trasnoche Activo" },
  { hora: "04:00 - 07:00", bloque: "Aguinaldo & Mañanero Dominicano", dj: "Parranda Los Frailes", estado: "Amanecer RD" },
  { hora: "07:00 - 11:00", bloque: "Merengue Mañanero & Noticias Urbanas", dj: "Lic. Pedro Baldera", estado: "Alta Sintonía" },
  { hora: "11:00 - 14:00", bloque: "Bachata Mediodía Amargue & Sazón", dj: "Cabina Basa Central", estado: "Comida & Coro" },
  { hora: "14:00 - 17:00", bloque: "Perico Ripiao Tarde & Típico Cibao", dj: "Maestro Acordeón", estado: "Tarde Dominicana" },
  { hora: "17:00 - 20:00", bloque: "Dembow Navidad + Perico Ripiao Fusión", dj: "Lic. Pedro Baldera x El Forense", estado: "HORA ESTRELLA 🔥" },
  { hora: "20:00 - 22:00", bloque: "Crew 4 IA - Estrenos en Cadena & Batalla", dj: "IA Studio Producer", estado: "Estrenos Exclusivos" },
  { hora: "22:00 - 24:00", bloque: "Urban Flow Los Frailes Underground", dj: "DJ Los Frailes 24/7", estado: "Pista Caliente" },
];
