import express, { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import {
  MultiAiMirrorOrchestrator,
  MirrorProductionRecord,
  VocalSynthFn,
} from './multiAiOrchestrator';
import { ProSynthPreset } from './proMusicEngine';
import { DualBroadcastController } from './dualBroadcastEngine';
import { LUT_COLOR_FILTERS } from './cinema8kRenderer';
import { buildZipBuffer, ZipEntryInput } from './zipBuilder';

export interface MultiAiRoutesDeps {
  rootDir: string;
  dataDir: string;
  allGenres: Record<string, { bpm: string; base: string; prompt: string; key: string; preset: ProSynthPreset }>;
  languageMeta: Record<string, { name: string; ttsLang: string }>;
  dualBroadcast: DualBroadcastController;
  generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
  generateTextWithPollinations: (prompt: string, timeoutMs?: number) => Promise<string | null>;
  synthesizeVocal: VocalSynthFn;
  publishJobToChannel?: (job: MirrorProductionRecord) => void;
}

function runFfmpegStreamAsync(args: string[]): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn('ffmpeg', ['-y', ...args], { stdio: 'ignore' });
    child.on('error', () => resolve(false));
    child.on('close', (code) => resolve(code === 0));
  });
}

export function mountMultiAiOrchestrator(app: Express, deps: MultiAiRoutesDeps) {
  const orchestrator = new MultiAiMirrorOrchestrator(deps.dataDir);

  // Serve runtime orchestrator media safely under COEP/CORP
  const corpCrossOrigin = (_req: Request, res: Response, next: express.NextFunction) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  };
  app.use(
    '/orchestrator_media',
    corpCrossOrigin,
    express.static(orchestrator.getMediaDir(), { acceptRanges: true, maxAge: '1h' })
  );

  // Kick off initial real probe + free novelty adoption in background so UI loads live status fast
  let busyAuto = false;
  const formatCycle: MirrorProductionRecord['format'][] = [
    'suite_completa',
    'videoclip_hd_8k',
    'serie_8k',
    'pelicula_8k',
    'cancion_48k',
  ];

  const runAutoAdoptProduction = async (opts?: { noveltyId?: string; format?: MirrorProductionRecord['format'] }) => {
    let st = orchestrator.getState();
    if (st.adoptedNovelties.length === 0) {
      await orchestrator.harvestAndAdoptNovelties();
      st = orchestrator.getState();
    }
    const nov =
      (opts?.noveltyId && st.adoptedNovelties.find((n) => n.id === opts.noveltyId)) ||
      st.adoptedNovelties[st.totalCompleted % Math.max(1, st.adoptedNovelties.length)];

    const genreKeys = Object.keys(deps.allGenres);
    const chosenGenre = genreKeys[st.totalCompleted % genreKeys.length] || 'Dembow Dominicano';
    const gInfo = deps.allGenres[chosenGenre];
    const parsedBpm = parseInt(String(gInfo.bpm).split('-')[0].replace(/[^0-9]/g, ''), 10);
    const bpm = Number.isFinite(parsedBpm) && parsedBpm >= 68 && parsedBpm <= 185 ? parsedBpm : 124;

    const chosenFormat =
      opts?.format ||
      nov?.suggestedFormat ||
      formatCycle[st.totalCompleted % formatCycle.length];

    const record = await orchestrator.runMirrorProduction({
      rootDir: deps.rootDir,
      topic: nov ? `${nov.title} — ${nov.summary.slice(0, 90)}` : 'Superproducción Autónoma Multi-IA BASA',
      genre: chosenGenre,
      preset: gInfo.preset,
      bpm,
      musicalKey: gInfo.key || 'A Minor',
      language: 'es',
      ttsLang: deps.languageMeta['es']?.ttsLang || 'es-ES',
      voiceStyle: st.totalCompleted % 2 === 0 ? 'Masculina Juvenil' : 'Femenina Melódica',
      format: chosenFormat,
      aspectRatio: '16:9',
      studioLine: st.autoConfig.studioLine,
      targetDurationSec: 26,
      generateJsonWithGemini: deps.generateJsonWithGemini,
      generateTextWithPollinations: deps.generateTextWithPollinations,
      synthesizeVocal: deps.synthesizeVocal,
    });

    deps.dualBroadcast.pushToAirWhileRecording({
      lineId: st.autoConfig.studioLine,
      title: record.title,
      format: `Auto-Adoptado (${nov?.source || 'Multi-IA'}) · ${chosenFormat.replace('_', ' ')}`,
      mediaUrl: record.videoUrl || record.mp3Url,
      mediaType: record.videoUrl ? 'video' : 'audio',
      posterUrl: record.posterUrl,
    });
    deps.publishJobToChannel?.(record);
    return { record, novelty: nov };
  };

  setTimeout(() => {
    orchestrator.refreshProbes().catch(() => {});
    orchestrator.harvestAndAdoptNovelties().catch(() => {});
  }, 2200);

  let lastAutoAdoptMs = Date.now();
  setInterval(async () => {
    const cfg = orchestrator.getState().autoConfig;
    if (!cfg.autoAdoptEnabled || busyAuto) return;
    const waitMs = Math.max(90, cfg.intervalSec || 240) * 1000;
    if (Date.now() - lastAutoAdoptMs < waitMs) return;
    lastAutoAdoptMs = Date.now();
    busyAuto = true;
    try {
      await orchestrator.harvestAndAdoptNovelties();
      if (cfg.autoProduceEnabled) {
        await runAutoAdoptProduction();
      }
    } catch {
      // keep autonomous loop unbroken
    } finally {
      busyAuto = false;
    }
  }, 15000);

  app.get('/api/orchestrator/status', async (_req: Request, res: Response) => {
    let state = orchestrator.getState();
    if (state.engines.length === 0) {
      state = await orchestrator.refreshProbes();
    }
    res.json({
      success: true,
      ...state,
      genres: Object.keys(deps.allGenres),
      languages: Object.entries(deps.languageMeta).map(([code, m]) => ({
        code,
        label: m.name,
      })),
      voiceStyles: [
        'Masculina Juvenil',
        'Femenina Melódica',
        'Urbana RD / Flow Callejero',
        'Coro Gospel / Tropical',
        'Infantil Alegre',
        'Solo Instrumental',
      ],
    });
  });

  app.post('/api/orchestrator/probe', async (_req: Request, res: Response) => {
    try {
      const state = await orchestrator.refreshProbes();
      res.json({ success: true, ...state });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error sondeando motores' });
    }
  });

  app.post('/api/orchestrator/adopt-scan', async (_req: Request, res: Response) => {
    try {
      const fresh = await orchestrator.harvestAndAdoptNovelties();
      res.json({
        success: true,
        freshCount: fresh.length,
        fresh,
        ...orchestrator.getState(),
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error adoptando novedades' });
    }
  });

  app.post('/api/orchestrator/adopt-produce', async (req: Request, res: Response) => {
    if (busyAuto) {
      return res.status(409).json({ success: false, error: 'Hay una auto-producción full en curso; espera unos segundos.' });
    }
    busyAuto = true;
    try {
      const noveltyId = req.body?.noveltyId ? String(req.body.noveltyId) : undefined;
      const requestedFormat = req.body?.format as MirrorProductionRecord['format'] | undefined;
      const { record, novelty } = await runAutoAdoptProduction({
        noveltyId,
        format: requestedFormat,
      });
      lastAutoAdoptMs = Date.now();
      res.json({
        success: true,
        job: record,
        novelty,
        totalCompleted: orchestrator.getState().totalCompleted,
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error en creación autónoma full' });
    } finally {
      busyAuto = false;
    }
  });

  app.patch('/api/orchestrator/auto-config', (req: Request, res: Response) => {
    const autoConfig = orchestrator.updateAutoConfig(req.body || {});
    res.json({ success: true, autoConfig });
  });

  app.post('/api/orchestrator/produce', async (req: Request, res: Response) => {
    try {
      const topic = String(req.body?.topic || 'Éxito real mundial desde Santo Domingo').trim();
      const requestedGenre = String(req.body?.genre || 'Dembow Dominicano');
      const genreKey = deps.allGenres[requestedGenre] ? requestedGenre : Object.keys(deps.allGenres)[0];
      const gInfo = deps.allGenres[genreKey];

      const langCode = deps.languageMeta[req.body?.language] ? String(req.body.language) : 'es';
      const langInfo = deps.languageMeta[langCode] || { name: 'Español', ttsLang: 'es-ES' };

      const parsedBpm = parseInt(String(req.body?.bpm || gInfo.bpm).split('-')[0].replace(/[^0-9]/g, ''), 10);
      const bpm = Number.isFinite(parsedBpm) && parsedBpm >= 68 && parsedBpm <= 185 ? parsedBpm : 126;

      const format = (['cancion_48k', 'videoclip_hd_8k', 'serie_8k', 'pelicula_8k', 'suite_completa'].includes(
        req.body?.format
      )
        ? req.body.format
        : 'suite_completa') as MirrorProductionRecord['format'];

      const aspectRatio = req.body?.aspectRatio === '9:16' ? '9:16' : '16:9';
      const studioLine = req.body?.studioLine === 'A' ? 'A' : 'B';
      const voiceStyle = String(req.body?.voiceStyle || 'Masculina Juvenil');
      const targetDurationSec = Math.max(20, Math.min(48, Number(req.body?.durationSec) || 28));

      const record = await orchestrator.runMirrorProduction({
        rootDir: deps.rootDir,
        topic,
        genre: genreKey,
        preset: gInfo.preset,
        bpm,
        musicalKey: gInfo.key || 'A Minor',
        language: langCode,
        ttsLang: langInfo.ttsLang,
        voiceStyle,
        format,
        aspectRatio,
        studioLine,
        targetDurationSec,
        generateJsonWithGemini: deps.generateJsonWithGemini,
        generateTextWithPollinations: deps.generateTextWithPollinations,
        synthesizeVocal: deps.synthesizeVocal,
      });

      // Push live straight onto the selected Dual Broadcast line (A or B)
      const broadcast = deps.dualBroadcast.pushToAirWhileRecording({
        lineId: studioLine,
        title: record.title,
        format: `${record.genre} · Voz Libre ${record.vocalSectionsCount} sec.`,
        mediaUrl: record.videoUrl || record.mp3Url,
        mediaType: record.videoUrl ? 'video' : 'audio',
        posterUrl: record.posterUrl,
      });

      deps.publishJobToChannel?.(record);

      res.json({
        success: true,
        job: record,
        broadcast,
        totalCompleted: orchestrator.getState().totalCompleted,
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error ejecutando producción espejo' });
    }
  });

  app.get('/api/orchestrator/export/:jobId', async (req: Request, res: Response) => {
    try {
      const job = orchestrator.getJob(String(req.params.jobId));
      if (!job) return res.status(404).json({ success: false, error: 'Producción no encontrada' });

      const format = String(req.query.format || 'zip').toLowerCase();
      const safeName = job.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'BASA_ESPEJO';
      const mediaDir = orchestrator.getMediaDir();
      const mp3Disk = path.join(mediaDir, path.basename(job.mp3Url));
      const instDisk = path.join(mediaDir, path.basename(job.instUrl));
      const posterDisk = path.join(mediaDir, path.basename(job.posterUrl));
      const videoDisk = job.videoUrl ? path.join(mediaDir, path.basename(job.videoUrl)) : '';

      if (format === 'mp3') {
        if (!fs.existsSync(mp3Disk)) return res.status(404).json({ error: 'Audio limpiado por rotación de espacio' });
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}_48kHz_MASTER.mp3"`);
        return fs.createReadStream(mp3Disk).pipe(res);
      }

      if (format === 'inst') {
        if (!fs.existsSync(instDisk)) return res.status(404).json({ error: 'Pista instrumental no disponible' });
        res.setHeader('Content-Type', 'audio/mpeg');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}_INSTRUMENTAL.mp3"`);
        return fs.createReadStream(instDisk).pipe(res);
      }

      if (format === 'script') {
        const txt = `${job.title}\n${'='.repeat(50)}\nLETRA:\n${job.lyrics}\n\nGUIÓN:\n${job.scriptText}\n`;
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}_LETRA_Y_GUION.txt"`);
        return res.send(txt);
      }

      if (format === 'mp4') {
        if (videoDisk && fs.existsSync(videoDisk)) {
          res.setHeader('Content-Type', 'video/mp4');
          res.setHeader('Content-Disposition', `attachment; filename="${safeName}_HD.mp4"`);
          return fs.createReadStream(videoDisk).pipe(res);
        }
        return res.status(404).json({ error: 'Genera en formato Videoclip/Serie/Película para MP4 HD' });
      }

      if (format === 'mp4_8k') {
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa-mir-8k-'));
        const out8k = path.join(tmpDir, `${safeName}_8K_UHD_7680x4320.mp4`);
        const isVert = job.aspectRatio === '9:16';
        const w = isVert ? 4320 : 7680;
        const h = isVert ? 7680 : 4320;
        const lut = LUT_COLOR_FILTERS['Hollywood Teal & Gold'];

        const srcVideoOrPoster = videoDisk && fs.existsSync(videoDisk) ? videoDisk : posterDisk;
        const args =
          videoDisk && fs.existsSync(videoDisk)
            ? [
                '-i', srcVideoOrPoster,
                '-vf', `scale=${w}:${h}:flags=lanczos,${lut}`,
                '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26',
                '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k',
                '-movflags', '+faststart',
                out8k,
              ]
            : [
                '-loop', '1', '-i', posterDisk,
                '-i', mp3Disk,
                '-t', '10',
                '-vf', `scale=${w}:${h}:flags=lanczos,${lut}`,
                '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '26',
                '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k',
                '-shortest', '-movflags', '+faststart',
                out8k,
              ];

        const ok = await runFfmpegStreamAsync(args);
        if (!ok || !fs.existsSync(out8k)) {
          fs.rmSync(tmpDir, { recursive: true, force: true });
          return res.status(500).json({ error: 'No se pudo escalar a 8K UHD' });
        }
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}_8K_UHD_7680x4320.mp4"`);
        const stream = fs.createReadStream(out8k);
        stream.on('close', () => fs.rmSync(tmpDir, { recursive: true, force: true }));
        return stream.pipe(res);
      }

      // Default Master ZIP package
      const entries: ZipEntryInput[] = [
        { name: `${safeName}_LETRA_Y_GUION.txt`, data: `${job.lyrics}\n\n${job.scriptText}` },
        { name: `${safeName}_REPORTE_ESPEJO.json`, data: JSON.stringify(job, null, 2) },
      ];
      if (fs.existsSync(mp3Disk)) entries.push({ name: `${safeName}_MASTER_48kHz.mp3`, data: fs.readFileSync(mp3Disk) });
      if (fs.existsSync(instDisk)) entries.push({ name: `${safeName}_INSTRUMENTAL.mp3`, data: fs.readFileSync(instDisk) });
      if (videoDisk && fs.existsSync(videoDisk)) entries.push({ name: `${safeName}_VIDEO_HD.mp4`, data: fs.readFileSync(videoDisk) });

      const zipBuf = buildZipBuffer(entries);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}_MASTER_ESPEJO_PACK.zip"`);
      return res.send(zipBuf);
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error exportando paquete espejo' });
    }
  });

  return orchestrator;
}
