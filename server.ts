import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { renderNarratedMp4 } from './utils/ffmpegRenderer';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

app.use(express.json({ limit: '50mb' }));

// Initialize server-side Gemini clients
const apiKey = process.env.GEMINI_API_KEY || '';
const ai = apiKey
  ? new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// Dedicated v1beta client for TTS models (gemini-3.8-flash-lite-tts / gemini-3.8-flash-tts)
const audioAi = apiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

// Dedicated v1beta client with 300s timeout for Lyria 4 / 3.5 / 3 Clip Interactions API
const mediaBetaAi = apiKey
  ? new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        timeout: 300_000,
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

export type ServerSynthPreset =
  | 'dembow'
  | 'ripiao'
  | 'mambo'
  | 'bachata'
  | 'salsa'
  | 'reggaeton'
  | 'trap_drill'
  | 'afrobeat'
  | 'rnb_jazz'
  | 'pop_rock'
  | 'orchestral';

// Genres definition for Dominican Republic & Worldwide production
export const GENEROS_RD: Record<string, { bpm: string; base: string; prompt: string; key: string; preset: ServerSynthPreset }> = {
  "Dembow Dominicano": {
    bpm: "120-135",
    base: "808 pesado, kick dembow, güira, tambora, flow callejero RD",
    prompt: "Dominican Dembow, 128 BPM, heavy 808, dembow riddim, guira, tambora, male RD flow, Los Frailes street energy",
    key: "F# Minor",
    preset: "dembow",
  },
  "Dembow Navidad + Perico Ripiao": {
    bpm: "125-140",
    base: "Dembow + merengue típico, acordeón, güira, tambora, campana navideña",
    prompt: "Dominican Dembow Christmas, perico ripiao accordion, guira, tambora, festive RD navidad, 130 BPM",
    key: "A Major",
    preset: "ripiao",
  },
  "Perico Ripiao / Merengue Típico": {
    bpm: "140-160",
    base: "Acordeón, güira, tambora, marimba, típico Cibao",
    prompt: "Perico Ripiao tipico, accordion lead, guira, tambora, 150 BPM, Cibao Dominican folk",
    key: "D Major",
    preset: "ripiao",
  },
  "Merengue Clásico": {
    bpm: "130-150",
    base: "Saxo, trompeta, tambora, güira, piano",
    prompt: "Classic Dominican Merengue, brass section, tambora, guira, 140 BPM, danceable",
    key: "C Major",
    preset: "mambo",
  },
  "Merengue de Calle / Mambo": {
    bpm: "135-145",
    base: "Mambo callejero, sintetizadores, tambora electrónica",
    prompt: "Merengue de calle mambo, electronic synth, tambora, 138 BPM, urban RD",
    key: "G Minor",
    preset: "mambo",
  },
  "Bachata Tradicional": {
    bpm: "120-132",
    base: "Guitarra requinto, bongó, maracas, bajo, amargue",
    prompt: "Traditional Bachata, requinto guitar, bongo, maracas, romantic amargue, 126 BPM",
    key: "E Minor",
    preset: "bachata",
  },
  "Bachata Moderna / Urbana": {
    bpm: "128-135",
    base: "Bachata + R&B + trap, guitarra eléctrica, 808 suave",
    prompt: "Modern Urban Bachata, R&B fusion, electric guitar, 808, 130 BPM, romantic",
    key: "B Minor",
    preset: "bachata",
  },
  "Bachata Navidad": {
    bpm: "125",
    base: "Bachata + villancicos, campana, guitarra",
    prompt: "Bachata Christmas, villancico melody, guitar, bongo, festive RD",
    key: "G Major",
    preset: "bachata",
  },
  "Salsa Dominicana": {
    bpm: "170-190",
    base: "Congas, timbales, piano montuno, trompetas",
    prompt: "Dominican Salsa, congas, timbales, piano montuno, brass, 180 BPM",
    key: "D Minor",
    preset: "salsa",
  },
  "Reggaeton RD": {
    bpm: "95-100",
    base: "Dembow beat + reggaeton, 808, dembow loop",
    prompt: "Reggaeton RD, dembow loop, 95 BPM, urban Dominican flow",
    key: "A Minor",
    preset: "reggaeton",
  },
  "Trap Dominicano": {
    bpm: "140-150",
    base: "Trap 808, hi-hats rápidos, piano oscuro, flow RD",
    prompt: "Dominican Trap, 140 BPM, dark 808, fast hi-hats, RD trap flow",
    key: "C# Minor",
    preset: "trap_drill",
  },
  "Drill RD": {
    bpm: "140-145",
    base: "Drill UK + dembow, 808 deslizante",
    prompt: "RD Drill, sliding 808, dark drill, Dominican slang",
    key: "F Minor",
    preset: "trap_drill",
  },
  "Afrobeat RD / Afro-Dembow": {
    bpm: "105-115",
    base: "Afrobeat + dembow, log drum, percusión africana",
    prompt: "Afro-Dembow, afrobeat log drum, dembow, 110 BPM, dance",
    key: "G# Minor",
    preset: "afrobeat",
  },
  "R&B Dominicano": {
    bpm: "80-95",
    base: "R&B suave, piano, guitarra, voz melódica RD",
    prompt: "Dominican R&B, smooth piano, 90 BPM, soulful RD vocals",
    key: "Eb Major",
    preset: "rnb_jazz",
  },
  "Pop Urbano RD": {
    bpm: "100-110",
    base: "Pop + dembow suave, sintetizadores brillantes",
    prompt: "RD Urban Pop, bright synth, dembow light, 105 BPM, catchy",
    key: "F Major",
    preset: "pop_rock",
  },
  "Gaga / Palo / Atabales": {
    bpm: "110-130",
    base: "Palos, atabales, tambores ancestrales, coro",
    prompt: "Dominican Palo Gaga, atabales drums, ancestral chant, 120 BPM",
    key: "D Minor",
    preset: "ripiao",
  },
  "Son / Bolero RD": {
    bpm: "85-95",
    base: "Son cubano-dominicano, tres, maracas, bolero",
    prompt: "Dominican Son Bolero, tres guitar, maracas, romantic 90 BPM",
    key: "C Major",
    preset: "bachata",
  },
  "Kizomba / Zouk RD": {
    bpm: "95-100",
    base: "Kizomba sensual, bajo suave, percusión",
    prompt: "Kizomba RD, sensual, 98 BPM, smooth bass",
    key: "Bb Minor",
    preset: "afrobeat",
  },
  "Kompa / Zouk": {
    bpm: "110-120",
    base: "Kompa haitiano-dominicano, guitarra, teclado",
    prompt: "Kompa Zouk, guitar, keyboard, 115 BPM, Caribbean",
    key: "Ab Major",
    preset: "afrobeat",
  },
  "Jazz Latino RD": {
    bpm: "90-120",
    base: "Jazz + merengue, saxo, piano, tambora suave",
    prompt: "Latin Jazz RD, sax, piano, tambora soft, 110 BPM",
    key: "Eb Minor",
    preset: "rnb_jazz",
  },
  "Dembow Romántico": {
    bpm: "110-120",
    base: "Dembow suave + bachata, piano, voz melódica",
    prompt: "Romantic Dembow, soft 808, piano, melodic RD love",
    key: "Db Major",
    preset: "dembow",
  },
  "Dembow Rulay / Bellaco": {
    bpm: "130-140",
    base: "Dembow bellaco, 808 agresivo, flow rulay",
    prompt: "Rulay Dembow bellaco, aggressive 808, 135 BPM, street RD",
    key: "G Minor",
    preset: "dembow",
  },
  "Villancico RD / Aguinaldo": {
    bpm: "120",
    base: "Aguinaldo, tambora, güira, coro navideño",
    prompt: "Dominican Aguinaldo Villancico, tambora, guira, choir, Christmas",
    key: "G Major",
    preset: "ripiao",
  },
};

export const GENEROS_MUNDIALES: Record<string, { bpm: string; base: string; prompt: string; key: string; preset: ServerSynthPreset }> = {
  "Pop Internacional": {
    bpm: "115-124",
    base: "Batería pop, bajo eléctrico, sintetizador brillante, guitarra rítmica",
    prompt: "Modern International Pop, polished drums, electric bass, bright synths, radio hook, 118 BPM",
    key: "C Major",
    preset: "pop_rock",
  },
  "R&B / Neo-Soul Global": {
    bpm: "84-96",
    base: "Rhodes 7th chords, bajo profundo, snare suave, groove R&B",
    prompt: "Smooth Global R&B Neo-Soul, lush Rhodes piano chords, deep bassline, crisp pocket groove, 88 BPM",
    key: "Eb Major",
    preset: "rnb_jazz",
  },
  "Hip-Hop / Trap Global": {
    bpm: "136-148",
    base: "808 afinado en tono, hi-hats rápidos, piano oscuro, clap seco",
    prompt: "Global Trap Hip-Hop, tuned heavy 808 bass, rolling hi-hats, dark cinematic piano, 140 BPM",
    key: "C# Minor",
    preset: "trap_drill",
  },
  "Reggaeton Internacional": {
    bpm: "92-98",
    base: "Kick dembow pesado, snare reggaetón, plucks sintéticos, bajo sub",
    prompt: "International Reggaeton, punchy dembow beat, warm sub bass, melodic synth plucks, 94 BPM",
    key: "A Minor",
    preset: "reggaeton",
  },
  "Afrobeats / Amapiano": {
    bpm: "105-116",
    base: "Log drum afrobeats, shakers vivos, rimshot, guitarra cálida",
    prompt: "Global Afrobeats Amapiano, resonant log drum bass, crisp shakers, warm guitar plucks, 108 BPM",
    key: "G# Minor",
    preset: "afrobeat",
  },
  "Rock / Pop-Rock": {
    bpm: "120-132",
    base: "Batería acústica potente, bajo driving, guitarras armónicas, riff",
    prompt: "Arena Pop Rock, driving live drums, electric guitars, warm bassline, anthem chorus, 124 BPM",
    key: "E Minor",
    preset: "pop_rock",
  },
  "Jazz / Lo-Fi Chill": {
    bpm: "80-92",
    base: "Acordes de 7ma, bajo caminante, batería lo-fi suave, flauta",
    prompt: "Warm Jazz Lo-Fi Chill, 7th chord electric piano, soft brushed drums, upright bass, 84 BPM",
    key: "F Major",
    preset: "rnb_jazz",
  },
  "Country / Folk Acústico": {
    bpm: "100-112",
    base: "Guitarra acústica arpegiada, bajo folk, caja limpia, melodía cálida",
    prompt: "Modern Acoustic Country Folk, fingerpicked acoustic guitar, warm bass, storytelling vocals, 104 BPM",
    key: "G Major",
    preset: "bachata",
  },
  "EDM / House Club": {
    bpm: "124-128",
    base: "Four-on-the-floor kick, bajo sidechain, supersaw, clap house",
    prompt: "Melodic Dance House EDM, four-on-the-floor kick, pumping bass, bright synth leads, 126 BPM",
    key: "D Minor",
    preset: "mambo",
  },
  "K-Pop / Dance Pop": {
    bpm: "120-130",
    base: "Kick punchy, bajo funky synth, acordes brillantes, plucks modernos",
    prompt: "Modern K-Pop Dance, tight punchy drums, funky synth bass, shimmering chords, dynamic chorus, 125 BPM",
    key: "F# Minor",
    preset: "pop_rock",
  },
  "Chanson Française / Balada": {
    bpm: "90-104",
    base: "Piano expresivo, acordeón suave, contrabajo, batería escobilla",
    prompt: "French Chanson Pop Ballad, expressive grand piano, warm upright bass, poetic vocal melody, 96 BPM",
    key: "Bb Major",
    preset: "rnb_jazz",
  },
  "Cine Orquestal / Épico": {
    bpm: "86-100",
    base: "Cuerdas sinfónicas, timbales, trompas, arpa/piano cinematográfico",
    prompt: "Cinematic Orchestral Score, lush symphonic strings, deep timpani drums, brass swells, 92 BPM",
    key: "D Minor",
    preset: "orchestral",
  },
};

export const ALL_GENRES: Record<string, { bpm: string; base: string; prompt: string; key: string; preset: ServerSynthPreset }> = {
  ...GENEROS_RD,
  ...GENEROS_MUNDIALES,
};

const LANGUAGE_META: Record<string, { name: string; ttsLang: string; defaultIntro: (artist: string, genre: string) => string }> = {
  es: {
    name: 'Español',
    ttsLang: 'es-US',
    defaultIntro: (artist, genre) => `¡Estreno mundial en BASA V11 ULTRA! Suena ahora lo nuevo de ${artist} al ritmo de ${genre}.`,
  },
  en: {
    name: 'English',
    ttsLang: 'en-US',
    defaultIntro: (artist, genre) => `World premiere on BASA V11 ULTRA! Now playing ${artist} with a fresh ${genre} groove.`,
  },
  fr: {
    name: 'Français',
    ttsLang: 'fr-FR',
    defaultIntro: (artist, genre) => `Première mondiale sur BASA V11 ULTRA ! Découvrez le nouveau titre de ${artist} en style ${genre}.`,
  },
  pt: {
    name: 'Português',
    ttsLang: 'pt-BR',
    defaultIntro: (artist, genre) => `Estreia mundial na BASA V11 ULTRA! Tocando agora ${artist} no ritmo de ${genre}.`,
  },
  it: {
    name: 'Italiano',
    ttsLang: 'it-IT',
    defaultIntro: (artist, genre) => `Anteprima mondiale su BASA V11 ULTRA! Ora in onda ${artist} con il sound ${genre}.`,
  },
  de: {
    name: 'Deutsch',
    ttsLang: 'de-DE',
    defaultIntro: (artist, genre) => `Weltpremiere bei BASA V11 ULTRA! Jetzt läuft der neue Sound von ${artist} im ${genre}-Stil.`,
  },
  ja: {
    name: '日本語 (Japanese)',
    ttsLang: 'ja-JP',
    defaultIntro: (artist, genre) => `BASA V11 ULTRA ワールドプレミア！${artist} の最新 ${genre} トラックをお届けします。`,
  },
  ko: {
    name: '한국어 (Korean)',
    ttsLang: 'ko-KR',
    defaultIntro: (artist, genre) => `BASA V11 ULTRA 월드 프리미어! ${artist}의 새로운 ${genre} 사운드를 지금 감상하세요.`,
  },
  ar: {
    name: 'العربية (Arabic)',
    ttsLang: 'ar-XA',
    defaultIntro: (artist, genre) => `عرض حصري عالمي على BASA V11 ULTRA! استمعوا الآن إلى ${artist} بإيقاع ${genre}.`,
  },
};

