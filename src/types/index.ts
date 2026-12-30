export type SynthPreset =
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

export interface GenreInfo {
  bpm: string;
  base: string;
  prompt: string;
  key: string;
  description?: string;
  category?: 'RD' | 'Mundial';
  preset?: SynthPreset;
}

export interface LanguageOption {
  code: string;
  label: string;
  nativeName: string;
  ttsLang: string;
  voiceStyle: string;
}

export interface Track {
  id: string;
  ranking: number;
  titulo: string;
  genero: string;
  protagonista: string;
  lugar: string;
  bpm: string;
  reproducciones: number;
  likes: number;
  estado: string;
  distribuido: boolean;
  fecha: string;
  letra?: string;
  promptSuno?: string;
  audioDataUrl?: string;
}

export interface GeneratedTrack {
  numero: number;
  titulo: string;
  bpm: string;
  tonalidad: string;
  base: string;
  letra: string;
  promptSuno: string;
  estructura: string;
  potencial: string;
  genero: string;
  protagonista: string;
  lugar: string;
  chords?: string[];
  synthPreset?: SynthPreset;
  language?: string;
}

export interface CastMember {
  id: string;
  name: string;
  role: string;
  photoUrl: string;
  secondaryPhotoUrl?: string;
  chapter?: string;
  traits?: string;
  assignedByAi?: boolean;
}

export interface CinemaScene {
  sceneNumber: number;
  title: string;
  location: string;
  visualPrompt: string;
  cameraAngle: string;
  moodColor: string;
  narration: string;
  dialogue: { speaker: string; line: string }[];
  durationSec: number;
  audioDataUrl?: string;
}

export interface SeriesEpisode {
  episodeNumber: number;
  title: string;
  duration: string;
  synopsis: string;
  scenes: CinemaScene[];
}

export interface ChannelProduction {
  id: string;
  type: 'movie' | 'series' | 'music_video' | 'track';
  title: string;
  subtitle: string;
  synopsis: string;
  genre: string;
  year: number;
  duration: string;
  rating: string;
  posterUrl: string;
  backdropUrl: string;
  bpm?: string;
  tonalidad?: string;
  chords?: string[];
  synthPreset?: SynthPreset;
  language?: string;
  protagonista: string;
  lugar: string;
  cast?: CastMember[];
  lyrics?: string;
  sunoPrompt?: string;
  geminiMusicPrompt?: string;
  audioDataUrl?: string;
  videoDataUrl?: string;
  audioUrl?: string;
  videoUrl?: string;
  verticalVideoUrl?: string;
  narrationAudioUrl?: string;
  scriptText?: string;
  youtubeTitle?: string;
  youtubeDescription?: string;
  authorCredit?: string;
  studioBrand?: string;
  isrcCode?: string;
  awardCategory?: string;
  masterAudioUrl?: string;
  masterWavUrl?: string;
  scenes?: CinemaScene[];
  episodes?: SeriesEpisode[];
  views: number;
  likes: number;
  featured?: boolean;
  publishedAt: string;
  autonomous?: boolean;
}

export interface RadioStation {
  id: string;
  name: string;
  genre: string;
  url: string;
  description: string;
  listeners: number;
  featuredTrack: string;
}

export interface MonitorStats {
  timestamp: string;
  formattedTime: string;
  station: string;
  location: string;
  producers: string;
  listenersNow: number;
  listenersDelta: string;
  playsToday: number;
  playsDelta: string;
  newFollowers: number;
  estimatedRevenueUsd: number;
  estimatedRevenueDop: number;
  queueCount: number;
  activeTransmission: string;
  healthStatus: string;
}

export type ProjectCategory =
  | 'image'
  | 'composition'
  | 'video'
  | 'audio'
  | 'script'
  | 'character';

