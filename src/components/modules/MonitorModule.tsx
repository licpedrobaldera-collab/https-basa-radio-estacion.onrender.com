import React, { useEffect, useState } from 'react';
import {
  Activity,
  Users,
  PlayCircle,
  TrendingUp,
  DollarSign,
  RefreshCw,
  Radar,
  Flame,
  Sparkles,
  Youtube,
  Download,
  Copy,
  Check,
  Music,
  Film,
  Volume2,
  ShieldCheck,
  Globe,
  ExternalLink,
} from 'lucide-react';
import { MonitorStats, LiveChartHit, DiscoveredGenreRecord } from '../../types';

interface MonitorModuleProps {
  stats: MonitorStats;
  autoRefresh: boolean;
  setAutoRefresh: (val: boolean) => void;
  countdown: number;
  onRefreshNow: () => void;
  onSyncAllData?: () => Promise<void>;
}

interface OutperformResult {
  musicProd: any;
  seriesProd: any;
  archiveRecord?: any;
  mp4Url?: string;
  mp3Url?: string;
  wavUrl?: string;
  isrcCode: string;
  hasVocals?: boolean;
  webhooksSent?: number;
  youtubeKit: {
    youtubeTitle: string;
    youtubeDescription: string;
    youtubeTags: string;
    uploadStudioUrl: string;
  };
}

