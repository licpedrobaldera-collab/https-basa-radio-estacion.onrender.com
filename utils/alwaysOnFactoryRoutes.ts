import { Express, Request, Response } from 'express';
import {
  AlwaysOnFactory247Manager,
  Factory247Hooks,
} from './alwaysOnFactory247';

export function mountAlwaysOnFactory247(app: Express, deps: { dataDir: string; hooks: Factory247Hooks }) {
  const manager = new AlwaysOnFactory247Manager(deps.dataDir, deps.hooks);

  // Server-side 24/7 heartbeat loop (independent of user phone or browser!)
  let lastAutoMs = Date.now();
  setInterval(async () => {
    const st = manager.getState();
    if (!st.config.enabled || manager.isBusy()) return;
    if (Date.now() - lastAutoMs < Math.max(120, st.config.intervalSec) * 1000) return;
    lastAutoMs = Date.now();
    await manager.runNextCycle().catch(() => {});
  }, 20_000);

  app.get('/api/factory-247/status', (_req: Request, res: Response) => {
    res.json({
      success: true,
      busy: manager.isBusy(),
      ...manager.getState(),
    });
  });

  app.post('/api/factory-247/run-now', async (req: Request, res: Response) => {
    const rawKind = req.body?.kind;
    const kind =
      rawKind === 'serie_10x' || rawKind === 'pelicula_8cam' || rawKind === 'magnet_heal'
        ? rawKind
        : undefined;
    const result = await manager.runNextCycle(kind);
    lastAutoMs = Date.now();
    res.json({
      success: true,
      result,
      busy: manager.isBusy(),
      state: manager.getState(),
    });
  });

  app.post('/api/factory-247/refresh-ranking', (_req: Request, res: Response) => {
    const ranking = manager.refreshRanking();
    res.json({
      success: true,
      ranking,
      state: manager.getState(),
    });
  });

  app.patch('/api/factory-247/config', (req: Request, res: Response) => {
    const config = manager.updateConfig(req.body || {});
    res.json({
      success: true,
      config,
      state: manager.getState(),
    });
  });

  return manager;
}
