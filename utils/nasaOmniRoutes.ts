import { Express, Request, Response } from 'express';
import {
  ALL_OMNI_CATEGORIES,
  buildOmniSeriesBibleTxt,
  NasaOmniSeriesManager,
  OmniSeriesCategory,
  OmniSeriesRecord,
} from './nasaOmniSeriesEngine';
import { DualBroadcastController } from './dualBroadcastEngine';

export interface NasaOmniRoutesDeps {
  dataDir: string;
  dualBroadcast: DualBroadcastController;
  publishToChannel: (series: OmniSeriesRecord) => void;
  generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
  generateTextWithPollinations: (prompt: string, timeoutMs?: number) => Promise<string | null>;
}

export function mountNasaOmniSeries(app: Express, deps: NasaOmniRoutesDeps) {
  const manager = new NasaOmniSeriesManager(deps.dataDir);
  let busyGenerating = false;

  const runAutonomousCycle = async (opts?: {
    category?: OmniSeriesCategory | 'AUTO';
    customTopic?: string;
    forcePublish?: boolean;
  }): Promise<OmniSeriesRecord> => {
    const rec = await manager.generateSeries10x({
      category: opts?.category,
      customTopic: opts?.customTopic,
      generateJsonWithGemini: deps.generateJsonWithGemini,
      generateTextWithPollinations: deps.generateTextWithPollinations,
    });

    if (opts?.forcePublish || manager.getState().config.autoPublishToChannel) {
      deps.publishToChannel(rec);
      deps.dualBroadcast.pushToAirWhileRecording({
        lineId: rec.studioLine,
        title: `${rec.title} (${rec.category})`,
        format: `Serie Autónoma NASA Omni x${rec.improvementMultiplier}`,
        mediaUrl: '/media/el_lapiz_pesa_mas_que_el_pico_16x9.mp4',
        mediaType: 'video',
        posterUrl: rec.posterUrl,
      });
    }
    return rec;
  };

  // Seed initial live NASA evidence + 1 flagship series quickly on boot if empty
  setTimeout(async () => {
    const st = manager.getState();
    if (st.evidenceVault.length === 0) {
      await manager.harvest('NASA & Cosmos').catch(() => {});
    }
    if (st.seriesHistory.length === 0 && !busyGenerating) {
      busyGenerating = true;
      try {
        await runAutonomousCycle({ category: 'NASA & Cosmos', forcePublish: true });
      } catch {
        // ignore boot hiccup
      } finally {
        busyGenerating = false;
      }
    }
  }, 3500);

  // Continuous uninterrupted background daemon
  let lastRunMs = Date.now();
  setInterval(async () => {
    const cfg = manager.getState().config;
    if (!cfg.autoEnabled || busyGenerating) return;
    const waitMs = Math.max(45, cfg.intervalSec || 120) * 1000;
    if (Date.now() - lastRunMs < waitMs) return;

    lastRunMs = Date.now();
    busyGenerating = true;
    try {
      await runAutonomousCycle();
    } catch {
      // zero crash uninterrupted loop
    } finally {
      busyGenerating = false;
    }
  }, 8000);

  app.get('/api/omni-series/status', (_req: Request, res: Response) => {
    res.json({
      success: true,
      categories: ALL_OMNI_CATEGORIES,
      busyGenerating,
      ...manager.getState(),
    });
  });

  app.post('/api/omni-series/harvest', async (req: Request, res: Response) => {
    try {
      const cat = (req.body?.category || 'AUTO') as OmniSeriesCategory | 'AUTO';
      const fresh = await manager.harvest(cat);
      res.json({
        success: true,
        harvestedCount: fresh.length,
        fresh,
        evidenceVault: manager.getState().evidenceVault,
        lastHarvestAt: manager.getState().lastHarvestAt,
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error cosechando evidencias NASA' });
    }
  });

  app.post('/api/omni-series/generate', async (req: Request, res: Response) => {
    if (busyGenerating) {
      return res.status(409).json({ success: false, error: 'Hay una serie generándose ahora mismo; espera unos segundos.' });
    }
    busyGenerating = true;
    try {
      const category = (req.body?.category || 'AUTO') as OmniSeriesCategory | 'AUTO';
      const customTopic = String(req.body?.customTopic || '').trim();
      const series = await runAutonomousCycle({ category, customTopic, forcePublish: true });
      lastRunMs = Date.now();
      res.json({
        success: true,
        series,
        state: manager.getState(),
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error creando serie autónoma 10x' });
    } finally {
      busyGenerating = false;
    }
  });

  app.post('/api/omni-series/upgrade/:id', async (req: Request, res: Response) => {
    try {
      const upgraded = await manager.upgradeSeries10x(String(req.params.id));
      if (!upgraded) return res.status(404).json({ success: false, error: 'Serie no encontrada' });
      deps.publishToChannel(upgraded);
      res.json({
        success: true,
        series: upgraded,
        state: manager.getState(),
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error mejorando serie x10' });
    }
  });

  app.patch('/api/omni-series/config', (req: Request, res: Response) => {
    const config = manager.updateConfig(req.body || {});
    res.json({ success: true, config });
  });

  app.get('/api/omni-series/export/:id', (req: Request, res: Response) => {
    const series = manager.getSeriesById(String(req.params.id));
    if (!series) return res.status(404).json({ success: false, error: 'Serie no encontrada' });
    const format = String(req.query.format || 'txt').toLowerCase();
    const safeName = series.title.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 36) || 'SERIE_NASA_OMNI';

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}_BIBLIA_10X.json"`);
      return res.send(JSON.stringify(series, null, 2));
    }

    const txt = buildOmniSeriesBibleTxt(series);
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}_BIBLIA_10X.txt"`);
    return res.send(txt);
  });

  return manager;
}