function buildFreeMultilangLyrics(language: string, genero: string, idea: string, protagonista: string, lugar: string): { titulo: string; letra: string } {
  const safeIdea = idea.trim() || 'Night lights, passion and rhythm across the city';
  const shortGenre = genero.split('/')[0].trim();

  if (language === 'en') {
    return {
      titulo: `GOLDEN NIGHTS (${shortGenre.toUpperCase()})`,
      letra: `[Intro - ${genero} · English Edition]\n(BASA V11 ULTRA · ${protagonista})\nFrom ${lugar} straight to the world tonight...\n\n[Verse 1]\nNeon lights are glowing as the rhythm starts to rise,\n${safeIdea},\nEvery chord is speaking truth beneath the open skies,\nFeel the bassline breathing life into the night.\n\n[Chorus - Radio Hook]\nTurn the music louder, let the whole world sing along,\n${protagonista} bringing fire in this ${shortGenre} song!\nDoesn't matter where you're from, tonight we move as one,\nDancing till the morning light, until the night is gone.\n\n[Bridge]\nGuitar and percussion locked in timeless harmony,\nPure emotion flowing through the melody.\n\n[Outro]\nBASA AUDIO VISUAL V11 ULTRA · Global Master Edition.`,
    };
  }
  if (language === 'fr') {
    return {
      titulo: `NUITS D'OR (${shortGenre.toUpperCase()})`,
      letra: `[Intro - ${genero} · Édition Française]\n(BASA V11 ULTRA · ${protagonista})\nDe ${lugar} jusqu'au bout du monde...\n\n[Couplet 1]\nLes lumières s'allument quand le rythme prend vie,\n${safeIdea},\nSous le ciel étoilé la mélodie nous unit,\nChaque note résonne au cœur de la nuit.\n\n[Refrain]\nMonte le son, que tout le monde chante en chœur,\n${protagonista} fait vibrer la piste avec ferveur !\nUn rythme universel, une flamme qui ne s'éteint pas,\nDanse jusqu'à l'aube sur ce ${shortGenre} plein d'éclat.\n\n[Outro]\nBASA AUDIO VISUAL V11 ULTRA · Master International.`,
    };
  }
  if (language === 'pt') {
    return {
      titulo: `NOITE DE OURO (${shortGenre.toUpperCase()})`,
      letra: `[Intro - ${genero} · Edição Português]\n(BASA V11 ULTRA · ${protagonista})\nDe ${lugar} para o mundo inteiro...\n\n[Verso 1]\nO grave bate forte e acende o coração,\n${safeIdea},\nCada acorde traz magia e pura emoção,\nSente o swing perfeito dessa nova vibração.\n\n[Refrão]\nAumenta o som que a festa vai começar,\n${protagonista} chegou pra conquistar!\nDe corpo e alma na batida do ${shortGenre},\nAté o sol nascer ninguém vai parar.\n\n[Outro]\nBASA AUDIO VISUAL V11 ULTRA · Edição Global.`,
    };
  }
  if (language === 'it') {
    return {
      titulo: `NOTTE D'ORO (${shortGenre.toUpperCase()})`,
      letra: `[Intro - ${genero}]\n(BASA V11 ULTRA · ${protagonista})\n\n[Strofa 1]\nSotto le stelle il ritmo ci fa volare,\n${safeIdea},\nOgni nota ci porta lontano sul mare,\nCon questo suono che non si può fermare.\n\n[Ritornello]\nAlza il volume, canta insieme a noi,\n${protagonista} accende i sogni tuoi!\n\n[Outro]\nBASA AUDIO VISUAL V11 ULTRA · Global Edition.`,
    };
  }
  if (language === 'de') {
    return {
      titulo: `GOLDENE NACHT (${shortGenre.toUpperCase()})`,
      letra: `[Intro - ${genero}]\n(BASA V11 ULTRA · ${protagonista})\n\n[Strophe 1]\nDie Lichter glänzen, der Bass setzt ein,\n${safeIdea},\nDieser Rhythmus lässt uns nicht allein.\n\n[Refrain]\nDreh die Musik laut bis in die Nacht,\n${protagonista} hat den Welt-Sound gebracht!\n\n[Outro]\nBASA AUDIO VISUAL V11 ULTRA · Studio Master.`,
    };
  }
  if (language === 'ja') {
    return {
      titulo: `GOLDEN GROOVE (${shortGenre.toUpperCase()})`,
      letra: `[Intro - ${genero}]\n(BASA V11 ULTRA · ${protagonista})\n\n[Verse 1]\n街の明かりがリズムに合わせて光る\n${safeIdea}\n心揺らすメロディ 今夜鳴り響く\n\n[Chorus]\n音を上げて 世界中が踊りだす\n${protagonista} 奏でる ${shortGenre} の輝き\n\n[Outro]\nBASA AUDIO VISUAL V11 ULTRA · Global Studio.`,
    };
  }
  if (language === 'ko') {
    return {
      titulo: `GOLDEN WAVE (${shortGenre.toUpperCase()})`,
      letra: `[Intro - ${genero}]\n(BASA V11 ULTRA · ${protagonista})\n\n[Verse 1]\n밤하늘 아래 리듬이 번져가\n${safeIdea}\n심장을 울리는 멜로디 지금 시작해\n\n[Chorus]\n볼륨을 높여 모두가 하나 되는 밤\n${protagonista} 의 ${shortGenre} 스테이지!\n\n[Outro]\nBASA AUDIO VISUAL V11 ULTRA · Global Edition.`,
    };
  }
  if (language === 'ar') {
    return {
      titulo: `LAYALI AL-NOOR (${shortGenre.toUpperCase()})`,
      letra: `[Intro - ${genero}]\n(BASA V11 ULTRA · ${protagonista})\n\n[Verse 1]\nتحت أضواء المدينة يبدأ الإيقاع بالنبض\n${safeIdea}\nلحنٌ عالمي يجمع القلوب في كل مكان\n\n[Chorus]\nارفع الصوت وغنِّ معنا هذه الليلة\n${protagonista} يبدع في عالم ${shortGenre}!\n\n[Outro]\nBASA AUDIO VISUAL V11 ULTRA · Global Master.`,
    };
  }

  return {
    titulo: `FLOW ${shortGenre.toUpperCase()} (${lugar.split(',')[0].toUpperCase()})`,
    letra: `[Intro - ${genero}]\n(BASA V11 ULTRA · ${protagonista})\nDesde ${lugar} pal mundo entero...\n\n[Verso 1]\n${safeIdea}\nEl ritmo retumba, cada instrumento suena fino,\nLa calle encendía trazando el camino.\n\n[Coro - Pegajoso]\n¡Sube el volumen, llegó el vacilón!\n${protagonista} marcando el son.\n¡Que tiemble la pista en toda la nación!\n\n[Outro]\nBASA AUDIO VISUAL V11 ULTRA · ${lugar} 🇩🇴`,
  };
}

// Persistent JSON Database path
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'basa_db.json');

interface DbSchema {
  catalog: any[];
  channel: any[];
  autonomousLog: any[];
  factoryState: {
    active: boolean;
    autoRotateTopic: boolean;
    autoPublishToChannel: boolean;
    intervalSec: number;
    multiplier: number;
    generoFocus: string;
    currentTrend: string;
    currentTemaBase: string;
    totalProduced: number;
    cycleCount: number;
    lastCycleAt: string;
    trends: any[];
    queue: any[];
  };
}

const DEFAULT_CATALOG = [
  {
    id: "track-1",
    ranking: 1,
    titulo: "SE ACERCA EL DOBLE",
    genero: "Dembow Navidad + Perico Ripiao",
    protagonista: "Lic. Pedro Baldera x El Forense",
    lugar: "Los Frailes, Santo Domingo Este",
    bpm: "132 BPM",
    reproducciones: 128400,
    likes: 15900,
    estado: "ÉXITO 🔥 #1",
    distribuido: true,
    fecha: "2026-11-01",
  },
  {
    id: "track-2",
    ranking: 2,
    titulo: "DICIEMBRE RULAY",
    genero: "Dembow Rulay / Bellaco",
    protagonista: "El Forense",
    lugar: "Los Frailes",
    bpm: "136 BPM",
    reproducciones: 24500,
    likes: 4100,
    estado: "ÉXITO 🔥",
    distribuido: true,
    fecha: "2026-11-04",
  },
  {
    id: "track-3",
    ranking: 3,
    titulo: "CÓGELO AHÍ",
    genero: "Dembow Dominicano",
    protagonista: "Lic. Pedro Baldera",
    lugar: "Los Frailes",
    bpm: "128 BPM",
    reproducciones: 11200,
    likes: 2200,
    estado: "ÉXITO 🔥",
    distribuido: true,
    fecha: "2026-11-06",
  },
  {
    id: "track-4",
    ranking: 4,
    titulo: "BACHATA AMARGUE EN LA VECINA",
    genero: "Bachata Tradicional",
    protagonista: "El Forense",
    lugar: "Santo Domingo Este",
    bpm: "126 BPM",
    reproducciones: 8900,
    likes: 1800,
    estado: "Subiendo 📈",
    distribuido: false,
    fecha: "2026-11-08",
  },
  {
    id: "track-5",
    ranking: 5,
    titulo: "PERICO DE LOS FRAILES",
    genero: "Perico Ripiao / Merengue Típico",
    protagonista: "Crew 4 IA x Baldera",
    lugar: "Los Frailes",
    bpm: "148 BPM",
    reproducciones: 6700,
    likes: 1400,
    estado: "Subiendo 📈",
    distribuido: true,
    fecha: "2026-11-10",
  },
];

const DEFAULT_CHANNEL = [
  {
    id: "prod-doc-el-lapiz",
    type: "movie",
    title: "EL LÁPIZ PESA MÁS QUE EL PICO",
    subtitle: "Documental Narrado Oficial · Lic. Pedro Aníbal Baldera Rondón",
    synopsis: "A los 12 años cargaba ladrillos y cemento en el cementerio rumbo a Matuán desde Pimentel. Con las manos blancas de cal y siguiendo el consejo de su madre Masú («Estudie mijo, no suelte el lápiz»), transformó su historia: «No heredé un futuro distinto, lo escribí.»",
    genre: "Documental Biográfico / Motivación RD",
    year: 2026,
    duration: "1:26 · Full HD + Reel 9:16",
    rating: "10/10 · Voz Original",
    posterUrl: "/assets/aistudio/y_tu_que_decides__2__2e5cf85b.jpeg",
    backdropUrl: "/assets/aistudio/3-EN_LA_NOCHE_EL_LAPIZ_3d9294d8.jpg",
    videoDataUrl: "/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4",
    verticalVideoUrl: "/media/el_lapiz_video1_motivacion_9x16.mp4",
    narrationAudioUrl: "/assets/aistudio/AUDIO_1-2__2__fc8987f4.mp4",
    scriptText: "Soy Pedro Aníbal Baldera Rondón, vivo en Santo Domingo y nací en Pimentel, provincia Duarte. A los 12 años cargaba ladrillos y cemento y salía hacia Matuán desde Pimentel. Y camino al cementerio nos paramos con las herramientas al hombro y las manos encalladas. Lo que más recuerdo es salir de ese cementerio con esas manos blancas llenas de cal y luego continuar trabajando y pensar: Yo no quiero construir tumbas. Eso es lo que escribí en «El lápiz pesa más que el pico». El pico me enseñó a resistir, y el lápiz a trascender. Siguiendo el consejo de mi madre Masú: «Estudie, mijo, no suelte el lápiz». Si sientes que tu origen marcó tu destino, recuerda que el destino no es herencia, es decisión. Y yo no heredé un futuro distinto, lo escribí. Y si conversamos del libro te preguntaría: ¿Tú qué decides, el pico o el lápiz?",
    youtubeTitle: "EL LÁPIZ PESA MÁS QUE EL PICO | Historia Real de Pedro Aníbal Baldera Rondón (Pimentel, RD)",
    youtubeDescription: "Historia real narrada por el Lic. Pedro Aníbal Baldera Rondón (Licenciado en Contabilidad, Auditor Forense y Autor). Por el día, el pico. Por la noche, el lápiz. No heredé un futuro distinto, lo escribí. Yo cargaba ladrillos. Hoy cargo libros. ¿Tú qué decides?",
    bpm: "60",
    tonalidad: "D Minor",
    synthPreset: "bachata",
    protagonista: "Lic. Pedro Aníbal Baldera Rondón · Masú",
    lugar: "Pimentel, Prov. Duarte · Santo Domingo, RD",
    cast: [
      {
        id: "cast-pedro-principal",
        name: "Lic. Pedro Aníbal Baldera Rondón",
        role: "Actor Principal · Protagonista y Narrador",
        photoUrl: "/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg",
        secondaryPhotoUrl: "/assets/aistudio/4-MAYOR_226dbb65.jpg",
        chapter: "Capítulo 1 · Presentación",
        traits: "Licenciado en Contabilidad, Auditor Forense y Escritor dominicano; ejemplo de esfuerzo nocturno y superación.",
        assignedByAi: false,
      },
      {
        id: "cast-masu-2do",
        name: "Masú (Madre)",
        role: "2do Personaje · Madre y Guía del Lápiz",
        photoUrl: "/assets/aistudio/Masu_y_Jhonelfri_33f19ff8.jpg",
        secondaryPhotoUrl: "/assets/aistudio/2-CONSEJO_MADRE_6abd3218.jpg",
        chapter: "Capítulo 4 · El Consejo de Masú",
        traits: "Madre ejemplar de Pimentel cuya frase «Estudie, mijo, no suelte el lápiz» iluminó el futuro de su familia.",
        assignedByAi: false,
      }
    ],
    views: 48600,
    likes: 9420,
    featured: true,
    publishedAt: "2026-12-13",
    scenes: [
      {
        sceneNumber: 1,
        title: "Capítulo 1 · Actor Principal: Pedro Baldera y Mayor",
        location: "Pimentel, Provincia Duarte",
        visualPrompt: "Retrato formal de Lic. Pedro Baldera junto a su retrato histórico Mayor en apertura de Capítulo 1.",
        cameraAngle: "Retrato doble 16:9",
        moodColor: "#FFD700",
        narration: "Soy Pedro Aníbal Baldera Rondón, vivo en Santo Domingo y nací en Pimentel, provincia Duarte.",
        dialogue: [],
        durationSec: 7,
      },
      {
        sceneNumber: 2,
        title: "Capítulo 2 · Los 12 Años Cargando Ladrillos",
        location: "Camino a Matuán, Cementerio",
        visualPrompt: "Niño de 12 años bajo el sol cargando un block de cemento con las manos blancas de cal.",
        cameraAngle: "Ken Burns lento dramático",
        moodColor: "#D97706",
        narration: "Lo que más recuerdo es salir de ese cementerio con esas manos blancas llenas de cal y pensar: Yo no quiero construir tumbas.",
        dialogue: [],
        durationSec: 36,
      },
      {
        sceneNumber: 3,
        title: "Capítulo 3 · Por el Día el Pico, Por la Noche el Lápiz",
        location: "Escritorio nocturno de estudio",
        visualPrompt: "Mano curtida sosteniendo un lápiz de madera bajo lámpara cálida sobre cuaderno de contabilidad.",
        cameraAngle: "Plano detalle con luz cálida",
        moodColor: "#F59E0B",
        narration: "El pico me enseñó a resistir, y el lápiz a trascender.",
        dialogue: [],
        durationSec: 11,
      },
      {
        sceneNumber: 4,
        title: "Capítulo 4 · 2do Personaje: Masú y Su Consejo",
        location: "Hogar familiar, Pimentel",
        visualPrompt: "Foto real de Masú acompañada de la escena íntima sosteniendo las manos de su hijo.",
        cameraAngle: "Retrato dual con escena cinematográfica",
        moodColor: "#FFD700",
        narration: "Siguiendo el consejo de mi madre Masú: «Estudie, mijo, no suelte el lápiz.»",
        dialogue: [{ speaker: "Masú", line: "Estudie, mijo, no suelte el lápiz." }],
        durationSec: 8,
      },
      {
        sceneNumber: 5,
        title: "Gran Cierre · ¿Tú Qué Decides: El Pico o El Lápiz?",
        location: "República Dominicana",
        visualPrompt: "Portada oficial con el lápiz dorado encendido brillando frente al pico.",
        cameraAngle: "Cierre editorial con lápiz iluminado",
        moodColor: "#FFD700",
        narration: "El destino no es herencia, es decisión. Yo cargaba ladrillos. Hoy cargo libros. ¿Tú qué decides?",
        dialogue: [],
        durationSec: 25,
      }
    ]
  },
  {
    id: "prod-series-doble",
    type: "series",
    title: "EL DOBLE SUELDO: CRÓNICAS DE LOS FRAILES",
    subtitle: "Serie Original BASA · Temporada 1 (3 Episodios)",
    synopsis: "Cuando el carro no prende, la goma se pincha y el colmado fía hasta diciembre, Lic. Pedro Baldera y El Forense arman el concierto más prendío de Santo Domingo Este para salvar la Navidad del barrio.",
    genre: "Comedia Urbana / Musical RD",
    year: 2026,
    duration: "3 Episodios",
    rating: "HD · Atmos RD",
    posterUrl: "/src/assets/images/poster_el_doble_series_1796523354120.jpg",
    backdropUrl: "/src/assets/images/basa_studio_console_1794460217001.jpg",
    bpm: "132",
    tonalidad: "A Major",
    synthPreset: "ripiao",
    protagonista: "Lic. Pedro Baldera x El Forense",
    lugar: "Los Frailes, Santo Domingo Este",
    views: 184200,
    likes: 24500,
    featured: false,
    publishedAt: "2026-12-01",
    episodes: [
      {
        episodeNumber: 1,
        title: "Episodio 1: El Carro No Prende",
        duration: "18 min",
        synopsis: "Mañana del 5 de diciembre. El Corolla del Forense amanece con la goma en el suelo mientras el doble sueldo tarda en caer.",
        scenes: [
          {
            sceneNumber: 1,
            title: "Amanecer en Los Frailes",
            location: "Calle Principal, Los Frailes",
            visualPrompt: "Plano abierto dorado sobre la avenida de Los Frailes al amanecer, colmado abriendo sus puertas, música suave de perico ripiao.",
            cameraAngle: "Travelling aéreo descendente",
            moodColor: "#FFD700",
            narration: "En Los Frailes nadie se rinde antes del mediodía, aunque el carro no quiera prender.",
            dialogue: [
              { speaker: "El Forense", line: "¡Licenciado! La batería dijo adiós y el lechón ya está encargado." },
              { speaker: "Lic. Pedro Baldera", line: "Tranquilo Forense, prende la consola que hoy sacamos un palo para resolver el bloque entero." }
            ],
            durationSec: 8,
          },
          {
            sceneNumber: 2,
            title: "El Mambo del Colmado",
            location: "Colmado La Bendición",
            visualPrompt: "Cámara dinámica dentro del colmado con luces cálidas, vecina bailando, bocinas vibrando al ritmo del 808.",
            cameraAngle: "Plano medio con steadicam",
            moodColor: "#F59E0B",
            narration: "Cuando la güira y la tambora suenan, hasta la goma pinchá coge presión.",
            dialogue: [
              { speaker: "Vecina Rulay", line: "¡Suban ese volumen que llegó diciembre y nadie va a estar triste!" }
            ],
            durationSec: 8,
          }
        ]
      },
      {
        episodeNumber: 2,
        title: "Episodio 2: La Freidora Encendía",
        duration: "21 min",
        synopsis: "La transmisión en vivo de BASA Radio se vuelve viral en todo Santo Domingo y el barrio entero se suma al estreno.",
        scenes: [
          {
            sceneNumber: 1,
            title: "Cabina en Vivo 24/7",
            location: "Estudio BASA V11 ULTRA",
            visualPrompt: "Consola analógica iluminada en oro, medidores VU al máximo, micrófonos listos.",
            cameraAngle: "Primer plano en consola SSL",
            moodColor: "#EAB308",
            narration: "Con 900 oyentes conectados, el estreno rompe los medidores digitales.",
            dialogue: [
              { speaker: "Lic. Pedro Baldera", line: "Estamos al aire para New York, Madrid y todo Los Frailes. ¡Esto es BASA!" }
            ],
            durationSec: 8,
          }
        ]
      },
      {
        episodeNumber: 3,
        title: "Episodio 3: Concierto del Doble Sueldo",
        duration: "26 min",
        synopsis: "Gran cierre navideño con tarima en vivo, fusión de Dembow y Perico Ripiao y distribución global en todas las plataformas.",
        scenes: [
          {
            sceneNumber: 1,
            title: "Tarima Central",
            location: "Parque Los Frailes",
            visualPrompt: "Multitud celebrando bajo luces doradas y fuegos artificiales caribeños.",
            cameraAngle: "Gran angular cinematográfico",
            moodColor: "#FFD700",
            narration: "La música nacida en el barrio conquista las listas internacionales sin perder su raíz.",
            dialogue: [
              { speaker: "El Forense", line: "¡Lo logramos Licenciado! ¡Número uno en todo el país!" }
            ],
            durationSec: 8,
          }
        ]
      }
    ]
  },
  {
    id: "prod-movie-forense",
    type: "movie",
    title: "EL FORENSE: CÓDIGO EN LA CONSOLA",
    subtitle: "Película Original BASA · Estreno Exclusivo",
    synopsis: "Un ingeniero de sonido de Los Frailes descubre una frecuencia oculta dentro de una vieja cinta de merengue típico. Entre pistas musicales y misterio nocturno en Santo Domingo, debe mezclar el track definitivo antes del amanecer.",
    genre: "Thriller Musical / Cine RD",
    year: 2026,
    duration: "1h 42m",
    rating: "4K · HDR",
    posterUrl: "/src/assets/images/poster_el_forense_film_1796523355870.jpg",
    backdropUrl: "/src/assets/images/urban_producer_crew_1794460218771.jpg",
    bpm: "140",
    tonalidad: "F Minor",
    synthPreset: "dembow",
    protagonista: "El Forense",
    lugar: "Santo Domingo Este",
    views: 96400,
    likes: 12800,
    featured: false,
    publishedAt: "2026-11-28",
    scenes: [
      {
        sceneNumber: 1,
        title: "Lluvia en la Avenida",
        location: "Estudio Nocturno, Los Frailes",
        visualPrompt: "Silueta de ingeniero frente a ventana con lluvia nocturna y neón reflejado en asfalto húmedo.",
        cameraAngle: "Contrapicado dramático 35mm",
        moodColor: "#D97706",
        narration: "A las tres de la madrugada, cuando la ciudad duerme, los verdaderos maestros escuchan lo que otros ignoran.",
        dialogue: [
          { speaker: "El Forense", line: "Esta cinta tiene una frecuencia escondida debajo del bajo 808... alguien la dejó aquí a propósito." }
        ],
        durationSec: 8,
      },
      {
        sceneNumber: 2,
        title: "Descifrando el Master",
        location: "Sala de Mezcla BASA",
        visualPrompt: "Faders moviéndose en consola, espectrograma dorado brillando en monitor.",
        cameraAngle: "Paneo lento sobre ecualizadores",
        moodColor: "#FFD700",
        narration: "Cada corte de tambora revelaba una coordenada exacta hacia el estudio original.",
        dialogue: [
          { speaker: "Lic. Pedro Baldera", line: "Forense, si exportas ese master ahora mismo, cambiamos la historia del sonido urbano." }
        ],
        durationSec: 8,
      }
    ]
  },
  {
    id: "prod-mv-doble",
    type: "music_video",
    title: "SE ACERCA EL DOBLE (VIDEO OFICIAL)",
    subtitle: "Videoclip Musical · Dembow Navidad + Perico Ripiao",
    synopsis: "El himno oficial de diciembre en Los Frailes. Fusión explosiva de acordeón cibaeño con bajo 808 callejero producida por Lic. Pedro Baldera x El Forense.",
    genre: "Dembow Navidad + Perico Ripiao",
    year: 2026,
    duration: "3:15",
    rating: "Hi-Res Audio",
    posterUrl: "/src/assets/images/cover_dembow_navidad_album_1796523356111.jpg",
    backdropUrl: "/src/assets/images/basa_studio_console_1794460217001.jpg",
    bpm: "132",
    tonalidad: "A Major",
    synthPreset: "ripiao",
    protagonista: "Lic. Pedro Baldera x El Forense",
    lugar: "Los Frailes, RD",
    lyrics: `[Intro - Dembow Navidad + Perico Ripiao]
(¡Atención Los Frailes! BASA AUDIO VISUAL V11 ULTRA)
Llegó El Forense con Lic. Pedro Baldera,
¡Se acerca el doble, préndelo en la acera!

[Coro - Pegajoso]
¡Prendan la freidora, llegó la bendición!
El Forense en la pista, ¡esto es un vacilón!
Los Frailes entero cantando esta canción,
BASA V11 ULTRA, ¡pura producción!

[Verso]
Carro no prende pero el flow está intacto,
Acordeón y güira dando pleno impacto.
El lechón asado, la vecina rulay,
¡En diciembre entero aquí nadie se cae!`,
    sunoPrompt: "Dominican Dembow Christmas, perico ripiao accordion, guira, tambora, festive RD navidad, 132 BPM, male RD flow, Los Frailes street energy",
    views: 128400,
    likes: 15900,
    featured: false,
    publishedAt: "2026-11-15",
    scenes: [
      {
        sceneNumber: 1,
        title: "Intro Acordeón Dorado",
        location: "Cabina BASA Los Frailes",
        visualPrompt: "Acordeón dorado vibrando sobre subwoofers iluminados en estudio de mármol negro.",
        cameraAngle: "Zoom lento rítmico al BPM",
        moodColor: "#FFD700",
        narration: "¡Se acerca el doble! Producción oficial BASA V11 ULTRA.",
        dialogue: [{ speaker: "Coro RD", line: "¡Prendan la freidora, llegó la bendición!" }],
        durationSec: 7,
      },
      {
        sceneNumber: 2,
        title: "Calle Encendía",
        location: "Los Frailes, SDE",
        visualPrompt: "Celebración nocturna con luces navideñas, música y baile urbano dominicano.",
        cameraAngle: "Cámara dinámica 24fps",
        moodColor: "#F59E0B",
        narration: "Dembow Navidad mezclado con Perico Ripiao auténtico.",
        dialogue: [{ speaker: "El Forense", line: "¡Que suene la tambora hasta el amanecer!" }],
        durationSec: 7,
      }
    ]
  },
  {
    id: "prod-mv-cabina",
    type: "music_video",
    title: "BASA V11 ULTRA: SESIÓN EN CABINA",
    subtitle: "Live Studio Session · Crew 4 IA x Baldera",
    synopsis: "Sesión íntima desde la sala de control SSL en Santo Domingo Este creando beats de Dembow, Mambo y Bachata en vivo.",
    genre: "Dembow Dominicano",
    year: 2026,
    duration: "4:08",
    rating: "Master 24-bit",
    posterUrl: "/src/assets/images/basa_studio_console_1794460217001.jpg",
    backdropUrl: "/src/assets/images/basa_studio_console_1794460217001.jpg",
    bpm: "128",
    tonalidad: "F# Minor",
    synthPreset: "dembow",
    protagonista: "Lic. Pedro Baldera",
    lugar: "Los Frailes, RD",
    lyrics: `[Intro]
Desde la cabina central de BASA V11 ULTRA...
24/7 sin pausa, directo pal mundo entero.`,
    sunoPrompt: "Dominican Dembow, 128 BPM, heavy 808, studio analog mix, crisp percussion",
    views: 42300,
    likes: 5800,
    featured: false,
    publishedAt: "2026-11-22",
    scenes: [
      {
        sceneNumber: 1,
        title: "Mezcla Maestra",
        location: "Estudio BASA Control Room",
        visualPrompt: "Productor ajustando consola analógica con vúmetros en zona dorada.",
        cameraAngle: "Plano detalle sobre faders",
        moodColor: "#FFD700",
        narration: "Grabado en vivo en Santo Domingo Este.",
        dialogue: [{ speaker: "Baldera", line: "Baja un decibel el sub y suelta el corte de güira ahora." }],
        durationSec: 8,
      }
    ]
  }
];

