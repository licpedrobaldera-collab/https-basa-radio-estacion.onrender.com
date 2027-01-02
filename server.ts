import express, { Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import { renderNarratedMp4 } from './utils/ffmpegRenderer';
import { generateProBackingTrack48k, ProSynthPreset } from './utils/proMusicEngine';
import { mountYoelfriStudio } from './utils/yoelfriRoutes';
import { mountCinema8kStudio } from './utils/cinema8kRoutes';
import { mountMultiAiOrchestrator } from './utils/multiAiRoutes';
import { mountNasaOmniSeries } from './utils/nasaOmniRoutes';
import { mountNetflixRadar } from './utils/netflixRadarRoutes';
import { mountFreeAiMagnet } from './utils/freeAiMagnetRoutes';
import { mountEightCameraStudio } from './utils/eightCameraRoutes';
import { mountAlwaysOnFactory247 } from './utils/alwaysOnFactoryRoutes';
import { mountCharacterActors } from './utils/characterActorRoutes';
import { mountEpisode45m } from './utils/episode45mRoutes';
import type { DualBroadcastController } from './utils/dualBroadcastEngine';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);
let dualBroadcastRef: DualBroadcastController | null = null;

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

export const OFFICIAL_AUTHOR = 'Lic. Pedro Baldera · El Forense de la Música';
export const OFFICIAL_STUDIO = 'BASA AUDIO VISIÓN INTERNACIONAL';

// Persistent JSON Database & Runtime Media / Masters Archive Vault (kept outside public/ so vite build stays lean)
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'basa_db.json');
const STATIC_MEDIA_DIR = path.join(DATA_DIR, 'static_media');
const RUNTIME_MEDIA_DIR = path.join(DATA_DIR, 'runtime_media');
const MASTERS_ARCHIVE_DIR = path.join(DATA_DIR, 'masters_archive');

interface DbSchema {
  catalog: any[];
  channel: any[];
  autonomousLog: any[];
  archive: any[];
  webhooks: any[];
  socialBroadcasts: any[];
  liveRadarHits: any[];
  discoveredGenres: any[];
  lastRadarScanAt: string;
  radarAutoGuard: boolean;
  publicationHistory: any[];
  viewEvents: any[];
  analyticsConfig: {
    rpmUsd: number;
    dopRate: number;
  };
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
  generoFocus: 'AUTOMATICO (Todos los Géneros RD + Mundiales)',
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
    if (!fs.existsSync(MASTERS_ARCHIVE_DIR)) {
      fs.mkdirSync(MASTERS_ARCHIVE_DIR, { recursive: true });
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

      const savedAnalytics = parsed.analyticsConfig || {};
      return {
        catalog,
        channel,
        autonomousLog: Array.isArray(parsed.autonomousLog) ? parsed.autonomousLog : [],
        archive: Array.isArray(parsed.archive) ? parsed.archive : [],
        webhooks: Array.isArray(parsed.webhooks) ? parsed.webhooks : [],
        socialBroadcasts: Array.isArray(parsed.socialBroadcasts) ? parsed.socialBroadcasts : [],
        liveRadarHits: Array.isArray(parsed.liveRadarHits) ? parsed.liveRadarHits : [],
        discoveredGenres: Array.isArray(parsed.discoveredGenres) ? parsed.discoveredGenres : [],
        lastRadarScanAt: typeof parsed.lastRadarScanAt === 'string' ? parsed.lastRadarScanAt : '',
        radarAutoGuard: typeof parsed.radarAutoGuard === 'boolean' ? parsed.radarAutoGuard : true,
        publicationHistory: Array.isArray(parsed.publicationHistory) ? parsed.publicationHistory : [],
        viewEvents: Array.isArray(parsed.viewEvents) ? parsed.viewEvents : [],
        analyticsConfig: {
          rpmUsd: Number(savedAnalytics.rpmUsd) > 0 ? Number(savedAnalytics.rpmUsd) : 3.5,
          dopRate: Number(savedAnalytics.dopRate) > 0 ? Number(savedAnalytics.dopRate) : 60.5,
        },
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
    archive: [],
    webhooks: [],
    socialBroadcasts: [],
    liveRadarHits: [],
    discoveredGenres: [],
    lastRadarScanAt: '',
    radarAutoGuard: true,
    publicationHistory: [],
    viewEvents: [],
    analyticsConfig: {
      rpmUsd: 3.5,
      dopRate: 60.5,
    },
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

function recordPublicationEntry(params: {
  productionId: string;
  title: string;
  genre?: string;
  isrcCode?: string;
  destination: string;
  publicUrl?: string;
  mediaUrl?: string;
  status?: 'published' | 'failed';
  notes?: string;
}) {
  const entry = {
    id: `pub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productionId: params.productionId,
    title: String(params.title || 'Producción BASA').toUpperCase(),
    genre: params.genre || 'Multigénero',
    isrcCode: params.isrcCode || '',
    destination: params.destination,
    publicUrl: params.publicUrl || '/feed.xml',
    mediaUrl: params.mediaUrl || '',
    status: params.status || 'published',
    notes: params.notes || '',
    publishedAt: new Date().toISOString(),
  };
  db.publicationHistory.unshift(entry);
  db.publicationHistory = db.publicationHistory.slice(0, 200);
  return entry;
}

function recordPlayEventEntry(params: {
  productionId: string;
  title: string;
  platform?: string;
  isrcCode?: string;
  deltaViews?: number;
}) {
  const delta = Math.max(1, Math.min(100, Number(params.deltaViews) || 1));
  const rpm = db.analyticsConfig?.rpmUsd || 3.5;
  const estUsd = (delta / 1000) * rpm;
  const entry = {
    id: `view-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productionId: params.productionId,
    title: String(params.title || 'Producción BASA').toUpperCase(),
    platform: params.platform || 'Canal BASA TV',
    isrcCode: params.isrcCode || '',
    deltaViews: delta,
    rpmUsd: rpm,
    estimatedUsd: Number(estUsd.toFixed(6)),
    timestamp: new Date().toISOString(),
  };
  db.viewEvents.unshift(entry);
  db.viewEvents = db.viewEvents.slice(0, 300);
  return entry;
}

// Quota cooldown circuit breaker so exhausted Free Tier keys never spam 429 errors
let serverGeminiCooldownUntilMs = 0;

// Active Gemini Interactions API model cascade (fastest live-verified first)
const ACTIVE_GEMINI_TEXT_MODELS: { id: string; thinkingLevel: 'minimal' | 'low' }[] = [
  { id: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
  { id: 'gemini-helium', thinkingLevel: 'low' },
  { id: 'gemini-4-hydrogen', thinkingLevel: 'low' },
];

let lastActiveGeminiModel = 'gemini-3.5-flash-lite';
let lastGeminiLatencyMs: number | null = null;
let lastGeminiSuccessAt = '';

function extractJsonSafely(raw: string): any | null {
  const cleaned = String(raw || '').trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned);
  } catch {
    const fenced = cleaned.match(/```json\s*([\s\S]*?)\s*```/i) || cleaned.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (!fenced) return null;
    try {
      return JSON.parse(fenced[1]);
    } catch {
      return null;
    }
  }
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('Quota exceeded');
}

async function runGeminiInteraction(
  client: GoogleGenAI,
  prompt: string,
  options: { jsonMode?: boolean; timeoutMs?: number; trackGlobal?: boolean } = {}
): Promise<{ text: string; model: string; latencyMs: number } | null> {
  const { jsonMode = false, timeoutMs = 8000, trackGlobal = true } = options;
  const perModelTimeout = Math.max(3000, Math.min(timeoutMs, 6500));

  for (const candidate of ACTIVE_GEMINI_TEXT_MODELS) {
    const t0 = Date.now();
    try {
      const reqBody: any = {
        model: candidate.id,
        input: prompt,
        generation_config: { thinking_level: candidate.thinkingLevel },
        store: false,
      };
      if (jsonMode) {
        reqBody.response_format = { type: 'text', mime_type: 'application/json' };
      }
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`${candidate.id} timeout`)), perModelTimeout)
      );
      const interaction: any = await Promise.race([
        client.interactions.create(reqBody),
        timeoutPromise,
      ]);
      const text = String(interaction?.output_text || '').trim();
      if (text) {
        const latencyMs = Date.now() - t0;
        if (trackGlobal) {
          lastActiveGeminiModel = candidate.id;
          lastGeminiLatencyMs = latencyMs;
          lastGeminiSuccessAt = new Date().toISOString();
        }
        return { text, model: candidate.id, latencyMs };
      }
    } catch (err) {
      if (trackGlobal && isQuotaError(err)) {
        if (Date.now() >= serverGeminiCooldownUntilMs) {
          console.info('Gemini quota exhausted; engaging 15m Modo Libre cooldown cleanly.');
        }
        serverGeminiCooldownUntilMs = Date.now() + 15 * 60 * 1000;
        return null;
      }
      const msg = err instanceof Error ? err.message.slice(0, 120) : 'timeout';
      console.info(`Gemini [${candidate.id}] failover:`, msg);
    }
  }
  return null;
}

