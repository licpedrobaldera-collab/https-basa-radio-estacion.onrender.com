import express, { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  BasaNetflixSeriesRecord,
  buildBasaSeriesBibleTxt,
  NetflixRadarManager,
} from './netflixRadarEngine';
import { DualBroadcastController } from './dualBroadcastEngine';
import {
  buildCinemaMasterAssets,
  renderOnDemand8kImageJpg,
  renderOnDemand8kTrailerMp4,
  SceneBriefInput,
} from './sonyNetflix8kBuilder';
import {
  BASA_GENRE_RULES,
  BASA_GLOBAL_TECH_COUNTRIES,
  BASA_INSTRUMENT_CHAINS,
  BASA_MASTER_PROFILES,
  BASA_NETFLIX_QC_SPEC,
  buildDawSessionTemplateTxt,
  buildLockedTempoMidiBuffer,
  fixHalfTimeBpm,
  getBasaGenreRule,
} from './basaStudioSpec';
import { generateProFusionStems48k } from './proMusicEngine';
import { spawnSync } from 'node:child_process';
import type { VocalSynthFn } from './multiAiOrchestrator';

export interface NetflixRadarRoutesDeps {
  rootDir: string;
  dataDir: string;
  dualBroadcast: DualBroadcastController;
  publishToChannel: (series: BasaNetflixSeriesRecord) => void;
  generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
  generateTextWithPollinations: (prompt: string, timeoutMs?: number) => Promise<string | null>;
  synthesizeVocal: VocalSynthFn;
}