const DEFAULT_FACTORY_STATE = {
  active: true,
  autoRotateTopic: true,
  autoPublishToChannel: true,
  intervalSec: 45,
  multiplier: 10,
  generoFocus: 'AUTOMATICO (23 Géneros RD)',
  currentTrend: 'Historias Reales de Superación & Ritmos Dominicanos Virales 2026',
  currentTemaBase: 'Del barrio al éxito mundial: ritmo, lápiz, calle y visión sin parar',
  totalProduced: 0,
  cycleCount: 0,
  lastCycleAt: new Date().toISOString(),
  trends: [],
  queue: [],
};

function loadDb(): DbSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_PATH)) {
      const raw = fs.readFileSync(DB_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      const catalog = Array.isArray(parsed.catalog) && parsed.catalog.length > 0 ? parsed.catalog : [...DEFAULT_CATALOG];
      let channel = Array.isArray(parsed.channel) && parsed.channel.length > 0 ? parsed.channel : [...DEFAULT_CHANNEL];

      // Ensure flagship narrated documentary exists & has updated MP4 URLs
      const docDefault = DEFAULT_CHANNEL.find((p) => p.id === 'prod-doc-el-lapiz');
      if (docDefault) {
        const existingIdx = channel.findIndex((p: any) => p.id === 'prod-doc-el-lapiz');
        if (existingIdx === -1) {
          channel = channel.map((p: any) => ({ ...p, featured: false }));
          channel.unshift(docDefault);
        } else {
          const existingCast = Array.isArray(channel[existingIdx].cast) ? channel[existingIdx].cast : [];
          const defaultCast = docDefault.cast || [];
          const mergedCast = [...defaultCast];
          for (const extra of existingCast) {
            if (!mergedCast.some((c: any) => c.id === extra.id || c.name?.toLowerCase() === extra.name?.toLowerCase())) {
              mergedCast.push(extra);
            }
          }
          channel[existingIdx] = {
            ...docDefault,
            cast: mergedCast,
            views: channel[existingIdx].views || docDefault.views,
            likes: channel[existingIdx].likes || docDefault.likes,
          };
        }
      }

      const savedFactory = parsed.factoryState || {};
      const factoryState = {
        ...DEFAULT_FACTORY_STATE,
        ...savedFactory,
        // Ensure permanent 24/7 mode remains enabled unless explicitly paused
        active: typeof savedFactory.active === 'boolean' ? savedFactory.active : true,
        autoRotateTopic: typeof savedFactory.autoRotateTopic === 'boolean' ? savedFactory.autoRotateTopic : true,
        autoPublishToChannel:
          typeof savedFactory.autoPublishToChannel === 'boolean' ? savedFactory.autoPublishToChannel : true,
        multiplier: Number(savedFactory.multiplier) >= 10 ? Number(savedFactory.multiplier) : 10,
        trends: Array.isArray(savedFactory.trends) ? savedFactory.trends : [],
        queue: Array.isArray(savedFactory.queue) ? savedFactory.queue : [],
      };

      return {
        catalog,
        channel,
        autonomousLog: Array.isArray(parsed.autonomousLog) ? parsed.autonomousLog : [],
        factoryState,
      };
    }
  } catch (err) {
    console.warn('Could not read DB file, using defaults:', err);
  }
  return {
    catalog: [...DEFAULT_CATALOG],
    channel: [...DEFAULT_CHANNEL],
    autonomousLog: [],
    factoryState: { ...DEFAULT_FACTORY_STATE },
  };
}

function saveDb(db: DbSchema) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Could not persist DB file:', err);
  }
}

let db = loadDb();

// Quota cooldown circuit breaker so exhausted Free Tier keys never spam 429 errors
let serverGeminiCooldownUntilMs = 0;

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('Quota exceeded');
}

// Helper for safe Gemini text call with optional user key + 429 circuit breaker
async function generateJsonWithGemini(prompt: string, timeoutMs = 8000, customKey?: string): Promise<any | null> {
  const hasCustomKey = Boolean(customKey && customKey.trim().length > 10);
  if (!hasCustomKey && Date.now() < serverGeminiCooldownUntilMs) {
    return null;
  }

  const client = hasCustomKey
    ? new GoogleGenAI({
        apiKey: customKey!.trim(),
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      })
    : ai;
  if (!client) return null;
  try {
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Gemini API timeout')), timeoutMs)
    );
    const call = client.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
      },
    });
    const res = await Promise.race([call, timeoutPromise]);
    const text = (res.text || '{}').trim();
    return JSON.parse(text);
  } catch (err) {
    if (!hasCustomKey && isQuotaError(err)) {
      if (Date.now() >= serverGeminiCooldownUntilMs) {
        console.info('Gemini quota exhausted; engaging 2h Modo Libre cooldown cleanly.');
      }
      serverGeminiCooldownUntilMs = Date.now() + 2 * 60 * 60 * 1000;
      return null;
    }
    console.info('Gemini JSON fallback to Modo Libre:', err instanceof Error ? err.message.slice(0, 120) : 'timeout');
    return null;
  }
}

// Helper for free Pollinations.ai text generation (no API key needed)
async function generateTextWithPollinations(prompt: string, timeoutMs = 11000): Promise<string | null> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const encoded = encodeURIComponent(prompt.slice(0, 1800));
    const url = `https://text.pollinations.ai/${encoded}`;
    const resp = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const text = (await resp.text()).trim();
    return text.length > 0 ? text : null;
  } catch {
    return null;
  }
}

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (!['http:', 'https:'].includes(u.protocol)) return false;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h.startsWith('10.') ||
      h.startsWith('192.168.') ||
      h.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

// ==========================================
// 0. FREE AI STUDIO ENDPOINTS & CORS IMAGE PROXY
// ==========================================
app.get('/api/proxy/image', async (req: Request, res: Response) => {
  const url = String(req.query.url || '').trim();
  if (!url || !isSafeExternalUrl(url)) {
    return res.status(400).json({ success: false, error: 'URL de imagen inválida o no permitida' });
  }
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 16000);
    const resp = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!resp.ok) {
      return res.status(resp.status).json({ success: false, error: 'No se pudo descargar la imagen' });
    }
    const ct = resp.headers.get('content-type') || 'image/jpeg';
    const buf = Buffer.from(await resp.arrayBuffer());
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Content-Type', ct.startsWith('image/') ? ct : 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buf);
  } catch (err) {
    console.warn('Image proxy error:', err instanceof Error ? err.message : err);
    res.status(502).json({ success: false, error: 'Error cargando imagen externa' });
  }
});

app.post('/api/ai/free-text', async (req: Request, res: Response) => {
  try {
    const { prompt = '', customGeminiKey = '', fallbackText = '' } = req.body || {};
    if (!prompt.trim()) {
      return res.status(400).json({ success: false, error: 'El prompt es obligatorio' });
    }

    // 1. Optional user-supplied Gemini API key if provided
    if (customGeminiKey && String(customGeminiKey).trim().length > 10) {
      try {
        const customAi = new GoogleGenAI({
          apiKey: String(customGeminiKey).trim(),
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const gRes = await customAi.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
        });
        if (gRes.text) {
          return res.json({ success: true, engine: 'gemini-optional', text: gRes.text.trim() });
        }
      } catch (e) {
        console.warn('Optional Gemini key failed, falling back to Modo Libre:', e);
      }
    }

    // 2. Default Free Mode: Pollinations.ai text API (Zero API Key required!)
    const freeText = await generateTextWithPollinations(prompt, 11000);
    if (freeText) {
      return res.json({ success: true, engine: 'pollinations-free', text: freeText });
    }

    // 3. Server Gemini fallback only if configured and not in quota cooldown
    if (ai && Date.now() >= serverGeminiCooldownUntilMs) {
      try {
        const sRes = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: prompt,
        });
        if (sRes.text) {
          return res.json({ success: true, engine: 'studio-fallback', text: sRes.text.trim() });
        }
      } catch (err) {
        if (isQuotaError(err)) {
          serverGeminiCooldownUntilMs = Date.now() + 2 * 60 * 60 * 1000;
        }
      }
    }

    return res.json({
      success: true,
      engine: 'basa-smart-offline',
      text:
        fallbackText ||
        `Escena cinematográfica 8K en alta definición, iluminación dorada dramática, composición realista estilo cine dominicano BASA Studio: ${prompt.slice(0, 160)}`,
    });
  } catch (err) {
    console.error('Free text error:', err);
    res.status(500).json({ success: false, error: 'Error procesando texto IA' });
  }
});