// Helper for safe Gemini JSON call via modern Interactions API + active model cascade
async function generateJsonWithGemini(prompt: string, timeoutMs = 9500, customKey?: string): Promise<any | null> {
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

  const result = await runGeminiInteraction(client, prompt, {
    jsonMode: true,
    timeoutMs,
    trackGlobal: !hasCustomKey,
  });
  if (!result) return null;
  return extractJsonSafely(result.text);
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

app.get('/api/ai/models-status', (_req: Request, res: Response) => {
  res.json({
    success: true,
    apiSurface: 'Interactions API (ai.interactions.create)',
    keyConfigured: Boolean(ai),
    cooldownActive: Date.now() < serverGeminiCooldownUntilMs,
    activePrimaryModel: lastActiveGeminiModel,
    lastLatencyMs: lastGeminiLatencyMs,
    lastSuccessAt: lastGeminiSuccessAt,
    cascade: ACTIVE_GEMINI_TEXT_MODELS.map((m) => m.id),
    ttsModels: ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'],
    musicModels: ['lyria-4', 'lyria-3.5', 'lyria-3-clip-preview'],
  });
});

app.post('/api/ai/free-text', async (req: Request, res: Response) => {
  try {
    const { prompt = '', customGeminiKey = '', fallbackText = '' } = req.body || {};
    if (!prompt.trim()) {
      return res.status(400).json({ success: false, error: 'El prompt es obligatorio' });
    }

    // 1. Optional user-supplied Gemini API key if provided (via Interactions API)
    if (customGeminiKey && String(customGeminiKey).trim().length > 10) {
      try {
        const customAi = new GoogleGenAI({
          apiKey: String(customGeminiKey).trim(),
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const gRes = await runGeminiInteraction(customAi, prompt, {
          timeoutMs: 7000,
          trackGlobal: false,
        });
        if (gRes?.text) {
          return res.json({ success: true, engine: `gemini-optional:${gRes.model}`, text: gRes.text });
        }
      } catch (e) {
        console.warn('Optional Gemini key failed, falling back to Modo Libre:', e);
      }
    }

    // 2. Server-side Gemini Interactions API (fast primary: gemini-3.5-flash-lite)
    if (ai && Date.now() >= serverGeminiCooldownUntilMs) {
      const sRes = await runGeminiInteraction(ai, prompt, { timeoutMs: 6500 });
      if (sRes?.text) {
        return res.json({
          success: true,
          engine: `gemini-interactions:${sRes.model}`,
          latencyMs: sRes.latencyMs,
          text: sRes.text,
        });
      }
    }

    // 3. Unlimited Free Mode fallback: Pollinations.ai text API (Zero API Key required!)
    const freeText = await generateTextWithPollinations(prompt, 11000);
    if (freeText) {
      return res.json({ success: true, engine: 'pollinations-free', text: freeText });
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
    protagonista: payload.protagonista || OFFICIAL_AUTHOR,
    authorCredit: payload.authorCredit || OFFICIAL_AUTHOR,
    studioBrand: payload.studioBrand || OFFICIAL_STUDIO,
    isrcCode: payload.isrcCode || generateIsrcCode(db.channel.length + db.archive.length + 1),
    awardCategory: payload.awardCategory || 'Composición Oficial BASA',
    lugar: payload.lugar || 'Los Frailes, Santo Domingo Este -> Global',
    cast: Array.isArray(payload.cast) ? payload.cast : [],
    lyrics: payload.lyrics || '',
    sunoPrompt: payload.sunoPrompt || '',
    geminiMusicPrompt: payload.geminiMusicPrompt || '',
    audioDataUrl: payload.audioDataUrl || '',
    masterAudioUrl: payload.masterAudioUrl || payload.audioDataUrl || '',
    masterWavUrl: payload.masterWavUrl || '',
    videoDataUrl: payload.videoDataUrl || '',
    verticalVideoUrl: payload.verticalVideoUrl || '',
    narrationAudioUrl: payload.narrationAudioUrl || '',
    scriptText: payload.scriptText || '',
    youtubeTitle: payload.youtubeTitle || `${payload.title} | ${OFFICIAL_STUDIO}`,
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
  recordPublicationEntry({
    productionId: newProd.id,
    title: newProd.title,
    genre: newProd.genre,
    isrcCode: newProd.isrcCode,
    destination: 'Canal BASA TV + RSS 2.0 + JSON Feed',
    publicUrl: '/feed.xml',
    mediaUrl: newProd.videoDataUrl || newProd.masterAudioUrl || '',
  });
  saveDb(db);

  dispatchWebhooksAndLogs({
    title: newProd.title,
    genre: newProd.genre,
    language: payload.language || 'es',
    isrcCode: newProd.isrcCode,
    awardCategory: newProd.awardCategory,
    audioUrl: newProd.masterAudioUrl || undefined,
    wavUrl: newProd.masterWavUrl || undefined,
    videoUrl: newProd.videoDataUrl || undefined,
    lyrics: newProd.lyrics,
    onlyAutoFire: true,
  }).catch(() => {});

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
  if (req.body.view) {
    item.views = (item.views || 0) + 1;
    recordPlayEventEntry({
      productionId: item.id,
      title: item.title,
      platform: String(req.body.platform || 'Canal BASA TV'),
      isrcCode: item.isrcCode,
      deltaViews: 1,
    });
  }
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
  fs.mkdirSync(RUNTIME_MEDIA_DIR, { recursive: true });
  const isWav = mimeType.toLowerCase().includes('wav');
  const ext = isWav ? 'wav' : 'mp3';
  const fileName = `lyria_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${ext}`;
  const filePath = path.join(RUNTIME_MEDIA_DIR, fileName);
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
// 2D. PRO 48kHz STUDIO FULL-SONG VOCAL + BAND MASTER RENDERER (SUNO / MUREKA QUALITY)
// ==========================================
function parseLyricsIntoVocalSections(letra: string, djIntro: string): { verse: string; chorus: string; bridge: string } {
  const cleanLines = (raw: string) =>
    raw
      .replace(/\[[^\]]*\]/g, '')
      .replace(/\([^)]*BASA[^)]*\)/gi, '')
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length > 2)
      .join(', ');

  const text = String(letra || '');
  const sections = text.split(/\[(?=(?:Intro|Verso|Verse|Couplet|Strofa|Strophe|Pre-Coro|Coro|Chorus|Refrain|Ritornello|Puente|Bridge|Outro))/i);

  let verseText = '';
  let chorusText = '';
  let bridgeText = '';

  for (const sec of sections) {
    const low = sec.toLowerCase();
    const body = cleanLines(sec);
    if (!body) continue;
    if ((low.startsWith('coro') || low.startsWith('chorus') || low.startsWith('refrain') || low.startsWith('ritornello')) && !chorusText) {
      chorusText = body;
    } else if ((low.startsWith('verso') || low.startsWith('verse') || low.startsWith('couplet') || low.startsWith('strofa') || low.startsWith('strophe')) && !verseText) {
      verseText = body;
    } else if ((low.startsWith('puente') || low.startsWith('bridge') || low.startsWith('outro')) && !bridgeText) {
      bridgeText = body;
    }
  }

  const fallbackAll = cleanLines(text);
  const chunks = fallbackAll.split(/,\s*/).filter(Boolean);
  if (!verseText) {
    verseText = chunks.slice(0, Math.max(2, Math.ceil(chunks.length / 3))).join(', ') || cleanLines(djIntro);
  }
  if (!chorusText) {
    chorusText = chunks.slice(Math.ceil(chunks.length / 3), Math.ceil((chunks.length * 2) / 3)).join(', ') || verseText;
  }
  if (!bridgeText) {
    bridgeText = chunks.slice(Math.ceil((chunks.length * 2) / 3)).join(', ') || chorusText;
  }

  return {
    verse: verseText.slice(0, 220),
    chorus: chorusText.slice(0, 220),
    bridge: bridgeText.slice(0, 200),
  };
}

async function synthesizeMusicalVocalStem(
  text: string,
  outPath: string,
  vocalStyleDesc: string,
  ttsLang: string,
  shortLang: string,
  voice = 'Fenrir'
): Promise<boolean> {
  if (!text.trim()) return false;

  // 1. Primary: Gemini 3.8 Flash TTS with musical rhythmic vocal performance metadata
  if (audioAi && Date.now() >= serverGeminiCooldownUntilMs) {
    try {
      const interaction = await Promise.race([
        audioAi.interactions.create({
          model: 'gemini-3.8-flash-lite-tts',
          input: [
            {
              type: 'text',
              text: text.trim(),
              annotations: [{ type: 'speech_metadata', style: vocalStyleDesc }],
            },
          ],
          response_format: { type: 'audio' },
          generation_config: {
            speech_config: [{ language: ttsLang, voice }],
          },
          store: false,
        }),
        new Promise<never>((_, rej) => setTimeout(() => rej(new Error('TTS timeout')), 9000)),
      ]);
      const audio = interaction?.output_audio;
      if (audio?.data) {
        fs.writeFileSync(outPath, Buffer.from(audio.data, 'base64'));
        return true;
      }
    } catch (e) {
      if (isQuotaError(e)) {
        serverGeminiCooldownUntilMs = Date.now() + 15 * 60 * 1000;
      }
    }
  }

  // 2. Unlimited Free Fallback: Google Translate TTS chunked cleanly
  try {
    const cleanText = text.trim().slice(0, 195);
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(shortLang)}&q=${encodeURIComponent(cleanText)}`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const resp = await fetch(url, { signal: ctrl.signal, headers: { 'User-Agent': 'Mozilla/5.0' } });
    clearTimeout(timer);
    if (resp.ok) {
      const buf = Buffer.from(await resp.arrayBuffer());
      if (buf.byteLength > 1000) {
        const mp3Path = `${outPath}.mp3`;
        fs.writeFileSync(mp3Path, buf);
        const conv = spawnSync('ffmpeg', ['-y', '-i', mp3Path, '-ar', '48000', '-ac', '2', outPath], { stdio: 'ignore' });
        if (conv.status === 0 && fs.existsSync(outPath)) return true;
      }
    }
  } catch {
    // ignore
  }
  return false;
}

function generateIsrcCode(seqNum?: number): string {
  const num = String((seqNum ?? db.archive.length + 1) % 100000).padStart(5, '0');
  return `DO-BASA-26-${num}`;
}

function buildArchiveCertificateTxt(record: any): string {
  return `====================================================================
CERTIFICADO OFICIAL DE AUTORÍA, COMPOSICIÓN Y MASTER 48kHz
ESTUDIO CINEMATOGRÁFICO Y MUSICAL: ${record.studioBrand || OFFICIAL_STUDIO}
AUTOR Y COMPOSITOR TITULAR: ${record.authorCredit || OFFICIAL_AUTHOR}
====================================================================

CÓDIGO ISRC OFICIAL: ${record.isrcCode}
ID DE ARCHIVO MAESTRO: ${record.id}
FECHA DE REGISTRO: ${record.createdAt}
CATEGORÍA DE PREMIO / CERTAMEN: ${record.awardCategory}

TÍTULO DE LA OBRA: ${record.title}
GÉNERO MUSICAL: ${record.genre}
IDIOMA: ${record.language?.toUpperCase() || 'ES'}
TEMPO & TONALIDAD: ${record.bpm} BPM · ${record.key}
CALIBRACIÓN: 48,000 Hz Stereo · Concert A=440 Hz · Master EBU R128 (-14 LUFS)

TENDENCIA / INSPIRACIÓN GLOBAL: ${record.trendTopic}
TEMA BASE DE PRODUCCIÓN: ${record.temaBase}

ARCHIVOS DE RESPALDO PERMANENTE:
- Audio MP3 Master (320 kbps / 48 kHz): ${record.masterMp3Url || 'N/A'}
- Audio WAV Estudio (24-bit/16-bit PCM 48 kHz): ${record.masterWavUrl || 'N/A'}

--------------------------------------------------------------------
LETRA OFICIAL DE COMPOSICIÓN:
--------------------------------------------------------------------
${record.lyrics || ''}

--------------------------------------------------------------------
PROMPT DE PRODUCCIÓN IA / ARREGLO ORQUESTAL:
--------------------------------------------------------------------
${record.sunoPrompt || ''}

====================================================================
© 2026 ${OFFICIAL_AUTHOR} — ${OFFICIAL_STUDIO}.
Todos los derechos patrimoniales y morales reservados a nivel mundial.
República Dominicana -> Plataformas Globales.
====================================================================
`;
}

function savePermanentArchiveRecord(params: {
  id?: string;
  title: string;
  genre: string;
  language?: string;
  bpm: string;
  key: string;
  trendTopic?: string;
  temaBase?: string;
  lyrics?: string;
  sunoPrompt?: string;
  awardCategory?: string;
  mp3FilePath?: string;
  wavFilePath?: string;
  hasVocals?: boolean;
  durationSec?: number;
}): any {
  fs.mkdirSync(MASTERS_ARCHIVE_DIR, { recursive: true });
  const id = params.id || `arch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const safeSlug =
    String(params.title || 'basa_hit')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 30) || 'basa_hit';
  const isrcCode = generateIsrcCode(db.archive.length + db.catalog.length + 1);

  let masterMp3Url = '';
  let masterWavUrl = '';

  if (params.mp3FilePath && fs.existsSync(params.mp3FilePath)) {
    const destMp3 = `${safeSlug}_${isrcCode}.mp3`;
    fs.copyFileSync(params.mp3FilePath, path.join(MASTERS_ARCHIVE_DIR, destMp3));
    masterMp3Url = `/masters_archive/${destMp3}`;
  }
  if (params.wavFilePath && fs.existsSync(params.wavFilePath)) {
    const destWav = `${safeSlug}_${isrcCode}.wav`;
    fs.copyFileSync(params.wavFilePath, path.join(MASTERS_ARCHIVE_DIR, destWav));
    masterWavUrl = `/masters_archive/${destWav}`;
  }

  const record = {
    id,
    title: String(params.title).toUpperCase(),
    genre: params.genre,
    language: params.language || 'es',
    bpm: String(params.bpm || '126').split('-')[0],
    key: params.key || 'A Minor',
    isrcCode,
    awardCategory: params.awardCategory || 'Latin Grammy / Premio Soberano — Composición Internacional',
    authorCredit: OFFICIAL_AUTHOR,
    studioBrand: OFFICIAL_STUDIO,
    trendTopic: params.trendTopic || 'Tendencia Internacional 2026',
    temaBase: params.temaBase || 'Producción Maestro 10/10 BASA',
    lyrics: params.lyrics || '',
    sunoPrompt: params.sunoPrompt || '',
    masterMp3Url: masterMp3Url || undefined,
    masterWavUrl: masterWavUrl || undefined,
    certificateUrl: `/api/archive/certificate/${id}`,
    hasVocals: Boolean(params.hasVocals),
    durationSec: Number(params.durationSec) || 32,
    createdAt: new Date().toISOString(),
  };

  const certFile = `${safeSlug}_${isrcCode}_CERTIFICADO.txt`;
  fs.writeFileSync(path.join(MASTERS_ARCHIVE_DIR, certFile), buildArchiveCertificateTxt(record), 'utf-8');

  db.archive.unshift(record);
  db.archive = db.archive.slice(0, 120);
  pruneMastersArchive(3);
  saveDb(db);
  return record;
}

function pruneMastersArchive(maxAudioFiles = 3) {
  try {
    if (!fs.existsSync(MASTERS_ARCHIVE_DIR)) return;
    const audioFiles = fs
      .readdirSync(MASTERS_ARCHIVE_DIR)
      .filter((n) => /\.(mp3|wav|mp4)$/i.test(n))
      .map((name) => {
        const full = path.join(MASTERS_ARCHIVE_DIR, name);
        try {
          return { full, mtimeMs: fs.statSync(full).mtimeMs };
        } catch {
          return null;
        }
      })
      .filter((x): x is { full: string; mtimeMs: number } => Boolean(x))
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    for (const stale of audioFiles.slice(maxAudioFiles)) {
      try {
        fs.unlinkSync(stale.full);
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore cleanup error
  }
}

async function renderProSongMaster48k(params: {
  titulo: string;
  genero: string;
  language?: string;
  bpm?: string;
  chords?: string[];
  synthPreset?: ProSynthPreset;
  letra?: string;
  djIntroScript?: string;
  vocalStyle?: string;
  instrumentalOnly?: boolean;
  voice?: string;
  includeVocals?: boolean;
  archiveCopy?: boolean;
  keepWav?: boolean;
  trendTopic?: string;
  temaBase?: string;
  sunoPrompt?: string;
  awardCategory?: string;
}): Promise<{
  audioUrl: string;
  wavUrl?: string;
  mp3Url: string;
  mp3DiskPath: string;
  wavDiskPath?: string;
  sampleRate: number;
  bitrate: string;
  durationSec: number;
  hasVocals: boolean;
  archiveRecord?: any;
}> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa-master-'));
  try {
    const genreInfo = ALL_GENRES[params.genero] || GENEROS_RD['Dembow Dominicano'];
    const langCode = params.language || 'es';
    const langMeta = LANGUAGE_META[langCode] || LANGUAGE_META.es;
    const numericBpm = Math.min(
      185,
      Math.max(72, parseInt(String(params.bpm || genreInfo.bpm).replace(/[^0-9]/g, ''), 10) || 126)
    );
    const resolvedPreset = (params.synthPreset || genreInfo.preset) as ProSynthPreset;
    const chords =
      Array.isArray(params.chords) && params.chords.length > 0
        ? params.chords
        : resolvedPreset === 'bachata'
        ? ['Em', 'C', 'G', 'D']
        : resolvedPreset === 'salsa'
        ? ['Dm', 'Bb', 'C', 'A']
        : ['Am', 'F', 'C', 'G'];

    const backingWav = path.join(tmpDir, 'backing.wav');
    const backingInfo = generateProBackingTrack48k({
      outPath: backingWav,
      bpm: numericBpm,
      chords,
      preset: resolvedPreset,
      bars: 16,
    });

    fs.mkdirSync(RUNTIME_MEDIA_DIR, { recursive: true });
    const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const safeSlug =
      String(params.titulo)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '')
        .slice(0, 26) || 'master';
    const mp3Name = `${safeSlug}_48k_${stamp}.mp3`;
    const wavName = `${safeSlug}_48k_${stamp}.wav`;
    const finalMp3 = path.join(RUNTIME_MEDIA_DIR, mp3Name);
    const finalWav = params.keepWav === false ? path.join(tmpDir, wavName) : path.join(RUNTIME_MEDIA_DIR, wavName);

    let hasVocals = false;
    const shouldSing = params.includeVocals !== false && !params.instrumentalOnly && Boolean(params.letra || params.djIntroScript);

    if (shouldSing) {
      const versePath = path.join(tmpDir, 'v_verse.wav');
      const chorusPath = path.join(tmpDir, 'v_chorus.wav');
      const bridgePath = path.join(tmpDir, 'v_bridge.wav');
      const sections = parseLyricsIntoVocalSections(params.letra || '', params.djIntroScript || '');
      const genreSingStyle = `Musical rhythmic studio vocalist singing ${params.genero} in ${langMeta.name} (${params.vocalStyle || 'expressive commercial lead voice, energetic rhythmic phrasing'})`;

      const [okVerse, okChorus, okBridge] = await Promise.all([
        synthesizeMusicalVocalStem(
          sections.verse,
          versePath,
          `${genreSingStyle} - smooth verse delivery`,
          langMeta.ttsLang,
          langCode,
          params.voice || 'Fenrir'
        ),
        synthesizeMusicalVocalStem(
          sections.chorus,
          chorusPath,
          `${genreSingStyle} - passionate catchy chorus lead`,
          langMeta.ttsLang,
          langCode,
          params.voice || 'Fenrir'
        ),
        synthesizeMusicalVocalStem(
          sections.bridge,
          bridgePath,
          `${genreSingStyle} - emotional bridge & outro`,
          langMeta.ttsLang,
          langCode,
          params.voice || 'Fenrir'
        ),
      ]);

      const activeStems: { path: string; delayMs: number }[] = [];
      if (okVerse) activeStems.push({ path: versePath, delayMs: Math.round(backingInfo.verseStartSec * 1000) });
      if (okChorus) activeStems.push({ path: chorusPath, delayMs: Math.round(backingInfo.chorusStartSec * 1000) });
      if (okBridge) activeStems.push({ path: bridgePath, delayMs: Math.round(backingInfo.bridgeStartSec * 1000) });

      if (activeStems.length > 0) {
        hasVocals = true;
        const ffArgs: string[] = ['-y', '-i', backingWav];
        activeStems.forEach((st) => ffArgs.push('-i', st.path));

        const vocalChains = activeStems
          .map(
            (st, idx) =>
              `[${idx + 1}:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,` +
              `highpass=f=95,equalizer=f=2900:t=q:w=1.4:g=2.8,` +
              `acompressor=threshold=-16dB:ratio=3:attack=8:release=140,` +
              `aecho=0.8:0.86:38|76:0.24|0.12,` +
              `adelay=${st.delayMs}|${st.delayMs},volume=1.45[vs${idx}]`
          )
          .join(';');

        const mixInputs = activeStems.map((_, idx) => `[vs${idx}]`).join('');
        const vocalBusFilter =
          activeStems.length > 1
            ? `${vocalChains};${mixInputs}amix=inputs=${activeStems.length}:duration=longest:normalize=0,asplit=2[vlead][vsc]`
            : `${vocalChains};[vs0]asplit=2[vlead][vsc]`;

        const fullFilter =
          `${vocalBusFilter};` +
          `[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo[bed];` +
          `[bed][vsc]sidechaincompress=threshold=0.025:ratio=3.2:attack=22:release=260[ducked];` +
          `[ducked][vlead]amix=inputs=2:duration=first:normalize=0,` +
          `loudnorm=I=-14:TP=-1.0:LRA=7[master]`;

        const mixRes = spawnSync(
          'ffmpeg',
          [
            ...ffArgs,
            '-filter_complex',
            fullFilter,
            '-map',
            '[master]',
            '-c:a',
            'pcm_s16le',
            '-ar',
            '48000',
            '-ac',
            '2',
            finalWav,
          ],
          { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf-8' }
        );

        if (mixRes.status !== 0 || !fs.existsSync(finalWav)) {
          fs.copyFileSync(backingWav, finalWav);
          hasVocals = false;
        }
      } else {
        fs.copyFileSync(backingWav, finalWav);
      }
    } else {
      fs.copyFileSync(backingWav, finalWav);
    }

    spawnSync(
      'ffmpeg',
      ['-y', '-i', finalWav, '-c:a', 'libmp3lame', '-b:a', '320k', '-ar', '48000', '-ac', '2', finalMp3],
      { stdio: 'ignore' }
    );

    const mp3Exists = fs.existsSync(finalMp3);
    const wavSaved = params.keepWav !== false && fs.existsSync(finalWav);
    const audioUrl = mp3Exists ? `/media/${mp3Name}` : wavSaved ? `/media/${wavName}` : '';
    const wavUrl = wavSaved ? `/media/${wavName}` : undefined;

    let archiveRecord: any = undefined;
    if (params.archiveCopy) {
      archiveRecord = savePermanentArchiveRecord({
        title: params.titulo,
        genre: params.genero,
        language: langCode,
        bpm: String(numericBpm),
        key: genreInfo.key,
        trendTopic: params.trendTopic,
        temaBase: params.temaBase,
        lyrics: params.letra,
        sunoPrompt: params.sunoPrompt,
        awardCategory: params.awardCategory,
        mp3FilePath: mp3Exists ? finalMp3 : undefined,
        wavFilePath: wavSaved ? finalWav : undefined,
        hasVocals,
        durationSec: Math.round(backingInfo.durationSec),
      });
    }

    pruneRuntimeMedia(2);

    return {
      audioUrl,
      wavUrl,
      mp3Url: audioUrl,
      mp3DiskPath: finalMp3,
      wavDiskPath: wavSaved ? finalWav : undefined,
      sampleRate: 48000,
      bitrate: '320 kbps / 48 kHz Stereo',
      durationSec: Math.round(backingInfo.durationSec),
      hasVocals,
      archiveRecord,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function pruneRuntimeMedia(maxFiles = 2) {
  try {
    if (!fs.existsSync(RUNTIME_MEDIA_DIR)) return;
    const files = fs
      .readdirSync(RUNTIME_MEDIA_DIR)
      .map((name) => {
        const full = path.join(RUNTIME_MEDIA_DIR, name);
        try {
          const stat = fs.statSync(full);
          return stat.isFile() ? { full, mtimeMs: stat.mtimeMs } : null;
        } catch {
          return null;
        }
      })
      .filter((x): x is { full: string; mtimeMs: number } => Boolean(x))
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    if (files.length > maxFiles) {
      for (const oldFile of files.slice(maxFiles)) {
        try {
          fs.unlinkSync(oldFile.full);
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore cleanup error
  }
}

function mapExternalGenreToStudio(externalGenre: string): {
  studioGenre: string;
  preset: ServerSynthPreset;
  bpm: string;
  key: string;
} {
  const g = (externalGenre || '').toLowerCase();
  if (g.includes('dembow')) {
    return { studioGenre: 'Dembow Dominicano', preset: 'dembow', bpm: '128', key: 'F# Minor' };
  }
  if (g.includes('merengue') || g.includes('típico') || g.includes('tipico')) {
    return { studioGenre: 'Merengue Clásico', preset: 'ripiao', bpm: '138', key: 'D Major' };
  }
  if (g.includes('bachata')) {
    return { studioGenre: 'Bachata Moderna / Urbana', preset: 'bachata', bpm: '126', key: 'E Minor' };
  }
  if (g.includes('salsa') || g.includes('tropical')) {
    return { studioGenre: 'Salsa Dura Internacional', preset: 'salsa', bpm: '104', key: 'G Minor' };
  }
  if (g.includes('urbano') || g.includes('urban') || g.includes('reggaeton') || g.includes('reggaetón')) {
    return { studioGenre: 'Reggaetón Moderno', preset: 'reggaeton', bpm: '96', key: 'C# Minor' };
  }
  if (g.includes('hip-hop') || g.includes('hip hop') || g.includes('rap') || g.includes('trap') || g.includes('drill')) {
    return { studioGenre: 'Trap / Drill Urbano', preset: 'trap_drill', bpm: '140', key: 'C Minor' };
  }
  if (g.includes('afro') || g.includes('amapiano')) {
    return { studioGenre: 'Afrobeats / Afro-Pop', preset: 'afrobeat', bpm: '112', key: 'A Minor' };
  }
  if (g.includes('dance') || g.includes('electronic') || g.includes('house') || g.includes('techno') || g.includes('edm')) {
    return { studioGenre: 'Electronic / House / EDM', preset: 'pop_rock', bpm: '126', key: 'F Minor' };
  }
  if (g.includes('r&b') || g.includes('soul') || g.includes('jazz') || g.includes('blues')) {
    return { studioGenre: 'R&B / Neo-Soul Global', preset: 'rnb_jazz', bpm: '88', key: 'Eb Major' };
  }
  if (g.includes('soundtrack') || g.includes('classical') || g.includes('score') || g.includes('instrumental')) {
    return { studioGenre: 'Cine Épico / Orquestal 4K', preset: 'orchestral', bpm: '94', key: 'D Minor' };
  }
  if (g.includes('mexic') || g.includes('latin') || g.includes('sierreno') || g.includes('corrido') || g.includes('cumbia')) {
    return { studioGenre: 'Bachata Moderna / Urbana', preset: 'bachata', bpm: '120', key: 'A Minor' };
  }
  if (g.includes('k-pop') || g.includes('j-pop') || g.includes('pop') || g.includes('rock') || g.includes('country') || g.includes('alternative') || g.includes('indie')) {
    return { studioGenre: 'Pop / Rock Comercial', preset: 'pop_rock', bpm: '120', key: 'G Major' };
  }
  return { studioGenre: 'Reggaetón Moderno', preset: 'reggaeton', bpm: '100', key: 'A Minor' };
}

let isRadarScanRunning = false;

async function scanOnlineMusicMonitors(): Promise<{
  hits: any[];
  discoveredGenres: any[];
  newGenresFound: number;
  lastRadarScanAt: string;
}> {
  if (isRadarScanRunning && db.liveRadarHits.length > 0) {
    return {
      hits: db.liveRadarHits,
      discoveredGenres: db.discoveredGenres,
      newGenresFound: 0,
      lastRadarScanAt: db.lastRadarScanAt,
    };
  }

  isRadarScanRunning = true;
  try {
    const markets: Array<{ code: string; label: 'RD' | 'US/Global' | 'Latino' | 'Europa' }> = [
      { code: 'do', label: 'RD' },
      { code: 'us', label: 'US/Global' },
      { code: 'mx', label: 'Latino' },
      { code: 'es', label: 'Europa' },
    ];

    const results = await Promise.allSettled(
      markets.map(async (m) => {
        const res = await fetch(`https://itunes.apple.com/${m.code}/rss/topsongs/limit=18/json`, {
          signal: AbortSignal.timeout(5000),
          headers: { 'User-Agent': 'BASA-Audio-Vision-Monitor/11.0' },
        });
        if (!res.ok) return [];
        const json: any = await res.json();
        const entries = Array.isArray(json?.feed?.entry) ? json.feed.entry : [];
        return entries.map((entry: any, idx: number) => {
          const title = String(entry?.['im:name']?.label || 'Hit En Tendencia').trim();
          const artist = String(entry?.['im:artist']?.label || 'Artista Chart').trim();
          const externalGenre = String(entry?.category?.attributes?.label || entry?.category?.attributes?.term || 'Pop').trim();
          const mapped = mapExternalGenreToStudio(externalGenre);
          const imgs = Array.isArray(entry?.['im:image']) ? entry['im:image'] : [];
          const artworkUrl = imgs[imgs.length - 1]?.label || imgs[0]?.label || '';
          const links = Array.isArray(entry?.link) ? entry.link : entry?.link ? [entry.link] : [];
          const audioLink = links.find((l: any) => l?.attributes?.type?.includes('audio') || l?.attributes?.rel === 'enclosure');
          const htmlLink = links.find((l: any) => l?.attributes?.rel === 'alternate');
          const releaseDate = String(entry?.['im:releaseDate']?.attributes?.label || entry?.['im:releaseDate']?.label || '').slice(0, 10);
          const id = `${m.code}-${String(entry?.id?.attributes?.['im:id'] || idx + 1)}`;

          const alreadyOutperformed = db.factoryState.queue.some(
            (q: any) =>
              q.sourceHitId === id ||
              (q.trendTopic && String(q.trendTopic).toLowerCase().includes(title.toLowerCase().slice(0, 16)))
          );

          return {
            id,
            rank: idx + 1,
            title,
            artist,
            genre: externalGenre,
            mappedStudioGenre: mapped.studioGenre,
            market: m.label,
            previewAudioUrl: audioLink?.attributes?.href || undefined,
            artworkUrl: artworkUrl || undefined,
            releaseDate: releaseDate || undefined,
            externalUrl: htmlLink?.attributes?.href || entry?.id?.label || undefined,
            outperformed: alreadyOutperformed,
          };
        });
      })
    );

    const collectedHits: any[] = [];
    for (const r of results) {
      if (r.status === 'fulfilled' && Array.isArray(r.value)) {
        collectedHits.push(...r.value);
      }
    }

    let newGenresFound = 0;
    const genreMap = new Map<string, any>();
    for (const existing of db.discoveredGenres) {
      if (existing?.name) genreMap.set(String(existing.name).toLowerCase(), existing);
    }

    for (const hit of collectedHits) {
      const gKey = hit.genre.toLowerCase();
      const mapped = mapExternalGenreToStudio(hit.genre);
      if (!ALL_GENRES[hit.genre]) {
        ALL_GENRES[hit.genre] = {
          bpm: mapped.bpm,
          base: `Fusión captada en vivo (${hit.genre}) + arreglos 48kHz BASA`,
          prompt: `${hit.genre} international chart sound, ${mapped.bpm} BPM, ${mapped.key}, crisp 48kHz studio master`,
          key: mapped.key,
          preset: mapped.preset,
        };
      }

      if (!genreMap.has(gKey)) {
        newGenresFound += 1;
        genreMap.set(gKey, {
          id: `genre-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: hit.genre,
          sourceMarket: hit.market,
          mappedPreset: mapped.preset,
          mappedStudioGenre: mapped.studioGenre,
          suggestedBpm: mapped.bpm,
          suggestedKey: mapped.key,
          sampleHitTitle: hit.title,
          sampleArtist: hit.artist,
          detectedAt: new Date().toISOString(),
          createdCount: 0,
        });
      }
    }

    if (collectedHits.length > 0) {
      db.liveRadarHits = collectedHits.slice(0, 80);
    }
    db.discoveredGenres = Array.from(genreMap.values()).slice(0, 40);
    db.lastRadarScanAt = new Date().toISOString();

    if (db.radarAutoGuard && collectedHits.length > 0) {
      const topLiveTrends = collectedHits.slice(0, 8).map((h) => ({
        title: `RADAR ${h.market}: ${h.title} (${h.genre})`,
        source: `iTunes Live Chart ${h.market}`,
        suggestedGenre: h.mappedStudioGenre,
        temaBase: `Respuesta creativa 10x superior al hit "${h.title}" de ${h.artist} en género ${h.genre}, producida 1 de 1 por ${OFFICIAL_AUTHOR} bajo ${OFFICIAL_STUDIO}.`,
      }));
      const existingTitles = new Set((db.factoryState.trends || []).map((t: any) => t.title));
      const merged = [...topLiveTrends.filter((t) => !existingTitles.has(t.title)), ...(db.factoryState.trends || [])];
      db.factoryState.trends = merged.slice(0, 20);
    }

    saveDb(db);
    return {
      hits: db.liveRadarHits,
      discoveredGenres: db.discoveredGenres,
      newGenresFound,
      lastRadarScanAt: db.lastRadarScanAt,
    };
  } finally {
    isRadarScanRunning = false;
  }
}

async function renderYouTube16x9Mp4(params: {
  audioPath: string;
  outMp4Name: string;
  title: string;
  subtitle: string;
  genre: string;
  isrcCode: string;
}): Promise<string | undefined> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa-ytmp4-'));
  try {
    if (!params.audioPath || !fs.existsSync(params.audioPath)) return undefined;
    fs.mkdirSync(RUNTIME_MEDIA_DIR, { recursive: true });
    const outPath = path.join(RUNTIME_MEDIA_DIR, params.outMp4Name);
    const bgAsset = path.join(__dirname, 'src', 'assets', 'images', 'basa_studio_console_1794460217001.jpg');
    const hasBg = fs.existsSync(bgAsset);

    const fHeader = path.join(tmpDir, 'header.txt');
    const fTitle = path.join(tmpDir, 'title.txt');
    const fSub = path.join(tmpDir, 'sub.txt');
    const fFooter = path.join(tmpDir, 'footer.txt');

    fs.writeFileSync(fHeader, `${OFFICIAL_STUDIO}  |  1 DE 1 ESTRENO MUNDIAL`, 'utf-8');
    fs.writeFileSync(fTitle, String(params.title).slice(0, 44), 'utf-8');
    fs.writeFileSync(fSub, `${params.genre}  •  ${params.subtitle}`.slice(0, 70), 'utf-8');
    fs.writeFileSync(fFooter, `Autor: ${OFFICIAL_AUTHOR}   |   ISRC: ${params.isrcCode}`, 'utf-8');

    const escFile = (p: string) => p.replace(/\\/g, '/').replace(/:/g, '\\:');

    const inputArgs = hasBg
      ? ['-loop', '1', '-i', bgAsset, '-i', params.audioPath]
      : ['-f', 'lavfi', '-i', 'color=c=0x09090d:s=1280x720:r=24', '-i', params.audioPath];

    const filterComplex =
      `[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,` +
      `drawbox=x=0:y=0:w=1280:h=720:color=black@0.58:t=fill,` +
      `drawbox=x=60:y=56:w=1160:h=4:color=0xFFD700@0.85:t=fill,` +
      `drawbox=x=60:y=654:w=1160:h=4:color=0xFFD700@0.85:t=fill[bg];` +
      `[1:a]showwaves=s=1160x180:mode=cline:colors=0xFFD700|0xF59E0B:rate=24[waves];` +
      `[bg][waves]overlay=60:420[withwaves];` +
      `[withwaves]drawtext=textfile='${escFile(fHeader)}':fontcolor=0xFFD700:fontsize=24:x=(w-text_w)/2:y=88,` +
      `drawtext=textfile='${escFile(fTitle)}':fontcolor=white:fontsize=50:x=(w-text_w)/2:y=165,` +
      `drawtext=textfile='${escFile(fSub)}':fontcolor=0xD4D4D8:fontsize=26:x=(w-text_w)/2:y=240,` +
      `drawtext=textfile='${escFile(fFooter)}':fontcolor=0xFFD700:fontsize=22:x=(w-text_w)/2:y=615[vout]`;

    const res = spawnSync(
      'ffmpeg',
      [
        '-y',
        ...inputArgs,
        '-filter_complex',
        filterComplex,
        '-map',
        '[vout]',
        '-map',
        '1:a',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-tune',
        'stillimage',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        '-movflags',
        '+faststart',
        outPath,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf-8', timeout: 60_000 }
    );

    if (res.status === 0 && fs.existsSync(outPath) && fs.statSync(outPath).size > 10_000) {
      pruneRuntimeMedia(2);
      return `/media/${params.outMp4Name}`;
    }
    return undefined;
  } catch (err) {
    console.warn('YouTube 16:9 MP4 render failed:', err);
    return undefined;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function dispatchWebhooksAndLogs(payload: {
  title: string;
  genre: string;
  language?: string;
  isrcCode?: string;
  awardCategory?: string;
  trendTopic?: string;
  audioUrl?: string;
  wavUrl?: string;
  videoUrl?: string;
  lyrics?: string;
  onlyAutoFire?: boolean;
  targetWebhookId?: string;
}): Promise<any[]> {
  const targets = db.webhooks.filter((w: any) => {
    if (!w.active) return false;
    if (payload.targetWebhookId && w.id !== payload.targetWebhookId) return false;
    if (payload.onlyAutoFire && !w.autoFire) return false;
    return isSafeExternalUrl(w.url);
  });

  if (targets.length === 0) return [];

  const summaryLine =
    `🏆 NUEVO ESTRENO INTERNACIONAL | ${OFFICIAL_STUDIO}\n` +
    `✍️ Autor: ${OFFICIAL_AUTHOR}\n` +
    `🎵 Título: ${payload.title} (${payload.genre}${payload.language ? ` · ${payload.language.toUpperCase()}` : ''})\n` +
    (payload.isrcCode ? `📀 ISRC: ${payload.isrcCode}\n` : '') +
    (payload.awardCategory ? `🥇 Certamen: ${payload.awardCategory}\n` : '') +
    (payload.audioUrl ? `🎧 Master 48kHz: ${payload.audioUrl}\n` : '') +
    (payload.videoUrl ? `🎬 Video Master: ${payload.videoUrl}` : '');

  const results: any[] = [];
  await Promise.all(
    targets.map(async (hook: any) => {
      let bodyPayload: any;
      if (hook.platform === 'discord') {
        bodyPayload = {
          username: 'BASA AUDIO VISIÓN INTERNACIONAL',
          content: summaryLine,
          embeds: [
            {
              title: payload.title,
              description: (payload.lyrics || payload.trendTopic || '').slice(0, 600),
              color: 16766720,
              fields: [
                { name: 'Autor', value: OFFICIAL_AUTHOR, inline: true },
                { name: 'Estudio', value: OFFICIAL_STUDIO, inline: true },
                { name: 'Género', value: payload.genre, inline: true },
                { name: 'ISRC', value: payload.isrcCode || 'DO-BASA-26', inline: true },
              ],
            },
          ],
        };
      } else if (hook.platform === 'slack') {
        bodyPayload = { text: summaryLine };
      } else {
        bodyPayload = {
          event: 'basa.new_release',
          studio: OFFICIAL_STUDIO,
          author: OFFICIAL_AUTHOR,
          title: payload.title,
          genre: payload.genre,
          language: payload.language || 'es',
          isrcCode: payload.isrcCode || null,
          awardCategory: payload.awardCategory || null,
          trendTopic: payload.trendTopic || null,
          audioUrl: payload.audioUrl || null,
          wavUrl: payload.wavUrl || null,
          videoUrl: payload.videoUrl || null,
          lyrics: payload.lyrics || '',
          timestamp: new Date().toISOString(),
        };
      }

      const logId = `bcast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 5000);
        const resp = await fetch(hook.url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'User-Agent': 'BASA-V11-Syndication/1.0' },
          body: JSON.stringify(bodyPayload),
          signal: ctrl.signal,
        });
        clearTimeout(t);
        const ok = resp.ok;
        hook.lastStatus = ok ? `OK ${resp.status}` : `HTTP ${resp.status}`;
        hook.lastFiredAt = new Date().toISOString();
        const entry = {
          id: logId,
          title: payload.title,
          channelType: 'webhook',
          target: `${hook.name} (${hook.platform})`,
          status: ok ? 'sent' : 'failed',
          httpCode: resp.status,
          message: ok ? `Enviado correctamente (HTTP ${resp.status})` : `Respuesta HTTP ${resp.status}`,
          timestamp: new Date().toISOString(),
        };
        db.socialBroadcasts.unshift(entry);
        recordPublicationEntry({
          productionId: payload.isrcCode || logId,
          title: payload.title,
          genre: payload.genre,
          isrcCode: payload.isrcCode,
          destination: `Webhook: ${hook.name} (${hook.platform})`,
          publicUrl: hook.url,
          mediaUrl: payload.videoUrl || payload.audioUrl || '',
          status: ok ? 'published' : 'failed',
          notes: entry.message,
        });
        results.push(entry);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error de red';
        hook.lastStatus = `Error: ${msg.slice(0, 40)}`;
        hook.lastFiredAt = new Date().toISOString();
        const entry = {
          id: logId,
          title: payload.title,
          channelType: 'webhook',
          target: `${hook.name} (${hook.platform})`,
          status: 'failed',
          message: msg.slice(0, 120),
          timestamp: new Date().toISOString(),
        };
        db.socialBroadcasts.unshift(entry);
        recordPublicationEntry({
          productionId: payload.isrcCode || logId,
          title: payload.title,
          genre: payload.genre,
          isrcCode: payload.isrcCode,
          destination: `Webhook: ${hook.name} (${hook.platform})`,
          publicUrl: hook.url,
          mediaUrl: payload.videoUrl || payload.audioUrl || '',
          status: 'failed',
          notes: entry.message,
        });
        results.push(entry);
      }
    })
  );

  db.socialBroadcasts = db.socialBroadcasts.slice(0, 80);
  saveDb(db);
  return results;
}

app.post('/api/suno-studio/render-master', async (req: Request, res: Response) => {
  try {
    const {
      titulo = 'ESTRENO BASA',
      genero = 'Bachata Tradicional',
      language = 'es',
      bpm = '126',
      chords = ['Am', 'F', 'C', 'G'],
      synthPreset = 'bachata',
      letra = '',
      djIntroScript = '',
      vocalStyle = '',
      instrumentalOnly = false,
      voice = 'Fenrir',
      saveToArchive = true,
      trendTopic = '',
      temaBase = '',
      sunoPrompt = '',
      awardCategory = '',
    } = req.body || {};

    const rendered = await renderProSongMaster48k({
      titulo,
      genero,
      language,
      bpm,
      chords,
      synthPreset,
      letra,
      djIntroScript,
      vocalStyle,
      instrumentalOnly,
      voice,
      archiveCopy: Boolean(saveToArchive),
      trendTopic,
      temaBase,
      sunoPrompt,
      awardCategory,
    });

    res.json({
      success: true,
      audioUrl: rendered.audioUrl,
      wavUrl: rendered.wavUrl,
      mp3Url: rendered.mp3Url,
      sampleRate: rendered.sampleRate,
      bitrate: rendered.bitrate,
      durationSec: rendered.durationSec,
      hasVocals: rendered.hasVocals,
      archiveRecord: rendered.archiveRecord,
    });
  } catch (err) {
    console.error('Render master error:', err);
    res.status(500).json({ success: false, error: 'Error masterizando pista 48kHz' });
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
          store: false,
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
        store: false,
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
        store: false,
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
  {
    title: 'Gala Internacional Latin Grammy & Premio Soberano',
    temaBase: 'Composición magistral con arreglos sinfónicos y esencia caribeña digna de alfombra roja',
    category: 'Premios Internacionales',
    source: 'Radar Premios Globales',
    suggestedGenre: 'Bachata Moderna / Urbana',
  },
  {
    title: 'Billboard Global Crossover: Del Barrio al Madison Square Garden',
    temaBase: 'Fusión bilingüe español-inglés con guitarra de requinto, 808 profundo y coro de estadio',
    category: 'Charts Mundiales',
    source: 'Global Music Radar',
    suggestedGenre: 'Reggaeton Internacional',
  },
  {
    title: 'Sinfonía del Lápiz: Banda Sonora Cinematográfica Internacional',
    temaBase: 'Historia de superación contada con cuerdas épicas, piano concertista y mensaje universal',
    category: 'Cine & Oscar Score',
    source: 'Festival Cine Mundial',
    suggestedGenre: 'Cine Orquestal / Épico',
  },
  {
    title: 'Fusión Afro-Caribeña Rompiendo Récords en Europa y América',
    temaBase: 'Log drum amapiano, percusión viva y voces melódicas en múltiples idiomas',
    category: 'Récord Viral Global',
    source: 'Tendencias Globales IA',
    suggestedGenre: 'Afrobeats / Amapiano',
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
      source: 'Tendencias Entretenimiento RD (En Vivo)',
    },
    {
      url: 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=en-US&gl=US&ceid=US:en',
      category: 'Global Music & Awards',
      source: 'Billboard / Global Music News (Live)',
    },
    {
      url: 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=es-419&gl=MX&ceid=MX:es-419',
      category: 'Música Latina Internacional',
      source: 'Radar Latino Global (En Vivo)',
    },
  ];

  const genreNames = Object.keys(ALL_GENRES);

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
        for (let i = 0; i < Math.min(itemMatches.length, 5); i++) {
          const rawTitle = (itemMatches[i][1] || '')
            .replace(/&amp;/g, '&')
            .replace(/&quot;/g, '"')
            .replace(/&#39;/g, "'")
            .replace(/\s+-\s+[^-]+$/, '')
            .trim();
          const isHeavyCrimeOrTragedy = /\b(tiroteo|muerto|muere|muerte|asesin|homicid|secuestr|tragedi|masacre|balacera|cadáver|suicid|shooting|killed|murder|dead|death)\b/i.test(
            rawTitle
          );
          if (rawTitle && !isHeavyCrimeOrTragedy && rawTitle.length > 10 && rawTitle.length < 130) {
            const suggestedGenre = genreNames[(discovered.length + i * 5) % genreNames.length];
            discovered.push({
              id: `trend-live-${Date.now()}-${discovered.length}`,
              title: rawTitle,
              temaBase: `Composición internacional inspirada en: ${rawTitle} — sello ${OFFICIAL_STUDIO}`,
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
  return unique.slice(0, 20);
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

    const allGenres = Object.keys(ALL_GENRES);
    const preferredGenre = options?.customGenero || fsState.generoFocus;
    const lockSingleGenre = preferredGenre && !preferredGenre.startsWith('AUTOMATICO') && ALL_GENRES[preferredGenre];

    // 3. Ask AI (Gemini or Pollinations free text) to craft 10 diverse, award-caliber concepts in JSON
    let aiConcepts: any[] = [];
    const aiPrompt = `Eres el Director Creativo Internacional de ${OFFICIAL_STUDIO} (${OFFICIAL_AUTHOR}).
Tendencia actual: "${activeTrendTitle}"
Tema / Frase base: "${activeTemaBase}"
Género preferido: "${lockSingleGenre ? preferredGenre : 'Variado entre los 35 géneros RD y Mundiales (Dembow, Bachata, Perico Ripiao, Salsa, Pop Internacional, Afrobeats, R&B, Trap, Cine Orquestal)'}"

Crea EXACTAMENTE ${multiplier} producciones TOTALMENTE DISTINTAS, dignas de premios internacionales (Latin Grammy, Billboard, Premio Soberano) y récord de audiencias. NO repitas títulos.
Responde SOLO en JSON con un array llamado "items":
{
  "items": [
    {
      "title": "TÍTULO CREATIVO ÚNICO EN MAYÚSCULAS",
      "temaBase": "Frase o ángulo creativo único derivado de la tendencia",
      "genero": "Uno de los 35 géneros RD o Mundiales",
      "format": "music" | "music_video" | "movie" | "series",
      "hook": "Coro o frase gancho inolvidable",
      "verse": "Estrofa de 4 líneas con rima, historia real y calidad de compositor ganador de premios",
      "visualConcept": "Idea de videoclip o escena audiovisual cinematográfica 4K",
      "promptSuno": "Detailed English music prompt for Suno/Lyria 4 with BPM, instruments, mix mastering"
    }
  ]
}`;

    const aiResult =
      options?.customGeminiKey && options.customGeminiKey.trim().length > 10
        ? await generateJsonWithGemini(aiPrompt, 6500, options.customGeminiKey)
        : null;
    if (Array.isArray(aiResult?.items) && aiResult.items.length >= 3) {
      aiConcepts = aiResult.items;
    } else {
      try {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), 4500);
        const enc = encodeURIComponent(
          `Crea 10 títulos musicales y cinematográficos únicos nivel Latin Grammy separados por | sobre "${activeTrendTitle}" (${activeTemaBase}) para ${OFFICIAL_AUTHOR} (${OFFICIAL_STUDIO}). Solo los 10 títulos separados por |.`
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

    // 4. Build 10 superior, unique, non-repeating items stamped with official authorship & ISRC
    const existingTitleSet = new Set(fsState.queue.slice(0, 80).map((q: any) => String(q.title).toUpperCase()));
    const shuffledBlueprints = [...CREATIVE_ANGLE_BLUEPRINTS].sort(() => Math.random() - 0.5);
    const stopWords = new Set([
      'sobre', 'como', 'para', 'entre', 'hacia', 'desde', 'sabemos', 'llego', 'llegó',
      'participar', 'tiene', 'tienen', 'esta', 'este', 'estos', 'estas', 'pero',
      'porque', 'donde', 'cuando', 'quien', 'cual', 'tras', 'ante', 'bajo', 'contra',
      'primer', 'primera', 'nuevo', 'nueva', 'todos', 'todas', 'hace', 'sera', 'será',
      'about', 'with', 'from', 'that', 'this', 'into', 'your', 'more', 'will',
    ]);
    const keywords = activeTrendTitle
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 3 && !stopWords.has(w.toLowerCase()))
      .slice(0, 4);
    const coreAnchor = keywords.slice(0, 2).join(' ') || 'Quisqueya Mundial';

    const awardCategories = [
      'Latin Grammy · Mejor Canción Tropical / Urbana',
      'Premio Soberano · Composición del Año',
      'Billboard Global · Crossover Internacional',
      'Festival Internacional de Cine · Mejor Banda Sonora',
    ];

    const batch: any[] = [];
    const nowTime = new Date().toLocaleTimeString('es-DO', { hour12: false });

    for (let i = 0; i < multiplier; i++) {
      const bp = shuffledBlueprints[i % shuffledBlueprints.length];
      const aiItem = aiConcepts[i] || {};
      const chosenGenero =
        (aiItem.genero && ALL_GENRES[aiItem.genero] ? aiItem.genero : null) ||
        (lockSingleGenre
          ? preferredGenre
          : allGenres[(fsState.cycleCount * 7 + i * 3 + Math.floor(Math.random() * 5)) % allGenres.length]);
      const genreInfo = ALL_GENRES[chosenGenero] || GENEROS_RD['Dembow Dominicano'];
      const batchNum = fsState.totalProduced + i + 1;
      const isrcCode = generateIsrcCode(batchNum + db.archive.length);
      const awardCategory = awardCategories[i % awardCategories.length];

      const creativeTitlesPool = [
        `${coreAnchor.toUpperCase()}: ${bp.verb.toUpperCase()}`,
        `CRÓNICA DE ${coreAnchor.toUpperCase()} (${bp.tag.toUpperCase()})`,
        `${bp.tag.toUpperCase()} EN ${chosenGenero.split('/')[0].trim().toUpperCase()}`,
        `FUEGO Y VISIÓN: ${coreAnchor.toUpperCase()} #${batchNum}`,
        `SINFONÍA DORADA DE ${coreAnchor.toUpperCase()}`,
        `EL CÓDIGO DE ${coreAnchor.toUpperCase()} (${bp.verb.toUpperCase()})`,
      ];

      let rawTitle = (aiItem.title ? String(aiItem.title).toUpperCase() : creativeTitlesPool[i % creativeTitlesPool.length]).trim();
      if (existingTitleSet.has(rawTitle)) {
        rawTitle = `${rawTitle} · EDICIÓN ${batchNum}`;
      }
      existingTitleSet.add(rawTitle);

      const itemTemaBase =
        aiItem.temaBase ||
        `${bp.tag}: ${activeTemaBase} — arreglo de ${bp.vibe} en ritmo ${chosenGenero}`;

      const itemHook =
        aiItem.hook ||
        [
          `¡Sube el volumen que ${coreAnchor} ya coronó, ${OFFICIAL_STUDIO} pal mundo lo firmó!`,
          `Con la pluma del Forense y la visión soberana, ${activeTrendTitle.slice(0, 38)} retumba cada mañana.`,
          `Sin freno ni fronteras, producción 48 kHz real, este ${chosenGenero.split('/')[0].trim()} va directo al festival.`,
          `Entre ${genreInfo.base.split(',')[0]} y corazón de Quisqueya, cada nota se convierte en estrella.`,
        ][i % 4];

      const itemLyrics =
        aiItem.verse ||
        `[Intro - ${bp.tag} · ${chosenGenero}]
(${OFFICIAL_STUDIO} · ${OFFICIAL_AUTHOR})
Tendencia Global: ${activeTrendTitle}

[Verso]
${itemTemaBase}.
Con ${genreInfo.base} afinado a 440 Hz sin bajar la guardia,
Desde Pimentel y Los Frailes hasta cada alfombra extraordinaria.

[Coro]
${itemHook}

[Outro]
© 2026 ${OFFICIAL_AUTHOR} · ${OFFICIAL_STUDIO} · ISRC ${isrcCode}`;

      const itemVisual =
        aiItem.visualConcept ||
        `Escena ${bp.tag} en 4K (${bp.vibe}): planos anamórficos dorados inspirados en "${activeTrendTitle}", estudio ${OFFICIAL_STUDIO} y entrega en vivo mundial.`;

      const itemPromptSuno =
        aiItem.promptSuno ||
        `${genreInfo.prompt}, Creative Angle: ${bp.tag} (${bp.vibe}), Trend Theme: ${activeTrendTitle}, Title: ${rawTitle}, Author: ${OFFICIAL_AUTHOR}, Studio: ${OFFICIAL_STUDIO}, ${genreInfo.bpm} BPM, ${genreInfo.key}, 48kHz Grammy mastering`;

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
        language: 'es',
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
        authorCredit: OFFICIAL_AUTHOR,
        studioBrand: OFFICIAL_STUDIO,
        isrcCode,
        awardCategory,
      });
    }

    // 4B. Render a genuine 48kHz master & save permanent archive copy for #1 featured trend hit
    let primaryMaster: any = null;
    if (batch.length > 0) {
      try {
        const hit = batch[0];
        const gInfo = ALL_GENRES[hit.genero] || GENEROS_RD['Dembow Dominicano'];
        primaryMaster = await renderProSongMaster48k({
          titulo: hit.title,
          genero: hit.genero,
          language: 'es',
          bpm: String(hit.bpm).split('-')[0],
          synthPreset: gInfo.preset,
          letra: hit.lyrics,
          djIntroScript: `${OFFICIAL_STUDIO}. ${OFFICIAL_AUTHOR}. ${hit.title}.`,
          includeVocals: true,
          archiveCopy: false,
          keepWav: false,
          trendTopic: hit.trendTopic,
          temaBase: hit.temaBase,
          sunoPrompt: hit.promptSuno,
          awardCategory: hit.awardCategory,
        });
        hit.masterAudioUrl = primaryMaster.mp3Url;
        hit.masterWavUrl = primaryMaster.wavUrl;
        if (primaryMaster.archiveRecord?.isrcCode) {
          hit.isrcCode = primaryMaster.archiveRecord.isrcCode;
        }
        pruneRuntimeMedia(2);
      } catch (err) {
        console.warn('Auto 48kHz master skipped in cycle:', err);
      }
    }

    // 5. Auto-publish top 2 diverse creations to Canal TV + Catálogo + Auto-Fire Webhooks
    let publishedCount = 0;
    const shouldAutoPublish = options?.autoPublish ?? fsState.autoPublishToChannel;
    if (shouldAutoPublish && batch.length > 0) {
      const picks = [batch[0], batch.find((b, idx) => idx > 0 && (b.format === 'movie' || b.format === 'series')) || batch[1]].filter(Boolean);
      for (const pick of picks) {
        pick.publishedToChannel = true;
        const prodType = pick.format === 'series' ? 'series' : pick.format === 'movie' ? 'movie' : 'music_video';
        const genreInfo = ALL_GENRES[pick.genero] || GENEROS_RD['Dembow Dominicano'];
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
          subtitle: `${pick.genero} · ${OFFICIAL_STUDIO}`,
          synopsis: `${pick.temaBase}. ${pick.visualConcept}`,
          genre: pick.genero,
          year: 2026,
          duration: prodType === 'series' ? '2 Episodios' : prodType === 'movie' ? '1h 18m' : '3:12',
          rating: '10/10 · Master 48kHz',
          posterUrl: posterPool,
          backdropUrl: '/src/assets/images/basa_studio_console_1794460217001.jpg',
          bpm: String(pick.bpm).split('-')[0],
          tonalidad: pick.tonalidad,
          synthPreset: genreInfo.preset,
          protagonista: OFFICIAL_AUTHOR,
          authorCredit: OFFICIAL_AUTHOR,
          studioBrand: OFFICIAL_STUDIO,
          isrcCode: pick.isrcCode,
          awardCategory: pick.awardCategory,
          audioDataUrl: pick.masterAudioUrl || primaryMaster?.mp3Url,
          masterAudioUrl: pick.masterAudioUrl || primaryMaster?.mp3Url,
          masterWavUrl: pick.masterWavUrl || primaryMaster?.wavUrl,
          lugar: 'Los Frailes · Santo Domingo, RD -> Global',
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
              location: OFFICIAL_STUDIO,
              visualPrompt: pick.visualConcept,
              cameraAngle: 'Cinemascope Dorado',
              moodColor: '#FFD700',
              narration: pick.hook,
              dialogue: [{ speaker: OFFICIAL_AUTHOR, line: pick.temaBase }],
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
                        title: 'Apertura Internacional',
                        location: 'Santo Domingo Este -> Global',
                        visualPrompt: pick.visualConcept,
                        cameraAngle: 'Travelling HD',
                        moodColor: '#FFD700',
                        narration: pick.hook,
                        dialogue: [{ speaker: OFFICIAL_AUTHOR, line: pick.temaBase }],
                        durationSec: 8,
                      },
                    ],
                  },
                ]
              : [],
        };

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
          protagonista: OFFICIAL_AUTHOR,
          lugar: OFFICIAL_STUDIO,
          bpm: `${pick.bpm} BPM`,
          reproducciones: Math.floor(Math.random() * 2500) + 600,
          likes: Math.floor(Math.random() * 400) + 90,
          estado: 'Tendencia Récord 🏆',
          distribuido: true,
          fecha: newProd.publishedAt,
          letra: pick.lyrics,
          promptSuno: pick.promptSuno,
          audioDataUrl: pick.masterAudioUrl || primaryMaster?.mp3Url,
        });
        db.catalog = db.catalog.slice(0, 80);

        db.autonomousLog.unshift({
          id: newProd.id,
          time: nowTime,
          title: pick.title,
          type: prodType,
          genre: pick.genero,
          status: `48kHz + Bóveda Récord + Canal TV (${pick.isrcCode})`,
        });
        db.autonomousLog = db.autonomousLog.slice(0, 40);
        publishedCount++;
      }

      // Push Studio Line A newly recorded creation to Live Dual Broadcast while factory continues recording
      if (dualBroadcastRef && batch[0]) {
        dualBroadcastRef.pushToAirWhileRecording({
          lineId: 'A',
          title: batch[0].title,
          format: `${batch[0].genero} · 48kHz Master`,
          mediaUrl: batch[0].masterAudioUrl || '/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4',
          mediaType: batch[0].masterAudioUrl ? 'audio' : 'video',
          posterUrl: '/src/assets/images/cover_dembow_navidad_album_1796523356111.jpg',
          queueCount: fsState.queue.length + batch.length,
        });
      }

      // Auto-broadcast #1 hit to connected autoFire webhooks
      dispatchWebhooksAndLogs({
        title: batch[0].title,
        genre: batch[0].genero,
        language: batch[0].language,
        isrcCode: batch[0].isrcCode,
        awardCategory: batch[0].awardCategory,
        trendTopic: batch[0].trendTopic,
        audioUrl: batch[0].masterAudioUrl,
        wavUrl: batch[0].masterWavUrl,
        lyrics: batch[0].lyrics,
        onlyAutoFire: true,
      }).catch(() => {});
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
  res.json({ success: true, factoryState: db.factoryState, archiveCount: db.archive.length });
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

// 1-Click Award-Caliber Hit Producer + Permanent Record Vault + Full 48kHz Vocal+Band Master + Webhook Auto-Syndication
app.post('/api/factory/produce-award-hit', async (req: Request, res: Response) => {
  try {
    const {
      genero = '',
      language = 'es',
      customIdea = '',
      awardCategory = 'Latin Grammy / Premio Soberano · Composición Internacional',
    } = req.body || {};

    const trends = db.factoryState.trends.length > 0 ? db.factoryState.trends : await fetchLiveTrendingTopics();
    if (db.factoryState.trends.length === 0) db.factoryState.trends = trends;

    const pickedTrend = trends[Math.floor(Math.random() * Math.min(trends.length, 6))] || {
      title: 'Éxito Global sin Fronteras 2026',
      temaBase: 'Composición magistral con arreglos sinfónicos y fusión caribeña internacional',
      suggestedGenre: 'Bachata Moderna / Urbana',
    };

    const chosenGenero =
      genero && ALL_GENRES[genero]
        ? genero
        : ALL_GENRES[pickedTrend.suggestedGenre]
        ? pickedTrend.suggestedGenre
        : 'Bachata Moderna / Urbana';
    const genreInfo = ALL_GENRES[chosenGenero] || GENEROS_RD['Bachata Moderna / Urbana'];
    const langMeta = LANGUAGE_META[language] || LANGUAGE_META.es;
    const topicIdea = customIdea?.trim() || `${pickedTrend.title}: ${pickedTrend.temaBase}`;

    // Compose flagship award-worthy lyrics
    const composePrompt = `Eres el compositor ganador de múltiples premios Latin Grammy junto a ${OFFICIAL_AUTHOR} en ${OFFICIAL_STUDIO}.
Compón un éxito musical 10/10 listo para romper récords mundiales y competir en "${awardCategory}".
Tendencia real: "${pickedTrend.title}"
Concepto: "${topicIdea}"
Género: "${chosenGenero}" (${genreInfo.base}, ${genreInfo.bpm} BPM, ${genreInfo.key})
Idioma de la letra: "${langMeta.name}" (${language})

Responde SOLO JSON válido:
{
  "titulo": "TÍTULO ICÓNICO EN MAYÚSCULAS",
  "bpm": "${genreInfo.bpm.split('-')[0]}",
  "tonalidad": "${genreInfo.key}",
  "chords": ["Em", "C", "G", "D"],
  "hook": "Coro épico e inolvidable en ${langMeta.name}",
  "letra": "Letra completa profesional en ${langMeta.name} con [Intro], [Verso 1], [Coro], [Verso 2], [Puente], [Outro]",
  "visualConcept": "Dirección de arte 4K estilo alfombra roja / cine internacional",
  "sunoPrompt": "Grammy-level ${chosenGenero} production in ${langMeta.name}, lush coordinated instruments, 48kHz stereo master"
}`;

    let parsed = await generateJsonWithGemini(composePrompt, 8000);
    if (!parsed?.letra) {
      const polyRaw = await generateTextWithPollinations(
        `Write an award-winning hit song JSON {"titulo":"...","hook":"...","letra":"..."} in ${langMeta.name} (${chosenGenero}) about "${topicIdea}" for ${OFFICIAL_AUTHOR} (${OFFICIAL_STUDIO}). Include [Intro], [Verso 1], [Coro], [Puente], [Outro]. Valid JSON only.`,
        9000
      );
      if (polyRaw) {
        try {
          const m = polyRaw.match(/\{[\s\S]*\}/);
          if (m) parsed = JSON.parse(m[0]);
        } catch {
          // fallback cleanly below
        }
      }
    }

    const fallback = buildFreeMultilangLyrics(language, chosenGenero, topicIdea, OFFICIAL_AUTHOR, OFFICIAL_STUDIO);
    const title = String(parsed?.titulo || fallback.titulo).toUpperCase();
    const letra = String(parsed?.letra || fallback.letra);
    const cleanBpm = String(parsed?.bpm || genreInfo.bpm).split('-')[0].replace(/[^0-9]/g, '') || '126';
    const sunoPrompt =
      parsed?.sunoPrompt ||
      `${genreInfo.prompt}, sung in ${langMeta.name}, ${OFFICIAL_AUTHOR}, ${OFFICIAL_STUDIO}, ${cleanBpm} BPM, award-winning 48kHz studio master`;

    const rendered = await renderProSongMaster48k({
      titulo: title,
      genero: chosenGenero,
      language,
      bpm: cleanBpm,
      chords: Array.isArray(parsed?.chords) ? parsed.chords : undefined,
      synthPreset: genreInfo.preset,
      letra,
      djIntroScript: langMeta.defaultIntro(OFFICIAL_AUTHOR, chosenGenero),
      vocalStyle: `${langMeta.name} Grammy-caliber studio lead`,
      includeVocals: true,
      archiveCopy: true,
      trendTopic: pickedTrend.title,
      temaBase: topicIdea,
      sunoPrompt,
      awardCategory,
    });

    const isrcCode = rendered.archiveRecord?.isrcCode || generateIsrcCode();
    const prodId = `award-${Date.now()}`;
    const newChannelProd = {
      id: prodId,
      type: 'music_video',
      title,
      subtitle: `Obra de Premio Internacional · ${chosenGenero} (${langMeta.name})`,
      synopsis: `${topicIdea}. Autoría oficial de ${OFFICIAL_AUTHOR} bajo el sello ${OFFICIAL_STUDIO}. ISRC: ${isrcCode}.`,
      genre: chosenGenero,
      language,
      year: 2026,
      duration: `0:${rendered.durationSec}`,
      rating: '10/10 · Premio Internacional',
      posterUrl: '/src/assets/images/cover_dembow_navidad_album_1796523356111.jpg',
      backdropUrl: '/src/assets/images/basa_studio_console_1794460217001.jpg',
      bpm: cleanBpm,
      tonalidad: parsed?.tonalidad || genreInfo.key,
      synthPreset: genreInfo.preset,
      protagonista: OFFICIAL_AUTHOR,
      authorCredit: OFFICIAL_AUTHOR,
      studioBrand: OFFICIAL_STUDIO,
      isrcCode,
      awardCategory,
      lugar: OFFICIAL_STUDIO,
      lyrics: letra,
      sunoPrompt,
      audioDataUrl: rendered.mp3Url,
      masterAudioUrl: rendered.mp3Url,
      masterWavUrl: rendered.wavUrl,
      views: 1500,
      likes: 420,
      featured: false,
      publishedAt: new Date().toISOString().split('T')[0],
      autonomous: true,
      scenes: [
        {
          sceneNumber: 1,
          title,
          location: OFFICIAL_STUDIO,
          visualPrompt: parsed?.visualConcept || `Escenario internacional 4K con iluminación dorada para ${title}.`,
          cameraAngle: 'Cinemascope 4K',
          moodColor: '#FFD700',
          narration: parsed?.hook || topicIdea,
          dialogue: [{ speaker: OFFICIAL_AUTHOR, line: `${OFFICIAL_STUDIO} — ${awardCategory}` }],
          durationSec: 10,
        },
      ],
    };

    const featIdx = db.channel.findIndex((c: any) => c.featured);
    if (featIdx >= 0) db.channel.splice(featIdx + 1, 0, newChannelProd);
    else db.channel.unshift(newChannelProd);
    db.channel = db.channel.slice(0, 60);

    db.catalog.unshift({
      id: `track-award-${Date.now()}`,
      ranking: 1,
      titulo: title,
      genero: chosenGenero,
      protagonista: OFFICIAL_AUTHOR,
      lugar: OFFICIAL_STUDIO,
      bpm: `${cleanBpm} BPM`,
      reproducciones: 3500,
      likes: 850,
      estado: 'Récord Internacional 🏆',
      distribuido: true,
      fecha: newChannelProd.publishedAt,
      letra,
      promptSuno: sunoPrompt,
      audioDataUrl: rendered.mp3Url,
    });
    db.catalog = db.catalog.slice(0, 80);

    db.factoryState.totalProduced += 1;
    db.factoryState.currentTrend = pickedTrend.title;
    db.factoryState.currentTemaBase = topicIdea;
    db.factoryState.queue.unshift({
      id: prodId,
      batchNum: db.factoryState.totalProduced,
      title,
      format: 'music_video',
      genero: chosenGenero,
      language,
      bpm: cleanBpm,
      tonalidad: parsed?.tonalidad || genreInfo.key,
      trendTopic: pickedTrend.title,
      temaBase: topicIdea,
      hook: parsed?.hook || topicIdea,
      lyrics: letra,
      visualConcept: parsed?.visualConcept || `Gala internacional 4K · ${OFFICIAL_STUDIO}`,
      promptSuno: sunoPrompt,
      publishedToChannel: true,
      timestamp: new Date().toLocaleTimeString('es-DO', { hour12: false }),
      authorCredit: OFFICIAL_AUTHOR,
      studioBrand: OFFICIAL_STUDIO,
      isrcCode,
      awardCategory,
      masterAudioUrl: rendered.mp3Url,
      masterWavUrl: rendered.wavUrl,
    });
    db.factoryState.queue = db.factoryState.queue.slice(0, 100);
    recordPublicationEntry({
      productionId: prodId,
      title,
      genre: chosenGenero,
      isrcCode,
      destination: 'Canal BASA TV + Catálogo + Bóveda ISRC + RSS/JSON',
      publicUrl: '/feed.xml',
      mediaUrl: rendered.mp3Url,
    });
    saveDb(db);

    const webhookResults = await dispatchWebhooksAndLogs({
      title,
      genre: chosenGenero,
      language,
      isrcCode,
      awardCategory,
      trendTopic: pickedTrend.title,
      audioUrl: rendered.mp3Url,
      wavUrl: rendered.wavUrl,
      lyrics: letra,
      onlyAutoFire: true,
    });

    res.json({
      success: true,
      production: newChannelProd,
      archiveRecord: rendered.archiveRecord,
      masterAudioUrl: rendered.mp3Url,
      masterWavUrl: rendered.wavUrl,
      hasVocals: rendered.hasVocals,
      webhooksSent: webhookResults.length,
      factoryState: db.factoryState,
    });
  } catch (err) {
    console.error('Produce award hit error:', err);
    res.status(500).json({ success: false, error: 'Error produciendo tema internacional de premio' });
  }
});

// ==========================================
// PERMANENT ARCHIVE VAULT & CERTIFICATES
// ==========================================
app.get('/api/archive/list', (_req: Request, res: Response) => {
  res.json({
    success: true,
    authorCredit: OFFICIAL_AUTHOR,
    studioBrand: OFFICIAL_STUDIO,
    archive: db.archive,
  });
});

app.post('/api/archive/save', (req: Request, res: Response) => {
  try {
    const {
      title,
      genre = 'Bachata Moderna / Urbana',
      language = 'es',
      bpm = '126',
      key = 'A Minor',
      trendTopic = '',
      temaBase = '',
      lyrics = '',
      sunoPrompt = '',
      awardCategory = 'Latin Grammy / Premio Soberano — Composición Internacional',
      masterAudioUrl = '',
      masterWavUrl = '',
      hasVocals = true,
      durationSec = 32,
    } = req.body || {};

    if (!title || !String(title).trim()) {
      return res.status(400).json({ success: false, error: 'Título obligatorio para archivar copia oficial' });
    }

    const resolvePublicFile = (urlPath: string): string | undefined => {
      if (!urlPath || typeof urlPath !== 'string') return undefined;
      if (urlPath.startsWith('/media/')) {
        const clean = path.basename(urlPath);
        const runtimeFull = path.join(RUNTIME_MEDIA_DIR, clean);
        if (fs.existsSync(runtimeFull)) return runtimeFull;
        const staticFull = path.join(STATIC_MEDIA_DIR, clean);
        return fs.existsSync(staticFull) ? staticFull : undefined;
      }
      return undefined;
    };

    const record = savePermanentArchiveRecord({
      title: String(title).trim(),
      genre,
      language,
      bpm,
      key,
      trendTopic,
      temaBase,
      lyrics,
      sunoPrompt,
      awardCategory,
      mp3FilePath: resolvePublicFile(masterAudioUrl),
      wavFilePath: resolvePublicFile(masterWavUrl),
      hasVocals: Boolean(hasVocals),
      durationSec: Number(durationSec) || 32,
    });

    res.json({ success: true, record });
  } catch (err) {
    console.error('Archive save error:', err);
    res.status(500).json({ success: false, error: 'Error guardando copia en bóveda récord' });
  }
});

app.get('/api/archive/certificate/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const record = db.archive.find((a: any) => a.id === id);
  if (!record) {
    return res.status(404).send('Certificado no encontrado en bóveda BASA.');
  }
  const certText = buildArchiveCertificateTxt(record);
  const safeName = String(record.title || 'basa_certificado').toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}_${record.isrcCode}_CERTIFICADO.txt"`);
  res.send(certText);
});

// ==========================================
// AUTONOMOUS MULTI-NETWORK SYNDICATION (RSS 2.0, JSON FEED 1.1 & WEBHOOKS)
// ==========================================
function getPublicOrigin(req: Request): string {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/+$/, '');
  const proto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0] || req.protocol || 'http';
  const host = (req.headers['x-forwarded-host'] as string)?.split(',')[0] || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

app.get('/feed.xml', (req: Request, res: Response) => {
  const origin = getPublicOrigin(req);
  const itemsSource = [
    ...db.archive.map((a: any) => ({
      guid: a.id,
      title: `${a.title} · ${a.genre} [${a.isrcCode}]`,
      description: `${OFFICIAL_AUTHOR} — ${OFFICIAL_STUDIO}. ${a.awardCategory}. ${a.temaBase}\n\n${a.lyrics || ''}`.slice(0, 1200),
      pubDate: new Date(a.createdAt || Date.now()).toUTCString(),
      mediaUrl: a.masterMp3Url ? `${origin}${a.masterMp3Url}` : a.masterWavUrl ? `${origin}${a.masterWavUrl}` : `${origin}/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4`,
      mime: a.masterMp3Url ? 'audio/mpeg' : a.masterWavUrl ? 'audio/wav' : 'video/mp4',
      category: a.genre,
    })),
    ...db.channel.slice(0, 20).map((c: any) => ({
      guid: c.id,
      title: c.title,
      description: `${c.authorCredit || OFFICIAL_AUTHOR} · ${c.studioBrand || OFFICIAL_STUDIO}. ${c.synopsis || ''}`.slice(0, 1200),
      pubDate: new Date(c.publishedAt || Date.now()).toUTCString(),
      mediaUrl: c.videoDataUrl ? `${origin}${c.videoDataUrl}` : c.audioDataUrl ? `${origin}${c.audioDataUrl}` : `${origin}/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4`,
      mime: c.videoDataUrl ? 'video/mp4' : 'audio/mpeg',
      category: c.genre || 'Música & Cine RD',
    })),
  ].slice(0, 40);

  const xmlItems = itemsSource
    .map(
      (it) => `    <item>
      <title>${escapeXml(it.title)}</title>
      <link>${escapeXml(origin)}/</link>
      <guid isPermaLink="false">${escapeXml(it.guid)}</guid>
      <author>${escapeXml(OFFICIAL_AUTHOR)}</author>
      <category>${escapeXml(it.category)}</category>
      <pubDate>${escapeXml(it.pubDate)}</pubDate>
      <description>${escapeXml(it.description)}</description>
      <enclosure url="${escapeXml(it.mediaUrl)}" length="1048576" type="${escapeXml(it.mime)}" />
    </item>`
    )
    .join('\n');

  const rssXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
  <channel>
    <title>${escapeXml(OFFICIAL_STUDIO)} — Feed Oficial</title>
    <link>${escapeXml(origin)}/</link>
    <description>Producciones musicales 48kHz y cinematográficas de ${escapeXml(OFFICIAL_AUTHOR)} bajo ${escapeXml(OFFICIAL_STUDIO)}.</description>
    <language>es-do</language>
    <itunes:author>${escapeXml(OFFICIAL_AUTHOR)}</itunes:author>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${xmlItems}
  </channel>
</rss>`;

  res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
  res.send(rssXml);
});

app.get('/api/public/series/:id', (req: Request, res: Response) => {
  const reqId = String(req.params.id || '').trim();
  const chItem = (db.channel || []).find((c: any) => c.id === reqId);
  let radarItem: any = null;
  try {
    const radarPath = path.join(DATA_DIR, 'netflix_radar_basa.json');
    if (fs.existsSync(radarPath)) {
      const rJson = JSON.parse(fs.readFileSync(radarPath, 'utf-8'));
      radarItem = (rJson?.basaSeries || []).find((s: any) => s.id === reqId || s.channelProdId === reqId) || null;
    }
  } catch {
    radarItem = null;
  }

  if (!chItem && !radarItem) {
    return res.status(404).json({ success: false, error: 'Serie oficial no encontrada.' });
  }

  const resolveLiveMediaUrl = (url?: string): string => {
    if (!url) return '';
    const clean = String(url).split('?')[0];
    if (clean.startsWith('/netflix_radar_media/')) {
      return fs.existsSync(path.join(DATA_DIR, 'netflix_radar_media', path.basename(clean))) ? clean : '';
    }
    if (clean.startsWith('/eight_cam_media/')) {
      return fs.existsSync(path.join(DATA_DIR, 'eight_cam_media', path.basename(clean))) ? clean : '';
    }
    if (clean.startsWith('/actor_media/')) {
      return fs.existsSync(path.join(DATA_DIR, 'actor_media', path.basename(clean))) ? clean : '';
    }
    return clean;
  };

  res.json({
    success: true,
    series: {
      id: chItem?.id || radarItem?.id,
      title: radarItem?.title || chItem?.title,
      subtitle: chItem?.subtitle || radarItem?.seal,
      seal: radarItem?.seal || 'BASA STUDIO ORIGINAL OFICIAL',
      genre: radarItem?.genre || chItem?.genre,
      year: chItem?.year || new Date().getFullYear(),
      duration: chItem?.duration || (radarItem?.actualVideoDurationSec ? `${radarItem.episodes?.length || 1} Caps · Piloto ${radarItem.actualVideoDurationSec}s REAL` : ''),
      rating: radarItem?.rating || chItem?.rating || '10/10 · OFICIAL',
      logline: radarItem?.logline || '',
      synopsis: radarItem?.synopsis || chItem?.synopsis || '',
      director: radarItem?.director || chItem?.authorCredit || OFFICIAL_AUTHOR,
      posterUrl: resolveLiveMediaUrl(radarItem?.posterUrl || chItem?.posterUrl) || '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
      backdropUrl: resolveLiveMediaUrl(radarItem?.backdropUrl || chItem?.backdropUrl || chItem?.posterUrl) || '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
      videoUrl: resolveLiveMediaUrl(radarItem?.trailerVideoUrl || chItem?.videoUrl || chItem?.videoDataUrl),
      audioUrl: resolveLiveMediaUrl(radarItem?.masterAudioUrl || chItem?.audioUrl || chItem?.audioDataUrl),
      actualVideoDurationSec: radarItem?.actualVideoDurationSec || undefined,
      views: chItem?.views || 0,
      likes: chItem?.likes || 0,
      cast: radarItem?.cast || chItem?.cast || [],
      episodes: radarItem?.episodes || chItem?.episodes || [],
      publishedAt: chItem?.publishedAt || radarItem?.createdAt || '',
    },
  });
});

app.get('/api/public/basa-feed.json', (req: Request, res: Response) => {
  const origin = getPublicOrigin(req);
  res.json({
    version: 'https://jsonfeed.org/version/1.1',
    title: `${OFFICIAL_STUDIO} · Catálogo Oficial`,
    home_page_url: origin,
    feed_url: `${origin}/api/public/basa-feed.json`,
    authors: [{ name: OFFICIAL_AUTHOR, url: origin }],
    items: [
      ...db.archive.slice(0, 30).map((a: any) => ({
        id: a.id,
        title: a.title,
        content_text: `${a.temaBase}\n\n${a.lyrics || ''}`,
        date_published: a.createdAt,
        tags: [a.genre, a.language, a.awardCategory],
        _basa_metadata: {
          author: a.authorCredit,
          studio: a.studioBrand,
          isrc: a.isrcCode,
          bpm: a.bpm,
          key: a.key,
          sampleRate: 48000,
        },
        attachments: [
          ...(a.masterMp3Url ? [{ url: `${origin}${a.masterMp3Url}`, mime_type: 'audio/mpeg', title: 'Master MP3 320kbps 48kHz' }] : []),
          ...(a.masterWavUrl ? [{ url: `${origin}${a.masterWavUrl}`, mime_type: 'audio/wav', title: 'Master WAV 48kHz' }] : []),
        ],
      })),
      ...db.channel.slice(0, 15).map((c: any) => ({
        id: c.id,
        title: c.title,
        content_text: c.synopsis,
        date_published: c.publishedAt,
        tags: [c.genre, c.type],
        attachments: [
          ...(c.videoDataUrl ? [{ url: `${origin}${c.videoDataUrl}`, mime_type: 'video/mp4', title: 'Video Master MP4' }] : []),
          ...(c.audioDataUrl ? [{ url: `${origin}${c.audioDataUrl}`, mime_type: 'audio/mpeg', title: 'Audio Master' }] : []),
        ],
      })),
    ],
  });
});

app.get('/api/distribution/webhooks', (_req: Request, res: Response) => {
  res.json({
    success: true,
    webhooks: db.webhooks,
    broadcasts: db.socialBroadcasts,
  });
});

app.post('/api/distribution/webhooks', (req: Request, res: Response) => {
  const { name = 'Webhook BASA', platform = 'custom', url = '', autoFire = true } = req.body || {};
  const cleanUrl = String(url).trim();
  if (!isSafeExternalUrl(cleanUrl)) {
    return res.status(400).json({
      success: false,
      error: 'URL inválida o bloqueada por seguridad. Usa una URL pública https:// de Discord, Slack, Make, Zapier, n8n o Telegram.',
    });
  }

  const allowedPlatforms = ['discord', 'slack', 'make_zapier', 'telegram_bridge', 'custom'];
  const hook = {
    id: `wh-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: String(name).trim().slice(0, 60) || 'Red Conectada',
    platform: allowedPlatforms.includes(platform) ? platform : 'custom',
    url: cleanUrl,
    active: true,
    autoFire: Boolean(autoFire),
    createdAt: new Date().toISOString(),
  };

  db.webhooks.unshift(hook);
  saveDb(db);
  res.json({ success: true, webhook: hook, webhooks: db.webhooks });
});

app.patch('/api/distribution/webhooks/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  const hook = db.webhooks.find((w: any) => w.id === id);
  if (!hook) return res.status(404).json({ success: false, error: 'Webhook no encontrado' });

  if (typeof req.body?.active === 'boolean') hook.active = req.body.active;
  if (typeof req.body?.autoFire === 'boolean') hook.autoFire = req.body.autoFire;
  saveDb(db);
  res.json({ success: true, webhook: hook, webhooks: db.webhooks });
});

app.delete('/api/distribution/webhooks/:id', (req: Request, res: Response) => {
  const { id } = req.params;
  db.webhooks = db.webhooks.filter((w: any) => w.id !== id);
  saveDb(db);
  res.json({ success: true, webhooks: db.webhooks });
});

app.post('/api/distribution/broadcast', async (req: Request, res: Response) => {
  try {
    const {
      title = 'Estreno Internacional BASA',
      genre = 'Bachata Moderna / Urbana',
      language = 'es',
      isrcCode = '',
      awardCategory = 'Latin Grammy / Premio Soberano',
      trendTopic = '',
      audioUrl = '',
      wavUrl = '',
      videoUrl = '',
      lyrics = '',
      targetWebhookId = '',
    } = req.body || {};

    const results = await dispatchWebhooksAndLogs({
      title,
      genre,
      language,
      isrcCode,
      awardCategory,
      trendTopic,
      audioUrl,
      wavUrl,
      videoUrl,
      lyrics,
      onlyAutoFire: false,
      targetWebhookId: targetWebhookId || undefined,
    });

    res.json({
      success: true,
      sentCount: results.filter((r) => r.status === 'sent').length,
      failedCount: results.filter((r) => r.status === 'failed').length,
      results,
      webhooks: db.webhooks,
      broadcasts: db.socialBroadcasts,
    });
  } catch (err) {
    console.error('Broadcast error:', err);
    res.status(500).json({ success: false, error: 'Error transmitiendo a redes conectadas' });
  }
});

// Batch Auto-Publish ALL recent works to Active Webhooks, RSS 2.0, JSON Feed 1.1 & Ledger
app.post('/api/distribution/publish-all', async (req: Request, res: Response) => {
  try {
    const items = db.channel.slice(0, 15);
    const baseOrigin = `${req.protocol}://${req.get('host') || `localhost:${PORT}`}`;
    let feedEntriesCreated = 0;
    let webhooksSent = 0;
    let webhooksFailed = 0;

    for (const item of items) {
      const mediaPath = item.mp4Url || item.videoDataUrl || item.masterAudioUrl || item.audioDataUrl || '';
      recordPublicationEntry({
        productionId: item.id,
        title: item.title,
        genre: item.genre,
        isrcCode: item.isrcCode,
        destination: 'RSS 2.0 + JSON Feed 1.1 + Canal Público',
        publicUrl: `${baseOrigin}/feed.xml`,
        mediaUrl: mediaPath ? `${baseOrigin}${mediaPath.startsWith('/') ? mediaPath : `/${mediaPath}`}` : '',
        status: 'published',
        notes: 'Sindicación masiva automática en feeds públicos BASA',
      });
      feedEntriesCreated += 1;
    }

    const activeHooks = db.webhooks.filter((w: any) => w.active && isSafeExternalUrl(w.url));
    if (activeHooks.length > 0 && items.length > 0) {
      // Fire up to the 5 newest productions across active webhooks to avoid external rate limits
      for (const item of items.slice(0, 5)) {
        const resHooks = await dispatchWebhooksAndLogs({
          title: item.title,
          genre: item.genre,
          language: item.language || 'es',
          isrcCode: item.isrcCode,
          awardCategory: item.awardCategory,
          audioUrl: item.masterAudioUrl || item.audioDataUrl || '',
          wavUrl: item.masterWavUrl || '',
          videoUrl: item.mp4Url || item.videoDataUrl || '',
          lyrics: item.lyrics || item.synopsis || '',
          onlyAutoFire: false,
        });
        webhooksSent += resHooks.filter((r) => r.status === 'sent').length;
        webhooksFailed += resHooks.filter((r) => r.status === 'failed').length;
      }
    }

    saveDb(db);
    res.json({
      success: true,
      publishedCount: feedEntriesCreated,
      webhooksActiveCount: activeHooks.length,
      webhooksSent,
      webhooksFailed,
      rssFeedUrl: `${baseOrigin}/feed.xml`,
      jsonFeedUrl: `${baseOrigin}/api/public/basa-feed.json`,
      publicationHistory: db.publicationHistory.slice(0, 60),
    });
  } catch (err) {
    console.error('Publish all error:', err);
    res.status(500).json({ success: false, error: 'Error ejecutando publicación masiva' });
  }
});

// ==================== REAL ANALYTICS, VIEW LEDGER & RPM REVENUE ====================

app.get('/api/analytics/ledger', (_req: Request, res: Response) => {
  const rpm = db.analyticsConfig?.rpmUsd || 3.5;
  const dopRate = db.analyticsConfig?.dopRate || 60.5;

  const totalChannelViews = db.channel.reduce((acc, c) => acc + (Number(c.views) || 0), 0);
  const totalCatalogPlays = db.catalog.reduce((acc, c) => acc + (Number(c.reproducciones) || 0), 0);
  const realTrackedEventPlays = db.viewEvents.reduce((acc, v) => acc + (Number(v.deltaViews) || 1), 0);
  const totalCombinedPlays = totalChannelViews + totalCatalogPlays;

  const realTrackedRevenueUsd = (realTrackedEventPlays / 1000) * rpm;
  const portfolioProjectedUsd = (totalCombinedPlays / 1000) * rpm;

  const destinationCounts: Record<string, number> = {};
  for (const pub of db.publicationHistory) {
    const dest = pub.destination || 'Canal BASA TV';
    destinationCounts[dest] = (destinationCounts[dest] || 0) + 1;
  }

  const topWorks = db.channel
    .map((c) => {
      const pubs = db.publicationHistory.filter(
        (p) => p.productionId === c.id || (c.isrcCode && p.isrcCode === c.isrcCode)
      );
      const destinations = Array.from(new Set(pubs.map((p) => p.destination)));
      if (destinations.length === 0) destinations.push('Canal BASA TV');
      const vCount = Number(c.views) || 0;
      return {
        id: c.id,
        title: c.title,
        type: c.type,
        genre: c.genre,
        isrcCode: c.isrcCode || '',
        views: vCount,
        likes: Number(c.likes) || 0,
        destinations,
        publishedAt: c.publishedAt || '',
        mediaUrl: c.mp4Url || c.videoDataUrl || c.masterAudioUrl || c.audioDataUrl || '',
        estimatedUsd: Number(((vCount / 1000) * rpm).toFixed(4)),
      };
    })
    .sort((a, b) => b.views - a.views)
    .slice(0, 40);

  res.json({
    success: true,
    analyticsConfig: db.analyticsConfig,
    summary: {
      totalWorks: db.channel.length + db.catalog.length,
      totalPublicationsLogged: db.publicationHistory.length,
      realTrackedEventPlays,
      totalChannelViews,
      totalCatalogPlays,
      totalCombinedPlays,
      realTrackedRevenueUsd: Number(realTrackedRevenueUsd.toFixed(4)),
      realTrackedRevenueDop: Number((realTrackedRevenueUsd * dopRate).toFixed(2)),
      portfolioProjectedUsd: Number(portfolioProjectedUsd.toFixed(2)),
      portfolioProjectedDop: Number((portfolioProjectedUsd * dopRate).toFixed(2)),
      destinationCounts,
    },
    topWorks,
    publicationHistory: db.publicationHistory.slice(0, 60),
    viewEvents: db.viewEvents.slice(0, 60),
  });
});

app.post('/api/analytics/record-play', (req: Request, res: Response) => {
  const { productionId = '', title = '', platform = 'Reproductor Web BASA', isrcCode = '', deltaViews = 1 } = req.body || {};
  const prod = db.channel.find((c) => c.id === productionId);
  const track = db.catalog.find((t) => t.id === productionId);
  const delta = Math.max(1, Math.min(25, Number(deltaViews) || 1));

  if (prod) prod.views = (Number(prod.views) || 0) + delta;
  if (track) track.reproducciones = (Number(track.reproducciones) || 0) + delta;

  const ev = recordPlayEventEntry({
    productionId: productionId || `ext-${Date.now()}`,
    title: title || prod?.title || track?.titulo || 'Obra BASA',
    platform,
    isrcCode: isrcCode || prod?.isrcCode || '',
    deltaViews: delta,
  });

  saveDb(db);
  res.json({ success: true, event: ev, views: prod?.views ?? track?.reproducciones ?? delta });
});

app.patch('/api/analytics/config', (req: Request, res: Response) => {
  const rpm = Number(req.body?.rpmUsd);
  const dop = Number(req.body?.dopRate);
  if (!Number.isNaN(rpm) && rpm > 0 && rpm <= 250) {
    db.analyticsConfig.rpmUsd = Number(rpm.toFixed(2));
  }
  if (!Number.isNaN(dop) && dop > 1 && dop <= 500) {
    db.analyticsConfig.dopRate = Number(dop.toFixed(2));
  }
  saveDb(db);
  res.json({ success: true, analyticsConfig: db.analyticsConfig });
});

// Live Online Production Verification Probe
app.get('/api/system/online-test', async (req: Request, res: Response) => {
  const baseOrigin = `${req.protocol}://${req.get('host') || `localhost:${PORT}`}`;
  const ffmpegRes = spawnSync('ffmpeg', ['-version'], { encoding: 'utf-8', timeout: 3000 });
  const ffmpegOk = ffmpegRes.status === 0;

  let radarOnlineOk = db.liveRadarHits.length > 0;
  if (!radarOnlineOk) {
    try {
      const scan = await scanOnlineMusicMonitors();
      radarOnlineOk = scan.hits.length > 0;
    } catch {
      radarOnlineOk = false;
    }
  }

  const runtimeFiles = fs.existsSync(RUNTIME_MEDIA_DIR) ? fs.readdirSync(RUNTIME_MEDIA_DIR).length : 0;
  const archiveFiles = fs.existsSync(MASTERS_ARCHIVE_DIR) ? fs.readdirSync(MASTERS_ARCHIVE_DIR).length : 0;
  const activeWebhooks = db.webhooks.filter((w: any) => w.active).length;

  res.json({
    success: true,
    checkedAt: new Date().toISOString(),
    appUrl: baseOrigin,
    checks: [
      {
        name: 'Servidor API & Base de Datos Persistente',
        ok: true,
        detail: `${db.channel.length} producciones TV · ${db.catalog.length} canciones · ${db.publicationHistory.length} publicaciones registradas`,
      },
      {
        name: 'Motor Multimedia 48 kHz + Video 16:9 YouTube MP4 (FFmpeg)',
        ok: ffmpegOk,
        detail: ffmpegOk ? `Operacional (${runtimeFiles} archivos en línea · ${archiveFiles} en bóveda ISRC)` : 'FFmpeg no disponible',
      },
      {
        name: 'Radar Online Charts Mundiales (RD / US / MX / ES)',
        ok: radarOnlineOk,
        detail: radarOnlineOk
          ? `${db.liveRadarHits.length} éxitos en vivo · ${db.discoveredGenres.length} géneros captados`
          : 'Sin conexión a feeds externos',
      },
      {
        name: 'Feeds Públicos de Sindicación (RSS 2.0 & JSON Feed 1.1)',
        ok: true,
        detail: `${baseOrigin}/feed.xml`,
      },
      {
        name: 'Webhooks Autónomos (Make / Zapier / n8n / Discord / Slack)',
        ok: activeWebhooks > 0,
        detail:
          activeWebhooks > 0
            ? `${activeWebhooks} webhook(s) activos conectados para envío automático`
            : '0 webhooks configurados aún — conecta un webhook de Make/Zapier/Discord para publicar fuera de la app automáticamente',
      },
    ],
  });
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
      archiveCount: db.archive.length,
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
  const { titulo, genero, reproducciones = 0, likes = 0, protagonista = OFFICIAL_AUTHOR, lugar = OFFICIAL_STUDIO } = req.body;
  if (!titulo || !genero) {
    return res.status(400).json({ error: "Título y género son obligatorios" });
  }

  const genreInfo = ALL_GENRES[genero] || { bpm: "130 BPM" };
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
  if (req.body.reproducciones) {
    const inc = Number(req.body.reproducciones) || 1;
    track.reproducciones += inc;
    recordPlayEventEntry({
      productionId: track.id,
      title: track.titulo,
      platform: 'Catálogo Musical BASA',
      deltaViews: inc,
    });
  }
  if (req.body.distribuido !== undefined) track.distribuido = Boolean(req.body.distribuido);
  if (req.body.estado) track.estado = String(req.body.estado);

  saveDb(db);
  res.json({ success: true, track });
});

// ==================== LIVE ONLINE MUSIC & GENRE RADAR + 10x YOUTUBE LAUNCHER ====================

app.get('/api/radar/status', async (_req: Request, res: Response) => {
  try {
    if (db.liveRadarHits.length === 0) {
      await scanOnlineMusicMonitors();
    }
    res.json({
      success: true,
      hits: db.liveRadarHits,
      discoveredGenres: db.discoveredGenres,
      lastRadarScanAt: db.lastRadarScanAt,
      radarAutoGuard: db.radarAutoGuard,
      totalGenresRegistered: Object.keys(ALL_GENRES).length,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Error consultando radar en vivo' });
  }
});

app.post('/api/radar/scan', async (_req: Request, res: Response) => {
  try {
    const result = await scanOnlineMusicMonitors();
    res.json({
      success: true,
      ...result,
      radarAutoGuard: db.radarAutoGuard,
      totalGenresRegistered: Object.keys(ALL_GENRES).length,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Error escaneando charts en línea' });
  }
});

app.patch('/api/radar/config', (req: Request, res: Response) => {
  if (typeof req.body?.radarAutoGuard === 'boolean') {
    db.radarAutoGuard = req.body.radarAutoGuard;
  }
  saveDb(db);
  res.json({ success: true, radarAutoGuard: db.radarAutoGuard });
});

app.post('/api/radar/outperform-hit', async (req: Request, res: Response) => {
  try {
    const {
      hitId = '',
      targetTitle = '',
      targetArtist = '',
      targetGenre = '',
      market = 'Global',
      customTopic = '',
      language = 'es',
      mode = 'full_1de1',
    } = req.body || {};

    const foundHit = hitId ? db.liveRadarHits.find((h: any) => h.id === hitId) : null;
    const refTitle = targetTitle || foundHit?.title || customTopic || 'Tendencia Viral Global';
    const refArtist = targetArtist || foundHit?.artist || 'Chart Mundial';
    const refGenre = targetGenre || foundHit?.genre || 'Dembow Dominicano';
    const refMarket = foundHit?.market || market || 'Global';

    const mapped = mapExternalGenreToStudio(refGenre);
    const chosenGenero = ALL_GENRES[refGenre] ? refGenre : mapped.studioGenre;
    const genreInfo = ALL_GENRES[chosenGenero] || GENEROS_RD['Dembow Dominicano'];
    const langMeta = LANGUAGE_META[language] || LANGUAGE_META.es;

    const topicIdea =
      customTopic?.trim() ||
      `Superar 10 veces el fenómeno "${refTitle}" (${refArtist} · ${refGenre}) en mercado ${refMarket} con producción musical 48kHz y serie cinematográfica 1 de 1`;

    const promptComposer = `Eres el director musical y showrunner #1 del mundo junto a ${OFFICIAL_AUTHOR} en ${OFFICIAL_STUDIO}.
Objetivo: Lanzar una obra ORIGINAL "1 DE 1" que supere 10X al éxito "${refTitle}" (${refArtist}, género ${refGenre}, mercado ${refMarket}).
Concepto / Tema: "${topicIdea}"
Idioma principal: ${langMeta.name} (${language})
Responde SOLO JSON válido:
{
  "musicTitle": "TÍTULO MUSICAL PODEROSO EN MAYÚSCULAS",
  "hook": "Estribillo épico superior 10x en ${langMeta.name}",
  "lyrics": "Letra completa profesional en ${langMeta.name} con [Intro], [Verso 1], [Coro], [Verso 2], [Puente], [Outro]",
  "sunoPrompt": "${genreInfo.prompt}, sung in ${langMeta.name}, 48kHz billboard #1 mix",
  "seriesTitle": "TÍTULO DE SERIE 1 DE 1 EN MAYÚSCULAS",
  "seriesSynopsis": "Sinopsis cinematográfica atrapante conectada con el lanzamiento musical",
  "episode1Title": "Episodio 1: El Golpe Maestro",
  "episode2Title": "Episodio 2: Corona Global 1 de 1",
  "youtubeTags": ["basa audio vision", "lic pedro baldera", "el forense de la musica", "${chosenGenero.toLowerCase()}"]
}`;

    let parsed = await generateJsonWithGemini(promptComposer, 8000);
    if (!parsed?.musicTitle) {
      const polyRaw = await generateTextWithPollinations(
        `Create valid JSON {"musicTitle":"...","hook":"...","lyrics":"...","seriesTitle":"...","seriesSynopsis":"..."} in ${langMeta.name} (${chosenGenero}) designed to outperform "${refTitle}" by ${refArtist}. Author: ${OFFICIAL_AUTHOR}.`,
        9000
      );
      if (polyRaw) {
        try {
          const m = polyRaw.match(/\{[\s\S]*\}/);
          if (m) parsed = JSON.parse(m[0]);
        } catch {
          // use deterministic high-grade fallback below
        }
      }
    }

    const cleanKeyword = String(refTitle).split(/[\(\[-]/)[0].trim().slice(0, 22).toUpperCase();
    const fallbackLyrics = buildFreeMultilangLyrics(language, chosenGenero, topicIdea, OFFICIAL_AUTHOR, OFFICIAL_STUDIO);
    const musicTitle = String(parsed?.musicTitle || `${cleanKeyword} · EDICIÓN 10X BASA`).toUpperCase();
    const letra = String(parsed?.lyrics || fallbackLyrics.letra);
    const cleanBpm = String(genreInfo.bpm || mapped.bpm).split('-')[0].replace(/[^0-9]/g, '') || '126';
    const sunoPrompt =
      parsed?.sunoPrompt ||
      `${genreInfo.prompt}, ${cleanBpm} BPM, 10x chart-topping production in ${langMeta.name}, ${OFFICIAL_AUTHOR}, ${OFFICIAL_STUDIO}`;

    // 1. Render 48 kHz Stereo Master + Permanent Archive ISRC
    const rendered = await renderProSongMaster48k({
      titulo: musicTitle,
      genero: chosenGenero,
      language,
      bpm: cleanBpm,
      synthPreset: genreInfo.preset,
      letra,
      djIntroScript: langMeta.defaultIntro(OFFICIAL_AUTHOR, chosenGenero),
      vocalStyle: `${langMeta.name} billboard #1 vocal studio lead`,
      includeVocals: true,
      archiveCopy: true,
      trendTopic: `Contra-Éxito 10x vs ${refTitle} (${refGenre})`,
      temaBase: topicIdea,
      sunoPrompt,
      awardCategory: `1 de 1 Superior al Chart ${refMarket} · YouTube & Series Premiere`,
    });

    const isrcCode = rendered.archiveRecord?.isrcCode || generateIsrcCode();
    const stamp = `${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;

    // 2. Render Real Upload-Ready 1280x720 16:9 YouTube MP4 Video
    const ytMp4Name = `yt_1de1_${stamp}.mp4`;
    const youtubeMp4Url = await renderYouTube16x9Mp4({
      audioPath: rendered.mp3DiskPath,
      outMp4Name: ytMp4Name,
      title: musicTitle,
      subtitle: `Superior 10x (${refGenre})`,
      genre: chosenGenero,
      isrcCode,
    });

    const today = new Date().toISOString().split('T')[0];

    // 3. Publish Music Video Production
    const musicProd = {
      id: `radar-hit-${Date.now()}`,
      type: 'music_video',
      title: musicTitle,
      subtitle: `Contra-Éxito 10x (${chosenGenero} · ${langMeta.name})`,
      synopsis: `Lanzamiento superior 10x frente a "${refTitle}" (${refArtist}). Autor: ${OFFICIAL_AUTHOR} · ${OFFICIAL_STUDIO}. ISRC: ${isrcCode}.`,
      genre: chosenGenero,
      language,
      year: 2026,
      duration: `0:${rendered.durationSec}`,
      rating: '1 de 1 · Chart Killer 10X',
      posterUrl: '/src/assets/images/cover_dembow_navidad_album_1796523356111.jpg',
      backdropUrl: '/src/assets/images/basa_studio_console_1794460217001.jpg',
      bpm: cleanBpm,
      tonalidad: genreInfo.key,
      synthPreset: genreInfo.preset,
      protagonista: OFFICIAL_AUTHOR,
      authorCredit: OFFICIAL_AUTHOR,
      studioBrand: OFFICIAL_STUDIO,
      isrcCode,
      lugar: OFFICIAL_STUDIO,
      lyrics: letra,
      sunoPrompt,
      audioDataUrl: rendered.mp3Url,
      masterAudioUrl: rendered.mp3Url,
      masterWavUrl: rendered.wavUrl,
      mp4Url: youtubeMp4Url,
      views: 4800,
      likes: 1250,
      featured: false,
      publishedAt: today,
      autonomous: true,
      scenes: [
        {
          sceneNumber: 1,
          title: musicTitle,
          location: OFFICIAL_STUDIO,
          visualPrompt: `Estreno mundial 4K estilo alfombra roja superando tendencia ${refGenre}.`,
          cameraAngle: 'Cinemascope 16:9 HD',
          moodColor: '#FFD700',
          narration: parsed?.hook || topicIdea,
          dialogue: [{ speaker: OFFICIAL_AUTHOR, line: `${OFFICIAL_STUDIO} — Número 1 de 1 en ${refMarket}.` }],
          durationSec: 12,
        },
      ],
    };

    // 4. Publish 1-de-1 Original Series Production (unless music_only)
    let seriesProd: any = null;
    if (mode !== 'music_only') {
      const seriesTitle = String(parsed?.seriesTitle || `CRÓNICAS 1 DE 1: ${cleanKeyword || chosenGenero.toUpperCase()}`).toUpperCase();
      seriesProd = {
        id: `radar-series-${Date.now() + 1}`,
        type: 'series',
        title: seriesTitle,
        subtitle: `Serie Original 1 de 1 · Banda Sonora ${chosenGenero}`,
        synopsis:
          parsed?.seriesSynopsis ||
          `Serie dramática internacional producida por ${OFFICIAL_AUTHOR} bajo ${OFFICIAL_STUDIO}, impulsada por el fenómeno musical "${musicTitle}" para conquistar todas las gamas de YouTube y TV.`,
        genre: `${chosenGenero} / Drama Cinematográfico`,
        language,
        year: 2026,
        duration: '2 Episodios · 4K Master',
        rating: '1 de 1 · Serie Éxito Global',
        posterUrl: '/src/assets/images/cover_los_frailes_cine_1796523364222.jpg',
        backdropUrl: '/src/assets/images/basa_studio_console_1794460217001.jpg',
        bpm: cleanBpm,
        tonalidad: genreInfo.key,
        synthPreset: genreInfo.preset,
        protagonista: OFFICIAL_AUTHOR,
        authorCredit: OFFICIAL_AUTHOR,
        studioBrand: OFFICIAL_STUDIO,
        isrcCode,
        masterAudioUrl: rendered.mp3Url,
        mp4Url: youtubeMp4Url,
        views: 6200,
        likes: 1840,
        featured: false,
        publishedAt: today,
        autonomous: true,
        cast: [
          {
            id: `cast-pb-${Date.now()}`,
            name: 'Lic. Pedro Baldera',
            role: 'Protagonista / El Forense de la Música',
            imageUrl: '/src/assets/images/basa_studio_console_1794460217001.jpg',
          },
        ],
        episodes: [
          {
            episodeNumber: 1,
            title: parsed?.episode1Title || `Episodio 1 · Origen de ${musicTitle}`,
            duration: '08:40',
            synopsis: `Detrás del ritmo ${chosenGenero}: cómo se creó el sonido 48kHz que superó 10 veces el chart ${refMarket}.`,
          },
          {
            episodeNumber: 2,
            title: parsed?.episode2Title || `Episodio 2 · Estreno Mundial YouTube 1 de 1`,
            duration: '10:15',
            synopsis: `Consagración internacional de ${OFFICIAL_STUDIO} rompiendo récords en música y series.`,
          },
        ],
        scenes: [
          {
            sceneNumber: 1,
            title: `${seriesTitle} — Apertura`,
            location: 'Estudios BASA AUDIO VISIÓN INTERNACIONAL',
            visualPrompt: `Toma épica 4K con iluminación dorada y neón cinematográfico al ritmo de ${chosenGenero}.`,
            cameraAngle: 'Dolly Slow Zoom 4K',
            moodColor: '#FFD700',
            narration: parsed?.seriesSynopsis || topicIdea,
            dialogue: [
              { speaker: 'Lic. Pedro Baldera', line: `No seguimos la ola: creamos la tendencia 10 veces más fuerte.` },
            ],
            durationSec: 15,
          },
        ],
      };
    }

    const featIdx = db.channel.findIndex((c: any) => c.featured);
    const insertAt = featIdx >= 0 ? featIdx + 1 : 0;
    if (seriesProd) db.channel.splice(insertAt, 0, seriesProd);
    if (mode !== 'series_only') db.channel.splice(insertAt, 0, musicProd);
    db.channel = db.channel.slice(0, 65);

    db.catalog.unshift({
      id: `track-radar-${Date.now()}`,
      ranking: 1,
      titulo: musicTitle,
      genero: chosenGenero,
      protagonista: OFFICIAL_AUTHOR,
      lugar: OFFICIAL_STUDIO,
      bpm: `${cleanBpm} BPM`,
      reproducciones: 4800,
      likes: 1250,
      estado: '1 DE 1 🚀 10X',
      distribuido: true,
      fecha: today,
      letra,
      promptSuno: sunoPrompt,
      audioDataUrl: rendered.mp3Url,
    });
    db.catalog = db.catalog.slice(0, 80);

    // Mark live hit as outperformed & update discovered genre usage counter
    if (foundHit) foundHit.outperformed = true;
    const genreRec = db.discoveredGenres.find(
      (g: any) => String(g.name).toLowerCase() === String(refGenre).toLowerCase()
    );
    if (genreRec) genreRec.createdCount = (genreRec.createdCount || 0) + 1;

    db.factoryState.totalProduced += 1;
    db.factoryState.queue.unshift({
      id: musicProd.id,
      sourceHitId: foundHit?.id || hitId || undefined,
      batchNum: db.factoryState.totalProduced,
      title: musicTitle,
      format: mode === 'series_only' ? 'series' : 'music_video',
      genero: chosenGenero,
      language,
      bpm: cleanBpm,
      tonalidad: genreInfo.key,
      trendTopic: `Contra-Éxito 10x: ${refTitle}`,
      temaBase: topicIdea,
      hook: parsed?.hook || topicIdea,
      lyrics: letra,
      visualConcept: `Video 16:9 YouTube Master + Serie 1 de 1`,
      promptSuno: sunoPrompt,
      publishedToChannel: true,
      timestamp: new Date().toLocaleTimeString('es-DO', { hour12: false }),
      authorCredit: OFFICIAL_AUTHOR,
      studioBrand: OFFICIAL_STUDIO,
      isrcCode,
      masterAudioUrl: rendered.mp3Url,
      masterWavUrl: rendered.wavUrl,
      mp4Url: youtubeMp4Url,
    });
    db.factoryState.queue = db.factoryState.queue.slice(0, 100);
    recordPublicationEntry({
      productionId: musicProd.id,
      title: musicTitle,
      genre: chosenGenero,
      isrcCode,
      destination: youtubeMp4Url
        ? 'Canal BASA TV + Video YouTube 16:9 MP4 + Bóveda ISRC + RSS/JSON'
        : 'Canal BASA TV + Bóveda ISRC + RSS/JSON',
      publicUrl: '/feed.xml',
      mediaUrl: youtubeMp4Url || rendered.mp3Url,
    });
    if (seriesProd) {
      recordPublicationEntry({
        productionId: seriesProd.id,
        title: seriesProd.title,
        genre: seriesProd.genre,
        isrcCode,
        destination: 'Canal BASA TV (Serie 1 de 1) + RSS/JSON',
        publicUrl: '/feed.xml',
        mediaUrl: youtubeMp4Url || rendered.mp3Url,
      });
    }
    saveDb(db);

    const webhooksSent = await dispatchWebhooksAndLogs({
      title: musicTitle,
      genre: chosenGenero,
      language,
      isrcCode,
      trendTopic: `1 de 1 Superior al Chart ${refMarket}: ${refTitle}`,
      audioUrl: rendered.mp3Url,
      wavUrl: rendered.wavUrl,
      videoUrl: youtubeMp4Url,
      lyrics: letra,
      onlyAutoFire: true,
    });

    const ytTagsList = Array.isArray(parsed?.youtubeTags) && parsed.youtubeTags.length > 0
      ? parsed.youtubeTags
      : [
          'BASA AUDIO VISION INTERNACIONAL',
          'Lic Pedro Baldera',
          'El Forense de la Musica',
          chosenGenero,
          musicTitle,
          '1 de 1',
          'Estreno 2026',
          '48kHz Master',
        ];

    const youtubeKit = {
      youtubeTitle: `${musicTitle} | ${OFFICIAL_AUTHOR} (${chosenGenero} · Estreno Oficial 1 de 1)`,
      youtubeDescription:
        `🔥 ESTRENO MUNDIAL 1 DE 1 — ${OFFICIAL_STUDIO}\n` +
        `✍️ Autoría & Dirección: ${OFFICIAL_AUTHOR}\n` +
        `🎵 Obra: ${musicTitle} (${chosenGenero} · ${cleanBpm} BPM · 48 kHz Stereo Master)\n` +
        (seriesProd ? `🎬 Serie Conectada: ${seriesProd.title} (2 Episodios en Canal BASA TV)\n` : '') +
        `📀 Registro ISRC: ${isrcCode}\n\n` +
        `📜 LETRA OFICIAL:\n${letra}\n\n` +
        `#BasaAudioVision #ElForenseDeLaMusica #LicPedroBaldera #${chosenGenero.replace(/[^a-zA-Z0-9]/g, '')} #1de1`,
      youtubeTags: ytTagsList.join(', '),
      uploadStudioUrl: 'https://studio.youtube.com/',
    };

    res.json({
      success: true,
      musicProd,
      seriesProd,
      archiveRecord: rendered.archiveRecord,
      mp4Url: youtubeMp4Url,
      mp3Url: rendered.mp3Url,
      wavUrl: rendered.wavUrl,
      isrcCode,
      hasVocals: rendered.hasVocals,
      webhooksSent: webhooksSent.length,
      youtubeKit,
    });
  } catch (err) {
    console.error('Radar outperform error:', err);
    res.status(500).json({ success: false, error: 'Error creando producción 10x desde radar' });
  }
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
    producers: OFFICIAL_AUTHOR,
    studioBrand: OFFICIAL_STUDIO,
    listenersNow: activeListeners,
    listenersDelta: "+18% vs hora previa",
    playsToday: 18450 + Math.floor(now.getSeconds() * 3.5),
    playsDelta: "+24% tendencia alta",
    newFollowers: 86 + Math.floor(now.getMinutes() / 2),
    estimatedRevenueUsd: 142.50 + (now.getHours() * 3.2),
    estimatedRevenueDop: (142.50 + (now.getHours() * 3.2)) * 60.5,
    queueCount: db.channel.length,
    archiveCount: db.archive.length,
    connectedWebhooks: db.webhooks.filter((w: any) => w.active).length,
    factoryProducedTotal: db.factoryState.totalProduced,
    factoryActive: db.factoryState.active,
    liveRadarHitsCount: db.liveRadarHits.length,
    discoveredGenresCount: db.discoveredGenres.length,
    activeTransmission: "24/7 EN VIVO ININTERRUMPIDO",
    healthStatus: "100% OPERACIONAL - 48 kHz STEREO MASTER + RADAR ONLINE + RSS/WEBHOOKS",
  });
});

async function startServer() {
  // Security isolation headers for /studio multitrack DAW (COEP require-corp + COOP same-origin)
  app.use((req, res, next) => {
    if (req.path === '/studio' || req.path.startsWith('/studio/')) {
      res.setHeader('Cross-Origin-Embedder-Policy', 'require-corp');
      res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    }
    next();
  });

  // Allow cross-origin resource loading under /studio COEP require-corp
  const corpCrossOrigin = (_req: express.Request, res: express.Response, next: express.NextFunction) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  };

  // Serve runtime generated media first, then bundled static media, plus Permanent Masters Archive outside public/
  fs.mkdirSync(STATIC_MEDIA_DIR, { recursive: true });
  fs.mkdirSync(RUNTIME_MEDIA_DIR, { recursive: true });
  fs.mkdirSync(MASTERS_ARCHIVE_DIR, { recursive: true });
  app.use('/media', corpCrossOrigin, express.static(RUNTIME_MEDIA_DIR, { acceptRanges: true, maxAge: '1h' }));
  app.use('/media', corpCrossOrigin, express.static(STATIC_MEDIA_DIR, { acceptRanges: true, maxAge: '7d' }));
  app.use('/masters_archive', corpCrossOrigin, express.static(MASTERS_ARCHIVE_DIR, { acceptRanges: true, maxAge: '7d' }));
  app.use('/src/assets/images', corpCrossOrigin, express.static(path.join(__dirname, 'src', 'assets', 'images'), { acceptRanges: true, maxAge: '7d' }));

  // Mount YOELFRI MUSIC AI STUDIO FULL backend routes + SQLite persistence
  mountYoelfriStudio(app, {
    dataDir: DATA_DIR,
    staticImagesDir: path.join(__dirname, 'src', 'assets', 'images'),
    allGenres: ALL_GENRES as Record<string, { bpm: string; base: string; prompt: string; key: string; preset: ProSynthPreset }>,
    languageMeta: LANGUAGE_META,
    generateJsonWithGemini: (prompt: string, timeoutMs = 9000) => generateJsonWithGemini(prompt, timeoutMs),
    generateTextWithPollinations: (prompt: string, timeoutMs = 9500) => generateTextWithPollinations(prompt, timeoutMs),
    synthesizeVocal: synthesizeMusicalVocalStem,
  });

  // Mount BASA HOLLYWOOD ULTRA 8K STUDIO (Studio B) + Dual-Line Broadcast Failover Engine
  const cinema8kHandles = mountCinema8kStudio(app, {
    rootDir: __dirname,
    dataDir: DATA_DIR,
    generateJsonWithGemini: (prompt: string, timeoutMs = 9500) => generateJsonWithGemini(prompt, timeoutMs),
    generateTextWithPollinations: (prompt: string, timeoutMs = 9500) => generateTextWithPollinations(prompt, timeoutMs),
    synthesizeVocal: synthesizeMusicalVocalStem,
  });
  dualBroadcastRef = cinema8kHandles.dualBroadcast;

  // Mount Multi-AI Mirror Orchestrator (all free/configured AI engines + full multi-section vocals + 8K export)
  mountMultiAiOrchestrator(app, {
    rootDir: __dirname,
    dataDir: DATA_DIR,
    allGenres: ALL_GENRES as Record<string, { bpm: string; base: string; prompt: string; key: string; preset: ProSynthPreset }>,
    languageMeta: LANGUAGE_META,
    dualBroadcast: cinema8kHandles.dualBroadcast,
    generateJsonWithGemini: (prompt: string, timeoutMs = 9500) => generateJsonWithGemini(prompt, timeoutMs),
    generateTextWithPollinations: (prompt: string, timeoutMs = 9500) => generateTextWithPollinations(prompt, timeoutMs),
    synthesizeVocal: synthesizeMusicalVocalStem,
    publishJobToChannel: (job) => {
      const today = new Date().toISOString().split('T')[0];
      const existingIdx = db.channel.findIndex((c: any) => c.id === job.id);
      const isSeriesOrMovie = job.format === 'serie_8k' || job.format === 'pelicula_8k';
      const prodObj = {
        id: job.id,
        type: job.format === 'pelicula_8k' ? 'movie' : job.format === 'serie_8k' ? 'series' : 'video',
        title: job.title,
        subtitle: `Espejo Multi-IA Full · ${job.genre} · ${job.voiceStyle}`,
        synopsis: job.scriptText.slice(0, 320),
        genre: `${job.genre} / Multi-IA ${isSeriesOrMovie ? '8K' : '48kHz'}`,
        year: new Date().getFullYear(),
        duration: `${job.durationSec}s · ${job.lufsIntegrated} LUFS`,
        rating: '10/10 · MULTI-IA FULL',
        posterUrl: job.posterUrl,
        backdropUrl: job.posterUrl,
        videoUrl: job.videoUrl || undefined,
        videoDataUrl: job.videoUrl || undefined,
        audioUrl: job.mp3Url,
        audioDataUrl: job.mp3Url,
        protagonista: OFFICIAL_AUTHOR,
        authorCredit: OFFICIAL_AUTHOR,
        studioBrand: OFFICIAL_STUDIO,
        lugar: OFFICIAL_STUDIO,
        views: 11200,
        likes: 2800,
        featured: false,
        publishedAt: today,
        autonomous: true,
      };
      if (existingIdx >= 0) db.channel[existingIdx] = prodObj;
      else {
        const featIdx = db.channel.findIndex((c: any) => c.featured);
        db.channel.splice(featIdx >= 0 ? featIdx + 1 : 0, 0, prodObj);
        db.channel = db.channel.slice(0, 75);
      }
      db.autonomousLog.unshift({
        id: `${job.id}-auto`,
        time: new Date().toLocaleTimeString('es-DO', { hour12: false }),
        title: job.title,
        type: prodObj.type,
        genre: `${job.genre} · Multi-IA`,
        status: `Auto-publicada en Canal TV (Línea ${job.studioLine})`,
      });
      db.autonomousLog = db.autonomousLog.slice(0, 50);
      saveDb(db);
    },
  });

  // Mount NASA & Omni 10x Autonomous AI Series Studio (Live NASA + Wikipedia + Tech Trends -> Auto-publish to Canal TV)
  mountNasaOmniSeries(app, {
    dataDir: DATA_DIR,
    dualBroadcast: cinema8kHandles.dualBroadcast,
    generateJsonWithGemini: (prompt: string, timeoutMs = 8000) => generateJsonWithGemini(prompt, timeoutMs),
    generateTextWithPollinations: (prompt: string, timeoutMs = 7000) => generateTextWithPollinations(prompt, timeoutMs),
    publishToChannel: (series) => {
      const today = new Date().toISOString().split('T')[0];
      const existingIdx = db.channel.findIndex((c: any) => c.id === series.channelProdId);
      const prodObj = {
        id: series.channelProdId,
        type: 'series',
        title: series.title,
        subtitle: series.subtitle,
        synopsis: series.synopsis,
        genre: `${series.category} / Ciencia NASA & Mitos`,
        year: series.year,
        duration: `${series.episodes.length} Episodios · 10X`,
        rating: series.rating,
        posterUrl: series.posterUrl,
        backdropUrl: series.backdropUrl,
        protagonista: OFFICIAL_AUTHOR,
        authorCredit: OFFICIAL_AUTHOR,
        studioBrand: OFFICIAL_STUDIO,
        lugar: OFFICIAL_STUDIO,
        cast: series.cast,
        episodes: series.episodes,
        scenes: series.episodes[0]?.scenes || [],
        views: existingIdx >= 0 ? (db.channel[existingIdx].views || 0) + 1200 : 8500,
        likes: existingIdx >= 0 ? (db.channel[existingIdx].likes || 0) + 320 : 2100,
        featured: false,
        publishedAt: today,
        autonomous: true,
      };

      if (existingIdx >= 0) {
        db.channel[existingIdx] = prodObj;
      } else {
        const featIdx = db.channel.findIndex((c: any) => c.featured);
        db.channel.splice(featIdx >= 0 ? featIdx + 1 : 0, 0, prodObj);
        db.channel = db.channel.slice(0, 75);
      }

      db.autonomousLog.unshift({
        id: `${series.id}-${Date.now()}`,
        time: new Date().toLocaleTimeString('es-DO', { hour12: false }),
        title: series.title,
        type: 'series',
        genre: `${series.category} · NASA Omni v${series.editionVersion}`,
        status: `Publicada en Canal TV (Mejora x${series.improvementMultiplier})`,
      });
      db.autonomousLog = db.autonomousLog.slice(0, 50);

      recordPublicationEntry({
        productionId: series.channelProdId,
        title: series.title,
        genre: series.category,
        destination: `Canal BASA TV (Serie NASA Omni x${series.improvementMultiplier}) + Estudio ${series.studioLine}`,
        publicUrl: '/feed.xml',
        mediaUrl: series.posterUrl,
      });
      saveDb(db);
    },
  });

  // Mount Netflix 10X Radar + Daily AI Feature Detector + Science & Education Auto-Updating Studio (Real 48kHz Audio + 8K UHD Trailer)
  const netflixRadarManager = mountNetflixRadar(app, {
    rootDir: __dirname,
    dataDir: DATA_DIR,
    dualBroadcast: cinema8kHandles.dualBroadcast,
    generateJsonWithGemini: (prompt: string, timeoutMs = 8500) => generateJsonWithGemini(prompt, timeoutMs),
    generateTextWithPollinations: (prompt: string, timeoutMs = 7000) => generateTextWithPollinations(prompt, timeoutMs),
    synthesizeVocal: synthesizeMusicalVocalStem,
    publishToChannel: (series) => {
      const today = new Date().toISOString().split('T')[0];
      const existingIdx = db.channel.findIndex((c: any) => c.id === series.channelProdId);
      const isMovie = series.formatKind === 'pelicula';
      const isFullSeason = !isMovie && series.episodes.length >= 12;
      const prodObj = {
        id: series.channelProdId,
        type: isMovie ? 'movie' : 'series',
        title: series.title,
        subtitle: `${series.seal} · ${isMovie ? 'Película' : `${series.episodes.length} Capítulos`} 8K vs ${series.inspiredByTitle}`,
        synopsis: series.synopsis,
        genre: `${series.genre} / BASA Studio 8K`,
        year: new Date().getFullYear(),
        duration: series.actualVideoDurationSec
          ? isFullSeason
            ? `${series.episodes.length} Caps · Piloto ${series.actualVideoDurationSec}s REAL`
            : `${series.actualVideoDurationSec}s REAL · ${series.scenesRenderedCount || 1} escenas`
          : isMovie
          ? `${series.targetDurationSec || 30}s · Master 48kHz`
          : `${series.episodes.length} Episodios · X${series.improvementMultiplier}`,
        rating: series.rating,
        posterUrl: series.posterUrl,
        backdropUrl: series.backdropUrl,
        videoUrl: series.trailerVideoUrl || undefined,
        videoDataUrl: series.trailerVideoUrl || undefined,
        audioUrl: series.masterAudioUrl || undefined,
        audioDataUrl: series.masterAudioUrl || undefined,
        protagonista: OFFICIAL_AUTHOR,
        authorCredit: OFFICIAL_AUTHOR,
        studioBrand: OFFICIAL_STUDIO,
        lugar: OFFICIAL_STUDIO,
        cast: series.cast.map((c, i) => ({
          id: `${series.id}-c${i}`,
          name: c.name,
          role: c.role,
          photoUrl: series.posterUrl,
          traits: c.profile,
        })),
        episodes: series.episodes.map((ep) => ({
          episodeNumber: ep.episodeNumber,
          title: ep.title,
          duration: ep.duration,
          synopsis: ep.synopsis,
          scenes: ep.scenes,
        })),
        scenes: series.episodes[0]?.scenes || [],
        views: existingIdx >= 0 ? (db.channel[existingIdx].views || 0) + 1500 : isFullSeason ? 24800 : 9800,
        likes: existingIdx >= 0 ? (db.channel[existingIdx].likes || 0) + 410 : isFullSeason ? 6400 : 2600,
        featured: isFullSeason,
        publishedAt: today,
        autonomous: true,
      };

      if (isFullSeason) {
        db.channel = db.channel.map((c: any) => (c.featured ? { ...c, featured: false } : c));
      }
      if (existingIdx >= 0) {
        db.channel[existingIdx] = prodObj;
      } else if (isFullSeason) {
        db.channel.unshift(prodObj);
        db.channel = db.channel.slice(0, 75);
      } else {
        const featIdx = db.channel.findIndex((c: any) => c.featured);
        db.channel.splice(featIdx >= 0 ? featIdx + 1 : 0, 0, prodObj);
        db.channel = db.channel.slice(0, 75);
      }

      db.autonomousLog.unshift({
        id: `${series.id}-${Date.now()}`,
        time: new Date().toLocaleTimeString('es-DO', { hour12: false }),
        title: series.title,
        type: 'series',
        genre: `Netflix 10X · v${series.editionVersion}`,
        status: `Publicada BASA Studio (vs ${series.inspiredByTitle})`,
      });
      db.autonomousLog = db.autonomousLog.slice(0, 50);

      recordPublicationEntry({
        productionId: series.channelProdId,
        title: series.title,
        genre: series.genre,
        destination: `Canal BASA TV (Original Netflix 10X · x${series.improvementMultiplier}) + Línea ${series.studioLine}`,
        publicUrl: '/feed.xml',
        mediaUrl: series.posterUrl,
      });
      saveDb(db);
    },
  });

  // Mount Free AI Magnet & Sponge Engine (Auto-discover free AI models/papers, probe online health, auto-failover & synthesize missing engines)
  const freeAiMagnetManager = mountFreeAiMagnet(app, { dataDir: DATA_DIR });

  // Mount 8-Camera Sony/Netflix Narrated Scene Studio (8 real camera angles + 4x2 broadcast grid + 48kHz mix)
  const publishEightCamToChannel = (rec: any) => {
    const today = new Date().toISOString().split('T')[0];
    const existingIdx = db.channel.findIndex((c: any) => c.id === rec.id);
    const prodObj = {
      id: rec.id,
      type: 'movie',
      title: rec.title,
      subtitle: `BASA 8-CÁMARAS · ${rec.actualVideoDurationSec}s · ${rec.targetLufs} LUFS`,
      synopsis: rec.premise,
      genre: `${rec.genre} / Multi-Cámara 8`,
      year: new Date().getFullYear(),
      duration: `${rec.actualVideoDurationSec}s REAL · 8 Cámaras`,
      rating: '10/10 · 8-CAM MASTER',
      posterUrl: rec.posterUrl || rec.gridUrl,
      backdropUrl: rec.gridUrl || rec.posterUrl,
      videoUrl: rec.videoUrl || undefined,
      videoDataUrl: rec.videoUrl || undefined,
      audioUrl: rec.audioUrl || undefined,
      audioDataUrl: rec.audioUrl || undefined,
      protagonista: OFFICIAL_AUTHOR,
      authorCredit: OFFICIAL_AUTHOR,
      studioBrand: OFFICIAL_STUDIO,
      lugar: OFFICIAL_STUDIO,
      cast: [],
      scenes: rec.shots.map((s: any) => ({
        sceneNumber: s.camNumber,
        title: `${s.code} · ${s.shotTitle}`,
        location: `${s.body} · ${s.lens}`,
        cameraAndLight: `${s.motionLabel} (${s.startSec}s–${s.endSec}s)`,
        action: s.narrationLine,
        dialogue: [{ speaker: s.speaker, emotion: 'cinematográfica', line: s.narrationLine }],
        scienceEduCallout: `Fuente real: ${s.imageSource}`,
      })),
      views: 11200,
      likes: 3400,
      featured: false,
      publishedAt: today,
      autonomous: true,
    };
    if (existingIdx >= 0) db.channel[existingIdx] = prodObj;
    else {
      const featIdx = db.channel.findIndex((c: any) => c.featured);
      db.channel.splice(featIdx >= 0 ? featIdx + 1 : 0, 0, prodObj);
      db.channel = db.channel.slice(0, 75);
    }
    saveDb(db);
  };

  const eightCamManager = mountEightCameraStudio(app, {
    rootDir: __dirname,
    dataDir: DATA_DIR,
    generateJsonWithGemini: (prompt: string, timeoutMs = 11000) => generateJsonWithGemini(prompt, timeoutMs),
    synthesizeVocal: synthesizeMusicalVocalStem,
    publishToChannel: publishEightCamToChannel,
  });

  // Mount Always-On 24/7 Autonomous Factory & Top 10 Channel Ranking
  mountAlwaysOnFactory247(app, {
    dataDir: DATA_DIR,
    hooks: {
      getChannelProductions: () => db.channel || [],
      promoteTopRanked: (prodId: string) => {
        db.channel = (db.channel || []).map((c: any) => ({ ...c, featured: c.id === prodId }));
        saveDb(db);
      },
      getLatestTrendTitle: () => netflixRadarManager.getState().netflixTrends[0]?.title || 'Tendencia Global 2026',
      runSeries10xCycle: async () => {
        await netflixRadarManager.scanAllMonitors().catch(() => {});
        const rec = await netflixRadarManager.reinventSeries10x({
          formatKind: 'serie',
          episodeCount: 12,
          generateJsonWithGemini: (prompt: string, timeoutMs = 9000) => generateJsonWithGemini(prompt, timeoutMs),
          generateTextWithPollinations: (prompt: string, timeoutMs = 6000) => generateTextWithPollinations(prompt, timeoutMs),
        });
        const today = new Date().toISOString().split('T')[0];
        db.channel.unshift({
          id: rec.channelProdId,
          type: 'series',
          title: rec.title,
          subtitle: `${rec.seal} · ${rec.episodes.length} Capítulos · Auto 24/7`,
          synopsis: rec.synopsis,
          genre: `${rec.genre} / BASA Studio 24/7`,
          year: new Date().getFullYear(),
          duration: `${rec.episodes.length} Caps · X${rec.improvementMultiplier}`,
          rating: rec.rating,
          posterUrl: rec.posterUrl,
          backdropUrl: rec.backdropUrl,
          protagonista: OFFICIAL_AUTHOR,
          authorCredit: OFFICIAL_AUTHOR,
          studioBrand: OFFICIAL_STUDIO,
          lugar: OFFICIAL_STUDIO,
          cast: rec.cast.map((c, i) => ({ id: `${rec.id}-c${i}`, name: c.name, role: c.role, photoUrl: rec.posterUrl, traits: c.profile })),
          episodes: rec.episodes,
          scenes: rec.episodes[0]?.scenes || [],
          views: 14500,
          likes: 3900,
          featured: false,
          publishedAt: today,
          autonomous: true,
        });
        db.channel = db.channel.slice(0, 75);
        saveDb(db);
        return { id: rec.id, title: rec.title, published: true };
      },
      runEightCamCycle: async (trendTitle: string) => {
        const rec = await eightCamManager.produceEightCameraScene({
          premise: `Escena cinematográfica de alto suspenso y humanidad inspirada en la tendencia global "${trendTitle}" bajo el sello BASA Studio.`,
          trendRef: trendTitle,
          mood: 'epic_action',
          durationSec: 24,
          masterProfile: 'streaming',
          generateJsonWithGemini: (prompt: string, timeoutMs = 9500) => generateJsonWithGemini(prompt, timeoutMs),
          synthesizeVocal: synthesizeMusicalVocalStem,
        });
        if (rec.videoUrl) {
          publishEightCamToChannel(rec);
          eightCamManager.markPublished(rec.id);
        }
        return { id: rec.id, title: rec.title, published: Boolean(rec.videoUrl) };
      },
      runMagnetHealCycle: async () => {
        const probe = await freeAiMagnetManager.runOnlineProbesAndAutoHeal();
        const abs = await freeAiMagnetManager.absorbFreeAiOnline();
        return { onlineCount: probe.onlineCount, heals: probe.healsTriggered, addedFree: abs.added };
      },
    },
  });

  // Mount Custom AI Speaking Actors (Voice/Text/Photo/Video -> Speaking MP4 & Series Injection)
  mountCharacterActors(app, {
    rootDir: __dirname,
    dataDir: DATA_DIR,
    generateJsonWithGemini: (prompt: string, timeoutMs = 9500) => generateJsonWithGemini(prompt, timeoutMs),
    synthesizeVocal: synthesizeMusicalVocalStem,
    injectIntoChannelSeries: (seriesId: string, actor: any) => {
      const target = (db.channel || []).find((c: any) => c.id === seriesId || c.channelProdId === seriesId);
      if (!target) return false;
      target.cast = Array.isArray(target.cast) ? target.cast : [];
      if (!target.cast.some((c: any) => c.name === actor.name)) {
        target.cast.push({
          id: actor.id,
          name: actor.name,
          role: actor.role,
          photoUrl: actor.posterUrl || actor.mediaUrl,
          traits: `${actor.traits} — "${actor.catchphrase}"`,
        });
      }
      if (Array.isArray(target.scenes) && target.scenes[0]?.dialogue) {
        if (!target.scenes[0].dialogue.some((d: any) => d.speaker === actor.name)) {
          target.scenes[0].dialogue.push({
            speaker: actor.name,
            emotion: 'real, natural',
            line: actor.catchphrase,
          });
        }
      }
      if (Array.isArray(target.episodes) && target.episodes[0]?.scenes?.[0]?.dialogue) {
        const dl = target.episodes[0].scenes[0].dialogue;
        if (!dl.some((d: any) => d.speaker === actor.name)) {
          dl.push({
            speaker: actor.name,
            emotion: 'real, natural',
            line: actor.catchphrase,
          });
        }
      }
      saveDb(db);
      return true;
    },
  });

  // Mount 45-minute Episode 1 Full Mobile Theater (Android & iPhone streaming + LRU TTS voices)
  mountEpisode45m(app, {
    rootDir: __dirname,
    dataDir: DATA_DIR,
    generateJsonWithGemini: (prompt: string, timeoutMs = 14000) => generateJsonWithGemini(prompt, timeoutMs),
    synthesizeVocal: synthesizeMusicalVocalStem,
  });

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

    // Online Music & Genre Radar Monitor (initial scan + continuous 5-min sync)
    setTimeout(() => {
      scanOnlineMusicMonitors().catch(() => {});
    }, 4000);
    setInterval(() => {
      scanOnlineMusicMonitors().catch(() => {});
    }, 300_000);

    let lastServerRunMs = Date.now();
    setInterval(() => {
      dualBroadcastRef?.tickHeartbeat();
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