export function mountNetflixRadar(app: Express, deps: NetflixRadarRoutesDeps) {
  const manager = new NetflixRadarManager(deps.dataDir);
  const mediaDir = path.join(deps.dataDir, 'netflix_radar_media');
  fs.mkdirSync(mediaDir, { recursive: true });

  app.use(
    '/netflix_radar_media',
    (_req: Request, res: Response, next: express.NextFunction) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      next();
    },
    express.static(mediaDir, { acceptRanges: true, maxAge: '1h' })
  );

  let busyWorking = false;

  const pushPublished = (rec: BasaNetflixSeriesRecord) => {
    deps.publishToChannel(rec);
    deps.dualBroadcast.pushToAirWhileRecording({
      lineId: rec.studioLine,
      title: `${rec.title} (${rec.formatKind === 'pelicula' ? 'Película' : 'Serie'} BASA x${rec.improvementMultiplier})`,
      format: `Original BASA Studio 8K · vs ${rec.inspiredByTitle}`,
      mediaUrl: rec.trailerVideoUrl || rec.masterAudioUrl || '/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4',
      mediaType: rec.trailerVideoUrl ? 'video' : 'audio',
      posterUrl: rec.posterUrl,
    });
  };

  const produceFullWith8kAudio = async (opts?: {
    trendId?: string;
    customPremise?: string;
    formatKind?: 'serie' | 'pelicula';
    targetDurationSec?: number;
    episodeCount?: number;
    masterProfile?: 'streaming' | 'netflix_qc';
  }): Promise<BasaNetflixSeriesRecord> => {
    const requestedDuration = Math.max(12, Math.min(300, Math.round(Number(opts?.targetDurationSec) || 45)));
    const draft = await manager.reinventSeries10x({
      trendId: opts?.trendId,
      customPremise: opts?.customPremise,
      formatKind: opts?.formatKind,
      episodeCount: opts?.episodeCount,
      generateJsonWithGemini: deps.generateJsonWithGemini,
      generateTextWithPollinations: deps.generateTextWithPollinations,
    });

    try {
      const scenesBrief: SceneBriefInput[] = [];
      for (const ep of draft.episodes || []) {
        for (const sc of ep.scenes || []) {
          const dialogueTurns = (sc.dialogue || [])
            .filter((d) => d && d.line && d.line.trim().length >= 3)
            .map((d) => ({
              speaker: d.speaker || 'Narrador',
              line: d.line.trim(),
              emotion: d.emotion || 'natural',
            }));
          const line =
            dialogueTurns.map((d) => `${d.speaker}: ${d.line}`).join('. ') ||
            ep.synopsis ||
            draft.logline;
          scenesBrief.push({
            title: `${draft.formatKind === 'pelicula' ? 'Acto' : 'Ep'} ${ep.episodeNumber} · ${sc.title}`,
            location: sc.location || 'Locación Cinematográfica HD',
            cameraHint: sc.cameraAndLight || 'ARRI Alexa 65 · Luz natural anamórfica',
            narration: `${sc.action ? `${sc.action}. ` : ''}${line}`.slice(0, 260),
            searchKeywords: `${sc.location || ''} ${draft.genre || 'cinema night'}`
              .replace(/[·|]/g, ' ')
              .trim()
              .slice(0, 60),
            dialogueTurns,
            visualPrompt: `Ultra photorealistic cinema still, 35mm anamorphic lens, ${draft.genre}, ${sc.location}, ${sc.title}, ${sc.action || draft.logline}, dramatic motivated lighting, color graded, no text, no watermark, 8k film frame`,
          });
        }
      }

      const sampleLine =
        draft.episodes[0]?.scenes[0]?.dialogue[0]?.line ||
        draft.logline;
      const assets = await buildCinemaMasterAssets({
        mediaDir,
        rootDir: deps.rootDir,
        seriesId: draft.id,
        title: draft.title,
        formatKind: draft.formatKind === 'pelicula' ? 'pelicula' : 'serie',
        genre: draft.genre,
        logline: draft.logline,
        dialogueSample: sampleLine,
        targetDurationSec: requestedDuration,
        scenesBrief,
        masterProfile: opts?.masterProfile === 'netflix_qc' ? 'netflix_qc' : 'streaming',
        posterSourceHint: draft.posterUrl,
        synthesizeVocal: deps.synthesizeVocal,
      });
      return manager.attachMediaAssets(draft.id, assets) || draft;
    } catch (err) {
      console.warn('Sony/Netflix 8K media asset fallback:', err instanceof Error ? err.message : err);
      return draft;
    }
  };

  // Boot seed: scan all 3 live monitors once quickly if empty + create 1 flagship 10X BASA original
  setTimeout(async () => {
    const st = manager.getState();
    if (st.netflixTrends.length === 0 || st.aiFeatures.length === 0 || st.sciEduItems.length === 0) {
      await manager.scanAllMonitors().catch(() => {});
    }
    if (st.basaSeries.length === 0 && !busyWorking) {
      busyWorking = true;
      try {
        const rec = await produceFullWith8kAudio({ formatKind: 'serie' });
        if (manager.getState().config.autoPublishToChannel) pushPublished(rec);
      } catch {
        // never crash on boot
      } finally {
        busyWorking = false;
      }
    }
  }, 4500);

  // Autonomous daily/interval self-updating loop alternating Series <-> Movie
  let lastAutoRunMs = Date.now();
  setInterval(async () => {
    const cfg = manager.getState().config;
    if (!cfg.autoUpdateEnabled || busyWorking) return;
    const waitMs = Math.max(60, cfg.intervalSec || 180) * 1000;
    if (Date.now() - lastAutoRunMs < waitMs) return;

    lastAutoRunMs = Date.now();
    busyWorking = true;
    try {
      await manager.scanAllMonitors();
      if (cfg.autoProduce10x) {
        const nextKind: 'serie' | 'pelicula' =
          manager.getState().totalSeriesCreated % 2 === 0 ? 'serie' : 'pelicula';
        const rec = await produceFullWith8kAudio({ formatKind: nextKind });
        if (cfg.autoPublishToChannel) pushPublished(rec);
      }
    } catch {
      // resilient autonomous daemon
    } finally {
      busyWorking = false;
    }
  }, 10000);

  app.get('/api/netflix-radar/status', (_req: Request, res: Response) => {
    res.json({
      success: true,
      busyWorking,
      ...manager.getState(),
    });
  });

  app.post('/api/netflix-radar/scan', async (_req: Request, res: Response) => {
    try {
      const scanned = await manager.scanAllMonitors();
      res.json({
        success: true,
        scannedCounts: {
          trends: scanned.trends.length,
          aiFeatures: scanned.aiFeatures.length,
          sciEdu: scanned.sciEdu.length,
        },
        state: manager.getState(),
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error escaneando radares en vivo' });
    }
  });

  app.post('/api/netflix-radar/reinvent', async (req: Request, res: Response) => {
    if (busyWorking) {
      return res.status(409).json({ success: false, error: 'El estudio está generando una obra 8K ahora mismo.' });
    }
    busyWorking = true;
    try {
      const trendId = req.body?.trendId ? String(req.body.trendId) : undefined;
      const customPremise = req.body?.customPremise ? String(req.body.customPremise).trim() : undefined;
      const formatKind: 'serie' | 'pelicula' = req.body?.formatKind === 'pelicula' ? 'pelicula' : 'serie';
      const targetDurationSec = Math.max(12, Math.min(300, Math.round(Number(req.body?.targetDurationSec) || 45)));
      const episodeCount = formatKind === 'pelicula' ? 3 : Math.max(3, Math.min(37, Math.round(Number(req.body?.episodeCount) || 3)));
      const masterProfile: 'streaming' | 'netflix_qc' = req.body?.masterProfile === 'netflix_qc' ? 'netflix_qc' : 'streaming';
      const forcePublish = Boolean(req.body?.forcePublish);
      const series = await produceFullWith8kAudio({ trendId, customPremise, formatKind, targetDurationSec, episodeCount, masterProfile });
      if (forcePublish || manager.getState().config.autoPublishToChannel) {
        pushPublished(series);
      }
      lastAutoRunMs = Date.now();
      res.json({
        success: true,
        series,
        state: manager.getState(),
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error creando obra BASA Studio 8K' });
    } finally {
      busyWorking = false;
    }
  });

  app.post('/api/netflix-radar/upgrade/:id', async (req: Request, res: Response) => {
    try {
      const upgraded = await manager.upgradeExistingSeries10x(String(req.params.id));
      if (!upgraded) return res.status(404).json({ success: false, error: 'Serie no encontrada' });
      if (manager.getState().config.autoPublishToChannel) pushPublished(upgraded);
      res.json({
        success: true,
        series: upgraded,
        state: manager.getState(),
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error mejorando obra x10' });
    }
  });

  app.patch('/api/netflix-radar/config', (req: Request, res: Response) => {
    const config = manager.updateConfig(req.body || {});
    res.json({ success: true, config, updateLogs: manager.getState().updateLogs });
  });

  app.get('/api/netflix-radar/export/:id', async (req: Request, res: Response) => {
    try {
      const series = manager.getSeriesById(String(req.params.id));
      if (!series) return res.status(404).json({ success: false, error: 'Obra no encontrada' });
      const format = String(req.query.format || 'txt').toLowerCase();
      const safeName = series.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 34) || 'BASA_STUDIO_8K';

      if (format === 'audio') {
        const audioDisk = series.masterAudioUrl ? path.join(mediaDir, path.basename(series.masterAudioUrl)) : '';
        if (!audioDisk || !fs.existsSync(audioDisk)) {
          return res.status(404).json({ error: 'Audio rotado por límite de espacio; genera una nueva obra.' });
        }
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}_MASTER_48kHz.mp3"`);
        return fs.createReadStream(audioDisk).pipe(res);
      }

      if (format === 'mp4') {
        const vidDisk = series.trailerVideoUrl ? path.join(mediaDir, path.basename(series.trailerVideoUrl)) : '';
        if (!vidDisk || !fs.existsSync(vidDisk)) {
          return res.status(404).json({ error: 'Trailer MP4 no disponible; genera una nueva obra.' });
        }
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}_TRAILER_HD.mp4"`);
        return fs.createReadStream(vidDisk).pipe(res);
      }

      if (format === 'image_8k') {
        const posterLocal = series.posterUrl.startsWith('/netflix_radar_media/')
          ? path.join(mediaDir, path.basename(series.posterUrl))
          : path.join(deps.rootDir, 'src', 'assets', 'images', 'poster_el_forense_film_1796523355870.jpg');
        if (!fs.existsSync(posterLocal)) return res.status(404).json({ error: 'Imagen base no encontrada.' });
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa-img8k-'));
        const outJpg = path.join(tmpDir, `${safeName}_8K_7680x4320.jpg`);
        const ok = await renderOnDemand8kImageJpg(posterLocal, outJpg);
        if (!ok || !fs.existsSync(outJpg)) {
          fs.rmSync(tmpDir, { recursive: true, force: true });
          return res.status(500).json({ error: 'No se pudo escalar imagen a 8K UHD.' });
        }
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}_IMAGEN_8K_7680x4320.jpg"`);
        const st = fs.createReadStream(outJpg);
        st.on('close', () => fs.rmSync(tmpDir, { recursive: true, force: true }));
        return st.pipe(res);
      }

      if (format === 'mp4_8k') {
        const vidDisk = series.trailerVideoUrl ? path.join(mediaDir, path.basename(series.trailerVideoUrl)) : '';
        const audioDisk = series.masterAudioUrl ? path.join(mediaDir, path.basename(series.masterAudioUrl)) : '';
        const posterLocal = series.posterUrl.startsWith('/netflix_radar_media/')
          ? path.join(mediaDir, path.basename(series.posterUrl))
          : path.join(deps.rootDir, 'src', 'assets', 'images', 'poster_el_forense_film_1796523355870.jpg');

        const isVideo = Boolean(vidDisk && fs.existsSync(vidDisk));
        const src = isVideo ? vidDisk : posterLocal;
        if (!fs.existsSync(src)) return res.status(404).json({ error: 'Fuente base no disponible para 8K.' });

        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa-vid8k-'));
        const outMp4 = path.join(tmpDir, `${safeName}_8K_7680x4320.mp4`);
        const ok = await renderOnDemand8kTrailerMp4(src, audioDisk, isVideo, outMp4);
        if (!ok || !fs.existsSync(outMp4)) {
          fs.rmSync(tmpDir, { recursive: true, force: true });
          return res.status(500).json({ error: 'No se pudo renderizar video 8K UHD.' });
        }
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}_VIDEO_8K_7680x4320.mp4"`);
        const st = fs.createReadStream(outMp4);
        st.on('close', () => fs.rmSync(tmpDir, { recursive: true, force: true }));
        return st.pipe(res);
      }

      if (format === 'json') {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}_BASA_10X.json"`);
        return res.send(JSON.stringify(series, null, 2));
      }

      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}_BASA_10X.txt"`);
      return res.send(buildBasaSeriesBibleTxt(series));
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error exportando recurso 8K' });
    }
  });

  // === BASA STUDIO OFFICIAL STANDARD: TEMPO/COMPÁS, PRO TOOLS/LOGIC/MIDI TEMPLATES & MIXING TEST ===
  app.get('/api/basa-spec/info', (_req: Request, res: Response) => {
    res.json({
      success: true,
      genres: BASA_GENRE_RULES,
      instrumentChains: BASA_INSTRUMENT_CHAINS,
      masterProfiles: BASA_MASTER_PROFILES,
      netflixQc: BASA_NETFLIX_QC_SPEC,
      globalTech: BASA_GLOBAL_TECH_COUNTRIES,
    });
  });

  app.get('/api/basa-spec/template', (req: Request, res: Response) => {
    const genreId = String(req.query.genre || 'merengue_tipico');
    const format = String(req.query.format || 'txt').toLowerCase();
    const project = String(req.query.project || 'Brindis de los Baldera').slice(0, 60);
    const rule = getBasaGenreRule(genreId);
    const bpmCheck = fixHalfTimeBpm(genreId, Number(req.query.bpm) || rule.bpmDefault);
    const safeName = `${project.replace(/[^a-zA-Z0-9_-]/g, '_')}_${rule.id}_${bpmCheck.bpm}BPM`;

    if (format === 'mid' || format === 'midi') {
      const midiBuf = buildLockedTempoMidiBuffer(genreId, bpmCheck.bpm);
      res.setHeader('Content-Type', 'audio/midi');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}_${rule.timeSignature.replace('/', 'x')}.mid"`);
      return res.send(midiBuf);
    }

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}_TEMPLATE.json"`);
      return res.send(
        JSON.stringify(
          {
            studio: 'BASA STUDIO',
            project,
            genre: rule,
            bpmLocked: bpmCheck,
            instrumentChains: BASA_INSTRUMENT_CHAINS,
            masterProfiles: BASA_MASTER_PROFILES,
            netflixQc: BASA_NETFLIX_QC_SPEC,
            globalTech: BASA_GLOBAL_TECH_COUNTRIES,
          },
          null,
          2
        )
      );
    }

    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}_PROTOOLS_LOGIC.txt"`);
    return res.send(buildDawSessionTemplateTxt(genreId, project));
  });

  app.post('/api/basa-spec/render-test', (req: Request, res: Response) => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa-brindis-'));
    try {
      const genreId = String(req.body?.genre || 'merengue_tipico');
      const profileId: 'streaming' | 'netflix_qc' = req.body?.masterProfile === 'netflix_qc' ? 'netflix_qc' : 'streaming';
      const rule = getBasaGenreRule(genreId);
      const bpmCheck = fixHalfTimeBpm(genreId, Number(req.body?.bpm) || rule.bpmDefault);
      const profile = BASA_MASTER_PROFILES[profileId];

      const mixWav = path.join(tmpDir, 'mix.wav');
      const bassWav = path.join(tmpDir, 'bass.wav');
      const percWav = path.join(tmpDir, 'perc.wav');
      const harmWav = path.join(tmpDir, 'harm.wav');

      generateProFusionStems48k({
        outMixPath: mixWav,
        outBassPath: bassWav,
        outPercPath: percWav,
        outHarmonyPath: harmWav,
        presets: [rule.presetKey],
        bpm: bpmCheck.bpm,
        chords: rule.presetKey === 'bachata' ? ['Am', 'F', 'C', 'G'] : ['Dm', 'C', 'Bb', 'A7'],
        variant: 'original',
        bars: 16,
      });

      const outName = `basa_brindis_${rule.id}_${bpmCheck.bpm}bpm_${profileId}.mp3`;
      const outDisk = path.join(mediaDir, outName);

      // Apply exact BASA STUDIO per-instrument mixing console chain:
      //  • Tambora/Perc: HP 65 Hz + box cut 350 Hz (-3.2 dB) + güira presence
      //  • Bass: cut 250 Hz (-3.0 dB) + 850 Hz presence boost (+2.5 dB) for small speakers
      //  • Harmony (Acordeón/Requinto/Metales): HP 160 Hz + subtle top shimmer
      //  • Master Bus: Streaming (-14 LUFS / -1.0 dBTP) OR Netflix QC (-27 LUFS / -2.0 dBTP), 48 kHz / 320 kbps
      const fc = [
        `[0:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS,highpass=f=65,equalizer=f=350:t=q:w=1.4:g=-3.2,volume=0.95[perc]`,
        `[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS,highpass=f=38,equalizer=f=250:t=q:w=1.2:g=-3.0,equalizer=f=850:t=q:w=1.2:g=2.5,volume=1.0[bass]`,
        `[2:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetpts=PTS-STARTPTS,highpass=f=160,treble=g=1.6:f=8500,volume=0.90[harm]`,
        `[perc][bass][harm]amix=inputs=3:duration=longest:normalize=0,acompressor=threshold=-16dB:ratio=2.4:attack=16:release=160,loudnorm=I=${profile.lufs}:TP=${profile.truePeak}:LRA=11[out]`,
      ].join(';');

      const ff = spawnSync(
        'ffmpeg',
        ['-y', '-i', percWav, '-i', bassWav, '-i', harmWav, '-filter_complex', fc, '-map', '[out]', '-ac', '2', '-c:a', 'libmp3lame', '-b:a', '320k', '-ar', '48000', outDisk],
        { encoding: 'utf-8' }
      );
      if (ff.status !== 0 || !fs.existsSync(outDisk)) {
        return res.status(500).json({ success: false, error: 'Error en cadena de mezcla FFmpeg' });
      }

      const probe = spawnSync(
        'ffprobe',
        ['-v', 'error', '-show_entries', 'format=duration,bit_rate,size', '-of', 'json', outDisk],
        { encoding: 'utf-8' }
      );
      let stats: any = {};
      try {
        stats = JSON.parse(probe.stdout || '{}').format || {};
      } catch {
        stats = {};
      }

      res.json({
        success: true,
        audioUrl: `/netflix_radar_media/${outName}?t=${Date.now()}`,
        title: `Brindis de los Baldera · ${rule.name}`,
        bpm: bpmCheck.bpm,
        bpmNote: bpmCheck.note,
        timeSignature: rule.timeSignature,
        masterProfile: profile,
        structure: rule.structure,
        durationSec: Math.round((Number(stats.duration) || 0) * 10) / 10,
        bitrateKbps: Math.round((Number(stats.bit_rate) || 320000) / 1000),
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error generando prueba BASA' });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  return manager;
}