app.post('/api/ai/characters/assign', async (req: Request, res: Response) => {
  try {
    const {
      storyTitle = 'Producción BASA',
      storySynopsis = '',
      storyGenre = 'Drama Autobiográfico',
      characters = [],
      customGeminiKey = '',
    } = req.body || {};

    if (!Array.isArray(characters) || characters.length === 0) {
      return res.status(400).json({ success: false, error: 'Agrega al menos un personaje' });
    }

    // Build prompt for auto-assigning missing roles or enriching traits
    const charPrompt = `Eres director de casting de cine en BASA AUDIO VISUAL.
Historia: "${storyTitle}" (${storyGenre}).
Sinopsis: ${storySynopsis || 'Historia de superación, esfuerzo y triunfo en República Dominicana.'}

Lista de personajes recibidos:
${characters
  .map(
    (c: any, idx: number) =>
      `${idx + 1}. Nombre: "${c.name}" | Rol indicado por usuario: "${c.userRole || 'POR ASIGNAR POR LA IA'}" | Rasgos/foto: "${c.traits || 'Retrato real'}"`
  )
  .join('\n')}

Reglas:
- Si el usuario ya escribió un rol, respétalo y refínalo con elegancia cinematográfica.
- Si el rol está vacío ("POR ASIGNAR POR LA IA"), asigna un rol narrativo perfecto acorde al nombre, edad/rasgos y la historia (ej. Actor Principal / Protagonista, 2do Personaje / Mentor o Madre, Coprotagonista, Antagonista, Voz Narradora).
- Responde ÚNICAMENTE con un arreglo JSON válido: [{"name":"...","role":"...","chapter":"...","traits":"descripción corta en español de su papel y presencia en cámara"}]`;

    let aiList: any[] | null = null;
    if (customGeminiKey && String(customGeminiKey).trim().length > 10) {
      aiList = await generateJsonWithGemini(charPrompt, 9000, customGeminiKey);
    }
    if (!aiList) {
      const polyRaw = await generateTextWithPollinations(charPrompt, 10000);
      if (polyRaw) {
        try {
          const m = polyRaw.match(/\[[\s\S]*\]/);
          if (m) aiList = JSON.parse(m[0]);
        } catch {
          aiList = null;
        }
      }
    }
    if (!aiList) {
      aiList = await generateJsonWithGemini(charPrompt, 7000);
    }

    const enriched = characters.map((c: any, idx: number) => {
      const aiMatch = Array.isArray(aiList) ? aiList[idx] : null;
      const lowerName = String(c.name || '').toLowerCase();
      let smartRole = c.userRole?.trim();
      let smartChapter = c.chapter?.trim();
      let smartTraits = c.traits?.trim();

      if (!smartRole) {
        if (aiMatch?.role) {
          smartRole = String(aiMatch.role);
        } else if (lowerName.includes('pedro') || lowerName.includes('baldera') || idx === 0) {
          smartRole = 'Actor Principal · Protagonista';
        } else if (lowerName.includes('masu') || lowerName.includes('masú') || lowerName.includes('madre')) {
          smartRole = '2do Personaje · Madre y Guía Moral';
        } else if (lowerName.includes('forense')) {
          smartRole = 'Coprotagonista · Productor e Ingeniero';
        } else {
          smartRole = `${idx + 1}° Personaje · Reparto Clave`;
        }
      }

      if (!smartChapter) {
        smartChapter = aiMatch?.chapter || (idx === 0 ? 'Capítulo 1 · Presentación' : `Capítulo ${idx + 1}`);
      }
      if (!smartTraits) {
        smartTraits =
          aiMatch?.traits ||
          `Presencia auténtica en "${storyTitle}", interpretando el rol de ${smartRole} con carácter cinematográfico.`;
      }

      return {
        id: c.id || `cast-${Date.now()}-${idx}`,
        name: c.name || `Personaje ${idx + 1}`,
        role: smartRole,
        photoUrl: c.photoUrl || '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
        secondaryPhotoUrl: c.secondaryPhotoUrl || '',
        chapter: smartChapter,
        traits: smartTraits,
        assignedByAi: !c.userRole?.trim(),
      };
    });

    res.json({ success: true, cast: enriched });
  } catch (err) {
    console.error('Character assign error:', err);
    res.status(500).json({ success: false, error: 'Error asignando personajes' });
  }
});

// ==========================================
// 1. CHANNEL (NETFLIX-STYLE BASA TV) ROUTES
// ==========================================
app.get('/api/channel', (_req: Request, res: Response) => {
  res.json({ success: true, productions: db.channel, autonomousLog: db.autonomousLog });
});

app.post('/api/channel/publish', (req: Request, res: Response) => {
  const payload = req.body;
  if (!payload || !payload.title) {
    return res.status(400).json({ success: false, error: 'El título es obligatorio' });
  }

  const newProd = {
    id: payload.id || `prod-${Date.now()}`,
    type: payload.type || 'music_video',
    title: String(payload.title).toUpperCase(),
    subtitle: payload.subtitle || `Estreno BASA · ${payload.genre || 'Dembow RD'}`,
    synopsis: payload.synopsis || 'Producción original creada en BASA AUDIO VISUAL V11 ULTRA.',
    genre: payload.genre || 'Dembow Dominicano',
    year: new Date().getFullYear(),
    duration: payload.duration || '3:10',
    rating: payload.rating || 'HD · Master BASA',
    posterUrl: payload.posterUrl || '/src/assets/images/cover_dembow_navidad_album_1796523356111.jpg',
    backdropUrl: payload.backdropUrl || '/src/assets/images/basa_studio_console_1794460217001.jpg',
    bpm: payload.bpm || '128',
    tonalidad: payload.tonalidad || 'F# Minor',
    chords: payload.chords || ['Am', 'F', 'C', 'G'],
    synthPreset: payload.synthPreset || 'dembow',
    protagonista: payload.protagonista || 'Lic. Pedro Baldera x El Forense',
    lugar: payload.lugar || 'Los Frailes, Santo Domingo Este',
    cast: Array.isArray(payload.cast) ? payload.cast : [],
    lyrics: payload.lyrics || '',
    sunoPrompt: payload.sunoPrompt || '',
    geminiMusicPrompt: payload.geminiMusicPrompt || '',
    audioDataUrl: payload.audioDataUrl || '',
    videoDataUrl: payload.videoDataUrl || '',
    verticalVideoUrl: payload.verticalVideoUrl || '',
    narrationAudioUrl: payload.narrationAudioUrl || '',
    scriptText: payload.scriptText || '',
    youtubeTitle: payload.youtubeTitle || `${payload.title} | BASA V11 ULTRA`,
    youtubeDescription: payload.youtubeDescription || '',
    scenes: payload.scenes || [],
    episodes: payload.episodes || [],
    views: payload.views || 1,
    likes: payload.likes || 1,
    featured: Boolean(payload.featured),
    publishedAt: new Date().toISOString().split('T')[0],
    autonomous: Boolean(payload.autonomous),
  };

  if (newProd.featured) {
    db.channel = db.channel.map((p) => ({ ...p, featured: false }));
  }
  db.channel.unshift(newProd);
  saveDb(db);
  res.json({ success: true, production: newProd });
});

app.patch('/api/channel/:id/characters', (req: Request, res: Response) => {
  const { id } = req.params;
  const item = db.channel.find((p) => p.id === id);
  if (!item) return res.status(404).json({ success: false, error: 'Producción no encontrada' });

  const incomingCast = Array.isArray(req.body?.cast) ? req.body.cast : [];
  item.cast = incomingCast;
  if (incomingCast.length > 0) {
    item.protagonista = incomingCast.map((c: any) => c.name).slice(0, 3).join(' · ');
  }
  saveDb(db);
  res.json({ success: true, production: item });
});

app.patch('/api/channel/:id/interact', (req: Request, res: Response) => {
  const { id } = req.params;
  const item = db.channel.find((p) => p.id === id);
  if (!item) return res.status(404).json({ success: false, error: 'Producción no encontrada' });

  if (req.body.like) item.likes = (item.likes || 0) + 1;
  if (req.body.view) item.views = (item.views || 0) + 1;
  saveDb(db);
  res.json({ success: true, production: item });
});

// ==========================================
// 2. SUNO & GEMINI MUSIC STUDIO COMPOSER (MULTI-LANGUAGE + GLOBAL)
// ==========================================
app.post('/api/suno-studio/compose', async (req: Request, res: Response) => {
  try {
    const {
      promptIdea = 'Un dembow navideño de Los Frailes sobre el doble sueldo y la fiesta en la acera',
      customLyrics = '',
      genero = 'Dembow Navidad + Perico Ripiao',
      vocalStyle = 'Voz masculina urbana RD con coro callejero',
      protagonista = 'Lic. Pedro Baldera x El Forense',
      lugar = 'Los Frailes, Santo Domingo Este',
      instrumentalOnly = false,
      language = 'es',
    } = req.body;

    const genreInfo = ALL_GENRES[genero] || GENEROS_RD['Dembow Dominicano'];
    const langMeta = LANGUAGE_META[language] || LANGUAGE_META.es;

    const aiPrompt = `Eres un compositor de élite mundial estilo Suno AI y Gemini Music / Lyria (BASA AUDIO VISUAL V11 ULTRA).
Crea una composición musical profesional completa con instrumentación coordinada y letra 100% en idioma: ${langMeta.name} (${language}).
Datos de entrada:
- Concepto / Vibe: ${promptIdea}
- Género Musical: ${genero} (BPM: ${genreInfo.bpm}, Tonalidad: ${genreInfo.key}, Base: ${genreInfo.base})
- Idioma objetivo de la canción y voz: ${langMeta.name} (${language})
- Estilo Vocal: ${instrumentalOnly ? 'Solo Instrumental (sin voz)' : vocalStyle}
- Artista: ${protagonista} | Lugar: ${lugar}
${customLyrics ? `- Letra base proporcionada por el usuario (mejórala, adáptala y estructúrala en ${langMeta.name}): ${customLyrics}` : ''}

Responde ÚNICAMENTE en JSON válido:
{
  "titulo": "TÍTULO COMERCIAL EN MAYÚSCULAS EN ${langMeta.name.toUpperCase()}",
  "bpm": "número exacto ej. 128",
  "tonalidad": "${genreInfo.key}",
  "chords": ["Am", "F", "C", "G"],
  "sunoPrompt": "Detailed English prompt optimized for Suno.com v4/v5 specifying ${genero}, language (${langMeta.name}), instruments (${genreInfo.base}), exact BPM, tight bass+percussion pocket, and vocal timbre",
  "geminiMusicPrompt": "Detailed prompt optimized for Lyria 4 specifying ${genero}, ${langMeta.name} vocals, clean stereo mix, tempo, and arrangement",
  "letra": "${instrumentalOnly ? '[Instrumental]' : `Full structured lyrics written natively in ${langMeta.name} with [Intro], [Verse 1], [Pre-Chorus], [Chorus], [Verse 2], [Bridge], [Outro] matching the groove of ${genero}`}",
  "djIntroScript": "Short 12-word radio presenter intro written natively in ${langMeta.name} announcing this track on BASA V11 ULTRA",
  "youtubeTitle": "Viral SEO YouTube title in ${langMeta.name}",
  "youtubeTags": "#BASA #${genero.replace(/\s+/g, '')} #${language.toUpperCase()} #Music"
}`;

    let parsed = await generateJsonWithGemini(aiPrompt, 9500);

    // Free Modo Libre AI fallback via Pollinations when Gemini quota is resting
    if (!parsed && !instrumentalOnly) {
      const polyPrompt = `Write a complete song in JSON with keys "titulo" and "letra" strictly in ${langMeta.name} language for genre "${genero}". Concept: "${promptIdea}". Include [Intro], [Verse 1], [Chorus], [Verse 2], [Outro]. Respond ONLY with valid JSON.`;
      const polyRaw = await generateTextWithPollinations(polyPrompt, 9500);
      if (polyRaw) {
        try {
          const jsonMatch = polyRaw.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const p = JSON.parse(jsonMatch[0]);
            if (p?.letra) parsed = p;
          }
        } catch {
          // fall through to clean multi-language studio fallback
        }
      }
    }

    const freeFallback = buildFreeMultilangLyrics(language, genero, promptIdea, protagonista, lugar);
    const cleanBpm = parsed?.bpm ? String(parsed.bpm).replace(/[^0-9]/g, '') || genreInfo.bpm.split('-')[0] : genreInfo.bpm.split('-')[0];
    const defaultChordsByPreset: Record<string, string[]> = {
      bachata: ['Em', 'C', 'G', 'D'],
      salsa: ['Dm', 'Bb', 'C', 'A'],
      rnb_jazz: ['Ebmaj7', 'Cm7', 'Fm7', 'Bb7'],
      trap_drill: ['C#m', 'A', 'E', 'B'],
      orchestral: ['Dm', 'Bb', 'Gm', 'A'],
      pop_rock: ['C', 'G', 'Am', 'F'],
    };

    const result = {
      id: `song-${Date.now()}`,
      titulo: (parsed?.titulo || freeFallback.titulo).toUpperCase(),
      genero,
      language,
      bpm: cleanBpm,
      tonalidad: parsed?.tonalidad || genreInfo.key,
      chords:
        Array.isArray(parsed?.chords) && parsed.chords.length > 0
          ? parsed.chords
          : defaultChordsByPreset[genreInfo.preset] || ['Am', 'F', 'C', 'G'],
      synthPreset: genreInfo.preset,
      sunoPrompt:
        parsed?.sunoPrompt ||
        `${genreInfo.prompt}, sung in ${langMeta.name}, tight harmonic coordination between bass and rhythm section, ${promptIdea}, ${vocalStyle}, 48kHz studio master`,
      geminiMusicPrompt:
        parsed?.geminiMusicPrompt ||
        `Create a ${genero} song at ${cleanBpm} BPM in ${langMeta.name} inspired by: ${promptIdea}. Coordinated instruments: ${genreInfo.base}.`,
      letra: instrumentalOnly
        ? `[Instrumental — Pista Oficial Coordinada BASA Studio · ${genero}]`
        : parsed?.letra || customLyrics || freeFallback.letra,
      djIntroScript: parsed?.djIntroScript || langMeta.defaultIntro(protagonista, genero),
      youtubeTitle: parsed?.youtubeTitle || `${parsed?.titulo || freeFallback.titulo} | ${genero} (${langMeta.name}) | BASA V11 ULTRA`,
      youtubeTags: parsed?.youtubeTags || `#BASA #${genero.replace(/[^a-zA-Z0-9]/g, '')} #${language.toUpperCase()}`,
      protagonista,
      lugar,
    };

    res.json({ success: true, song: result });
  } catch (err) {
    console.error('Suno Studio error:', err);
    res.status(500).json({ success: false, error: 'Error componiendo canción' });
  }
});

