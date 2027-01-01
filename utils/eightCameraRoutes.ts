import express, { Express, Request, Response } from 'express';
import {
  EIGHT_CAMERA_RIGS,
  EightCameraDirectorManager,
  EightCamProductionRecord,
} from './eightCameraDirector';
import type { CinemaMood } from './epicOrchestraEngine';
import type { VocalSynthFn } from './multiAiOrchestrator';

export interface EightCameraRoutesDeps {
  rootDir: string;
  dataDir: string;
  generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
  synthesizeVocal: VocalSynthFn;
  publishToChannel?: (rec: EightCamProductionRecord) => void;
}

const VALID_MOODS: CinemaMood[] = [
  'epic_action',
  'suspense_tension',
  'emotional_drama',
  'scifi_mystery',
  'caribbean_warmth',
  'climax_finale',
];

export function mountEightCameraStudio(app: Express, deps: EightCameraRoutesDeps) {
  const manager = new EightCameraDirectorManager(deps.dataDir, deps.rootDir);

  app.use(
    '/eight_cam_media',
    (_req: Request, res: Response, next: express.NextFunction) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      next();
    },
    express.static(manager.getMediaDir(), { acceptRanges: true, maxAge: '1h' })
  );

  let busy = false;

  app.get('/api/eight-cam/status', (_req: Request, res: Response) => {
    res.json({
      success: true,
      busy,
      rigs: EIGHT_CAMERA_RIGS,
      productions: manager.getRecords(),
    });
  });

  app.post('/api/eight-cam/produce', async (req: Request, res: Response) => {
    if (busy) {
      return res.status(409).json({
        success: false,
        error: 'El director 8-Cámaras está renderizando una escena ahora mismo.',
      });
    }
    busy = true;
    try {
      const premise = String(req.body?.premise || '').trim();
      if (!premise) {
        return res.status(400).json({ success: false, error: 'Escribe la idea o escena narrada que quieres crear.' });
      }
      const trendRef = String(req.body?.trendRef || '').trim();
      const genre = String(req.body?.genre || 'Thriller / Ciencia-Ficción').trim();
      const rawMood = String(req.body?.mood || 'epic_action');
      const mood: CinemaMood = VALID_MOODS.includes(rawMood as CinemaMood)
        ? (rawMood as CinemaMood)
        : 'epic_action';
      const durationSec = Math.max(24, Math.min(64, Math.round(Number(req.body?.durationSec) || 32)));
      const masterProfile: 'streaming' | 'netflix_qc' =
        req.body?.masterProfile === 'netflix_qc' ? 'netflix_qc' : 'streaming';
      const autoPublish = Boolean(req.body?.autoPublish);

      const rec = await manager.produceEightCameraScene({
        premise,
        trendRef,
        genre,
        mood,
        durationSec,
        masterProfile,
        generateJsonWithGemini: deps.generateJsonWithGemini,
        synthesizeVocal: deps.synthesizeVocal,
      });

      if (autoPublish && deps.publishToChannel && rec.videoUrl) {
        deps.publishToChannel(rec);
        manager.markPublished(rec.id);
        rec.publishedToChannel = true;
      }

      res.json({
        success: true,
        production: rec,
        productions: manager.getRecords(),
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error generando escena 8-Cámaras' });
    } finally {
      busy = false;
    }
  });

  return manager;
}
