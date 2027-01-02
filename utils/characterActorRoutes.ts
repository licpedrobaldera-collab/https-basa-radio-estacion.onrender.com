import express, { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { CharacterActorManager } from './characterActorEngine';
import type { VocalSynthFn } from './multiAiOrchestrator';

export function mountCharacterActors(
  app: Express,
  deps: {
    rootDir: string;
    dataDir: string;
    generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
    synthesizeVocal: VocalSynthFn;
    injectIntoChannelSeries?: (seriesId: string, actor: any) => boolean;
  }
) {
  const manager = new CharacterActorManager(deps.dataDir, deps.rootDir);

  app.use(
    '/actor_media',
    (_req: Request, res: Response, next: express.NextFunction) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      next();
    },
    express.static(manager.getMediaDir(), { acceptRanges: true, maxAge: '1h' })
  );

  app.get('/api/actors/list', (_req: Request, res: Response) => {
    res.json({ success: true, actors: manager.getActors() });
  });

  app.post('/api/actors/create', async (req: Request, res: Response) => {
    try {
      const description = String(req.body?.description || '').trim();
      if (!description) {
        return res.status(400).json({ success: false, error: 'Describe el personaje con texto o voz.' });
      }
      const actor = await manager.createFromDescription({
        description,
        customName: req.body?.customName ? String(req.body.customName) : undefined,
        voiceName: req.body?.voiceName ? String(req.body.voiceName) : undefined,
        uploadedDataUrl: req.body?.uploadedDataUrl ? String(req.body.uploadedDataUrl) : undefined,
        uploadedFileName: req.body?.uploadedFileName ? String(req.body.uploadedFileName) : undefined,
        generateJsonWithGemini: deps.generateJsonWithGemini,
      });
      res.json({ success: true, actor, actors: manager.getActors() });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error creando personaje' });
    }
  });

  app.post('/api/actors/speak', async (req: Request, res: Response) => {
    try {
      const actorId = String(req.body?.actorId || '').trim();
      const line = String(req.body?.line || '').trim();
      const emotion = String(req.body?.emotion || '').trim();
      if (!actorId) return res.status(400).json({ success: false, error: 'Selecciona un personaje.' });
      const result = await manager.renderSpeakingSceneMp4({
        actorId,
        line,
        emotion,
        synthesizeVocal: deps.synthesizeVocal,
      });
      res.json({ success: true, ...result, actors: manager.getActors() });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error generando video parlante' });
    }
  });

  app.post('/api/actors/inject-series', (req: Request, res: Response) => {
    const actorId = String(req.body?.actorId || '').trim();
    const seriesId = String(req.body?.seriesId || '').trim();
    const actor = manager.getActors().find((a) => a.id === actorId);
    if (!actor) return res.status(404).json({ success: false, error: 'Personaje no encontrado.' });
    if (!seriesId) return res.status(400).json({ success: false, error: 'Elige una serie.' });

    // 1. Update radar JSON if present
    let updatedRadar = false;
    try {
      const radarPath = path.join(deps.dataDir, 'netflix_radar_basa.json');
      if (fs.existsSync(radarPath)) {
        const radar = JSON.parse(fs.readFileSync(radarPath, 'utf-8'));
        const s = (radar?.basaSeries || []).find((x: any) => x.id === seriesId || x.channelProdId === seriesId);
        if (s) {
          s.cast = Array.isArray(s.cast) ? s.cast : [];
          if (!s.cast.some((c: any) => c.name === actor.name)) {
            s.cast.push({ name: actor.name, role: actor.role, profile: `${actor.traits} — "${actor.catchphrase}"` });
          }
          if (Array.isArray(s.episodes) && s.episodes[0]?.scenes?.[0]?.dialogue) {
            const dl = s.episodes[0].scenes[0].dialogue;
            if (!dl.some((d: any) => d.speaker === actor.name)) {
              dl.push({ speaker: actor.name, emotion: 'real, natural', line: actor.catchphrase });
            }
          }
          fs.writeFileSync(radarPath, JSON.stringify(radar, null, 2), 'utf-8');
          updatedRadar = true;
        }
      }
    } catch {
      // ignore
    }

    const updatedChannel = deps.injectIntoChannelSeries ? deps.injectIntoChannelSeries(seriesId, actor) : false;
    manager.markInjectedSeries(actorId, seriesId);

    res.json({
      success: true,
      updatedRadar,
      updatedChannel,
      actors: manager.getActors(),
    });
  });

  app.delete('/api/actors/:id', (req: Request, res: Response) => {
    const ok = manager.deleteActor(String(req.params.id));
    res.json({ success: ok, actors: manager.getActors() });
  });

  return manager;
}