// ==========================================
// 2B. MUSICAL LANGUAGE, VOICE & GENRE TRANSFORMER (E.G. BACHATA ES -> EN 100/100)
// ==========================================
app.post('/api/music/transform', async (req: Request, res: Response) => {
  try {
    const {
      song,
      targetLanguage = 'en',
      targetGenre = '',
      targetVocalStyle = '',
      keepRhythmAndChords = true,
    } = req.body || {};

    if (!song || !song.titulo) {
      return res.status(400).json({ success: false, error: 'Canción requerida para transformar' });
    }

    const finalGenre = targetGenre && ALL_GENRES[targetGenre] ? targetGenre : song.genero || 'Bachata Tradicional';
    const genreInfo = ALL_GENRES[finalGenre] || GENEROS_RD['Bachata Tradicional'];
    const langMeta = LANGUAGE_META[targetLanguage] || LANGUAGE_META.en;
    const finalVocal = targetVocalStyle || `${langMeta.name} expressive studio vocal (${finalGenre})`;

    const transformPrompt = `You are a bilingual Grammy-winning songwriter and music producer for BASA AUDIO VISUAL V11 ULTRA.
Transform and adapt the following song 100% into target language "${langMeta.name}" (${targetLanguage}) while keeping musicality, rhyme, rhythm, and groove natural for singing!
Original Song:
- Title: ${song.titulo}
- Genre: ${song.genero} -> Target Genre: ${finalGenre} (${genreInfo.base}, ${keepRhythmAndChords ? `keep BPM ${song.bpm} and chords ${JSON.stringify(song.chords)}` : `new BPM ${genreInfo.bpm}`})
- Original Lyrics:
${String(song.letra || '').slice(0, 2200)}

Return ONLY valid JSON:
{
  "titulo": "TRANSLATED CATCHY TITLE IN ${langMeta.name.toUpperCase()}",
  "letra": "Complete singable lyrics translated & culturally adapted idiomatically into ${langMeta.name}, preserving [Intro], [Verse], [Chorus], [Outro] song structure and rhythmic phrasing",
  "sunoPrompt": "Updated English Suno prompt for ${finalGenre} sung natively in ${langMeta.name}, ${finalVocal}, coordinated ${genreInfo.base}, BPM ${keepRhythmAndChords ? song.bpm : genreInfo.bpm.split('-')[0]}",
  "geminiMusicPrompt": "Updated Lyria 4 prompt to perform this ${finalGenre} arrangement in ${langMeta.name} with tight studio mix",
  "djIntroScript": "12-word presenter intro spoken natively in ${langMeta.name}",
  "youtubeTitle": "Translated viral YouTube title in ${langMeta.name}"
}`;

    let parsed = await generateJsonWithGemini(transformPrompt, 10000);

    // Free Modo Libre translation via Pollinations when Gemini quota is unavailable
    if (!parsed) {
      const polyPrompt = `Translate and adapt these song lyrics into natural, singable ${langMeta.name} (${targetLanguage}) keeping [Intro]/[Verse]/[Chorus] tags and the exact ${finalGenre} feel. Return ONLY JSON with {"titulo":"...","letra":"..."}. Lyrics:\n${String(song.letra || song.titulo).slice(0, 1400)}`;
      const polyRaw = await generateTextWithPollinations(polyPrompt, 11000);
      if (polyRaw) {
        try {
          const m = polyRaw.match(/\{[\s\S]*\}/);
          if (m) {
            const p = JSON.parse(m[0]);
            if (p?.letra) parsed = p;
          }
        } catch {
          // fallback below
        }
      }
    }

    const fallbackTranslated = buildFreeMultilangLyrics(
      targetLanguage,
      finalGenre,
      song.titulo,
      song.protagonista || 'Lic. Pedro Baldera x El Forense',
      song.lugar || 'Los Frailes, RD'
    );

    const nextBpm = keepRhythmAndChords
      ? String(song.bpm || genreInfo.bpm.split('-')[0])
      : genreInfo.bpm.split('-')[0];

    const transformedSong = {
      ...song,
      id: `song-tr-${Date.now()}`,
      titulo: (parsed?.titulo || `${song.titulo} (${targetLanguage.toUpperCase()})`).toUpperCase(),
      genero: finalGenre,
      language: targetLanguage,
      bpm: nextBpm,
      tonalidad: keepRhythmAndChords ? (song.tonalidad || genreInfo.key) : genreInfo.key,
      chords: keepRhythmAndChords && Array.isArray(song.chords) && song.chords.length > 0 ? song.chords : ['Am', 'F', 'C', 'G'],
      synthPreset: genreInfo.preset,
      letra: parsed?.letra || fallbackTranslated.letra,
      sunoPrompt:
        parsed?.sunoPrompt ||
        `${genreInfo.prompt}, vocals completely in ${langMeta.name} (${finalVocal}), ${nextBpm} BPM, perfectly quantized instruments, studio master`,
      geminiMusicPrompt:
        parsed?.geminiMusicPrompt ||
        `Transform and perform this ${finalGenre} arrangement natively in ${langMeta.name} at ${nextBpm} BPM with clean stereo separation.`,
      djIntroScript: parsed?.djIntroScript || langMeta.defaultIntro(song.protagonista || 'BASA Artist', finalGenre),
      youtubeTitle:
        parsed?.youtubeTitle ||
        `${(parsed?.titulo || song.titulo).toUpperCase()} · ${finalGenre} (${langMeta.name}) | BASA V11 ULTRA`,
    };

    res.json({ success: true, song: transformedSong, ttsLang: langMeta.ttsLang });
  } catch (err) {
    console.error('Music transform error:', err);
    res.status(500).json({ success: false, error: 'Error transformando idioma/género musical' });
  }
});

// ==========================================
// 2C. LYRIA 4 / 3.5 / 3 CLIP INTERACTIONS API STUDIO (v1beta)
// ==========================================
function extractLyriaErrorDetails(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err || 'Lyria API error');
  if (raw.includes('PROHIBITED_CONTENT') || raw.includes('prohibited_content')) {
    return {
      status: 400,
      message:
        'Contenido rechazado por filtro de audio Lyria: las pistas de referencia subidas a Lyria 4 deben ser 100% instrumentales (sin voz ni tarareo). Para editar canciones con voz generadas por Lyria, usa el editor multi-turno (previous_interaction_id).',
    };
  }
  if (raw.includes('429') || raw.includes('RESOURCE_EXHAUSTED') || raw.includes('billing') || raw.includes('paid')) {
    return {
      status: 402,
      message:
        'Lyria 4 / 3.5 requiere una clave API de pago activa en Google AI Studio (Paid Tier). Puedes seguir produciendo al instante con el Motor Estudio PRO Gratis o activar tu clave de pago.',
    };
  }
  if (raw.includes('404')) {
    return { status: 404, message: `Endpoint Lyria v1beta no disponible: ${raw.slice(0, 180)}` };
  }
  return { status: 500, message: raw.slice(0, 280) };
}