export interface SavedMediaProject {
  id: string;
  type: ProjectCategory;
  title: string;
  subtitle?: string;
  previewUrl?: string;
  mediaDataUrl?: string;
  textContent?: string;
  payload?: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface TrendTopic {
  id: string;
  title: string;
  temaBase: string;
  category: string;
  source: string;
  suggestedGenre: string;
}

export interface FactoryProductionItem {
  id: string;
  batchNum: number;
  title: string;
  format: 'music' | 'music_video' | 'movie' | 'series';
  genero: string;
  language?: string;
  bpm: string;
  tonalidad: string;
  trendTopic: string;
  temaBase: string;
  hook: string;
  lyrics: string;
  visualConcept: string;
  promptSuno: string;
  publishedToChannel: boolean;
  timestamp: string;
  authorCredit?: string;
  studioBrand?: string;
  isrcCode?: string;
  awardCategory?: string;
  masterAudioUrl?: string;
  masterWavUrl?: string;
}

export interface FactoryState {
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
  trends: TrendTopic[];
  queue: FactoryProductionItem[];
}

export interface ArchiveRecord {
  id: string;
  title: string;
  genre: string;
  language: string;
  bpm: string;
  key: string;
  isrcCode: string;
  awardCategory: string;
  authorCredit: string;
  studioBrand: string;
  trendTopic: string;
  temaBase: string;
  lyrics: string;
  sunoPrompt: string;
  masterMp3Url?: string;
  masterWavUrl?: string;
  certificateUrl?: string;
  hasVocals: boolean;
  durationSec: number;
  createdAt: string;
}

export interface WebhookEndpoint {
  id: string;
  name: string;
  platform: 'discord' | 'slack' | 'make_zapier' | 'telegram_bridge' | 'custom';
  url: string;
  active: boolean;
  autoFire: boolean;
  createdAt: string;
  lastStatus?: string;
  lastFiredAt?: string;
}

export interface BroadcastLogEntry {
  id: string;
  title: string;
  channelType: 'webhook' | 'rss' | 'json_feed' | 'social_share';
  target: string;
  status: 'sent' | 'failed';
  httpCode?: number;
  message: string;
  timestamp: string;
}

export interface LiveChartHit {
  id: string;
  rank: number;
  title: string;
  artist: string;
  genre: string;
  mappedStudioGenre: string;
  market: 'RD' | 'US/Global' | 'Latino' | 'Europa';
  previewAudioUrl?: string;
  artworkUrl?: string;
  releaseDate?: string;
  externalUrl?: string;
  outperformed?: boolean;
}

export interface DiscoveredGenreRecord {
  id: string;
  name: string;
  sourceMarket: string;
  mappedPreset: SynthPreset;
  mappedStudioGenre: string;
  suggestedBpm: string;
  suggestedKey: string;
  sampleHitTitle: string;
  sampleArtist: string;
  detectedAt: string;
  createdCount: number;
}

export type YoelfriMode = 'agent' | 'custom' | 'remix';
export type YoelfriStemType = 'lead_vocal' | 'backing_vocals' | 'bass' | 'percussion' | 'harmony';

export interface YoelfriStemAsset {
  id: string;
  versionId: string;
  stemType: YoelfriStemType;
  label: string;
  fileUrl: string;
  gainDb: number;
  pan: number;
  muted: boolean;
  soloed: boolean;
  createdAt: string;
}

export interface YoelfriTrackVersion {
  id: string;
  projectId: string;
  title: string;
  variantLabel: string;
  variantSlug: 'original' | 'acustica' | 'bailable' | 'remix' | 'extended';
  status: 'queued' | 'rendering' | 'ready' | 'failed';
  bpm: number;
  musicalKey: string;
  durationSec: number;
  lufsIntegrated: number;
  engineUsed: string;
  masterMp3Url: string;
  masterWavUrl: string;
  instrumentalUrl: string;
  vocalUrl: string;
  videoMp4Url: string;
  coverUrl: string;
  waveform: number[];
  lyrics: string;
  genres: string[];
  vocalType: string;
  language: string;
  stems: YoelfriStemAsset[];
  createdAt: string;
}

export interface YoelfriProject {
  id: string;
  title: string;
  mode: YoelfriMode;
  genres: string[];
  region: string;
  bpm: number;
  musicalKey: string;
  targetDurationSec: number;
  vocalType: string;
  language: string;
  prompt: string;
  lyrics: string;
  tags: string[];
  referenceId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface YoelfriAudioReference {
  id: string;
  filename: string;
  sourceType: 'upload' | 'hum_20s';
  durationSec: number;
  detectedBpm: number;
  fileUrl: string;
  pitchContour: number[];
  createdAt: string;
}

export interface YoelfriPromptHistory {
  id: string;
  projectId: string;
  mode: YoelfriMode;
  modelUsed: string;
  promptText: string;
  genres: string[];
  createdAt: string;
}

export type Cinema8kFormat = 'Película' | 'Serie' | 'Telenovela' | 'Muñequitos 2D/3D/Anime';
export type BroadcastOperationMode = 'simultaneous' | 'independent' | 'auto_failover';

export interface Cinema8kProject {
  id: number;
  title: string;
  studioLine: 'A' | 'B';
  formatType: Cinema8kFormat;
  visualStyle: string;
  aspectRatio: '16:9' | '9:16';
  targetResolution: string;
  fps: 24 | 30 | 60;
  synopsis: string;
  bible: Record<string, any>;
  dubbingLanguage: string;
  lutProfile: string;
  updatedAt: string;
}

export interface Cinema8kCharacter {
  id: number;
  projectId: number;
  name: string;
  role: string;
  appearance: string;
  wardrobe: string;
  voiceProfile: string;
  seedLock: number;
  refImagePath: string;
}

export interface Cinema8kScene {
  id: number;
  projectId: number;
  chapterNum: number;
  shotOrder: number;
  title: string;
  location: string;
  cameraLens: string;
  cameraMove: string;
  lighting: string;
  environmentFx: string;
  dialogue: string;
  speakerName: string;
  vocalEmotion: string;
  visualPrompt: string;
  musicMood: string;
  foleyFx: string;
  durationSec: number;
  storyboardPath: string;
  clipPath: string;
  audioPath: string;
  status: 'Pendiente' | 'Grabando' | 'Renderizado' | 'Error';
}

export interface BroadcastLineState {
  lineId: 'A' | 'B';
  name: string;
  studioLabel: string;
  status: 'ON_AIR' | 'RECORDING_LIVE' | 'STANDBY' | 'OFFLINE_FAULT';
  healthy: boolean;
  isRecording: boolean;
  isPlaying: boolean;
  autonomousMode: boolean;
  currentTitle: string;
  currentFormat: string;
  currentMediaUrl: string;
  currentMediaType: 'video' | 'audio';
  posterUrl: string;
  queueCount: number;
  cyclesCompleted: number;
  uptimeSec: number;
  lastHeartbeatAt: string;
}

export interface BroadcastFailoverEvent {
  id: string;
  timestamp: string;
  type: 'failover' | 'recovery' | 'mode_change' | 'live_record_air';
  sourceLine: 'A' | 'B' | 'SYSTEM';
  targetLine: 'A' | 'B' | 'BOTH';
  message: string;
}

export interface DualBroadcastSnapshot {
  operationMode: BroadcastOperationMode;
  activeMasterLine: 'A' | 'B' | 'BOTH';
  failoverBackupReady: boolean;
  lineA: BroadcastLineState;
  lineB: BroadcastLineState;
  events: BroadcastFailoverEvent[];
}
