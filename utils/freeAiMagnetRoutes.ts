import { Express, Request, Response } from 'express';
import { FreeAiMagnetManager, MagnetCapability } from './freeAiMagnetEngine';

const VALID_CAPS: MagnetCapability[] = [
  'LLM/Guión',
  'Video/Cine',
  'Audio/Música',
  'Imagen',
  'Voz/TTS',
  'VFX/3D',
  'Agente/Auto',
  'Datos/Tendencias',
];

export function mountFreeAiMagnet(app: Express, deps: { dataDir: string }) {
  const manager = new FreeAiMagnetManager(deps.dataDir);
  let busy = false;

  // Boot cycle: run online probe + free AI absorption cleanly without blocking server startup
  setTimeout(async () => {
    if (busy) return;
    busy = true;
    try {
      await manager.runOnlineProbesAndAutoHeal();
      if (manager.getState().discoveries.length === 0) {
        await manager.absorbFreeAiOnline();
      }
    } catch {
      // resilient boot
    } finally {
      busy = false;
    }
  }, 6000);

  // Autonomous self-healing & free AI sponge loop
  let lastRunMs = Date.now();
  setInterval(async () => {
    const cfg = manager.getState().config;
    if ((!cfg.autoAbsorbEnabled && !cfg.autoHealEnabled) || busy) return;
    if (Date.now() - lastRunMs < Math.max(90, cfg.intervalSec) * 1000) return;

    lastRunMs = Date.now();
    busy = true;
    try {
      if (cfg.autoHealEnabled) await manager.runOnlineProbesAndAutoHeal();
      if (cfg.autoAbsorbEnabled) await manager.absorbFreeAiOnline();
    } catch {
      // resilient daemon
    } finally {
      busy = false;
    }
  }, 15000);

  app.get('/api/free-ai-magnet/status', (_req: Request, res: Response) => {
    res.json({
      success: true,
      busy,
      ...manager.getState(),
    });
  });

  app.post('/api/free-ai-magnet/absorb', async (_req: Request, res: Response) => {
    if (busy) return res.status(409).json({ success: false, error: 'El Imán IA ya está escaneando y absorbiendo fuentes.' });
    busy = true;
    try {
      const result = await manager.absorbFreeAiOnline();
      lastRunMs = Date.now();
      res.json({ success: true, result, state: manager.getState() });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error absorbiendo fuentes IA gratis' });
    } finally {
      busy = false;
    }
  });

  app.post('/api/free-ai-magnet/test-online', async (_req: Request, res: Response) => {
    if (busy) return res.status(409).json({ success: false, error: 'Hay una prueba online en curso.' });
    busy = true;
    try {
      const result = await manager.runOnlineProbesAndAutoHeal();
      lastRunMs = Date.now();
      res.json({ success: true, result, state: manager.getState() });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error ejecutando pruebas online' });
    } finally {
      busy = false;
    }
  });

  app.post('/api/free-ai-magnet/create-engine', (req: Request, res: Response) => {
    const name = String(req.body?.name || '').trim();
    const rawCap = String(req.body?.capability || 'Agente/Auto');
    const capability: MagnetCapability = VALID_CAPS.includes(rawCap as MagnetCapability)
      ? (rawCap as MagnetCapability)
      : 'Agente/Auto';
    const goal = String(req.body?.goal || '').trim();
    if (!name) return res.status(400).json({ success: false, error: 'Escribe el nombre del motor.' });
    const engine = manager.createCustomEngineManual({ name, capability, goal });
    res.json({ success: true, engine, state: manager.getState() });
  });

  app.get('/api/free-ai-magnet/best', (req: Request, res: Response) => {
    const rawCap = String(req.query.capability || 'LLM/Guión');
    const capability: MagnetCapability = VALID_CAPS.includes(rawCap as MagnetCapability)
      ? (rawCap as MagnetCapability)
      : 'LLM/Guión';
    res.json({ success: true, ...manager.getBestProviderFor(capability) });
  });

  app.patch('/api/free-ai-magnet/config', (req: Request, res: Response) => {
    const config = manager.updateConfig(req.body || {});
    res.json({ success: true, config, state: manager.getState() });
  });

  return manager;
}