function saveLyriaAudioBuffer(audioDataBase64: string, mimeType: string): { audioUrl: string; ext: string } {
  const mediaDir = path.join(__dirname, 'public', 'media');
  fs.mkdirSync(mediaDir, { recursive: true });
  const isWav = mimeType.toLowerCase().includes('wav');
  const ext = isWav ? 'wav' : 'mp3';
  const fileName = `lyria_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const filePath = path.join(mediaDir, fileName);
  const buffer = Buffer.from(audioDataBase64, 'base64');
  fs.writeFileSync(filePath, buffer);
  return { audioUrl: `/media/${fileName}`, ext };
}

function parseLyriaInteractionOutput(interaction: any): { audioData?: string; mimeType: string; textOutput: string } {
  let audioData: string | undefined = interaction?.output_audio?.data;
  let mimeType: string = interaction?.output_audio?.mime_type || 'audio/mpeg';
  let textOutput: string = interaction?.output_text || '';

  if ((!audioData || !textOutput) && Array.isArray(interaction?.steps)) {
    for (const step of interaction.steps) {
      if (step?.type === 'model_output' && Array.isArray(step?.content)) {
        for (const block of step.content) {
          if (block?.type === 'audio' && block?.data && !audioData) {
            audioData = block.data;
            mimeType = block.mime_type || mimeType;
          } else if (block?.type === 'text' && block?.text) {
            textOutput = textOutput ? `${textOutput}\n${block.text}` : block.text;
          }
        }
      }
    }
  }
  return { audioData, mimeType, textOutput };
}

app.post('/api/lyria/generate', async (req: Request, res: Response) => {
  try {
    if (!mediaBetaAi) {
      return res.status(402).json({
        success: false,
        error: 'No hay clave GEMINI_API_KEY configurada en el servidor para Lyria. Activa la clave de pago o usa el Motor Estudio PRO Gratis.',
      });
    }

    const {
      model = 'lyria-4',
      prompt = '',
      outputFormat = 'mp3', // 'mp3' | 'wav'
      imageBase64 = '',
      imageMimeType = 'image/jpeg',
      instrumentalBase64 = '',
      instrumentalMimeType = '',
      instrumentalMode = 'style', // 'style' | 'arrange'
    } = req.body || {};

    const allowedModels = ['lyria-4', 'lyria-3.5', 'lyria-3-clip-preview'];
    const selectedModel = allowedModels.includes(model) ? model : 'lyria-4';

    if (!prompt.trim() && !imageBase64) {
      return res.status(400).json({ success: false, error: 'Escribe una descripción musical o sube una imagen.' });
    }

    // Strict image routing rule: never pass images to lyria-4
    if (imageBase64 && selectedModel === 'lyria-4') {
      return res.status(400).json({
        success: false,
        error: 'Lyria 4 no admite imágenes; selecciona Lyria 3.5 o Lyria 3 Clip para generar música desde imagen.',
      });
    }

    let inputPayload: any = prompt.trim();

    if (imageBase64 && (selectedModel === 'lyria-3.5' || selectedModel === 'lyria-3-clip-preview')) {
      const cleanImg = String(imageBase64).replace(/^data:image\/[a-zA-Z+]+;base64,/, '');
      inputPayload = [
        { type: 'text', text: prompt.trim() || 'Compose a full song matching the mood, culture, and atmosphere of this image.' },
        { type: 'image', data: cleanImg, mime_type: imageMimeType || 'image/jpeg' },
      ];
    } else if (instrumentalBase64 && selectedModel === 'lyria-4') {
      const rawMime = String(instrumentalMimeType || '').toLowerCase();
      const normMime =
        rawMime === 'audio/mp3' || rawMime === 'audio/mpeg'
          ? 'audio/mpeg'
          : rawMime === 'audio/wav' || rawMime === 'audio/x-wav' || rawMime === 'audio/wave'
          ? 'audio/wav'
          : '';
      if (!normMime) {
        return res.status(400).json({
          success: false,
          error: 'Formato de referencia no soportado. Usa únicamente audio instrumental MP3 o WAV.',
        });
      }
      const cleanAudioB64 = String(instrumentalBase64).replace(/^data:audio\/[^;]+;base64,/, '');
      const audioBuf = Buffer.from(cleanAudioB64, 'base64');
      const arrangeInstruction =
        instrumentalMode === 'arrange'
          ? `${prompt.trim() || 'Keep the exact timeline of this instrumental audio and arrange a full studio band around it.'}`
          : `${prompt.trim() || 'Create a new full song inspired by the musical style, tempo, and mood of this instrumental reference.'}`;

      // For larger files (> 4MB), upload via Files API; otherwise inline base64 persists cleanly across edits
      if (audioBuf.length > 4 * 1024 * 1024) {
        const uploaded = await mediaBetaAi.files.upload({
          file: new Blob([new Uint8Array(audioBuf)], { type: normMime }),
          config: { mimeType: normMime },
        });
        if (!uploaded?.uri) {
          throw new Error('Audio reference upload failed: missing URI');
        }
        inputPayload = [
          { type: 'text', text: arrangeInstruction },
          { type: 'audio', uri: uploaded.uri, mime_type: normMime },
        ];
      } else {
        inputPayload = [
          { type: 'text', text: arrangeInstruction },
          { type: 'audio', data: cleanAudioB64, mime_type: normMime },
        ];
      }
    }

    const requestBody: any = {
      model: selectedModel,
      input: inputPayload,
      store: selectedModel === 'lyria-4',
    };

    if (outputFormat === 'wav' && (selectedModel === 'lyria-4' || selectedModel === 'lyria-3.5')) {
      requestBody.response_format = { type: 'audio', mime_type: 'audio/wav' };
    }

    const interaction = await mediaBetaAi.interactions.create(requestBody);
    const { audioData, mimeType, textOutput } = parseLyriaInteractionOutput(interaction);
    if (!audioData) {
      return res.status(502).json({
        success: false,
        error: `Lyria no devolvió audio (${interaction?.status || 'sin estado'}).`,
      });
    }

    const { audioUrl } = saveLyriaAudioBuffer(audioData, mimeType);
    res.json({
      success: true,
      model: selectedModel,
      interactionId: interaction.id,
      audioUrl,
      mimeType,
      lyrics: textOutput,
    });
  } catch (err) {
    const parsedErr = extractLyriaErrorDetails(err);
    console.warn('Lyria generate error:', parsedErr.message);
    res.status(parsedErr.status).json({ success: false, error: parsedErr.message });
  }
});

app.post('/api/lyria/edit', async (req: Request, res: Response) => {
  try {
    if (!mediaBetaAi) {
      return res.status(402).json({
        success: false,
        error: 'No hay clave GEMINI_API_KEY configurada para edición multi-turno en Lyria 4.',
      });
    }

    const { previousInteractionId, editInstruction, outputFormat = 'mp3' } = req.body || {};
    if (!previousInteractionId || !String(editInstruction || '').trim()) {
      return res.status(400).json({
        success: false,
        error: 'Se requiere previousInteractionId y una instrucción de edición (ej: reemplazar 0:30-0:45, extender final o traducir letra).',
      });
    }

    const requestBody: any = {
      model: 'lyria-4',
      previous_interaction_id: String(previousInteractionId),
      input: String(editInstruction).trim(),
      store: true,
    };

    if (outputFormat === 'wav') {
      requestBody.response_format = { type: 'audio', mime_type: 'audio/wav' };
    }

    const interaction = await mediaBetaAi.interactions.create(requestBody);
    const { audioData, mimeType, textOutput } = parseLyriaInteractionOutput(interaction);
    if (!audioData) {
      return res.status(502).json({
        success: false,
        error: `Lyria 4 edit no devolvió audio (${interaction?.status || 'sin estado'}).`,
      });
    }

    const { audioUrl } = saveLyriaAudioBuffer(audioData, mimeType);
    res.json({
      success: true,
      model: 'lyria-4',
      interactionId: interaction.id,
      audioUrl,
      mimeType,
      lyrics: textOutput,
    });
  } catch (err) {
    const parsedErr = extractLyriaErrorDetails(err);
    console.warn('Lyria edit error:', parsedErr.message);
    res.status(parsedErr.status).json({ success: false, error: parsedErr.message });
  }
});

// ==========================================
// 3. NETFLIX CINEMA / SERIES / VIDEOCLIP PRODUCER
// ==========================================
app.post('/api/cinema/produce', async (req: Request, res: Response) => {
  try {
    const {
      format = 'series', // 'movie' | 'series' | 'music_video'
      titleIdea = 'Los Reyes del Estudio en Los Frailes',
      genre = 'Drama Urbano / Musical RD',
      protagonista = 'Lic. Pedro Baldera x El Forense',
      episodesCount = 3,
      cast = [],
      customGeminiKey = '',
    } = req.body;

    const numEpisodes = format === 'series' ? Math.min(Math.max(2, Number(episodesCount) || 3), 6) : 1;
    const castNames = Array.isArray(cast) && cast.length > 0
      ? cast.map((c: any) => `${c.name} (${c.role || 'Reparto'})`).join(', ')
      : protagonista;

    const aiPrompt = `Eres Showrunner y Director Cinematográfico estilo Netflix para BASA AUDIO VISUAL V11 ULTRA en Santo Domingo Este, RD.
Crea una producción completa de formato: "${format === 'series' ? `Serie de ${numEpisodes} episodios` : format === 'movie' ? 'Película cinematográfica' : 'Videoclip Musical Narrativo'}".
Idea central: ${titleIdea}
Género: ${genre}
Elenco y Personajes: ${castNames}

Responde ÚNICAMENTE en JSON válido con esta estructura exacta:
{
  "title": "TÍTULO ÉPICO EN MAYÚSCULAS",
  "subtitle": "Subtítulo atractivo estilo plataforma streaming",
  "synopsis": "Sinopsis cinematográfica de 2-3 oraciones con gancho dramático",
  "duration": "${format === 'series' ? `${numEpisodes} Episodios` : format === 'movie' ? '1h 38m' : '3:30'}",
  "scenes": [
    {
      "sceneNumber": 1,
      "title": "Nombre de la escena",
      "location": "Ubicación en RD",
      "visualPrompt": "Descripción visual detallada para cámara y colorización",
      "cameraAngle": "Plano cinematográfico",
      "moodColor": "#FFD700",
      "narration": "Voz en off dramática corta en español",
      "dialogue": [
        { "speaker": "${protagonista.split(' x ')[0]}", "line": "Línea de diálogo auténtica" },
        { "speaker": "El Forense", "line": "Respuesta con fuerza dramática" }
      ],
      "durationSec": 8
    }
  ],
  "episodes": ${
    format === 'series'
      ? `[
    {
      "episodeNumber": 1,
      "title": "Episodio 1: ...",
      "duration": "22 min",
      "synopsis": "Resumen del episodio",
      "scenes": [ ...mínimo 2 escenas con el mismo esquema de sceneNumber, title, location, visualPrompt, cameraAngle, moodColor, narration, dialogue, durationSec... ]
    }
  ]`
      : '[]'
  }
}`;

    const parsed = await generateJsonWithGemini(aiPrompt, 12000, customGeminiKey);

    const posterMap: Record<string, string> = {
      movie: '/src/assets/images/poster_el_forense_film_1796523355870.jpg',
      series: '/src/assets/images/poster_el_doble_series_1796523354120.jpg',
      music_video: '/src/assets/images/urban_producer_crew_1794460218771.jpg',
    };

    const defaultScenes = [
      {
        sceneNumber: 1,
        title: 'Apertura en Los Frailes',
        location: 'Los Frailes, Santo Domingo Este',
        visualPrompt: `Plano cinematográfico al atardecer dorado sobre ${titleIdea}, neón reflejado y atmósfera urbana.`,
        cameraAngle: 'Travelling aéreo 4K',
        moodColor: '#FFD700',
        narration: `Todo comenzó con una idea que nadie creía posible: ${titleIdea}.`,
        dialogue: [
          { speaker: protagonista, line: 'Hoy ponemos el nombre de nuestro estudio en todas las pantallas.' },
          { speaker: 'El Forense', line: 'Las cámaras están grabando y el master está listo. ¡Acción!' },
        ],
        durationSec: 8,
      },
      {
        sceneNumber: 2,
        title: 'El Clímax en Cabina',
        location: 'Estudio BASA V11 ULTRA',
        visualPrompt: 'Luces doradas sobre consola analógica, tensión dramática y energía arrolladora.',
        cameraAngle: 'Primer plano anamórfico',
        moodColor: '#F59E0B',
        narration: 'Cuando la música y el cine se unen, nace un fenómeno imparable.',
        dialogue: [
          { speaker: protagonista, line: '¡Suelta la pista maestra y transmite en vivo para todo el país!' },
        ],
        durationSec: 8,
      },
    ];

    const episodes =
      format === 'series'
        ? Array.isArray(parsed?.episodes) && parsed.episodes.length > 0
          ? parsed.episodes
          : Array.from({ length: numEpisodes }).map((_, idx) => ({
              episodeNumber: idx + 1,
              title: `Episodio ${idx + 1}: ${idx === 0 ? 'El Inicio del Imperio' : idx === 1 ? 'Frecuencia Oculta' : 'Estreno Mundial'}`,
              duration: `${18 + idx * 3} min`,
              synopsis: `Capítulo ${idx + 1} de la serie "${titleIdea}" protagonizada por ${protagonista}.`,
              scenes: defaultScenes,
            }))
        : [];

    const production = {
      id: `prod-${Date.now()}`,
      type: format,
      title: (parsed?.title || titleIdea).toUpperCase(),
      subtitle: parsed?.subtitle || `Producción Original BASA · ${genre}`,
      synopsis: parsed?.synopsis || `Historia original producida por ${protagonista}: ${titleIdea}.`,
      genre,
      year: 2026,
      duration: parsed?.duration || (format === 'series' ? `${episodes.length} Episodios` : format === 'movie' ? '1h 36m' : '3:25'),
      rating: '4K · BASA Original',
      posterUrl: posterMap[format] || posterMap.movie,
      backdropUrl: '/src/assets/images/basa_studio_console_1794460217001.jpg',
      bpm: '128',
      tonalidad: 'F Minor',
      synthPreset: format === 'music_video' ? 'dembow' : 'bachata',
      protagonista,
      lugar: 'Los Frailes, Santo Domingo Este',
      cast: Array.isArray(cast) ? cast : [],
      scenes: Array.isArray(parsed?.scenes) && parsed.scenes.length > 0 ? parsed.scenes : defaultScenes,
      episodes,
      views: 1,
      likes: 1,
      featured: false,
      publishedAt: new Date().toISOString().split('T')[0],
    };

    res.json({ success: true, production });
  } catch (err) {
    console.error('Cinema produce error:', err);
    res.status(500).json({ success: false, error: 'Error produciendo película/serie' });
  }
});

// ==========================================
// 3B. NARRATED MP4 DOCUMENTARY & REEL RENDERER (FFMPEG + TTS)
// ==========================================
app.post('/api/cinema/render-mp4', async (req: Request, res: Response) => {
  try {
    const {
      title = 'HISTORIA DE SUPERACIÓN BASA',
      subtitle = 'Lic. Pedro Aníbal Baldera Rondón',
      aspect = '16:9',
      scenes = [],
      narrationAudioUrl = '',
      narrationAudioDataUrl = '',
      narrationScript = '',
      voice = 'Fenrir',
      includeEmotionalMusic = true,
      burnSubtitles = true,
      closingQuote = 'El destino no es herencia, es decisión.',
    } = req.body;

    let resolvedAudioDataUrl = narrationAudioDataUrl;

    // If user entered a script without uploading voice audio, auto-generate studio voice via Gemini TTS
    if (!narrationAudioUrl && !resolvedAudioDataUrl && narrationScript && audioAi) {
      try {
        const interaction = await audioAi.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text: String(narrationScript).slice(0, 2200),
              annotations: [
                {
                  type: 'speech_metadata',
                  style: 'Warm, inspiring Dominican documentary narrator, clear and emotional',
                },
              ],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [{ language: 'es-US', voice }],
          },
        });
        if (interaction.output_audio?.data) {
          resolvedAudioDataUrl = `data:${interaction.output_audio.mime_type || 'audio/wav'};base64,${interaction.output_audio.data}`;
        }
      } catch (ttsErr) {
        console.warn('Render MP4 TTS fallback to instrumental bed:', ttsErr);
      }
    }

    const result = await renderNarratedMp4({
      rootDir: __dirname,
      title: String(title),
      subtitle: String(subtitle),
      aspect: aspect === '9:16' ? '9:16' : '16:9',
      scenes: Array.isArray(scenes) ? scenes : [],
      narrationAudioUrl: narrationAudioUrl || undefined,
      narrationAudioDataUrl: resolvedAudioDataUrl || undefined,
      includeEmotionalMusic: Boolean(includeEmotionalMusic),
      burnSubtitles: Boolean(burnSubtitles),
      closingQuote: String(closingQuote || ''),
    });

    res.json({ success: true, ...result });
  } catch (err) {
    console.error('Render MP4 error:', err);
    res.status(500).json({
      success: false,
      error: err instanceof Error ? err.message : 'Error renderizando MP4',
    });
  }
});

// ==========================================
// 4. REAL AI VOICE / TTS ENDPOINT (v1beta)
// ==========================================
app.post('/api/ai/tts', async (req: Request, res: Response) => {
  try {
    const {
      text = 'Bienvenidos a BASA AUDIO VISUAL V11 ULTRA desde Los Frailes, Santo Domingo Este.',
      voice = 'Fenrir',
      style = 'Locutor de radio urbano dominicano energético y profesional',
      language = 'es-US',
      dialogue = null,
    } = req.body;

    if (!audioAi) {
      return res.json({ success: false, fallback: true, message: 'Usando síntesis local del navegador' });
    }

    if (Array.isArray(dialogue) && dialogue.length >= 2) {
      // Multi-speaker screenplay TTS
      const speakerA = dialogue[0].speaker || 'Locutor 1';
      const speakerB = dialogue[1].speaker || 'Locutor 2';
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-tts',
        input: [
          {
            type: 'text',
            text: `${speakerA}: ${dialogue[0].line}`,
            annotations: [{ type: 'speech_metadata', speaker: speakerA, style: 'Dramatic expressive voice' }],
          },
          {
            type: 'text',
            text: `${speakerB}: ${dialogue[1].line}`,
            annotations: [{ type: 'speech_metadata', speaker: speakerB, style: 'Confident rhythmic vocal voice' }],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: {
            speakers: [
              { speaker: speakerA, voice: 'Fenrir' },
              { speaker: speakerB, voice: 'Puck' },
            ],
          },
        },
      });

      const audio = interaction.output_audio;
      if (audio?.data) {
        return res.json({
          success: true,
          audioDataUrl: `data:${audio.mime_type || 'audio/wav'};base64,${audio.data}`,
        });
      }
    } else {
      // Single speaker multi-language TTS
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [{ type: 'speech_metadata', style }],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: String(language || 'es-US'),
              voice,
            },
          ],
        },
      });

      const audio = interaction.output_audio;
      if (audio?.data) {
        return res.json({
          success: true,
          audioDataUrl: `data:${audio.mime_type || 'audio/wav'};base64,${audio.data}`,
        });
      }
    }

    res.json({ success: false, fallback: true, message: 'No audio returned, fallback to browser TTS' });
  } catch (err) {
    console.warn('TTS fallback triggered:', err instanceof Error ? err.message : err);
    res.json({ success: false, fallback: true, message: 'Fallback a síntesis de voz local' });
  }
});

// ==========================================
// 5. AUTONOMOUS 24/7 CHANNEL LAUNCHER
// ==========================================
app.post('/api/autonomous/cycle', async (req: Request, res: Response) => {
  try {
    const {
      contentType = 'music_video', // 'music_video' | 'movie' | 'series'
      tema = 'Noche Rulay en Los Frailes',
      genero = 'Dembow Dominicano',
    } = req.body;

    const genreInfo = GENEROS_RD[genero] || GENEROS_RD['Dembow Dominicano'];
    const isSeries = contentType === 'series';
    const isMovie = contentType === 'movie';

    const prompt = `Genera un lanzamiento autónomo para el canal público BASA TV & Radio (Los Frailes, RD).
Tipo: ${contentType} | Género: ${genero} | Tema: ${tema}
Responde SOLO en JSON:
{
  "title": "TÍTULO EN MAYÚSCULAS",
  "subtitle": "Subtítulo corto de estreno",
  "synopsis": "Sinopsis breve de 2 líneas",
  "lyrics": "Coro y verso corto dominicano",
  "sunoPrompt": "${genreInfo.prompt}, ${tema}",
  "narration": "Frase de estreno para la audiencia en vivo"
}`;

    const parsed = await generateJsonWithGemini(prompt, 7000);

    const prod = {
      id: `auto-${Date.now()}`,
      type: contentType,
      title: (parsed?.title || `${tema.toUpperCase()} (ESTRENO AUTÓNOMO)`),
      subtitle: parsed?.subtitle || `Lanzamiento Automático 24/7 · ${genero}`,
      synopsis: parsed?.synopsis || `Producción autónoma de BASA V11 ULTRA transmitiéndose en vivo en PC, Android y iPhone.`,
      genre: genero,
      year: 2026,
      duration: isSeries ? '2 Episodios' : isMovie ? '1h 24m' : '3:05',
      rating: 'HD · Autónomo 24/7',
      posterUrl: isSeries
        ? '/src/assets/images/poster_el_doble_series_1796523354120.jpg'
        : isMovie
        ? '/src/assets/images/poster_el_forense_film_1796523355870.jpg'
        : '/src/assets/images/cover_dembow_navidad_album_1796523356111.jpg',
      backdropUrl: '/src/assets/images/basa_studio_console_1794460217001.jpg',
      bpm: genreInfo.bpm.split('-')[0],
      tonalidad: genreInfo.key,
      synthPreset: genreInfo.preset,
      protagonista: 'Lic. Pedro Baldera x El Forense',
      lugar: 'Los Frailes, Santo Domingo Este',
      lyrics: parsed?.lyrics || `[Coro]\n${tema} en Los Frailes sonando sin parar,\nBASA V11 ULTRA acaba de estrenar.`,
      sunoPrompt: parsed?.sunoPrompt || `${genreInfo.prompt}, ${tema}`,
      views: 1,
      likes: 1,
      featured: false,
      publishedAt: new Date().toISOString().split('T')[0],
      autonomous: true,
      scenes: [
        {
          sceneNumber: 1,
          title: 'Estreno En Vivo',
          location: 'Los Frailes, RD',
          visualPrompt: `Estreno automático ${tema}`,
          cameraAngle: 'Plano maestro',
          moodColor: '#FFD700',
          narration: parsed?.narration || `Acaba de lanzarse ${tema} en el canal BASA TV & Radio.`,
          dialogue: [{ speaker: 'Cabina BASA', line: '¡Disponible ahora en toda la red!' }],
          durationSec: 8,
        },
      ],
      episodes: isSeries
        ? [
            {
              episodeNumber: 1,
              title: `Episodio 1: ${tema}`,
              duration: '20 min',
              synopsis: 'Estreno generado de forma autónoma por Crew 4 IA.',
              scenes: [
                {
                  sceneNumber: 1,
                  title: 'Escena Inicial',
                  location: 'Santo Domingo Este',
                  visualPrompt: tema,
                  cameraAngle: 'Cinemascope',
                  moodColor: '#FFD700',
                  narration: parsed?.narration || 'Capítulo estreno en BASA TV.',
                  dialogue: [{ speaker: 'El Forense', line: '¡Arrancamos la temporada!' }],
                  durationSec: 8,
                },
              ],
            },
          ]
        : [],
    };

    db.channel.unshift(prod);

    const catalogEntry = {
      id: `track-auto-${Date.now()}`,
      ranking: db.catalog.length + 1,
      titulo: prod.title,
      genero,
      protagonista: 'Crew 4 IA Autónomo',
      lugar: 'Los Frailes, RD',
      bpm: `${prod.bpm} BPM`,
      reproducciones: Math.floor(Math.random() * 1500) + 500,
      likes: Math.floor(Math.random() * 300) + 80,
      estado: 'Estreno 🤖',
      distribuido: true,
      fecha: prod.publishedAt,
    };
    db.catalog.unshift(catalogEntry);

    const logItem = {
      id: prod.id,
      time: new Date().toLocaleTimeString('es-DO', { hour12: false }),
      title: prod.title,
      type: contentType,
      genre: genero,
      status: 'Publicado en Canal TV + Catálogo',
    };
    db.autonomousLog.unshift(logItem);
    db.autonomousLog = db.autonomousLog.slice(0, 30);

    saveDb(db);
    res.json({ success: true, production: prod, catalogEntry, logItem });
  } catch (err) {
    console.error('Autonomous cycle error:', err);
    res.status(500).json({ success: false, error: 'Error en ciclo autónomo' });
  }
});

// ==========================================
// 6. EXISTING CREW 4 IA + CATALOG + MONITOR
// ==========================================
app.post('/api/crew-ai/generate', async (req: Request, res: Response) => {
  try {
    const {
      historia = "Se acerca el doble, carro no prende, goma pinchada, vecina rulay, lechón asado, Los Frailes prendío.",
      protagonista = "El Forense",
      lugar = "Los Frailes, Santo Domingo Este",
      genero = "Dembow Navidad + Perico Ripiao",
      cantidad = 1,
    } = req.body;

    const genreInfo = GENEROS_RD[genero] || GENEROS_RD["Dembow Dominicano"];
    const results = [];

    for (let i = 0; i < Math.min(Math.max(1, cantidad), 10); i++) {
      const prompt = `Eres el productor de música urbana y folclórica dominicana más cotizado de Los Frailes, Santo Domingo Este (BASA AUDIO VISUAL V11 ULTRA, con Lic. Pedro Baldera y El Forense).
Parámetros:
- Género RD: ${genero} (BPM: ${genreInfo.bpm}, Base: ${genreInfo.base})
- Historia: ${historia}
- Protagonista: ${protagonista} | Lugar: ${lugar}
- Tema #${i + 1}

Responde ÚNICAMENTE en JSON:
{
  "titulo": "TÍTULO EN MAYÚSCULAS",
  "bpm": "${genreInfo.bpm}",
  "tonalidad": "${genreInfo.key}",
  "letra": "Letra completa con [Intro], [Verso 1], [Pre-Coro], [Coro - Pegajoso], [Verso 2], [Puente/Mambo], [Outro].",
  "promptSuno": "Prompt en inglés para Suno/Udio: ${genreInfo.prompt}, Story: ${historia}",
  "estructura": "Resumen técnico de instrumentación",
  "potencial": "🔥 Hit Radial / Viral TikTok"
}`;

      const parsed = await generateJsonWithGemini(prompt, 5500);
      if (parsed?.letra && parsed?.promptSuno) {
        results.push({
          numero: i + 1,
          titulo: parsed.titulo || `TEMA #${i + 1} - ${genero.toUpperCase()}`,
          bpm: parsed.bpm || genreInfo.bpm,
          tonalidad: parsed.tonalidad || genreInfo.key,
          base: genreInfo.base,
          letra: parsed.letra,
          promptSuno: parsed.promptSuno,
          estructura: parsed.estructura || "Arreglo optimizado para streaming y radio 24/7",
          potencial: parsed.potencial || "🔥 Viral RD",
          genero,
          protagonista,
          lugar,
          synthPreset: genreInfo.preset,
        });
        continue;
      }

      const titulosPapeleta = [
        "SE ACERCA EL DOBLE",
        "LOS FRAILES PRENDÍO",
        "LA VECINA RULAY",
        "EL LECHÓN EN LA CAJA",
        "LA FREIDORA ENCENDÍA",
        "BAMBAZO DE DICIEMBRE",
      ];
      const selTitulo = titulosPapeleta[(i + Math.floor(Math.random() * 3)) % titulosPapeleta.length];

      const letra = `[Intro - ${genero}]
(¡Atención Los Frailes! BASA AUDIO VISUAL V11 ULTRA en los controles)
(Lic. Pedro Baldera x El Forense... ¡esto es producción pura!)
Llegó ${protagonista} marcando territorio en ${lugar},
Se siente el bajo en el pecho, nadie se va a sentar.

[Verso 1]
${historia}
El carro no prendió pero el piquete está intacto,
La güira raspando al tiro, la tambora dando impacto.

[Coro - Pegajoso & Radial]
¡Prendan la freidora, llegó la bendición!
${protagonista} en la pista, ¡esto es un vacilón!
${lugar} entero cantando esta canción,
BASA V11 ULTRA, ¡pura producción!

[Outro]
BASA AUDIO VISUAL V11 ULTRA · Los Frailes, RD 🇩🇴`;

      const promptSuno = `${genreInfo.prompt}, Story: ${historia}, Protagonist: ${protagonista}, Location: ${lugar}, BPM ${genreInfo.bpm}, Dominican urban slang, super catchy hook, studio radio master`;

      results.push({
        numero: i + 1,
        titulo: `${selTitulo} (Vol. ${i + 1})`,
        bpm: genreInfo.bpm,
        tonalidad: genreInfo.key,
        base: genreInfo.base,
        letra,
        promptSuno,
        estructura: `Intro 15s → Verso 1 → Coro → Verso 2 → Mambo (${genreInfo.base}) → Outro`,
        potencial: i === 0 ? "🔥 Hit Radial #1" : "🚀 Viral TikTok RD",
        genero,
        protagonista,
        lugar,
        synthPreset: genreInfo.preset,
      });
    }

    res.json({ success: true, count: results.length, tracks: results });
  } catch (error) {
    console.error('Error generating tracks:', error);
    res.status(500).json({ success: false, error: 'Error generating tracks' });
  }
});

