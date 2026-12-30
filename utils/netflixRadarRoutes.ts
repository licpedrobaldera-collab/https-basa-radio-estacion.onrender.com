import { Express, Request, Response } from 'express';
import {
  BasaNetflixSeriesRecord,
  buildBasaSeriesBibleTxt,
  NetflixRadarManager,
} from './netflixRadarEngine';
import { DualBroadcastController } from './dualBroadcastEngine';

export interface NetflixRadarRoutesDeps {
  dataDir: string;
  dualBroadcast: DualBroadcastController;
  publishToChannel: (series: BasaNetflixSeriesRecord) => void;
  generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
  generateTextWithPollinations: (prompt: string, timeoutMs?: number) => Promise<string | null>;
}

export function mountNetflixRadar(app: Express, deps: NetflixRadarRoutesDeps) {
  const manager = new NetflixRadarManager(deps.dataDir);
  let busyWorking = false;

  const pushPublished = (rec: BasaNetflixSeriesRecord) => {
    deps.publishToChannel(rec);
    deps.dualBroadcast.pushToAirWhileRecording({
      lineId: rec.studioLine,
      title: `${rec.title} (BASA x${rec.improvementMultiplier})`,
      format: `Original BASA Studio · vs ${rec.inspiredByTitle}`,
      mediaUrl: '/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4',
      mediaType: 'video',
      posterUrl: rec.posterUrl,
    });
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
        const rec = await manager.reinventSeries10x({
          generateJsonWithGemini: deps.generateJsonWithGemini,
          generateTextWithPollinations: deps.generateTextWithPollinations,
        });
        if (manager.getState().config.autoPublishToChannel) pushPublished(rec);
      } catch {
        // never crash on boot
      } finally {
        busyWorking = false;
      }
    }
  }, 4500);

  // Autonomous daily/interval self-updating loop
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
        const rec = await manager.reinventSeries10x({
          generateJsonWithGemini: deps.generateJsonWithGemini,
          generateTextWithPollinations: deps.generateTextWithPollinations,
        });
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
      return res.status(409).json({ success: false, error: 'El estudio está generando una serie 10X ahora mismo.' });
    }
    busyWorking = true;
    try {
      const trendId = req.body?.trendId ? String(req.body.trendId) : undefined;
      const customPremise = req.body?.customPremise ? String(req.body.customPremise).trim() : undefined;
      const series = await manager.reinventSeries10x({
        trendId,
        customPremise,
        generateJsonWithGemini: deps.generateJsonWithGemini,
        generateTextWithPollinations: deps.generateTextWithPollinations,
      });
      if (manager.getState().config.autoPublishToChannel) {
        pushPublished(series);
      }
      lastAutoRunMs = Date.now();
      res.json({
        success: true,
        series,
        state: manager.getState(),
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error creando serie BASA Studio 10X' });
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
      res.status(500).json({ success: false, error: e?.message || 'Error mejorando serie x10' });
    }
  });

  app.patch('/api/netflix-radar/config', (req: Request, res: Response) => {
    const config = manager.updateConfig(req.body || {});
    res.json({ success: true, config, updateLogs: manager.getState().updateLogs });
  });

  app.get('/api/netflix-radar/export/:id', (req: Request, res: Response) => {
    const series = manager.getSeriesById(String(req.params.id));
    if (!series) return res.status(404).json({ success: false, error: 'Serie no encontrada' });
    const format = String(req.query.format || 'txt').toLowerCase();
    const safeName = series.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 36) || 'BASA_STUDIO_10X';
    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}_BASA_10X.json"`);
      return res.send(JSON.stringify(series, null, 2));
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}_BASA_10X.txt"`);
    return res.send(buildBasaSeriesBibleTxt(series));
  });

  return manager;
}