export const MonitorModule: React.FC<MonitorModuleProps> = ({
  stats,
  autoRefresh,
  countdown,
  onRefreshNow,
  onSyncAllData,
}) => {
  const [hits, setHits] = useState<LiveChartHit[]>([]);
  const [discoveredGenres, setDiscoveredGenres] = useState<DiscoveredGenreRecord[]>([]);
  const [lastRadarScanAt, setLastRadarScanAt] = useState<string>('');
  const [radarAutoGuard, setRadarAutoGuard] = useState<boolean>(true);
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [selectedMarket, setSelectedMarket] = useState<'Todos' | 'RD' | 'US/Global' | 'Latino' | 'Europa'>('Todos');
  const [customTopic, setCustomTopic] = useState<string>('');
  const [targetGenreInput, setTargetGenreInput] = useState<string>('Dembow Dominicano');
  const [targetLang, setTargetLang] = useState<string>('es');
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [launchResult, setLaunchResult] = useState<OutperformResult | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [radarNotice, setRadarNotice] = useState<string>('');

  const fetchRadarStatus = async () => {
    try {
      const res = await fetch('/api/radar/status');
      const data = await res.json();
      if (data.success) {
        setHits(data.hits || []);
        setDiscoveredGenres(data.discoveredGenres || []);
        setLastRadarScanAt(data.lastRadarScanAt || '');
        if (typeof data.radarAutoGuard === 'boolean') setRadarAutoGuard(data.radarAutoGuard);
      }
    } catch {
      // keep silent retry on next poll
    }
  };

  useEffect(() => {
    fetchRadarStatus();
  }, []);

  const handleScanNow = async () => {
    setIsScanning(true);
    setRadarNotice('');
    try {
      const res = await fetch('/api/radar/scan', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setHits(data.hits || []);
        setDiscoveredGenres(data.discoveredGenres || []);
        setLastRadarScanAt(data.lastRadarScanAt || new Date().toISOString());
        setRadarNotice(
          `✓ Radar actualizado en vivo: ${data.hits?.length || 0} éxitos globales y ${
            data.newGenresFound || 0
          } géneros nuevos captados.`
        );
      }
    } catch {
      setRadarNotice('Error consultando monitores en línea');
    } finally {
      setIsScanning(false);
    }
  };

  const handleToggleAutoGuard = async () => {
    const next = !radarAutoGuard;
    setRadarAutoGuard(next);
    try {
      await fetch('/api/radar/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ radarAutoGuard: next }),
      });
    } catch {
      // ignore
    }
  };

  const handleLaunch10x = async (payload: {
    hitId?: string;
    targetTitle?: string;
    targetArtist?: string;
    targetGenre?: string;
    market?: string;
    customTopic?: string;
    keyId: string;
  }) => {
    setLaunchingId(payload.keyId);
    setRadarNotice('');
    try {
      const res = await fetch('/api/radar/outperform-hit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hitId: payload.hitId || '',
          targetTitle: payload.targetTitle || '',
          targetArtist: payload.targetArtist || '',
          targetGenre: payload.targetGenre || targetGenreInput,
          market: payload.market || 'Global',
          customTopic: payload.customTopic ?? customTopic,
          language: targetLang,
          mode: 'full_1de1',
        }),
      });
      const data = await res.json();
      if (data.success) {
        setLaunchResult(data);
        setRadarNotice(
          `🚀 Obra "1 DE 1" lanzada: "${data.musicProd?.title}" + Serie "${data.seriesProd?.title}" + Video MP4 HD YouTube listos.`
        );
        await fetchRadarStatus();
        if (onSyncAllData) await onSyncAllData();
      } else {
        setRadarNotice(data.error || 'Error creando lanzamiento 10x');
      }
    } catch {
      setRadarNotice('Error de conexión lanzando producción 10x');
    } finally {
      setLaunchingId(null);
    }
  };

  const handleCopyText = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const filteredHits =
    selectedMarket === 'Todos' ? hits : hits.filter((h) => h.market === selectedMarket);

  // 24h Hourly Data Points for the responsive SVG Chart
  const hourlyData = [
    { hour: '00:00', listeners: 320, plays: 1200 },
    { hour: '03:00', listeners: 210, plays: 1800 },
    { hour: '06:00', listeners: 450, plays: 3200 },
    { hour: '09:00', listeners: 680, plays: 6400 },
    { hour: '12:00', listeners: 820, plays: 9800 },
    { hour: '15:00', listeners: 740, plays: 13200 },
    { hour: '18:00', listeners: 910, plays: 16800 },
    { hour: '21:00', listeners: stats.listenersNow, plays: stats.playsToday },
  ];

  const maxListeners = 1000;
  const chartHeight = 160;
  const chartWidth = 700;

  const points = hourlyData
    .map((d, i) => {
      const x = (i / (hourlyData.length - 1)) * chartWidth;
      const y = chartHeight - (d.listeners / maxListeners) * (chartHeight - 20) - 10;
      return `${x},${y}`;
    })
    .join(' ');

  const areaPoints = `0,${chartHeight} ${points} ${chartWidth},${chartHeight}`;

  return (
    <div className="space-y-6">
      {/* Header and Auto-Refresh Banner */}
      <div className="bg-[#121212] border border-zinc-800 rounded-xl p-5 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            <span className="text-xs font-mono font-bold text-emerald-400">
              TELEMETRÍA Y MONITORES ONLINE EN VIVO
            </span>
            <span className="text-zinc-600">·</span>
            <span className="text-xs font-mono text-zinc-400">BASA AUDIO VISIÓN INTERNACIONAL</span>
          </div>
          <h2 className="text-2xl font-black text-white font-display flex items-center gap-2">
            <Activity className="w-6 h-6 text-[#FFD700]" />
            Monitor Online &amp; Radar Mundial 10X
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400">
            Capta géneros y éxitos mundiales al instante para superarlos 10x con música 48 kHz, series 1 de 1 y video MP4 para YouTube.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="text-right text-xs font-mono hidden sm:block">
            <div className="text-zinc-400">Próxima actualización:</div>
            <div className="text-[#FFD700] font-bold">{autoRefresh ? `${countdown} segundos` : 'Pausado'}</div>
          </div>

          <button
            onClick={() => {
              onRefreshNow();
              fetchRadarStatus();
            }}
            className="px-3.5 py-2 bg-zinc-800 hover:bg-zinc-700 text-white rounded-lg text-xs font-bold transition-colors flex items-center gap-2 border border-zinc-700"
            title="Refrescar métricas ahora"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#FFD700]" />
            <span>Refrescar Ahora</span>
          </button>
        </div>
      </div>

      {/* LIVE ONLINE GENRE & HIT RADAR */}
      <div className="bg-gradient-to-br from-[#141418] via-[#101014] to-[#171207] border border-[#FFD700]/40 rounded-2xl p-5 shadow-2xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800/80 pb-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-[11px] font-mono font-bold flex items-center gap-1.5">
                <Radar className="w-3.5 h-3.5 animate-spin" style={{ animationDuration: '6s' }} />
                RADAR ONLINE ACTIVO
              </span>
              <span className="text-xs font-mono text-zinc-400">
                {hits.length} Éxitos Captados · {discoveredGenres.length} Géneros Registrados
              </span>
              {lastRadarScanAt && (
                <span className="text-[11px] font-mono text-zinc-500">
                  Último escaneo: {new Date(lastRadarScanAt).toLocaleTimeString('es-DO', { hour12: true })}
                </span>
              )}
            </div>
            <h3 className="text-lg sm:text-xl font-black text-white flex items-center gap-2">
              <Globe className="w-5 h-5 text-[#FFD700]" />
              Monitores Online de Charts (RD · US/Global · Latino · Europa)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleToggleAutoGuard}
              className={`px-3 py-2 rounded-lg text-xs font-bold border transition-all flex items-center gap-1.5 ${
                radarAutoGuard
                  ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
              }`}
              title="Inyecta automáticamente las nuevas tendencias del radar al ciclo 24/7 para que nadie se vaya alante"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{radarAutoGuard ? 'Auto-Captura 24/7 ACTIVA' : 'Auto-Captura Pausada'}</span>
            </button>

            <button
              onClick={handleScanNow}
              disabled={isScanning}
              className="px-4 py-2 bg-[#FFD700] hover:bg-amber-300 disabled:opacity-60 text-black font-black text-xs rounded-lg transition-colors flex items-center gap-2 shadow-lg"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin' : ''}`} />
              <span>{isScanning ? 'Escaneando Charts...' : 'Escanear Charts En Vivo'}</span>
            </button>
          </div>
        </div>

        {/* Direct 10x Counter-Hit + YouTube MP4 + Series Launcher */}
        <div className="bg-[#0B0B0F] border border-zinc-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="text-xs font-bold uppercase tracking-wider text-[#FFD700] flex items-center gap-1.5">
              <Flame className="w-4 h-4" />
              Lanzador Directo 10X · Música 48kHz + Serie 1 de 1 + Video YouTube MP4
            </div>
            <span className="text-[11px] font-mono text-zinc-400">
              Autoría: Lic. Pedro Baldera · BASA AUDIO VISIÓN INTERNACIONAL
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <input
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="Escribe cualquier tema, hit rival o género emergente para superarlo 10x..."
              className="md:col-span-5 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#FFD700]"
            />
            <select
              value={targetGenreInput}
              onChange={(e) => setTargetGenreInput(e.target.value)}
              className="md:col-span-3 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
            >
              <option value="Dembow Dominicano">Dembow Dominicano</option>
              <option value="Bachata Moderna / Urbana">Bachata Moderna / Urbana</option>
              <option value="Merengue Clásico">Merengue Clásico</option>
              <option value="Salsa Dura Internacional">Salsa Dura Internacional</option>
              <option value="Reggaetón Moderno">Reggaetón Moderno</option>
              <option value="Trap / Drill Urbano">Trap / Drill Urbano</option>
              <option value="Afrobeats / Afro-Pop">Afrobeats / Afro-Pop</option>
              <option value="Pop / Rock Comercial">Pop / Rock Comercial</option>
              <option value="Electronic / House / EDM">Electronic / House / EDM</option>
              <option value="Cine Épico / Orquestal 4K">Cine Épico / Orquestal 4K</option>
              {discoveredGenres.map((dg) => (
                <option key={dg.id} value={dg.name}>
                  [Captado] {dg.name}
                </option>
              ))}
            </select>
            <select
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="md:col-span-1 bg-zinc-900 border border-zinc-700 rounded-lg px-2 py-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
            >
              <option value="es">ES</option>
              <option value="en">EN</option>
              <option value="fr">FR</option>
              <option value="pt">PT</option>
              <option value="it">IT</option>
              <option value="de">DE</option>
              <option value="ja">JA</option>
              <option value="ko">KO</option>
              <option value="ar">AR</option>
            </select>
            <button
              onClick={() =>
                handleLaunch10x({
                  targetGenre: targetGenreInput,
                  customTopic: customTopic.trim() || `Éxito 1 de 1 en ${targetGenreInput}`,
                  keyId: 'custom-launch',
                })
              }
              disabled={launchingId !== null}
              className="md:col-span-3 bg-gradient-to-r from-[#FFD700] to-amber-500 hover:brightness-110 disabled:opacity-60 text-black font-black text-xs rounded-lg px-4 py-2 flex items-center justify-center gap-2 transition-all shadow-lg"
            >
              <Sparkles className={`w-4 h-4 ${launchingId === 'custom-launch' ? 'animate-spin' : ''}`} />
              <span>
                {launchingId === 'custom-launch' ? 'Produciendo 10x + MP4...' : 'Lanzar 1 de 1 + YouTube'}
              </span>
            </button>
          </div>

          {radarNotice && (
            <div className="text-xs font-mono px-3 py-2 rounded-lg bg-[#FFD700]/10 border border-[#FFD700]/30 text-[#FFD700]">
              {radarNotice}
            </div>
          )}
        </div>

        {/* Result Card: Playable 16:9 YouTube MP4 + 48kHz Audio + 1-de-1 Series + SEO Upload Kit */}
        {launchResult && (
          <div className="bg-[#09090D] border-2 border-[#FFD700]/60 rounded-xl p-5 space-y-4 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
              <div>
                <div className="flex items-center gap-2 text-xs font-mono text-emerald-400 font-bold">
                  <Youtube className="w-4 h-4 text-red-500" />
                  LISTO PARA YOUTUBE, CANAL TV &amp; BÓVEDA RÉCORD · ISRC: {launchResult.isrcCode}
                </div>
                <h4 className="text-lg font-black text-white mt-0.5">
                  {launchResult.musicProd?.title}{' '}
                  {launchResult.seriesProd && (
                    <span className="text-[#FFD700] text-sm font-bold">
                      + Serie &ldquo;{launchResult.seriesProd.title}&rdquo; (2 Episodios)
                    </span>
                  )}
                </h4>
              </div>
              <a
                href={launchResult.youtubeKit.uploadStudioUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-black text-xs rounded-lg flex items-center gap-2 transition-colors shadow-lg"
              >
                <Youtube className="w-4 h-4" />
                <span>Subir Video a YouTube Studio</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Video + Audio Players & Direct Downloads */}
              <div className="lg:col-span-6 space-y-3">
                {launchResult.mp4Url && (
                  <div className="rounded-xl overflow-hidden border border-zinc-800 bg-black">
                    <video
                      src={launchResult.mp4Url}
                      controls
                      className="w-full aspect-video object-cover"
                    />
                  </div>
                )}

                {launchResult.mp3Url && (
                  <div className="bg-zinc-900/90 border border-zinc-800 rounded-lg p-2.5 flex items-center gap-3">
                    <Music className="w-4 h-4 text-[#FFD700] shrink-0" />
                    <audio src={launchResult.mp3Url} controls className="w-full h-8" />
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {launchResult.mp4Url && (
                    <a
                      href={launchResult.mp4Url}
                      download
                      className="px-3 py-1.5 bg-[#FFD700] text-black font-bold text-xs rounded-lg flex items-center gap-1.5 hover:bg-amber-300"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Descargar Video 16:9 (.MP4)
                    </a>
                  )}
                  {launchResult.mp3Url && (
                    <a
                      href={launchResult.mp3Url}
                      download
                      className="px-3 py-1.5 bg-zinc-800 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 border border-zinc-700 hover:bg-zinc-700"
                    >
                      <Download className="w-3.5 h-3.5 text-[#FFD700]" />
                      Master .MP3 (48kHz)
                    </a>
                  )}
                  {launchResult.wavUrl && (
                    <a
                      href={launchResult.wavUrl}
                      download
                      className="px-3 py-1.5 bg-zinc-800 text-white font-bold text-xs rounded-lg flex items-center gap-1.5 border border-zinc-700 hover:bg-zinc-700"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-400" />
                      Master .WAV
                    </a>
                  )}
                  {launchResult.archiveRecord?.certificateUrl && (
                    <a
                      href={launchResult.archiveRecord.certificateUrl}
                      download
                      className="px-3 py-1.5 bg-emerald-950/60 text-emerald-300 font-bold text-xs rounded-lg flex items-center gap-1.5 border border-emerald-500/40 hover:bg-emerald-900/50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Certificado ISRC
                    </a>
                  )}
                </div>
              </div>

              {/* YouTube Studio SEO Copy Kit & Connected Series Status */}
              <div className="lg:col-span-6 space-y-3 text-xs">
                <div className="bg-zinc-900/70 border border-zinc-800 rounded-lg p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono text-zinc-400 uppercase">Título SEO YouTube</span>
                    <button
                      onClick={() => handleCopyText(launchResult.youtubeKit.youtubeTitle, 'yt-title')}
                      className="text-[#FFD700] hover:underline flex items-center gap-1 text-[11px]"
                    >
                      {copiedField === 'yt-title' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedField === 'yt-title' ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <div className="text-white font-bold">{launchResult.youtubeKit.youtubeTitle}</div>
                </div>

                <div className="bg-zinc-900/70 border border-zinc-800 rounded-lg p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono text-zinc-400 uppercase">Descripción + Letra Oficial</span>
                    <button
                      onClick={() => handleCopyText(launchResult.youtubeKit.youtubeDescription, 'yt-desc')}
                      className="text-[#FFD700] hover:underline flex items-center gap-1 text-[11px]"
                    >
                      {copiedField === 'yt-desc' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedField === 'yt-desc' ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <pre className="text-zinc-300 font-sans whitespace-pre-wrap max-h-32 overflow-y-auto text-[11px]">
                    {launchResult.youtubeKit.youtubeDescription}
                  </pre>
                </div>

                <div className="bg-zinc-900/70 border border-zinc-800 rounded-lg p-3 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono text-zinc-400 uppercase">Etiquetas (Tags) YouTube</span>
                    <button
                      onClick={() => handleCopyText(launchResult.youtubeKit.youtubeTags, 'yt-tags')}
                      className="text-[#FFD700] hover:underline flex items-center gap-1 text-[11px]"
                    >
                      {copiedField === 'yt-tags' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedField === 'yt-tags' ? 'Copiado' : 'Copiar'}
                    </button>
                  </div>
                  <div className="text-zinc-400 text-[11px]">{launchResult.youtubeKit.youtubeTags}</div>
                </div>

                {launchResult.seriesProd && (
                  <div className="bg-purple-950/30 border border-purple-500/30 rounded-lg p-3 flex items-center gap-3">
                    <Film className="w-5 h-5 text-purple-400 shrink-0" />
                    <div className="text-[11px] text-purple-200">
                      <strong>Serie 1 de 1 publicada en Canal TV:</strong> {launchResult.seriesProd.title} ·{' '}
                      {launchResult.seriesProd.episodes?.length || 2} episodios listos.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Emerging / Captured Genres Grid */}
        {discoveredGenres.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
                <Music className="w-4 h-4 text-[#FFD700]" />
                Géneros Nuevos &amp; Activos Captados (Guardados y Listos para Superar)
              </h4>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {discoveredGenres.slice(0, 8).map((g) => (
                <div
                  key={g.id}
                  className="bg-[#0D0D11] border border-zinc-800 hover:border-[#FFD700]/50 rounded-xl p-3 flex flex-col justify-between gap-2 transition-colors"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-white truncate">{g.name}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-[#FFD700]">
                        {g.sourceMarket}
                      </span>
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5 truncate">
                      {g.suggestedBpm} BPM · {g.suggestedKey}
                    </div>
                    <div className="text-[10px] text-zinc-500 truncate mt-0.5">
                      Ref: {g.sampleHitTitle} — {g.sampleArtist}
                    </div>
                  </div>

                  <button
                    onClick={() =>
                      handleLaunch10x({
                        targetTitle: g.sampleHitTitle,
                        targetArtist: g.sampleArtist,
                        targetGenre: g.name,
                        market: g.sourceMarket,
                        keyId: g.id,
                      })
                    }
                    disabled={launchingId !== null}
                    className="w-full py-1.5 px-2.5 bg-zinc-800 hover:bg-[#FFD700] hover:text-black text-[#FFD700] font-bold text-[11px] rounded-lg transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <Flame className="w-3 h-3" />
                    <span>
                      {launchingId === g.id
                        ? 'Creando 10x...'
                        : `Crear Superior 10x (${g.createdCount || 0})`}
                    </span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Live Global Chart Hits List */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-emerald-400" />
              Radar de Éxitos Mundiales En Tiempo Real
            </h4>
            <div className="flex flex-wrap items-center gap-1.5">
              {(['Todos', 'RD', 'US/Global', 'Latino', 'Europa'] as const).map((mkt) => (
                <button
                  key={mkt}
                  onClick={() => setSelectedMarket(mkt)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                    selectedMarket === mkt
                      ? 'bg-[#FFD700] text-black'
                      : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                  }`}
                >
                  {mkt}
                </button>
              ))}
            </div>
          </div>

          {filteredHits.length === 0 ? (
            <div className="text-xs text-zinc-500 font-mono py-6 text-center border border-dashed border-zinc-800 rounded-xl">
              Sincronizando feeds en vivo... Haz clic en &ldquo;Escanear Charts En Vivo&rdquo; si deseas forzar lectura inmediata.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[520px] overflow-y-auto pr-1">
              {filteredHits.slice(0, 24).map((hit) => (
                <div
                  key={hit.id}
                  className="bg-[#0D0D11] border border-zinc-800 hover:border-zinc-700 rounded-xl p-3 flex gap-3 items-start"
                >
                  {hit.artworkUrl ? (
                    <img
                      src={hit.artworkUrl}
                      alt={hit.title}
                      className="w-16 h-16 rounded-lg object-cover shrink-0 border border-zinc-800"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-lg bg-zinc-900 flex items-center justify-center shrink-0 border border-zinc-800">
                      <Music className="w-6 h-6 text-[#FFD700]" />
                    </div>
                  )}

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#FFD700]/15 text-[#FFD700] font-bold">
                            #{hit.rank} {hit.market}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-zinc-300 truncate max-w-[130px]">
                            {hit.genre}
                          </span>
                        </div>
                        <div className="text-sm font-black text-white truncate mt-1">{hit.title}</div>
                        <div className="text-xs text-zinc-400 truncate">{hit.artist}</div>
                      </div>
                      {hit.outperformed && (
                        <span className="shrink-0 text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 font-bold">
                          1 DE 1 LANZADO
                        </span>
                      )}
                    </div>

                    {hit.previewAudioUrl && (
                      <div className="flex items-center gap-2">
                        <Volume2 className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                        <audio src={hit.previewAudioUrl} controls preload="none" className="w-full h-7" />
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] text-zinc-500 font-mono truncate">
                        Base IA: {hit.mappedStudioGenre}
                      </span>
                      <button
                        onClick={() =>
                          handleLaunch10x({
                            hitId: hit.id,
                            targetTitle: hit.title,
                            targetArtist: hit.artist,
                            targetGenre: hit.genre,
                            market: hit.market,
                            keyId: hit.id,
                          })
                        }
                        disabled={launchingId !== null}
                        className="shrink-0 px-3 py-1.5 bg-[#FFD700] hover:bg-amber-300 disabled:opacity-50 text-black font-black text-[11px] rounded-lg transition-colors flex items-center gap-1"
                      >
                        <Flame className={`w-3 h-3 ${launchingId === hit.id ? 'animate-spin' : ''}`} />
                        <span>{launchingId === hit.id ? 'Superando 10x...' : 'Superar 10x + YouTube'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 4 Primary KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#121212] border border-[#FFD700]/30 rounded-xl p-5 shadow-lg relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-mono text-zinc-400 uppercase tracking-wider">Oyentes En Vivo</span>
            <Users className="w-4 h-4 text-[#FFD700]" />
          </div>
          <div className="text-3xl font-black text-white font-mono tabular-nums tracking-tight">
            {stats.listenersNow}
          </div>
          <div className="mt-2 text-xs font-mono text-emerald-400 flex items-center gap-1">
            <TrendingUp className="w-3 h-3" />
            <span>{stats.listenersDelta}</span>
          </div>
          <div className="absolute top-0 right-0 w-16 h-16 bg-[#FFD700]/5 rounded-bl-full pointer-events-none" />
        </div>

        <div className="bg-[#121212] border border-zinc-800 rounded-xl p-5 shadow-lg relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-mono text-zinc-400 uppercase tracking-wider">Reproducciones Hoy</span>
            <PlayCircle className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-3xl font-black text-white font-mono tabular-nums tracking-tight">
            {stats.playsToday.toLocaleString()}
          </div>
          <div className="mt-2 text-xs font-mono text-emerald-400 flex items-center gap-1">
            <TrendingUp className="w-3 h-3" />
            <span>{stats.playsDelta}</span>
          </div>
        </div>

        <div className="bg-[#121212] border border-zinc-800 rounded-xl p-5 shadow-lg relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-mono text-zinc-400 uppercase tracking-wider">Nuevos Seguidores</span>
            <Users className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-3xl font-black text-white font-mono tabular-nums tracking-tight">
            +{stats.newFollowers}
          </div>
          <div className="mt-2 text-xs font-mono text-purple-400">
            <span>+18 hoy en Spotify / YouTube</span>
          </div>
        </div>

        <div className="bg-[#121212] border border-zinc-800 rounded-xl p-5 shadow-lg relative overflow-hidden">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-mono text-zinc-400 uppercase tracking-wider">Ingresos Est. Hoy</span>
            <DollarSign className="w-4 h-4 text-[#FFD700]" />
          </div>
          <div className="text-3xl font-black text-[#FFD700] font-mono tabular-nums tracking-tight">
            ${stats.estimatedRevenueUsd.toFixed(2)}
          </div>
          <div className="mt-2 text-xs font-mono text-zinc-400">
            <span>RD$ {stats.estimatedRevenueDop.toLocaleString(undefined, { maximumFractionDigits: 0 })} DOP</span>
          </div>
        </div>
      </div>

      {/* Real SVG 24-Hour Listener Chart */}
      <div className="bg-[#121212] border border-zinc-800 rounded-xl p-5 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#FFD700]" />
              Curva de Audiencia 24 Horas (Oyentes Simultáneos)
            </h3>
            <p className="text-xs text-zinc-400">
              Picos de sintonía en Los Frailes y transmisión internacional
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-mono">
            <span className="flex items-center gap-1.5 text-[#FFD700]">
              <span className="w-2.5 h-2.5 rounded-full bg-[#FFD700]" />
              Oyentes en Vivo
            </span>
            <span className="text-zinc-500">Pico Hoy: 950 Oyentes</span>
          </div>
        </div>

        <div className="w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
            className="w-full h-44 overflow-visible"
            preserveAspectRatio="none"
          >
            <defs>
              <linearGradient id="chartGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#FFD700" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#FFD700" stopOpacity="0.0" />
              </linearGradient>
            </defs>

            {[0.25, 0.5, 0.75, 1].map((p, idx) => (
              <line
                key={idx}
                x1="0"
                y1={chartHeight * p}
                x2={chartWidth}
                y2={chartHeight * p}
                stroke="#27272a"
                strokeDasharray="4 4"
                strokeWidth="1"
              />
            ))}

            <polygon points={areaPoints} fill="url(#chartGradient)" />

            <polyline
              fill="none"
              stroke="#FFD700"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={points}
            />

            {hourlyData.map((d, i) => {
              const cx = (i / (hourlyData.length - 1)) * chartWidth;
              const cy = chartHeight - (d.listeners / maxListeners) * (chartHeight - 20) - 10;
              return (
                <g key={i}>
                  <circle cx={cx} cy={cy} r="4" fill="#0A0A0A" stroke="#FFD700" strokeWidth="2" />
                  <text
                    x={cx}
                    y={chartHeight - 2}
                    textAnchor="middle"
                    fill="#71717a"
                    fontSize="10"
                    fontFamily="monospace"
                  >
                    {d.hour}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Studio Transmitter Health Diagnostics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs font-mono">
        <div className="bg-[#121212] border border-zinc-800 p-4 rounded-xl space-y-1">
          <div className="text-zinc-500 uppercase tracking-wider text-[10px]">Tasa de Transferencia</div>
          <div className="text-sm font-bold text-white">320 kbps High Definition · 48 kHz</div>
          <div className="text-emerald-400 text-[11px]">Compresión AAC+ / MP4 16:9 YouTube Activa</div>
        </div>
        <div className="bg-[#121212] border border-zinc-800 p-4 rounded-xl space-y-1">
          <div className="text-zinc-500 uppercase tracking-wider text-[10px]">Radar Online Global</div>
          <div className="text-sm font-bold text-white">{discoveredGenres.length} Géneros Detectados</div>
          <div className="text-emerald-400 text-[11px]">Sincronización Continua 5 Minutos Activa</div>
        </div>
        <div className="bg-[#121212] border border-zinc-800 p-4 rounded-xl space-y-1">
          <div className="text-zinc-500 uppercase tracking-wider text-[10px]">Uptime Emisora 24/7</div>
          <div className="text-sm font-bold text-[#FFD700]">99.98% Ininterrumpido</div>
          <div className="text-zinc-400 text-[11px]">Los Frailes Central Relay</div>
        </div>
      </div>
    </div>
  );
};