// ==========================================
// 7. PERMANENT 24/7 TREND DISCOVERY & 10x CREATIVE FACTORY ENGINE
// ==========================================
const CURATED_TREND_BANK = [
  {
    title: 'Juventud que Elige el Lápiz Sobre la Calle',
    temaBase: 'Cambiando los callos por libros, esfuerzo nocturno y visión de futuro en RD',
    category: 'Motivación & Cultura',
    source: 'Radar Tendencias RD',
    suggestedGenre: 'Bachata Moderna / Urbana',
  },
  {
    title: 'Doble Sueldo y Fiesta de Barrio en Los Frailes',
    temaBase: 'Diciembre encendido, colmado a millón, lechón en la acera y alegría dominicana',
    category: 'Música & Viral',
    source: 'Tendencias Santo Domingo',
    suggestedGenre: 'Dembow Navidad + Perico Ripiao',
  },
  {
    title: 'Revolución IA en Estudios Musicales Caribeños',
    temaBase: 'Productores independientes dominicanos creando música y cine 24/7 con inteligencia artificial',
    category: 'Tecnología & Música',
    source: 'Radar Innovación',
    suggestedGenre: 'Pop Urbano RD',
  },
  {
    title: 'Pelota Invernal LIDOM y Coro de Grada',
    temaBase: 'Estadio lleno, cuadrangular en la novena entrada y celebración hasta el amanecer',
    category: 'Deportes & Calle',
    source: 'Tendencias Deportivas RD',
    suggestedGenre: 'Merengue de Calle / Mambo',
  },
  {
    title: 'El Cibao Baja a la Capital con Acordeón',
    temaBase: 'Tambora, güira y fusión típica cibaeña conquistando tarimas internacionales',
    category: 'Folclor & Fusión',
    source: 'Pulso Cibao',
    suggestedGenre: 'Perico Ripiao / Merengue Típico',
  },
  {
    title: 'Cine Barrial: Historias Reales que Inspiran',
    temaBase: 'De un callejón humilde a la pantalla grande sin rendirse ante ningún obstáculo',
    category: 'Cine & Documental',
    source: 'Streaming Tendencias',
    suggestedGenre: 'Son / Bolero RD',
  },
  {
    title: 'Noche de Lluvia, Café y Desamor en Santo Domingo',
    temaBase: 'Guitarra de requinto, recuerdos en el Malecón y cartas que nunca se enviaron',
    category: 'Romántico / Amargue',
    source: 'Top Emocional RD',
    suggestedGenre: 'Bachata Tradicional',
  },
  {
    title: 'Afro-Dembow Caribeno Rompiendo Tarimas Globales',
    temaBase: 'Percusión ancestral de atabales mezclada con bajos 808 de exportación mundial',
    category: 'Fusión Global',
    source: 'Charts Caribeños',
    suggestedGenre: 'Afrobeat RD / Afro-Dembow',
  },
  {
    title: 'Emprendedores Sin Dormir: Turno de Madrugada',
    temaBase: 'Motor encendido, entregas nocturnas, disciplina y fe para sacar la familia adelante',
    category: 'Superación Urbana',
    source: 'Pulso Emprendedor',
    suggestedGenre: 'Trap Dominicano',
  },
  {
    title: 'Salsa Brava del Callejón y Timbal en Vivo',
    temaBase: 'Trompetas doradas, piano montuno y parejas tirando pasos en la pista del barrio',
    category: 'Clásico Tropical',
    source: 'Top Tropical',
    suggestedGenre: 'Salsa Dominicana',
  },
  {
    title: 'La Vecina Rulay y el Apagón con Planta Full',
    temaBase: 'Se fue la luz en el bloque pero prendimos la bocina con alegría y humor de esquina',
    category: 'Comedia & Calle RD',
    source: 'Viral TikTok RD',
    suggestedGenre: 'Dembow Rulay / Bellaco',
  },
  {
    title: 'Raíces Ancestrales: Tambores de Quisqueya',
    temaBase: 'Palos, atabales y cantos de identidad cultural resonando con fuerza moderna',
    category: 'Patrimonio & Ritmo',
    source: 'Cultura Viva RD',
    suggestedGenre: 'Gaga / Palo / Atabales',
  },
];

async function fetchLiveTrendingTopics(): Promise<any[]> {
  const discovered: any[] = [];
  const feeds = [
    {
      url: 'https://news.google.com/rss?hl=es-419&gl=DO&ceid=DO:es-419',
      category: 'Actualidad RD',
      source: 'Google News RD (En Vivo)',
    },
    {
      url: 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=es-419&gl=DO&ceid=DO:es-419',
      category: 'Entretenimiento & Música',
      source: 'Tendencias Entretenimiento (En Vivo)',
    },
  ];

  const genreNames = Object.keys(GENEROS_RD);

  await Promise.all(
    feeds.map(async (feed) => {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3200);
        const resp = await fetch(feed.url, {
          signal: controller.signal,
          headers: { 'User-Agent': 'BASA-V11-TrendBot/1.0' },
        });
        clearTimeout(timer);
        if (!resp.ok) return;
        const xml = await resp.text();
        const itemMatches = [...xml.matchAll(/<item>[\s\S]*?<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/gi)];
        for (let i = 0; i < Math.min(itemMatches.length, 6); i++) {
          const rawTitle = (itemMatches[i][1] || '')
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/\s+-\s+[^-]+$/, '')
            .trim();
          const isHeavyCrimeOrTragedy = /\b(tiroteo|muerto|muere|muerte|asesin|homicid|secuestr|tragedi|masacre|balacera|cadáver|suicid)\b/i.test(
            rawTitle
          );
          if (rawTitle && !isHeavyCrimeOrTragedy && rawTitle.length > 10 && rawTitle.length < 130) {
            const suggestedGenre = genreNames[(discovered.length + i * 3) % genreNames.length];
            discovered.push({
              id: `trend-live-${Date.now()}-${discovered.length}`,
              title: rawTitle,
              temaBase: `Crónica creativa inspirada en: ${rawTitle} — ritmo, cultura viva y visión de estudio`,
              category: feed.category,
              source: feed.source,
              suggestedGenre,
            });
          }
        }
      } catch {
        // Silent graceful fallback to curated trend bank
      }
    })
  );

  // Shuffle curated bank to guarantee endless freshness alongside live headlines
  const shuffledCurated = [...CURATED_TREND_BANK]
    .sort(() => Math.random() - 0.5)
    .map((item, idx) => ({
      id: `trend-rd-${Date.now()}-${idx}`,
      ...item,
    }));

  const combined = [...discovered, ...shuffledCurated];
  // Deduplicate by lowercase title
  const seen = new Set<string>();
  const unique: any[] = [];
  for (const t of combined) {
    const key = String(t.title).toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(t);
    }
  }
  return unique.slice(0, 16);
}

const CREATIVE_ANGLE_BLUEPRINTS = [
  { tag: 'Himno Principal', format: 'music_video' as const, verb: 'Retumba en la Ciudad', vibe: 'energía callejera imparable y coro masivo' },
  { tag: 'Crónica Real / Cine', format: 'movie' as const, verb: 'La Historia Detrás', vibe: 'narrativa cinematográfica emotiva y profunda' },
  { tag: 'Episodio de Serie', format: 'series' as const, verb: 'Temporada Nocturna', vibe: 'suspenso dramático y diálogos urbanos' },
  { tag: 'Versión Viral TikTok', format: 'music' as const, verb: 'Challenge 24/7', vibe: 'hook ultra corto y explosivo de 15 segundos' },
  { tag: 'Acústico de Madrugada', format: 'music' as const, verb: 'Confesión Bajo Lluvia', vibe: 'melodía íntima con guitarra y sentimiento real' },
  { tag: 'Fusión Folclórica', format: 'music_video' as const, verb: 'Tierra & Asfalto', vibe: 'acordeón y güira mezclados con 808 moderno' },
  { tag: 'Edición Colmadón', format: 'music' as const, verb: 'A Millón en la Esquina', vibe: 'ambiente festivo de barrio dominicano' },
  { tag: 'Freestyle de Cabina', format: 'music' as const, verb: 'Sin Guion en Vivo', vibe: 'rima rápida, punchlines afilados y actitud' },
  { tag: 'Sinfonía Nocturna', format: 'music_video' as const, verb: 'Luces Doradas', vibe: 'producción elegante estilo estreno VIP' },
  { tag: 'Legado & Victoria', format: 'movie' as const, verb: 'El Lápiz Triunfa', vibe: 'superación personal, disciplina y triunfo final' },
  { tag: 'Mambo Eléctrico', format: 'music' as const, verb: 'Pista Encendía', vibe: 'metales explosivos, tambora viva y baile continuo' },
  { tag: 'Edición Especial VIP', format: 'series' as const, verb: 'Detrás del Micrófono', vibe: 'documental musical estilo backstage Netflix' },
];

let factoryCycleQueue: Promise<any> = Promise.resolve();

