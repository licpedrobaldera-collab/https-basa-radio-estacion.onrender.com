import { Express, Request, Response } from 'express';
import fs from 'node:fs';
import { Episode45mManager } from './episode45mEngine';
import type { VocalSynthFn } from './multiAiOrchestrator';

export function mountEpisode45m(
  app: Express,
  deps: {
    rootDir: string;
    dataDir: string;
    generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
    synthesizeVocal: VocalSynthFn;
  }
) {
  const manager = new Episode45mManager(deps.dataDir, deps.rootDir);

  app.get('/api/episode45m/list', (_req: Request, res: Response) => {
    res.json({ success: true, episodes: manager.listEpisodes() });
  });

  app.get('/api/episode45m/latest', (_req: Request, res: Response) => {
    const ep = manager.getLatestEpisode();
    if (!ep) return res.status(404).json({ success: false, error: 'Aún no hay capítulo de 45 minutos generado.' });
    res.json({ success: true, episode: ep });
  });

  app.get('/api/episode45m/season/:seriesId', (req: Request, res: Response) => {
    const overview = manager.getSeasonOverview(String(req.params.seriesId));
    res.json({ success: true, season: overview });
  });

  app.post('/api/episode45m/generate-season', async (req: Request, res: Response) => {
    try {
      const seriesId = req.body?.seriesId ? String(req.body.seriesId).trim() : undefined;
      const maxEpisodes = req.body?.maxEpisodes ? Number(req.body.maxEpisodes) : undefined;
      const result = await manager.generateFullSeasonOnline({
        seriesId,
        maxEpisodes,
        generateJsonWithGemini: deps.generateJsonWithGemini,
      });
      res.json({ success: true, ...result });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error preparando la temporada completa online.' });
    }
  });

  app.get('/api/episode45m/tts', async (req: Request, res: Response) => {
    try {
      const seriesId = String(req.query.seriesId || '').trim();
      const episodeNumber = parseInt(String(req.query.ep || '1'), 10);
      const actNumber = parseInt(String(req.query.act || '1'), 10);
      const lineIndex = parseInt(String(req.query.line || '0'), 10);
      if (!seriesId || !Number.isFinite(actNumber) || !Number.isFinite(lineIndex)) {
        return res.status(400).json({ success: false, error: 'Parámetros TTS inválidos.' });
      }
      const mp3Path = await manager.getOrSynthesizeLineAudio({
        seriesId,
        episodeNumber: Number.isFinite(episodeNumber) ? episodeNumber : 1,
        actNumber,
        lineIndex,
        synthesizeVocal: deps.synthesizeVocal,
      });
      if (!mp3Path || !fs.existsSync(mp3Path)) {
        return res.status(404).json({ success: false, error: 'Audio de voz no disponible en este instante.' });
      }
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.sendFile(mp3Path);
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error generando voz del capítulo.' });
    }
  });

  app.get('/api/episode45m/screenplay/:seriesId', (req: Request, res: Response) => {
    const epNum = parseInt(String(req.query.ep || '1'), 10);
    const ep = manager.getEpisode(String(req.params.seriesId), Number.isFinite(epNum) ? epNum : 1);
    if (!ep) return res.status(404).send('Capítulo de 45 minutos no encontrado.');
    const format = String(req.query.format || 'txt').toLowerCase();
    const safeTitle = ep.seriesTitle.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 40);
    if (format === 'srt') {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}_Cap${ep.episodeNumber}_45min.srt"`);
      return res.send(manager.buildSrt(ep));
    }
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}_Cap${ep.episodeNumber}_45min_Guion.txt"`);
    res.send(manager.buildScreenplayTxt(ep));
  });

  app.post('/api/episode45m/generate', async (req: Request, res: Response) => {
    try {
      const seriesId = req.body?.seriesId ? String(req.body.seriesId).trim() : undefined;
      const episodeNumber = req.body?.episodeNumber ? Number(req.body.episodeNumber) : 1;
      const force = Boolean(req.body?.force);
      const episode = await manager.generateEpisodeFull45m({
        seriesId,
        episodeNumber,
        force,
        generateJsonWithGemini: deps.generateJsonWithGemini,
      });
      res.json({ success: true, episode });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error generando el capítulo de 45 minutos.' });
    }
  });

  app.get('/api/episode45m/:seriesId', (req: Request, res: Response) => {
    const epNum = parseInt(String(req.query.ep || '1'), 10);
    const ep = manager.getEpisode(String(req.params.seriesId), Number.isFinite(epNum) ? epNum : 1);
    if (!ep) return res.status(404).json({ success: false, error: 'Capítulo de 45 minutos no encontrado aún.' });
    res.json({ success: true, episode: ep });
  });

  return manager;
}
