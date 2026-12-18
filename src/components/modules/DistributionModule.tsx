import React, { useState, useEffect, useCallback } from 'react';
import {
  Video,
  Share2,
  Check,
  Copy,
  ExternalLink,
  CheckCircle2,
  Globe,
  Rss,
  Webhook,
  Plus,
  Trash2,
  Send,
  Radio,
  Download,
  RefreshCw,
  BarChart3,
  Eye,
  DollarSign,
  Rocket,
  Activity,
  History,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';
import { BroadcastLogEntry, ChannelProduction, WebhookEndpoint } from '../../types';

interface DistributionModuleProps {
  productions?: ChannelProduction[];
}

export const DistributionModule: React.FC<DistributionModuleProps> = ({ productions = [] }) => {
  const [selectedProdId, setSelectedProdId] = useState<string>('custom-doc');
  const [ytId, setYtId] = useState('');
  const [ytTitle, setYtTitle] = useState(
    'EL LÁPIZ PESA MÁS QUE EL PICO | Historia Real de Pedro Aníbal Baldera Rondón (Pimentel, RD)'
  );
  const [ytDescription, setYtDescription] = useState(
    `🎬 BASA AUDIO VISIÓN INTERNACIONAL — PRODUCCIÓN OFICIAL
✍️ Autor y Compositor: Lic. Pedro Aníbal Baldera Rondón (El Forense de la Música)
📍 República Dominicana 🇩🇴 -> Plataformas Globales

«No heredé un futuro distinto, lo escribí. Yo cargaba ladrillos. Hoy cargo libros. ¿Tú qué decides?»

#BASAInternacional #PedroBaldera #ElForenseDeLaMusica #ElLapizPesaMasQueElPico #LatinGrammy`
  );

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [distributionSuccess, setDistributionSuccess] = useState(false);

  // Autonomous Multi-Network Webhooks & RSS/JSON Feeds
  const [webhooks, setWebhooks] = useState<WebhookEndpoint[]>([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastLogEntry[]>([]);
  const [hookName, setHookName] = useState('');
  const [hookPlatform, setHookPlatform] = useState<WebhookEndpoint['platform']>('discord');
  const [hookUrl, setHookUrl] = useState('');
  const [hookAutoFire, setHookAutoFire] = useState(true);
  const [hookFeedback, setHookFeedback] = useState<string | null>(null);
  const [isBroadcasting, setIsBroadcasting] = useState(false);

  // Online Probe, Batch Publish & Analytics Ledger
  const [onlineChecks, setOnlineChecks] = useState<{ name: string; ok: boolean; detail: string }[]>([]);
  const [isTestingOnline, setIsTestingOnline] = useState(false);
  const [isPublishingAll, setIsPublishingAll] = useState(false);
  const [publishAllNotice, setPublishAllNotice] = useState<string | null>(null);
  const [ledgerData, setLedgerData] = useState<any>(null);
  const [rpmInput, setRpmInput] = useState<string>('3.50');

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const rssFeedUrl = `${origin}/feed.xml`;
  const jsonFeedUrl = `${origin}/api/public/basa-feed.json`;

  const loadSyndicationState = useCallback(async () => {
    try {
      const [whRes, ledRes] = await Promise.all([
        fetch('/api/distribution/webhooks'),
        fetch('/api/analytics/ledger'),
      ]);
      if (whRes.ok) {
        const data = await whRes.json();
        if (data.success) {
          setWebhooks(data.webhooks || []);
          setBroadcasts(data.broadcasts || []);
        }
      }
      if (ledRes.ok) {
        const led = await ledRes.json();
        if (led.success) {
          setLedgerData(led);
          if (led.analyticsConfig?.rpmUsd) {
            setRpmInput(String(led.analyticsConfig.rpmUsd));
          }
        }
      }
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    loadSyndicationState();
  }, [loadSyndicationState]);

  const handleRunOnlineTest = async () => {
    setIsTestingOnline(true);
    try {
      const res = await fetch('/api/system/online-test');
      const data = await res.json();
      if (data.success) {
        setOnlineChecks(data.checks || []);
      }
    } catch {
      setOnlineChecks([{ name: 'Conexión API', ok: false, detail: 'Error consultando servidor' }]);
    } finally {
      setIsTestingOnline(false);
    }
  };

  const handlePublishAll = async () => {
    setIsPublishingAll(true);
    setPublishAllNotice(null);
    try {
      const res = await fetch('/api/distribution/publish-all', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setPublishAllNotice(
          `✓ ${data.publishedCount} obras publicadas en RSS 2.0 y JSON Feed 1.1 · Webhooks enviados: ${data.webhooksSent} (activos: ${data.webhooksActiveCount}).`
        );
        await loadSyndicationState();
      } else {
        setPublishAllNotice(data.error || 'Error ejecutando subida masiva');
      }
    } catch {
      setPublishAllNotice('Error de red al subir catálogo a feeds y webhooks');
    } finally {
      setIsPublishingAll(false);
    }
  };

  const handleRecordPlayEvent = async (platform: string) => {
    try {
      await fetch('/api/analytics/record-play', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productionId: selectedProd?.id || selectedProdId,
          title: selectedProd?.title || ytTitle.split('|')[0].trim(),
          platform,
          isrcCode: selectedProd?.isrcCode || '',
          deltaViews: 1,
        }),
      });
      await loadSyndicationState();
    } catch {
      // ignore
    }
  };

  const handleSaveRpm = async () => {
    const val = parseFloat(rpmInput);
    if (Number.isNaN(val) || val <= 0) return;
    await fetch('/api/analytics/config', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rpmUsd: val }),
    });
    await loadSyndicationState();
  };

  const selectedProd = productions.find((p) => p.id === selectedProdId) || null;

  const applySelectedProduction = (prodId: string) => {
    setSelectedProdId(prodId);
    if (prodId === 'custom-doc') {
      setYtTitle('EL LÁPIZ PESA MÁS QUE EL PICO | Historia Real de Pedro Aníbal Baldera Rondón (Pimentel, RD)');
      setYtDescription(`🎬 BASA AUDIO VISIÓN INTERNACIONAL — DOCUMENTAL OFICIAL
✍️ Lic. Pedro Baldera · El Forense de la Música
📍 Pimentel, Prov. Duarte · Santo Domingo, RD 🇩🇴

«No heredé un futuro distinto, lo escribí. Yo cargaba ladrillos. Hoy cargo libros.»
#ElLapizPesaMasQueElPico #PedroBaldera #BASAInternacional`);
      return;
    }
    if (prodId === 'custom-musica') {
      setYtTitle('SE ACERCA EL DOBLE 🔥 Dembow Navidad + Perico Ripiao | BASA AUDIO VISIÓN INTERNACIONAL');
      setYtDescription(`🔥 BASA AUDIO VISIÓN INTERNACIONAL — ESTRENO GLOBAL 48 kHz
✍️ Lic. Pedro Baldera · El Forense de la Música
🎵 Tema: SE ACERCA EL DOBLE (${origin})
#Dembow #PericoRipiao #BASAInternacional #ElForenseDeLaMusica #RDEnVivo`);
      return;
    }
    const found = productions.find((p) => p.id === prodId);
    if (found) {
      setYtTitle(
        found.youtubeTitle ||
          `${found.title} | ${found.genre} | ${found.authorCredit || 'Lic. Pedro Baldera · El Forense de la Música'}`
      );
      setYtDescription(
        `${found.title} — ${found.genre}${found.isrcCode ? ` [ISRC: ${found.isrcCode}]` : ''}
✍️ Autor: ${found.authorCredit || found.protagonista || 'Lic. Pedro Baldera · El Forense de la Música'}
🏛️ Estudio: ${found.studioBrand || 'BASA AUDIO VISIÓN INTERNACIONAL'}
${found.awardCategory ? `🏆 Categoría: ${found.awardCategory}\n` : ''}
${found.synopsis || ''}

${found.lyrics ? `🎤 LETRA:\n${found.lyrics.slice(0, 600)}` : ''}

#BASAInternacional #ElForenseDeLaMusica #PedroBaldera #${found.genre.replace(/[^a-zA-Z0-9]/g, '')}`
      );
    }
  };

  // Global DSP Checklist
  const [platforms, setPlatforms] = useState<Record<string, boolean>>({
    distrokid: true,
    tunecore: true,
    spotify: true,
    ytMusic: true,
    tiktok: true,
    appleMusic: true,
    audiomack: true,
    deezer: true,
  });

  const platformLabels: Record<string, { label: string; desc: string }> = {
    distrokid: { label: 'DistroKid Master Relay', desc: 'Envío global 48 kHz WAV con ISRC oficial DO-BASA-26' },
    tunecore: { label: 'TuneCore Publishing', desc: 'Recaudación de derechos de autoría mundial' },
    spotify: { label: 'Spotify for Artists', desc: 'Metadatos editoriales listos para playlists globales' },
    ytMusic: { label: 'YouTube Music & Content ID', desc: 'Monetización automática en videos de terceros' },
    tiktok: { label: 'TikTok & Instagram Audio', desc: 'Fragmentos virales de coro 60s y Reels' },
    appleMusic: { label: 'Apple Music Lossless', desc: 'Audio 48 kHz calibrado para catálogo internacional' },
    audiomack: { label: 'Audiomack Caribbean', desc: 'Plataforma líder urbana y caribeña' },
    deezer: { label: 'Deezer Internacional', desc: 'Presencia en Europa, América Latina y el Caribe' },
  };

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleAddWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    setHookFeedback(null);
    if (!hookUrl.trim()) return;
    try {
      const res = await fetch('/api/distribution/webhooks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: hookName.trim() || `${hookPlatform.toUpperCase()} BASA`,
          platform: hookPlatform,
          url: hookUrl.trim(),
          autoFire: hookAutoFire,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setWebhooks(data.webhooks || []);
        setHookName('');
        setHookUrl('');
        setHookFeedback('✓ Red conectada automáticamente. Se disparará en cada estreno nuevo.');
      } else {
        setHookFeedback(data.error || 'No se pudo agregar el webhook.');
      }
    } catch {
      setHookFeedback('Error de red al guardar el webhook.');
    }
  };

  const handleToggleWebhook = async (id: string, patch: { active?: boolean; autoFire?: boolean }) => {
    const res = await fetch(`/api/distribution/webhooks/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    const data = await res.json();
    if (data.success) setWebhooks(data.webhooks || []);
  };

  const handleDeleteWebhook = async (id: string) => {
    const res = await fetch(`/api/distribution/webhooks/${id}`, { method: 'DELETE' });
    const data = await res.json();
    if (data.success) setWebhooks(data.webhooks || []);
  };

  const handleBroadcastNow = async (targetWebhookId?: string) => {
    setIsBroadcasting(true);
    setHookFeedback(null);
    try {
      const res = await fetch('/api/distribution/broadcast', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: selectedProd?.title || ytTitle.split('|')[0].trim(),
          genre: selectedProd?.genre || 'Bachata Moderna / Urbana',
          language: selectedProd?.language || 'es',
          isrcCode: selectedProd?.isrcCode || 'DO-BASA-26-00001',
          awardCategory: selectedProd?.awardCategory || 'Latin Grammy / Premio Soberano',
          audioUrl: selectedProd?.masterAudioUrl || selectedProd?.audioDataUrl || '',
          wavUrl: selectedProd?.masterWavUrl || '',
          videoUrl: selectedProd?.videoDataUrl || '/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4',
          lyrics: ytDescription,
          targetWebhookId: targetWebhookId || '',
        }),
      });
      const data = await res.json();
      if (data.success) {
        setWebhooks(data.webhooks || []);
        setBroadcasts(data.broadcasts || []);
        setHookFeedback(
          data.results?.length
            ? `✓ Transmisión ejecutada: ${data.sentCount} enviados, ${data.failedCount} fallidos.`
            : 'Agrega al menos un Webhook activo arriba para transmitir en vivo.'
        );
      }
    } finally {
      setIsBroadcasting(false);
    }
  };

  const handleNativeShare = async () => {
    const shareText = `${ytTitle}\n\n${ytDescription}\nFeed Oficial: ${rssFeedUrl}`;
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: ytTitle,
          text: shareText,
          url: window.location.href,
        });
        return;
      } catch {
        // user canceled or fallback
      }
    }
    handleCopy(shareText, 'native-share');
  };

  const shareTextEncoded = encodeURIComponent(`${ytTitle}\n${origin}\n${ytDescription.slice(0, 220)}`);
  const urlEncoded = encodeURIComponent(origin || 'https://basa.local');

  const exportDspMetadataTxt = () => {
    const content = `PAQUETE OFICIAL DE DISTRIBUCIÓN DSP — BASA AUDIO VISIÓN INTERNACIONAL
========================================================================
AUTOR / COMPOSITOR: Lic. Pedro Baldera · El Forense de la Música
ESTUDIO: BASA AUDIO VISIÓN INTERNACIONAL
CÓDIGO ISRC: ${selectedProd?.isrcCode || 'DO-BASA-26-00001'}
CATEGORÍA: ${selectedProd?.awardCategory || 'Composición Internacional'}

TÍTULO OFICIAL: ${ytTitle}
GÉNERO PRINCIPAL: ${selectedProd?.genre || 'Música & Documental RD'}
BPM / TONALIDAD: ${selectedProd?.bpm || '128'} BPM · ${selectedProd?.tonalidad || 'A Minor'}
RSS FEED OFICIAL: ${rssFeedUrl}
JSON FEED 1.1: ${jsonFeedUrl}

DESCRIPCIÓN & LETRA:
${ytDescription}
`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u;
    a.download = `basa_dsp_kit_${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 2000);
  };

  const completedCount = Object.values(platforms).filter(Boolean).length;
  const progressPercent = Math.round((completedCount / Object.keys(platforms).length) * 100);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-[#121212] border border-[#FFD700]/35 rounded-xl p-5 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-[#FFD700] text-black">
              CONEXIÓN AUTÓNOMA MULTI-RED
            </span>
            <span className="text-xs text-zinc-400 font-mono">RSS 2.0 · JSON Feed · Webhooks · DSPs · Redes</span>
          </div>
          <h2 className="text-2xl font-black text-white font-display flex items-center gap-2">
            <Globe className="w-6 h-6 text-[#FFD700]" />
            <span>Distribución Autónoma Mundial · BASA AUDIO VISIÓN INTERNACIONAL</span>
          </h2>
          <p className="text-xs sm:text-sm text-zinc-400">
            Conecta tu estudio a Discord, Slack, Make, Zapier, n8n, lectores RSS/Podcast y comparte con un clic a YouTube, WhatsApp, Telegram, X y Facebook cada tema de Lic. Pedro Baldera (El Forense de la Música).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleRunOnlineTest}
            disabled={isTestingOnline}
            className="px-3.5 py-2 bg-zinc-800 hover:bg-zinc-700 text-white border border-zinc-700 rounded-lg text-xs font-bold flex items-center gap-1.5"
          >
            <Activity className={`w-3.5 h-3.5 text-emerald-400 ${isTestingOnline ? 'animate-spin' : ''}`} />
            <span>{isTestingOnline ? 'Probando...' : 'Probar Sistema Online'}</span>
          </button>

          <button
            onClick={handlePublishAll}
            disabled={isPublishingAll}
            className="px-4 py-2 bg-[#FFD700] hover:bg-amber-300 text-black font-black text-xs rounded-lg flex items-center gap-1.5 shadow-lg disabled:opacity-60"
          >
            <Rocket className={`w-3.5 h-3.5 ${isPublishingAll ? 'animate-bounce' : ''}`} />
            <span>{isPublishingAll ? 'Subiendo Todo...' : 'Subir Todo a Feeds y Webhooks'}</span>
          </button>

          <div className="text-right text-xs font-mono pl-2">
            <div className="text-zinc-400">Webhooks: <strong className="text-[#FFD700]">{webhooks.filter((w) => w.active).length}</strong></div>
            <div className="text-zinc-400">DSPs: <strong className="text-emerald-400">{progressPercent}%</strong></div>
          </div>
        </div>
      </div>

      {/* Live Online Verification Results & Batch Notice */}
      {(onlineChecks.length > 0 || publishAllNotice) && (
        <div className="bg-[#0E0E12] border border-zinc-800 rounded-xl p-4 space-y-3">
          {publishAllNotice && (
            <div className="p-2.5 rounded-lg bg-[#FFD700]/10 border border-[#FFD700]/40 text-xs font-mono text-[#FFD700]">
              {publishAllNotice}
            </div>
          )}
          {onlineChecks.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {onlineChecks.map((chk, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                    chk.ok
                      ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-200'
                      : 'bg-amber-950/20 border-amber-500/30 text-amber-200'
                  }`}
                >
                  {chk.ok ? (
                    <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold text-white">{chk.name}</div>
                    <div className="text-[11px] opacity-85 break-words">{chk.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Autonomous RSS / JSON Feeds + Real Multi-Network Webhooks */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-[#121212] border border-zinc-800 rounded-xl p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Webhook className="w-4 h-4 text-[#FFD700]" />
              <span>Webhooks Automáticos (Disparo Real en Cada Estreno)</span>
            </h3>
            <button
              onClick={loadSyndicationState}
              className="p-1.5 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-[#FFD700]"
              title="Actualizar estado"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Public Live Feeds */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-lg bg-[#0D0D0D] border border-zinc-800 space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[11px] text-[#FFD700]">
                <span className="flex items-center gap-1"><Rss className="w-3.5 h-3.5" /> RSS 2.0 / Podcast</span>
                <a href="/feed.xml" target="_blank" rel="noopener noreferrer" className="hover:underline">Abrir XML</a>
              </div>
              <div className="flex gap-1.5">
                <input readOnly value={rssFeedUrl} className="flex-1 bg-black border border-zinc-800 rounded px-2 py-1 text-[10px] font-mono text-zinc-300" />
                <button
                  onClick={() => handleCopy(rssFeedUrl, 'rss')}
                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-white text-[10px] font-bold"
                >
                  {copiedField === 'rss' ? 'OK' : 'Copiar'}
                </button>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-[#0D0D0D] border border-zinc-800 space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[11px] text-emerald-400">
                <span className="flex items-center gap-1"><Radio className="w-3.5 h-3.5" /> JSON Feed 1.1 API</span>
                <a href="/api/public/basa-feed.json" target="_blank" rel="noopener noreferrer" className="hover:underline">Ver JSON</a>
              </div>
              <div className="flex gap-1.5">
                <input readOnly value={jsonFeedUrl} className="flex-1 bg-black border border-zinc-800 rounded px-2 py-1 text-[10px] font-mono text-zinc-300" />
                <button
                  onClick={() => handleCopy(jsonFeedUrl, 'json')}
                  className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-white text-[10px] font-bold"
                >
                  {copiedField === 'json' ? 'OK' : 'Copiar'}
                </button>
              </div>
            </div>
          </div>

          {/* Add Webhook Form */}
          <form onSubmit={handleAddWebhook} className="p-3.5 rounded-xl bg-[#0D0D0D] border border-zinc-800 space-y-2.5 text-xs">
            <div className="font-bold text-white">Conectar Nueva Red / Automatización</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={hookName}
                onChange={(e) => setHookName(e.target.value)}
                placeholder="Nombre (ej: Canal Discord VIP)"
                className="bg-[#181818] border border-zinc-700 rounded-lg p-2 text-white focus:border-[#FFD700] focus:outline-none"
              />
              <select
                value={hookPlatform}
                onChange={(e) => setHookPlatform(e.target.value as WebhookEndpoint['platform'])}
                className="bg-[#181818] border border-zinc-700 rounded-lg p-2 text-white focus:border-[#FFD700] focus:outline-none"
              >
                <option value="discord">Discord Webhook</option>
                <option value="slack">Slack Webhook</option>
                <option value="make_zapier">Make / Zapier / n8n (IG, TikTok, FB, YT)</option>
                <option value="telegram_bridge">Bot Bridge Telegram</option>
                <option value="custom">API Webhook Personalizado</option>
              </select>
            </div>
            <input
              type="url"
              required
              value={hookUrl}
              onChange={(e) => setHookUrl(e.target.value)}
              placeholder="https://discord.com/api/webhooks/... o URL de Make/Zapier/n8n"
              className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2 font-mono text-white focus:border-[#FFD700] focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hookAutoFire}
                  onChange={(e) => setHookAutoFire(e.target.checked)}
                  className="accent-[#FFD700] w-3.5 h-3.5"
                />
                <span>Disparar automáticamente al crear música</span>
              </label>
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-[#FFD700] hover:bg-[#FFE566] text-black font-black flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Conectar Red</span>
              </button>
            </div>
          </form>

          {hookFeedback && (
            <div className="p-2.5 rounded-lg bg-zinc-900 border border-[#FFD700]/40 text-xs text-[#FFD700] font-mono">
              {hookFeedback}
            </div>
          )}

          {/* Connected Webhooks List */}
          <div className="space-y-2 max-h-52 overflow-y-auto">
            {webhooks.length === 0 ? (
              <div className="text-xs text-zinc-500 font-mono py-2">
                Pega un Webhook de Discord, Slack, Make o Zapier arriba para que cada hit nuevo se publique solo en tus redes.
              </div>
            ) : (
              webhooks.map((w) => (
                <div key={w.id} className="p-2.5 rounded-lg bg-[#161616] border border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <span>{w.name}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-800 text-[#FFD700]">{w.platform}</span>
                      {w.lastStatus && (
                        <span className="text-[10px] font-mono text-emerald-400">{w.lastStatus}</span>
                      )}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500 truncate">{w.url}</div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleBroadcastNow(w.id)}
                      disabled={isBroadcasting}
                      className="px-2 py-1 rounded bg-zinc-800 hover:bg-[#FFD700] hover:text-black text-[11px] font-bold"
                    >
                      Probar
                    </button>
                    <button
                      onClick={() => handleToggleWebhook(w.id, { active: !w.active })}
                      className={`px-2 py-1 rounded text-[11px] font-bold ${
                        w.active ? 'bg-emerald-900/60 text-emerald-300' : 'bg-zinc-900 text-zinc-500'
                      }`}
                    >
                      {w.active ? 'ON' : 'OFF'}
                    </button>
                    <button
                      onClick={() => handleDeleteWebhook(w.id)}
                      className="p-1 rounded bg-zinc-900 hover:bg-red-950 text-zinc-400 hover:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <button
            onClick={() => handleBroadcastNow()}
            disabled={isBroadcasting}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-[#FFD700] to-amber-500 hover:brightness-110 text-black font-black text-xs flex items-center justify-center gap-2 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>{isBroadcasting ? 'Transmitiendo en Vivo...' : 'Transmitir Obra Seleccionada a Todos los Webhooks'}</span>
          </button>
        </div>

        {/* Live Share & Broadcast Log */}
        <div className="lg:col-span-6 bg-[#121212] border border-zinc-800 rounded-xl p-5 space-y-4 shadow-xl flex flex-col justify-between">
          <div className="space-y-4">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Share2 className="w-4 h-4 text-[#FFD700]" />
              <span>Difusión Directa 1-Clic en Redes Sociales &amp; Bitácora</span>
            </h3>

            <div className="space-y-1.5 text-xs">
              <label className="block font-mono text-zinc-400">Obra / Estreno Activo a Distribuir:</label>
              <select
                value={selectedProdId}
                onChange={(e) => applySelectedProduction(e.target.value)}
                className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-white font-bold focus:border-[#FFD700] focus:outline-none"
              >
                <option value="custom-doc">EL LÁPIZ PESA MÁS QUE EL PICO (Documental Oficial)</option>
                <option value="custom-musica">SE ACERCA EL DOBLE (Dembow Navidad + Perico Ripiao)</option>
                {productions.slice(0, 20).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title} · {p.genre} {p.isrcCode ? `(${p.isrcCode})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
              <button
                onClick={handleNativeShare}
                className="p-2.5 rounded-lg bg-[#FFD700] hover:bg-[#FFE566] text-black font-black flex items-center justify-center gap-1.5"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{copiedField === 'native-share' ? 'Copiado OK' : 'Compartir Nativo'}</span>
              </button>

              <a
                href={`https://wa.me/?text=${shareTextEncoded}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-lg bg-emerald-950/70 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-300 font-bold flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>

              <a
                href={`https://t.me/share/url?url=${urlEncoded}&text=${shareTextEncoded}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-lg bg-sky-950/70 hover:bg-sky-900 border border-sky-700/60 text-sky-300 font-bold flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Telegram</span>
              </a>

              <a
                href={`https://twitter.com/intent/tweet?text=${shareTextEncoded}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-white font-bold flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>X / Twitter</span>
              </a>

              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${urlEncoded}&quote=${shareTextEncoded}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 rounded-lg bg-blue-950/70 hover:bg-blue-900 border border-blue-700/60 text-blue-300 font-bold flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Facebook</span>
              </a>

              <button
                onClick={exportDspMetadataTxt}
                className="p-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 text-[#FFD700] font-bold flex items-center justify-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Kit DSPs (.TXT)</span>
              </button>
            </div>

            {/* Live Broadcast Log */}
            <div className="space-y-2 pt-2 border-t border-zinc-800">
              <div className="text-xs font-mono text-zinc-400">Bitácora de Envíos Autónomos en Vivo:</div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                {broadcasts.length === 0 ? (
                  <div className="text-zinc-500 font-mono text-[11px] py-3">
                    Sin transmisiones recientes. Los feeds RSS/JSON están en línea 24/7.
                  </div>
                ) : (
                  broadcasts.slice(0, 12).map((b) => (
                    <div key={b.id} className="p-2 rounded bg-[#0D0D0D] border border-zinc-800/80 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{b.title}</div>
                        <div className="text-[10px] font-mono text-zinc-400 truncate">
                          {b.target} · {b.message}
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                          b.status === 'sent' ? 'bg-emerald-950 text-emerald-300' : 'bg-red-950 text-red-300'
                        }`}
                      >
                        {b.status === 'sent' ? `OK ${b.httpCode || ''}` : 'ERROR'}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Original YouTube Preview + Global DSP Readiness Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#121212] border border-zinc-800 rounded-xl p-5 space-y-4 shadow-xl">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Video className="w-4 h-4 text-[#FFD700]" />
            <span>Previsualización Master &amp; Metadatos YouTube SEO</span>
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
            <div className="sm:col-span-8">
              <label className="block text-xs font-mono text-zinc-400 mb-1">
                YouTube Video ID (opcional — vacío muestra Master local):
              </label>
              <input
                type="text"
                value={ytId}
                onChange={(e) => setYtId(e.target.value.trim())}
                placeholder="Pega tu YouTube Video ID al subirlo..."
                className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2 text-xs font-mono text-white focus:outline-none focus:border-[#FFD700]"
              />
            </div>
            <div className="sm:col-span-4 flex items-end">
              <a
                href={
                  ytId
                    ? `https://www.youtube.com/watch?v=${ytId}`
                    : selectedProd?.masterAudioUrl || selectedProd?.videoDataUrl || '/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4'
                }
                target="_blank"
                rel="noopener noreferrer"
                download={ytId ? undefined : true}
                className="w-full py-2 px-3 bg-[#FFD700] hover:bg-[#FFE566] text-black text-xs font-bold rounded-lg flex items-center justify-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{ytId ? 'Ver en YouTube' : 'Bajar Master'}</span>
              </a>
            </div>
          </div>

          <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-zinc-800 bg-black flex items-center justify-center">
            {ytId ? (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${ytId}`}
                title="BASA YouTube Preview"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full"
              />
            ) : selectedProd?.masterAudioUrl && !selectedProd?.videoDataUrl ? (
              <div className="p-6 text-center space-y-3 w-full max-w-md">
                <div className="text-sm font-black text-[#FFD700]">{selectedProd.title}</div>
                <div className="text-xs font-mono text-zinc-400">
                  {selectedProd.authorCredit || 'Lic. Pedro Baldera · El Forense de la Música'} · {selectedProd.isrcCode}
                </div>
                <audio
                  controls
                  src={selectedProd.masterAudioUrl}
                  onPlay={() => handleRecordPlayEvent('Reproductor Distribución BASA')}
                  className="w-full"
                />
              </div>
            ) : (
              <video
                src={selectedProd?.videoDataUrl || '/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4'}
                controls
                playsInline
                preload="metadata"
                onPlay={() => handleRecordPlayEvent('Video Master Distribución BASA')}
                className="w-full h-full object-contain bg-black"
              />
            )}
          </div>

          <div className="space-y-3 pt-2">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-mono font-bold text-zinc-300">TÍTULO YOUTUBE / DSP OPTIMIZADO:</label>
                <button
                  onClick={() => handleCopy(ytTitle, 'title')}
                  className="text-xs text-zinc-400 hover:text-[#FFD700] flex items-center gap-1"
                >
                  {copiedField === 'title' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>Copiar Título</span>
                </button>
              </div>
              <input
                type="text"
                value={ytTitle}
                onChange={(e) => setYtTitle(e.target.value)}
                className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2 text-xs text-white focus:outline-none focus:border-[#FFD700]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-mono font-bold text-zinc-300">DESCRIPCIÓN + CRÉDITOS INTERNACIONALES:</label>
                <button
                  onClick={() => handleCopy(ytDescription, 'desc')}
                  className="text-xs text-zinc-400 hover:text-[#FFD700] flex items-center gap-1"
                >
                  {copiedField === 'desc' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>Copiar Descripción</span>
                </button>
              </div>
              <textarea
                rows={5}
                value={ytDescription}
                onChange={(e) => setYtDescription(e.target.value)}
                className="w-full bg-[#181818] border border-zinc-700 rounded-lg p-2.5 text-xs text-zinc-200 font-mono leading-relaxed focus:outline-none focus:border-[#FFD700]"
              />
            </div>
          </div>
        </div>

        {/* Right: DSP Readiness Checklist */}
        <div className="lg:col-span-5 bg-[#121212] border border-zinc-800 rounded-xl p-5 space-y-4 shadow-xl flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Share2 className="w-4 h-4 text-[#FFD700]" />
                <span>Matriz de Distribución DSPs Globales</span>
              </h3>
              <span className="text-xs font-mono text-[#FFD700]">
                {completedCount}/{Object.keys(platforms).length} Activas
              </span>
            </div>

            <div className="w-full bg-zinc-800 h-2 rounded-full overflow-hidden">
              <div
                className="bg-[#FFD700] h-full transition-all duration-300 shadow-[0_0_8px_#FFD700]"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div className="space-y-2.5">
              {Object.entries(platforms).map(([key, active]) => {
                const info = platformLabels[key] || { label: key, desc: '' };
                return (
                  <div
                    key={key}
                    onClick={() => setPlatforms((prev) => ({ ...prev, [key]: !prev[key] }))}
                    className={`p-3 rounded-lg border transition-all cursor-pointer flex items-start gap-3 ${
                      active ? 'bg-zinc-900 border-zinc-700' : 'bg-zinc-950/60 border-zinc-900 opacity-60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={active}
                      onClick={(e) => e.stopPropagation()}
                      onChange={() => setPlatforms((prev) => ({ ...prev, [key]: !prev[key] }))}
                      className="mt-1 w-4 h-4 accent-[#FFD700] cursor-pointer"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <span className={`text-xs font-bold ${active ? 'text-white' : 'text-zinc-400'}`}>
                          {info.label}
                        </span>
                        {active && (
                          <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-800/50">
                            LISTO
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 truncate mt-0.5">{info.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-zinc-800 space-y-2">
            <button
              onClick={() => {
                const allTrue: Record<string, boolean> = {};
                Object.keys(platforms).forEach((k) => { allTrue[k] = true; });
                setPlatforms(allTrue);
                setDistributionSuccess(true);
                setTimeout(() => setDistributionSuccess(false), 3000);
              }}
              className="w-full py-2.5 px-4 bg-[#FFD700] hover:bg-[#FFE566] text-black font-bold text-xs rounded-lg shadow-[0_0_15px_rgba(255,215,0,0.25)] flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Marcar Como Distribuido en Todo</span>
            </button>

            {distributionSuccess && (
              <div className="text-center text-xs font-bold text-emerald-400 font-mono">
                ✓ ¡Catálogo sincronizado con todas las plataformas digitales!
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Persistent Publication History, Real View Ledger & RPM Revenue Statistics */}
      <div className="bg-[#121212] border border-[#FFD700]/35 rounded-xl p-5 space-y-5 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
          <div>
            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <BarChart3 className="w-5 h-5 text-[#FFD700]" />
              <span>Historial de Publicaciones, Vistas Reales e Ingresos por Reproducción (RPM)</span>
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Registro persistente de cada obra, plataforma donde se publicó, reproducciones verificadas y cálculo real por tasa RPM configurada.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs">
            <span className="font-mono text-zinc-400">Tasa RPM ($/1K vistas):</span>
            <input
              type="number"
              step="0.25"
              min="0.1"
              value={rpmInput}
              onChange={(e) => setRpmInput(e.target.value)}
              className="w-20 bg-zinc-900 border border-zinc-700 rounded px-2 py-1 text-white font-mono text-xs"
            />
            <button
              onClick={handleSaveRpm}
              className="px-2.5 py-1 bg-[#FFD700] text-black font-bold rounded text-xs hover:bg-amber-300"
            >
              Aplicar RPM
            </button>
          </div>
        </div>

        {/* Honest Monetization & Traffic Notice */}
        <div className="p-3.5 rounded-xl bg-amber-950/25 border border-amber-500/30 text-xs text-amber-200 leading-relaxed">
          <strong>Transparencia de Monetización y Tráfico Real:</strong> Este panel registra cada publicación y reproducción real ocurrida en tu plataforma y feeds conectados, calculando ingresos estimados según tu RPM configurado (sin inventar tráfico artificial ni bots de 20 millones de vistas). Para cobrar dinero real en tus cuentas debes vincular tus obras exportadas con YouTube Partner Program (AdSense), DistroKid o TuneCore y recibir reproducciones reales de audiencia.
        </div>

        {/* KPI Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="bg-[#0D0D11] border border-zinc-800 rounded-xl p-4">
            <div className="flex items-center justify-between text-zinc-400 font-mono mb-1">
              <span>VISTAS REALES REGISTRADAS</span>
              <Eye className="w-4 h-4 text-[#FFD700]" />
            </div>
            <div className="text-2xl font-black text-white font-mono">
              {(ledgerData?.summary?.realTrackedEventPlays ?? 0).toLocaleString()}
            </div>
            <div className="text-[11px] text-zinc-500 mt-1">
              Catálogo + Canal acumulado: {(ledgerData?.summary?.totalCombinedPlays ?? 0).toLocaleString()}
            </div>
          </div>

          <div className="bg-[#0D0D11] border border-zinc-800 rounded-xl p-4">
            <div className="flex items-center justify-between text-zinc-400 font-mono mb-1">
              <span>PUBLICACIONES HISTÓRICAS</span>
              <History className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-black text-white font-mono">
              {ledgerData?.summary?.totalPublicationsLogged ?? 0}
            </div>
            <div className="text-[11px] text-zinc-500 mt-1">
              Obras activas en archivo: {ledgerData?.summary?.totalWorks ?? 0}
            </div>
          </div>

          <div className="bg-[#0D0D11] border border-zinc-800 rounded-xl p-4">
            <div className="flex items-center justify-between text-zinc-400 font-mono mb-1">
              <span>INGRESO EST. (EVENTOS REALES)</span>
              <DollarSign className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-black text-emerald-400 font-mono">
              ${Number(ledgerData?.summary?.realTrackedRevenueUsd ?? 0).toFixed(4)}
            </div>
            <div className="text-[11px] text-zinc-500 mt-1">
              RD$ {Number(ledgerData?.summary?.realTrackedRevenueDop ?? 0).toLocaleString()} DOP @ ${ledgerData?.analyticsConfig?.rpmUsd ?? 3.5}/1K
            </div>
          </div>

          <div className="bg-[#0D0D11] border border-zinc-800 rounded-xl p-4">
            <div className="flex items-center justify-between text-zinc-400 font-mono mb-1">
              <span>PROYECCIÓN CATÁLOGO TOTAL</span>
              <DollarSign className="w-4 h-4 text-[#FFD700]" />
            </div>
            <div className="text-2xl font-black text-[#FFD700] font-mono">
              ${Number(ledgerData?.summary?.portfolioProjectedUsd ?? 0).toFixed(2)}
            </div>
            <div className="text-[11px] text-zinc-500 mt-1">
              RD$ {Number(ledgerData?.summary?.portfolioProjectedDop ?? 0).toLocaleString()} DOP
            </div>
          </div>
        </div>

        {/* Table: Where Each Work Was Published + Real View Stats */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-2">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-300">
              Estadísticas por Obra y Dónde se Publicó
            </h4>
            <div className="overflow-x-auto border border-zinc-800 rounded-xl max-h-80 overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-zinc-900 text-zinc-400 font-mono text-[10px] sticky top-0">
                  <tr>
                    <th className="p-2.5">Obra / ISRC</th>
                    <th className="p-2.5">Dónde se Publicó</th>
                    <th className="p-2.5 text-right">Vistas</th>
                    <th className="p-2.5 text-right">Est. USD (RPM)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80">
                  {(ledgerData?.topWorks || []).map((w: any) => (
                    <tr key={w.id} className="hover:bg-zinc-900/50">
                      <td className="p-2.5">
                        <div className="font-bold text-white truncate max-w-[200px]">{w.title}</div>
                        <div className="text-[10px] font-mono text-zinc-500">
                          {w.genre} {w.isrcCode ? `· ${w.isrcCode}` : ''}
                        </div>
                      </td>
                      <td className="p-2.5">
                        <div className="flex flex-wrap gap-1">
                          {(w.destinations || []).slice(0, 3).map((d: string, i: number) => (
                            <span
                              key={i}
                              className="px-1.5 py-0.5 rounded bg-zinc-800 text-[#FFD700] text-[10px] font-mono"
                            >
                              {d}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold text-white">
                        {Number(w.views || 0).toLocaleString()}
                      </td>
                      <td className="p-2.5 text-right font-mono text-emerald-400">
                        ${Number(w.estimatedUsd || 0).toFixed(4)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Publication & Live View Event Audit Log */}
          <div className="lg:col-span-5 space-y-2">
            <h4 className="text-xs font-mono font-bold uppercase tracking-wider text-zinc-300">
              Historial Cronológico de Publicaciones y Vistas
            </h4>
            <div className="border border-zinc-800 rounded-xl p-3 space-y-2 max-h-80 overflow-y-auto bg-[#0D0D11]">
              {(ledgerData?.publicationHistory || []).slice(0, 12).map((pub: any) => (
                <div key={pub.id} className="p-2 rounded bg-zinc-900/70 border border-zinc-800 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-white truncate">{pub.title}</span>
                    <span
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                        pub.status === 'published'
                          ? 'bg-emerald-950 text-emerald-300'
                          : 'bg-red-950 text-red-300'
                      }`}
                    >
                      {pub.status === 'published' ? 'PUBLICADO' : 'ERROR'}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#FFD700] truncate mt-0.5">{pub.destination}</div>
                  <div className="text-[10px] font-mono text-zinc-500 flex items-center justify-between mt-0.5">
                    <span>{pub.isrcCode || pub.genre}</span>
                    <span>{new Date(pub.publishedAt).toLocaleString('es-DO')}</span>
                  </div>
                </div>
              ))}

              {(ledgerData?.viewEvents || []).slice(0, 8).map((ev: any) => (
                <div key={ev.id} className="p-2 rounded bg-black/60 border border-zinc-800/80 text-xs flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-emerald-300 truncate">+{ev.deltaViews} vista · {ev.title}</div>
                    <div className="text-[10px] font-mono text-zinc-500 truncate">{ev.platform}</div>
                  </div>
                  <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                    +${Number(ev.estimatedUsd || 0).toFixed(5)}
                  </span>
                </div>
              ))}

              {(ledgerData?.publicationHistory || []).length === 0 &&
                (ledgerData?.viewEvents || []).length === 0 && (
                  <div className="text-[11px] text-zinc-500 font-mono py-4 text-center">
                    Usa &ldquo;Subir Todo a Feeds y Webhooks&rdquo; o reproduce una obra para registrar entradas en tiempo real.
                  </div>
                )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