async function runCreative10xFactoryCycle(options?: {
  forceTrendSearch?: boolean;
  customTemaBase?: string;
  customGenero?: string;
  multiplier?: number;
  autoPublish?: boolean;
  customGeminiKey?: string;
}): Promise<{
  batch: any[];
  publishedCount: number;
  factoryState: DbSchema['factoryState'];
}> {
  const executeCycle = async () => {
    const fsState = db.factoryState;
    const multiplier = Math.min(Math.max(Number(options?.multiplier || fsState.multiplier || 10), 10), 15);
    const shouldRotate = options?.forceTrendSearch || (fsState.autoRotateTopic && !options?.customTemaBase);

    // 1. Fetch/refresh trends if empty or rotating
    if (fsState.trends.length === 0 || options?.forceTrendSearch || fsState.cycleCount % 3 === 0) {
      const liveTrends = await fetchLiveTrendingTopics();
      if (liveTrends.length > 0) {
        fsState.trends = liveTrends;
      }
    }

    // 2. Pick a fresh trend & dynamically update TEMA / FRASE BASE DE PRODUCCIÓN
    let activeTrendTitle = fsState.currentTrend;
    let activeTemaBase = options?.customTemaBase?.trim() || fsState.currentTemaBase;

    if (shouldRotate && fsState.trends.length > 0) {
      const recentTrends = new Set(fsState.queue.slice(0, 15).map((q: any) => q.trendTopic));
      const candidate =
        fsState.trends.find((t: any) => !recentTrends.has(t.title)) ||
        fsState.trends[Math.floor(Math.random() * fsState.trends.length)];
      if (candidate) {
        activeTrendTitle = candidate.title;
        activeTemaBase = candidate.temaBase;
        fsState.currentTrend = activeTrendTitle;
        fsState.currentTemaBase = activeTemaBase;
      }
    } else if (options?.customTemaBase?.trim()) {
      fsState.currentTemaBase = options.customTemaBase.trim();
    }

    const allGenres = Object.keys(GENEROS_RD);
    const preferredGenre = options?.customGenero || fsState.generoFocus;
    const lockSingleGenre = preferredGenre && !preferredGenre.startsWith('AUTOMATICO') && GENEROS_RD[preferredGenre];

    // 3. Ask AI (Gemini or Pollinations free text) to craft 10 diverse, superior concepts in JSON
    let aiConcepts: any[] = [];
    const aiPrompt = `Eres el Director Creativo Autónomo de BASA AUDIO VISUAL V11 ULTRA (Lic. Pedro Baldera x El Forense, RD).
Tendencia actual: "${activeTrendTitle}"
Tema / Frase base: "${activeTemaBase}"
Género preferido: "${lockSingleGenre ? preferredGenre : 'Variado entre los 23 géneros dominicanos (Dembow, Perico Ripiao, Bachata, Salsa, Mambo, Trap, Afro-Dembow, Bolero)'}"

Crea EXACTAMENTE ${multiplier} producciones TOTALMENTE DISTINTAS, creativas y superiores (NO repitas el mismo título ni la misma frase; cada una con enfoque único: música, videoclip, historia cinematográfica o serie).
Responde SOLO en JSON con un array llamado "items":
{
  "items": [
    {
      "title": "TÍTULO CREATIVO ÚNICO EN MAYÚSCULAS",
      "temaBase": "Frase o ángulo creativo único derivado de la tendencia",
      "genero": "Uno de los géneros dominicanos",
      "format": "music" | "music_video" | "movie" | "series",
      "hook": "Coro o frase gancho muy pegajosa en español dominicano",
      "verse": "Estrofa de 4 líneas con rima e historia real",
      "visualConcept": "Idea de videoclip o escena audiovisual cinematográfica",
      "promptSuno": "Detailed English music prompt for Suno/Udio with BPM, instruments, mood"
    }
  ]
}`;

    // Use Gemini only when user supplies personal key; 24/7 loop uses Modo Libre (Pollinations + BASA engine) so it never burns Free Tier quota
    const aiResult =
      options?.customGeminiKey && options.customGeminiKey.trim().length > 10
        ? await generateJsonWithGemini(aiPrompt, 6500, options.customGeminiKey)
        : null;
    if (Array.isArray(aiResult?.items) && aiResult.items.length >= 3) {
      aiConcepts = aiResult.items;
    } else {
      // Try Free Pollinations Text Endpoint without blocking long
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 4500);
        const enc = encodeURIComponent(
          `Crea 10 títulos creativos únicos en español separados por | sobre "${activeTrendTitle}" (${activeTemaBase}) para música y cine dominicano. Solo los 10 títulos separados por |.`
        );
        const pResp = await fetch(`https://text.pollinations.ai/${enc}`, { signal: controller.signal });
        clearTimeout(t);
        if (pResp.ok) {
          const rawTxt = await pResp.text();
          const splitTitles = rawTxt
            .split(/[|\n]+/)
            .map((s) => s.replace(/^\d+[\).\-\s]+/, '').trim())
            .filter((s) => s.length >= 6 && s.length <= 75);
          if (splitTitles.length >= 4) {
            aiConcepts = splitTitles.slice(0, multiplier).map((tTitle) => ({ title: tTitle.toUpperCase() }));
          }
        }
      } catch {
        // Fast algorithmic creative multiplier below guarantees 10 unique rich items
      }
    }

    // 4. Build 10 superior, unique, non-repeating items
    const existingTitleSet = new Set(fsState.queue.slice(0, 80).map((q: any) => String(q.title).toUpperCase()));
    const shuffledBlueprints = [...CREATIVE_ANGLE_BLUEPRINTS].sort(() => Math.random() - 0.5);
    const stopWords = new Set([
      'sobre', 'como', 'para', 'entre', 'hacia', 'desde', 'sabemos', 'llego', 'llegó',
      'participar', 'tiene', 'tienen', 'esta', 'este', 'estos', 'estas', 'pero',
      'porque', 'donde', 'cuando', 'quien', 'cual', 'tras', 'ante', 'bajo', 'contra',
      'primer', 'primera', 'nuevo', 'nueva', 'todos', 'todas', 'hace', 'sera', 'será',
    ]);
    const keywords = activeTrendTitle
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3 && !stopWords.has(w.toLowerCase()))
      .slice(0, 4);
    const coreAnchor = keywords.slice(0, 2).join(' ') || 'Quisqueya Dorada';

    const batch: any[] = [];
    const nowTime = new Date().toLocaleTimeString('es-DO', { hour12: false });

    for (let i = 0; i < multiplier; i++) {
      const bp = shuffledBlueprints[i % shuffledBlueprints.length];
      const aiItem = aiConcepts[i] || {};
      const chosenGenero =
        (aiItem.genero && GENEROS_RD[aiItem.genero] ? aiItem.genero : null) ||
        (lockSingleGenre
          ? preferredGenre
          : allGenres[(fsState.cycleCount * 7 + i * 3 + Math.floor(Math.random() * 5)) % allGenres.length]);
      const genreInfo = GENEROS_RD[chosenGenero] || GENEROS_RD['Dembow Dominicano'];
      const batchNum = fsState.totalProduced + i + 1;

      const creativeTitlesPool = [
        `${coreAnchor.toUpperCase()}: ${bp.verb.toUpperCase()}`,
        `CRÓNICA DE ${coreAnchor.toUpperCase()} (${bp.tag.toUpperCase()})`,
        `${bp.tag.toUpperCase()} EN ${chosenGenero.split('/')[0].trim().toUpperCase()}`,
        `FUEGO Y VISIÓN: ${coreAnchor.toUpperCase()} #${batchNum}`,
        `NOCHE DORADA DE ${coreAnchor.toUpperCase()}`,
        `EL CÓDIGO DE ${coreAnchor.toUpperCase()} (${bp.verb.toUpperCase()})`,
      ];

      let rawTitle = (aiItem.title ? String(aiItem.title).toUpperCase() : creativeTitlesPool[i % creativeTitlesPool.length]).trim();
      if (existingTitleSet.has(rawTitle)) {
        rawTitle = `${rawTitle} · EDICIÓN ${batchNum}`;
      }
      existingTitleSet.add(rawTitle);

      const itemTemaBase =
        aiItem.temaBase ||
        `${bp.tag}: ${activeTemaBase} — enfoque de ${bp.vibe} en ritmo ${chosenGenero}`;

      const itemHook =
        aiItem.hook ||
        [
          `¡Sube el volumen que ${coreAnchor} ya prendió, BASA V11 ULTRA lo escribió y lo coronó!`,
          `De la calle pa la historia con el lápiz en la mano, ${activeTrendTitle.slice(0, 40)} suena soberano.`,
          `No hay freno ni pausa, producción 24/7, este ritmo de ${chosenGenero.split('/')[0].trim()} te eleva al nivel siete.`,
          `Entre ${genreInfo.base.split(',')[0]} y corazón dominicano, cada verso nuevo se vuelve legendario.`,
        ][i % 4];

      const itemLyrics =
        aiItem.verse ||
        `[Intro - ${bp.tag} · ${chosenGenero}]
(BASA V11 ULTRA · Tendencia en vivo: ${activeTrendTitle})
[${bp.verb}] — Lic. Pedro Baldera x El Forense en la cabina.

[Verso]
${itemTemaBase}.
Con ${genreInfo.base} retumbando sin bajar la guardia,
De Los Frailes y Pimentel hasta cruzar cada frontera.

[Coro]
${itemHook}`;

      const itemVisual =
        aiItem.visualConcept ||
        `Escena ${bp.tag} en 4K (${bp.vibe}): planos anamórficos dorados inspirados en "${activeTrendTitle}", consola de estudio iluminada y narrativa en tiempo real.`;

      const itemPromptSuno =
        aiItem.promptSuno ||
        `${genreInfo.prompt}, Creative Angle: ${bp.tag} (${bp.vibe}), Trend Theme: ${activeTrendTitle}, Concept: ${itemTemaBase}, Title: ${rawTitle}, ${genreInfo.bpm} BPM, ${genreInfo.key}, radio hit master`;

      const itemFormat: 'music' | 'music_video' | 'movie' | 'series' =
        aiItem.format === 'movie' || aiItem.format === 'series' || aiItem.format === 'music_video' || aiItem.format === 'music'
          ? aiItem.format
          : bp.format;

      batch.push({
        id: `fac-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        batchNum,
        title: rawTitle,
        format: itemFormat,
        genero: chosenGenero,
        bpm: genreInfo.bpm,
        tonalidad: genreInfo.key,
        trendTopic: activeTrendTitle,
        temaBase: itemTemaBase,
        hook: itemHook,
        lyrics: itemLyrics,
        visualConcept: itemVisual,
        promptSuno: itemPromptSuno,
        publishedToChannel: false,
        timestamp: nowTime,
      });
    }

    // 5. Auto-publish top 2 diverse creations (e.g., #1 Videoclip/Música + #2 Serie/Cine) to Canal TV + Catálogo
    let publishedCount = 0;
    const shouldAutoPublish = options?.autoPublish ?? fsState.autoPublishToChannel;
    if (shouldAutoPublish && batch.length > 0) {
      const picks = [batch[0], batch.find((b, idx) => idx > 0 && (b.format === 'movie' || b.format === 'series')) || batch[1]].filter(Boolean);
      for (const pick of picks) {
        pick.publishedToChannel = true;
        const prodType = pick.format === 'series' ? 'series' : pick.format === 'movie' ? 'movie' : 'music_video';
        const genreInfo = GENEROS_RD[pick.genero] || GENEROS_RD['Dembow Dominicano'];
        const posterPool =
          prodType === 'series'
            ? '/src/assets/images/poster_el_doble_series_1796523354120.jpg'
            : prodType === 'movie'
            ? '/src/assets/images/poster_el_forense_film_1796523355870.jpg'
            : '/src/assets/images/cover_dembow_navidad_album_1796523356111.jpg';

        const newProd = {
          id: `auto-10x-${Date.now()}-${publishedCount}`,
          type: prodType,
          title: pick.title,
          subtitle: `Tendencia 24/7 · ${pick.genero}`,
          synopsis: `${pick.temaBase}. ${pick.visualConcept}`,
          genre: pick.genero,
          year: 2026,
          duration: prodType === 'series' ? '2 Episodios' : prodType === 'movie' ? '1h 18m' : '3:12',
          rating: '10x Autónomo · 24/7',
          posterUrl: posterPool,
          backdropUrl: '/src/assets/images/basa_studio_console_1794460217001.jpg',
          bpm: String(pick.bpm).split('-')[0],
          tonalidad: pick.tonalidad,
          synthPreset: genreInfo.preset,
          protagonista: 'Lic. Pedro Baldera x El Forense (Fábrica 24/7)',
          lugar: 'Los Frailes · República Dominicana',
          lyrics: pick.lyrics,
          sunoPrompt: pick.promptSuno,
          views: Math.floor(Math.random() * 900) + 120,
          likes: Math.floor(Math.random() * 180) + 25,
          featured: false,
          publishedAt: new Date().toISOString().split('T')[0],
          autonomous: true,
          scenes: [
            {
              sceneNumber: 1,
              title: pick.title,
              location: 'BASA Studio 24/7',
              visualPrompt: pick.visualConcept,
              cameraAngle: 'Cinemascope Dorado',
              moodColor: '#FFD700',
              narration: pick.hook,
              dialogue: [{ speaker: 'Cabina BASA', line: pick.temaBase }],
              durationSec: 8,
            },
          ],
          episodes:
            prodType === 'series'
              ? [
                  {
                    episodeNumber: 1,
                    title: `Episodio 1: ${pick.title}`,
                    duration: '22 min',
                    synopsis: pick.temaBase,
                    scenes: [
                      {
                        sceneNumber: 1,
                        title: 'Apertura de Tendencia',
                        location: 'Santo Domingo Este',
                        visualPrompt: pick.visualConcept,
                        cameraAngle: 'Travelling HD',
                        moodColor: '#FFD700',
                        narration: pick.hook,
                        dialogue: [{ speaker: 'El Forense', line: pick.temaBase }],
                        durationSec: 8,
                      },
                    ],
                  },
                ]
              : [],
        };

        // Insert right after featured item so featured stays hero while new productions populate rows cleanly
        const featIdx = db.channel.findIndex((c: any) => c.featured);
        if (featIdx >= 0) {
          db.channel.splice(featIdx + 1, 0, newProd);
        } else {
          db.channel.unshift(newProd);
        }
        db.channel = db.channel.slice(0, 60);

        db.catalog.unshift({
          id: `track-10x-${Date.now()}-${publishedCount}`,
          ranking: 1,
          titulo: pick.title,
          genero: pick.genero,
          protagonista: 'Fábrica 10x · BASA V11',
          lugar: 'Los Frailes, RD',
          bpm: `${pick.bpm} BPM`,
          reproducciones: Math.floor(Math.random() * 2500) + 600,
          likes: Math.floor(Math.random() * 400) + 90,
          estado: 'Tendencia 10x 🔥',
          distribuido: true,
          fecha: newProd.publishedAt,
          letra: pick.lyrics,
          promptSuno: pick.promptSuno,
        });
        db.catalog = db.catalog.slice(0, 80);

        db.autonomousLog.unshift({
          id: newProd.id,
          time: nowTime,
          title: pick.title,
          type: prodType,
          genre: pick.genero,
          status: 'Fábrica 10x → Canal TV + Catálogo',
        });
        db.autonomousLog = db.autonomousLog.slice(0, 40);
        publishedCount++;
      }
    }

    fsState.queue = [...batch, ...fsState.queue].slice(0, 100);
    fsState.totalProduced += batch.length;
    fsState.cycleCount += 1;
    fsState.lastCycleAt = new Date().toISOString();

    saveDb(db);
    return { batch, publishedCount, factoryState: fsState };
  };

  const resultPromise = factoryCycleQueue.then(() => executeCycle(), () => executeCycle());
  factoryCycleQueue = resultPromise.catch(() => {});
  return resultPromise;
}

app.get('/api/factory/status', async (_req: Request, res: Response) => {
  if (db.factoryState.trends.length === 0) {
    db.factoryState.trends = await fetchLiveTrendingTopics();
    saveDb(db);
  }
  res.json({ success: true, factoryState: db.factoryState });
});

app.post('/api/factory/trends', async (req: Request, res: Response) => {
  try {
    const trends = await fetchLiveTrendingTopics();
    db.factoryState.trends = trends;
    if (req.body?.applyFreshTopic !== false && trends.length > 0) {
      const recentTrends = new Set(db.factoryState.queue.slice(0, 12).map((q: any) => q.trendTopic));
      const picked =
        trends.find((t: any) => !recentTrends.has(t.title)) ||
        trends[Math.floor(Math.random() * trends.length)];
      if (picked) {
        db.factoryState.currentTrend = picked.title;
        db.factoryState.currentTemaBase = picked.temaBase;
      }
    }
    saveDb(db);
    res.json({ success: true, trends, factoryState: db.factoryState });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Error buscando tendencias' });
  }
});

app.post('/api/factory/produce-10x', async (req: Request, res: Response) => {
  try {
    const {
      forceTrendSearch = true,
      customTemaBase,
      customGenero,
      multiplier = 10,
      autoPublish,
      customGeminiKey,
    } = req.body || {};

    const result = await runCreative10xFactoryCycle({
      forceTrendSearch: Boolean(forceTrendSearch),
      customTemaBase,
      customGenero,
      multiplier: Number(multiplier) || 10,
      autoPublish,
      customGeminiKey,
    });

    res.json({
      success: true,
      batchCount: result.batch.length,
      publishedCount: result.publishedCount,
      batch: result.batch,
      factoryState: result.factoryState,
      channelCount: db.channel.length,
      catalogCount: db.catalog.length,
    });
  } catch (err) {
    console.error('Factory 10x error:', err);
    res.status(500).json({ success: false, error: 'Error produciendo lote 10x' });
  }
});

app.patch('/api/factory/config', (req: Request, res: Response) => {
  const {
    active,
    autoRotateTopic,
    autoPublishToChannel,
    intervalSec,
    multiplier,
    generoFocus,
    currentTemaBase,
    currentTrend,
    clearQueue,
  } = req.body || {};

  if (typeof active === 'boolean') db.factoryState.active = active;
  if (typeof autoRotateTopic === 'boolean') db.factoryState.autoRotateTopic = autoRotateTopic;
  if (typeof autoPublishToChannel === 'boolean') db.factoryState.autoPublishToChannel = autoPublishToChannel;
  if (typeof intervalSec === 'number') db.factoryState.intervalSec = Math.min(Math.max(intervalSec, 15), 300);
  if (typeof multiplier === 'number') db.factoryState.multiplier = Math.min(Math.max(multiplier, 10), 15);
  if (typeof generoFocus === 'string') db.factoryState.generoFocus = generoFocus;
  if (typeof currentTemaBase === 'string' && currentTemaBase.trim()) {
    db.factoryState.currentTemaBase = currentTemaBase.trim();
  }
  if (typeof currentTrend === 'string' && currentTrend.trim()) {
    db.factoryState.currentTrend = currentTrend.trim();
  }
  if (clearQueue === true) {
    db.factoryState.queue = [];
  }

  saveDb(db);
  res.json({ success: true, factoryState: db.factoryState });
});

app.get('/api/catalog', (_req: Request, res: Response) => {
  res.json({ success: true, catalog: db.catalog });
});

app.post('/api/catalog', (req: Request, res: Response) => {
  const { titulo, genero, reproducciones = 0, likes = 0, protagonista = "El Forense", lugar = "Los Frailes" } = req.body;
  if (!titulo || !genero) {
    return res.status(400).json({ error: "Título y género son obligatorios" });
  }

  const genreInfo = GENEROS_RD[genero] || { bpm: "130 BPM" };
  const newTrack = {
    id: `track-${Date.now()}`,
    ranking: db.catalog.length + 1,
    titulo: String(titulo).toUpperCase(),
    genero,
    protagonista,
    lugar,
    bpm: genreInfo.bpm,
    reproducciones: Number(reproducciones) || 0,
    likes: Number(likes) || 0,
    estado: "Nuevo 🆕",
    distribuido: false,
    fecha: new Date().toISOString().split('T')[0],
  };

  db.catalog.unshift(newTrack);
  saveDb(db);
  res.json({ success: true, track: newTrack, total: db.catalog.length });
});

app.patch('/api/catalog/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const track = db.catalog.find((t) => t.id === id);
  if (!track) return res.status(404).json({ error: "Track no encontrado" });

  if (req.body.like) track.likes += 1;
  if (req.body.reproducciones) track.reproducciones += Number(req.body.reproducciones);
  if (req.body.distribuido !== undefined) track.distribuido = Boolean(req.body.distribuido);
  if (req.body.estado) track.estado = String(req.body.estado);

  saveDb(db);
  res.json({ success: true, track });
});

app.get('/api/monitor', (_req: Request, res: Response) => {
  const now = new Date();
  const baseListeners = 420;
  const minuteVariation = Math.floor(Math.sin(now.getMinutes() / 5) * 80);
  const randomJitter = Math.floor(Math.random() * 40 - 20);
  const activeListeners = Math.max(180, baseListeners + minuteVariation + randomJitter);

  res.json({
    timestamp: now.toISOString(),
    formattedTime: now.toLocaleTimeString('es-DO', { hour12: true }),
    station: "BASA AUDIO VISUAL V11 ULTRA",
    location: "Los Frailes, Santo Domingo Este, RD 🇩🇴",
    producers: "Lic. Pedro Baldera x El Forense",
    listenersNow: activeListeners,
    listenersDelta: "+18% vs hora previa",
    playsToday: 18450 + Math.floor(now.getSeconds() * 3.5),
    playsDelta: "+24% tendencia alta",
    newFollowers: 86 + Math.floor(now.getMinutes() / 2),
    estimatedRevenueUsd: 142.50 + (now.getHours() * 3.2),
    estimatedRevenueDop: (142.50 + (now.getHours() * 3.2)) * 60.5,
    queueCount: db.channel.length,
    factoryProducedTotal: db.factoryState.totalProduced,
    factoryActive: db.factoryState.active,
    activeTransmission: "24/7 EN VIVO ININTERRUMPIDO",
    healthStatus: "100% OPERACIONAL - TASA DE BIT: 320 KBPS AAC+",
  });
});

async function startServer() {
  // Always serve generated & rendered MP4 media with Range header support for iPhone/Android/Desktop video streaming
  const mediaDir = path.join(__dirname, 'public', 'media');
  fs.mkdirSync(mediaDir, { recursive: true });
  app.use('/media', express.static(mediaDir, { acceptRanges: true, maxAge: '1h' }));

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static(path.join(__dirname, 'dist'), { acceptRanges: true }));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req: Request, res: Response, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (result?.code) {
          const safeCode = result.code.replace(
            /const transport = normalizeModuleRunnerTransport\(\(\(\) => \{[\s\S]*?\}\)\(\)\);/,
            `const transport = normalizeModuleRunnerTransport({\n\tasync connect() {},\n\tasync disconnect() {},\n\tasync send() {}\n});`
          );
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
          res.send(safeCode);
          return;
        }
      } catch {
        // fall through to vite.middlewares
      }
      next();
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`🔥 BASA AUDIO VISUAL V11 ULTRA server listening on http://0.0.0.0:${PORT}`);

    // Permanent 24/7 Continuous Factory Background Loop (never stops producing!)
    if (db.factoryState.active && db.factoryState.queue.length === 0) {
      setTimeout(() => {
        runCreative10xFactoryCycle({ forceTrendSearch: true, multiplier: 10 }).catch(() => {});
      }, 2500);
    }

    let lastServerRunMs = Date.now();
    setInterval(() => {
      if (!db.factoryState.active) return;
      const intervalMs = Math.max(15, db.factoryState.intervalSec || 45) * 1000;
      if (Date.now() - lastServerRunMs >= intervalMs) {
        lastServerRunMs = Date.now();
        runCreative10xFactoryCycle({
          forceTrendSearch: db.factoryState.autoRotateTopic,
          multiplier: db.factoryState.multiplier || 10,
        }).catch(() => {});
      }
    }, 5000);
  });
}

startServer();
