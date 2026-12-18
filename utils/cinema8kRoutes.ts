import express, { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {
  Cinema8kDatabase,
  CinemaCharacterRow,
  CinemaFormat,
  CinemaSceneRow,
  StudioAssignment,
} from './cinema8kDb';
import {
  assembleProjectTimelineMp4,
  buildProjectScriptTxt,
  buildProjectSrt,
  generateStoryboardFramePng,
  getConfiguredConnectors,
  renderSceneClipMp4,
  VideoConnectorId,
  VocalSynthCallback,
} from './cinema8kRenderer';
import {
  BroadcastOperationMode,
  DualBroadcastController,
} from './dualBroadcastEngine';
import { buildZipBuffer, ZipEntryInput } from './zipBuilder';

export interface Cinema8kDeps {
  rootDir: string;
  dataDir: string;
  generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
  generateTextWithPollinations: (prompt: string, timeoutMs?: number) => Promise<string | null>;
  synthesizeVocal: VocalSynthCallback;
}

const CATALOGS = {
  formats: ['Película', 'Serie', 'Telenovela', 'Muñequitos 2D/3D/Anime'] as CinemaFormat[],
  styles: [
    'Cine Fotorrealista IMAX 70mm',
    'Pixar / Disney 3D Ultra HD',
    'Anime Cinematográfico Makoto Style',
    'Cartoon Clásico 2D Premium',
    'Telenovela Dramática Estelar 4K',
    'Cine Noir Alto Contraste',
  ],
  lenses: [
    '24mm Gran Angular IMAX',
    '35mm Anamórfico',
    '50mm Cine Prime',
    '85mm Retrato Bokeh',
    '100mm Macro Teleobjetivo',
  ],
  cameraMoves: [
    'Travelling Frontal',
    'Dolly In Lento',
    'Drone 360 Aéreo',
    'Panorámica Cinematográfica',
    'Orbit 180 Tensión',
    'Plano Fijo Maestro',
  ],
  luts: [
    'Hollywood Teal & Gold',
    'Noir Dramático',
    'Anime Vibrante',
    'Telenovela Cálida',
    'Natural IMAX 70mm',
  ],
  musicMoods: [
    'Orquesta Sinfónica Épica',
    'Tensión Cuerdas & Sub-Bass',
    'Aventura Animada Vibrante',
    'Bolero / Piano Emotivo',
    'Dembow / Urbano Cinematográfico',
  ],
  languages: [
    { code: 'es', label: 'Español (Latino / RD)' },
    { code: 'en', label: 'English (Hollywood)' },
    { code: 'fr', label: 'Français (Cinéma)' },
    { code: 'pt', label: 'Português (Brasil)' },
    { code: 'it', label: 'Italiano' },
    { code: 'ja', label: '日本語 (Anime)' },
  ],
};

function buildDeterministicShowrunnerPlan(params: {
  title: string;
  idea: string;
  formatType: CinemaFormat;
  visualStyle: string;
  chapters: number;
  shotsPerChapter: number;
}) {
  const { title, idea, formatType, visualStyle, chapters, shotsPerChapter } = params;
  const isAnim = formatType.includes('Muñequitos') || visualStyle.toLowerCase().includes('pixar') || visualStyle.toLowerCase().includes('anime');
  const isNovela = formatType === 'Telenovela';

  const characters: Partial<CinemaCharacterRow>[] = isAnim
    ? [
        {
          name: 'Leo Quisqueya',
          role: 'Protagonista Héroe',
          appearance: 'Joven inventor caribeño de ojos expresivos, chaqueta neón azul y sonrisa valiente',
          wardrobe: 'Chaqueta cian luminosa con insignia dorada BASA y botas tecnológicas',
          voiceProfile: 'Voz Juvenil Energética',
          seedLock: 884210,
          refImagePath: '/src/assets/images/poster_el_forense_film_1796523355870.jpg',
        },
        {
          name: 'Maya Estrella',
          role: 'Coprotagonista Estratega',
          appearance: 'Chica ágil con cabello rizado brillante y visor holográfico dorado',
          wardrobe: 'Traje futurista blanco y dorado estilo estudio animación',
          voiceProfile: 'Voz Femenina Dinámica',
          seedLock: 884229,
          refImagePath: '/src/assets/images/basa_studio_console_1794460217001.jpg',
        },
        {
          name: 'Maestro Drum',
          role: 'Mentor Musical Mágico',
          appearance: 'Sabio productor con gafas doradas y consola flotante de luz',
          wardrobe: 'Abrigo clásico de maestro con detalles luminosos',
          voiceProfile: 'Voz Sabia Profunda',
          seedLock: 884245,
          refImagePath: '/src/assets/images/cover_dembow_navidad_album_1796523356111.jpg',
        },
      ]
    : [
        {
          name: 'Lic. Alejandro Baldera',
          role: isNovela ? 'Galán / Heredero Visionario' : 'Protagonista / El Forense Sonoro',
          appearance: 'Hombre caribeño de porte elegante, mirada penetrante, barba perfilada',
          wardrobe: 'Saco negro de corte cinematográfico y camisa satinada dorada',
          voiceProfile: 'Barítono Cinematográfico',
          seedLock: 777101,
          refImagePath: '/src/assets/images/poster_el_forense_film_1796523355870.jpg',
        },
        {
          name: 'Valeria Mendoza',
          role: isNovela ? 'Protagonista Determinada' : 'Directora de Fotografía / Aliada',
          appearance: 'Mujer carismática de cabello ondulado oscuro y expresión intensa',
          wardrobe: 'Vestido elegante esmeralda con iluminación dorada lateral',
          voiceProfile: 'Soprano Dramática',
          seedLock: 777202,
          refImagePath: '/src/assets/images/cover_los_frailes_cine_1796523364222.jpg',
        },
        {
          name: 'Don Victoriano',
          role: 'Antagonista / Rival de Imperio',
          appearance: 'Ejecutivo veterano de mirada fría con traje gris antracita',
          wardrobe: 'Traje oscuro de alta costura y reloj dorado',
          voiceProfile: 'Voz Grave Autoritaria',
          seedLock: 777303,
          refImagePath: '/src/assets/images/basa_studio_console_1794460217001.jpg',
        },
      ];

  const scenes: Partial<CinemaSceneRow>[] = [];
  const totalChapters = Math.max(1, Math.min(4, chapters));
  const perChapter = Math.max(2, Math.min(6, shotsPerChapter));

  const lensPool = CATALOGS.lenses;
  const movePool = CATALOGS.cameraMoves;
  const moodPool = CATALOGS.musicMoods;

  let orderCounter = 1;
  for (let ch = 1; ch <= totalChapters; ch++) {
    for (let s = 1; s <= perChapter; s++) {
      const char = characters[(s - 1) % characters.length];
      const actLabel =
        s === 1
          ? 'Establecimiento Aéreo'
          : s === perChapter
          ? 'Clímax y Giro Dramático'
          : 'Confrontación y Desarrollo';

      const dialogueLine =
        s === 1
          ? `Todo comenzó con una señal en ${title}: ${idea.slice(0, 75)}.`
          : s === perChapter
          ? `¡Nada detendrá la transmisión 8K de BASA! El mundo nos está viendo ahora.`
          : `Mantén las cámaras listas y la señal sincronizada; este capítulo cambia la historia.`;

      scenes.push({
        chapterNum: ch,
        shotOrder: orderCounter++,
        title: `Cap ${ch} · ${actLabel} #${s}`,
        location:
          ch === 1
            ? 'Estudio BASA Internacional · Horizonte Nocturno'
            : 'Salón Dorado de Gala / Calle Principal',
        cameraLens: lensPool[(ch + s) % lensPool.length],
        cameraMove: movePool[(ch + s) % movePool.length],
        lighting: s === perChapter ? 'Contraluz Dorado + Neón Cian 8K' : 'Hora Dorada Volumétrica',
        environmentFx: isAnim
          ? 'Partículas de luz mágica flotando, color vibrante'
          : 'Lluvia ligera sobre asfalto, reflejos anamórficos',
        dialogue: dialogueLine,
        speakerName: char.name || 'Protagonista',
        vocalEmotion: s === perChapter ? 'Épica Triunfal' : 'Dramática Intensa',
        visualPrompt: `${visualStyle}, ${lensPool[(ch + s) % lensPool.length]}, ${char.name} (${char.appearance}), ${idea}, ultra detailed 8K film frame`,
        musicMood: isAnim ? 'Aventura Animada Vibrante' : moodPool[(ch + s) % moodPool.length],
        foleyFx: isAnim ? 'Destellos mágicos + viento suave' : 'Lluvia ambiental + pasos en estudio',
        durationSec: 4,
        status: 'Pendiente',
      });
    }
  }

  return {
    synopsis: `${formatType} original en ${visualStyle}: "${idea}". Producida en tiempo real por BASA HOLLYWOOD ULTRA 8K STUDIO bajo la dirección de Lic. Pedro Baldera.`,
    bible: {
      arcThreeActs: 'Acto I: Detonante en el estudio · Acto II: Conflicto internacional y traición · Acto III: Transmisión triunfal 8K.',
      colorScript: isAnim ? 'Paleta Pixar Vibrante Cian-Oro' : 'Teal & Gold IMAX 70mm',
      targetFormat: formatType,
    },
    characters,
    scenes,
  };
}

export function mountCinema8kStudio(app: Express, deps: Cinema8kDeps) {
  const cinemaDb = new Cinema8kDatabase(deps.dataDir);
  const dualBroadcast = new DualBroadcastController(deps.dataDir);

  // Seed initial Studio B flagship 8K production if empty
  if (cinemaDb.listProjects().length === 0) {
    const seeded = cinemaDb.createProject({
      title: 'EL FORENSE: CÓDIGO EN 8K',
      studioLine: 'B',
      formatType: 'Película',
      visualStyle: 'Cine Fotorrealista IMAX 70mm',
      aspectRatio: '16:9',
      targetResolution: '8K UHD (7680x4320)',
      fps: 24,
      synopsis:
        'Superproducción cinematográfica de acción y música en Santo Domingo: el estudio dual de BASA Audio Visión Internacional transmite sin cortes mientras revela una trama global.',
      dubbingLanguage: 'es',
      lutProfile: 'Hollywood Teal & Gold',
    });
    const plan = buildDeterministicShowrunnerPlan({
      title: seeded.title,
      idea: seeded.synopsis,
      formatType: 'Película',
      visualStyle: seeded.visualStyle,
      chapters: 1,
      shotsPerChapter: 4,
    });
    cinemaDb.updateProject(seeded.id, { bible: plan.bible });
    cinemaDb.replaceProjectCastAndScenes(seeded.id, plan.characters, plan.scenes);
  }

  // Static media endpoint for Cinema 8K storyboards & clips (COEP compatible)
  const corpCrossOrigin = (_req: Request, res: Response, next: express.NextFunction) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    next();
  };
  app.use('/cinema8k_media', corpCrossOrigin, express.static(cinemaDb.getMediaDir(), { acceptRanges: true, maxAge: '1h' }));

  // 1. Bootstrap Cinema 8K + Dual Broadcast
  app.get('/api/cinema8k/bootstrap', (req: Request, res: Response) => {
    const projects = cinemaDb.listProjects();
    const requestedId = Number(req.query.projectId) || projects[0]?.id;
    const activeProjectDetails = requestedId ? cinemaDb.getProjectDetails(requestedId) : null;
    res.json({
      success: true,
      projects,
      activeProjectDetails,
      broadcast: dualBroadcast.getSnapshot(),
      connectors: getConfiguredConnectors(),
      catalogs: CATALOGS,
    });
  });

  // 2. Project CRUD
  app.post('/api/cinema8k/projects', (req: Request, res: Response) => {
    try {
      const created = cinemaDb.createProject(req.body || {});
      const details = cinemaDb.getProjectDetails(created.id);
      res.json({ success: true, project: created, details });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error creando proyecto' });
    }
  });

  app.get('/api/cinema8k/projects/:id', (req: Request, res: Response) => {
    const details = cinemaDb.getProjectDetails(Number(req.params.id));
    if (!details) return res.status(404).json({ success: false, error: 'Proyecto no encontrado' });
    res.json({ success: true, ...details });
  });

  app.patch('/api/cinema8k/projects/:id', (req: Request, res: Response) => {
    const updated = cinemaDb.updateProject(Number(req.params.id), req.body || {});
    if (!updated) return res.status(404).json({ success: false, error: 'Proyecto no encontrado' });
    res.json({ success: true, details: cinemaDb.getProjectDetails(updated.id) });
  });

  app.delete('/api/cinema8k/projects/:id', (req: Request, res: Response) => {
    cinemaDb.deleteProject(Number(req.params.id));
    res.json({ success: true, projects: cinemaDb.listProjects() });
  });

  // 3. AI Showrunner & Screenwriter (Película, Serie, Telenovela, Muñequitos)
  app.post('/api/cinema8k/projects/:id/generate-script', async (req: Request, res: Response) => {
    try {
      const projectId = Number(req.params.id);
      const details = cinemaDb.getProjectDetails(projectId);
      if (!details) return res.status(404).json({ success: false, error: 'Proyecto no encontrado' });

      const idea = String(req.body?.idea || details.project.synopsis || 'Épica historia musical y cinematográfica en 8K');
      const formatType = (req.body?.formatType || details.project.formatType || 'Película') as CinemaFormat;
      const visualStyle = String(req.body?.visualStyle || details.project.visualStyle || 'Cine Fotorrealista IMAX 70mm');
      const chapters = Math.max(1, Math.min(4, Number(req.body?.chapters || 1)));
      const shotsPerChapter = Math.max(2, Math.min(6, Number(req.body?.shotsPerChapter || 4)));

      const aiPrompt = `Eres Showrunner y Director Técnico de Hollywood (Nivel IMAX 8K / Pixar / Disney).
Genera una Biblia de Producción completa en JSON para:
Título: "${details.project.title}"
Formato: "${formatType}"
Estilo Visual: "${visualStyle}"
Premisa: "${idea}"
Capítulos: ${chapters}, Tomas por capítulo: ${shotsPerChapter}.

Responde SOLO JSON válido:
{
  "synopsis": "Sinopsis cinematográfica atrapante",
  "arcThreeActs": "Resumen Acto I, II, III",
  "characters": [
    { "name": "Nombre", "role": "Protagonista|Antagonista|Mentor", "appearance": "Rasgos físicos fijos", "wardrobe": "Vestuario fijo", "voiceProfile": "Barítono|Soprano|Juvenil", "seedLock": 777101 }
  ],
  "scenes": [
    {
      "chapterNum": 1,
      "shotOrder": 1,
      "title": "Título del plano",
      "location": "Locación",
      "cameraLens": "35mm Anamórfico",
      "cameraMove": "Travelling Frontal",
      "lighting": "Hora Dorada Volumétrica",
      "environmentFx": "Atmósfera",
      "speakerName": "Nombre del personaje",
      "vocalEmotion": "Épica",
      "dialogue": "Diálogo corto impactante",
      "visualPrompt": "Detailed English cinematic visual prompt for AI video",
      "musicMood": "Orquesta Sinfónica Épica",
      "foleyFx": "Sonido ambiente",
      "durationSec": 4
    }
  ]
}`;

      let plan: any = await deps.generateJsonWithGemini(aiPrompt, 9500);
      if (!plan || !Array.isArray(plan.scenes) || plan.scenes.length === 0) {
        plan = buildDeterministicShowrunnerPlan({
          title: details.project.title,
          idea,
          formatType,
          visualStyle,
          chapters,
          shotsPerChapter,
        });
      }

      cinemaDb.updateProject(projectId, {
        formatType,
        visualStyle,
        synopsis: String(plan.synopsis || idea),
        bible: { arcThreeActs: plan.arcThreeActs || '', targetFormat: formatType, visualStyle },
      });

      const fallbackChars = buildDeterministicShowrunnerPlan({
        title: details.project.title,
        idea,
        formatType,
        visualStyle,
        chapters,
        shotsPerChapter,
      }).characters;

      const charsToSave = Array.isArray(plan.characters) && plan.characters.length > 0 ? plan.characters : fallbackChars;
      cinemaDb.replaceProjectCastAndScenes(projectId, charsToSave, plan.scenes);

      // Generate storyboard frames immediately for instant visual preview
      const updatedDetails = cinemaDb.getProjectDetails(projectId)!;
      for (const sc of updatedDetails.scenes) {
        const speaker = updatedDetails.characters.find(
          (c) => c.name.toLowerCase() === sc.speakerName.toLowerCase()
        ) || updatedDetails.characters[0];
        const sbUrl = await generateStoryboardFramePng({
          rootDir: deps.rootDir,
          mediaDir: cinemaDb.getMediaDir(),
          project: updatedDetails.project,
          scene: sc,
          speakerChar: speaker,
        });
        cinemaDb.updateScene(sc.id, { storyboardPath: sbUrl });
      }
      cinemaDb.pruneCinemaMedia(10);

      res.json({
        success: true,
        details: cinemaDb.getProjectDetails(projectId),
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Error generando guion AI' });
    }
  });

  // 4. Characters CRUD + Photo/Drawing Upload
  app.post('/api/cinema8k/projects/:id/characters', (req: Request, res: Response) => {
    const projectId = Number(req.params.id);
    const char = cinemaDb.addCharacter(projectId, req.body || {});
    res.json({ success: true, character: char, details: cinemaDb.getProjectDetails(projectId) });
  });

  app.patch('/api/cinema8k/characters/:charId', (req: Request, res: Response) => {
    const updated = cinemaDb.updateCharacter(Number(req.params.charId), req.body || {});
    if (!updated) return res.status(404).json({ success: false, error: 'Personaje no encontrado' });
    res.json({ success: true, character: updated, details: cinemaDb.getProjectDetails(updated.projectId) });
  });

  app.delete('/api/cinema8k/characters/:charId', (req: Request, res: Response) => {
    cinemaDb.deleteCharacter(Number(req.params.charId));
    res.json({ success: true });
  });

  app.post('/api/cinema8k/characters/:charId/reference', (req: Request, res: Response) => {
    try {
      const charId = Number(req.params.charId);
      const dataUrl = String(req.body?.imageDataUrl || '');
      const match = dataUrl.match(/^data:image\/(png|jpe?g|webp);base64,(.+)$/i);
      if (!match) {
        return res.status(400).json({ success: false, error: 'Imagen base64 inválida (PNG/JPG/WEBP)' });
      }
      const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
      const fname = `char_${charId}_${Date.now()}.${ext}`;
      const diskPath = path.join(cinemaDb.getMediaDir(), fname);
      fs.writeFileSync(diskPath, Buffer.from(match[2], 'base64'));
      const updated = cinemaDb.updateCharacter(charId, { refImagePath: `/cinema8k_media/${fname}` });
      cinemaDb.pruneCinemaMedia(10);
      res.json({ success: true, character: updated });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error guardando referencia' });
    }
  });

  // 5. Scenes CRUD + Storyboard + Render Single/All (pushes Live to Dual Broadcast!)
  app.post('/api/cinema8k/projects/:id/scenes', (req: Request, res: Response) => {
    const projectId = Number(req.params.id);
    const scene = cinemaDb.addScene(projectId, req.body || {});
    res.json({ success: true, scene, details: cinemaDb.getProjectDetails(projectId) });
  });

  app.patch('/api/cinema8k/scenes/:sceneId', (req: Request, res: Response) => {
    const updated = cinemaDb.updateScene(Number(req.params.sceneId), req.body || {});
    if (!updated) return res.status(404).json({ success: false, error: 'Toma no encontrada' });
    res.json({ success: true, scene: updated, details: cinemaDb.getProjectDetails(updated.projectId) });
  });

  app.delete('/api/cinema8k/scenes/:sceneId', (req: Request, res: Response) => {
    cinemaDb.deleteScene(Number(req.params.sceneId));
    res.json({ success: true });
  });

  app.post('/api/cinema8k/scenes/:sceneId/storyboard', async (req: Request, res: Response) => {
    try {
      const scene = cinemaDb.getScene(Number(req.params.sceneId));
      if (!scene) return res.status(404).json({ success: false, error: 'Toma no encontrada' });
      const details = cinemaDb.getProjectDetails(scene.projectId)!;
      const speaker =
        details.characters.find((c) => c.name.toLowerCase() === scene.speakerName.toLowerCase()) ||
        details.characters[0];

      const storyboardUrl = await generateStoryboardFramePng({
        rootDir: deps.rootDir,
        mediaDir: cinemaDb.getMediaDir(),
        project: details.project,
        scene,
        speakerChar: speaker,
      });
      const updated = cinemaDb.updateScene(scene.id, { storyboardPath: storyboardUrl });
      cinemaDb.pruneCinemaMedia(10);
      res.json({ success: true, scene: updated, storyboardUrl });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error generando storyboard' });
    }
  });

  app.post('/api/cinema8k/scenes/:sceneId/render', async (req: Request, res: Response) => {
    const sceneId = Number(req.params.sceneId);
    const scene = cinemaDb.getScene(sceneId);
    if (!scene) return res.status(404).json({ success: false, error: 'Toma no encontrada' });

    const details = cinemaDb.getProjectDetails(scene.projectId)!;
    const lineId: StudioAssignment = details.project.studioLine;
    const connector = (req.body?.connector || 'builtin_8k') as VideoConnectorId;

    try {
      cinemaDb.updateScene(sceneId, { status: 'Grabando' });
      dualBroadcast.updateLineState(lineId, {
        isRecording: true,
        currentTitle: `${details.project.title} · ${scene.title}`,
        currentFormat: `${details.project.formatType} (${details.project.targetResolution})`,
      });

      const speaker =
        details.characters.find((c) => c.name.toLowerCase() === scene.speakerName.toLowerCase()) ||
        details.characters[0];

      const rendered = await renderSceneClipMp4({
        rootDir: deps.rootDir,
        mediaDir: cinemaDb.getMediaDir(),
        project: details.project,
        scene,
        speakerChar: speaker,
        connector,
        synthesizeVocal: deps.synthesizeVocal,
      });

      const updatedScene = cinemaDb.updateScene(sceneId, {
        storyboardPath: rendered.storyboardUrl,
        clipPath: rendered.clipUrl,
        audioPath: rendered.audioUrl,
        status: 'Renderizado',
      });
      cinemaDb.pruneCinemaMedia(10);

      // Push live rendered scene immediately onto On-Air Dual Broadcast while studio keeps recording!
      const broadcastSnapshot = dualBroadcast.pushToAirWhileRecording({
        lineId,
        title: `${details.project.title} — ${scene.title}`,
        format: `${details.project.formatType} · ${details.project.lutProfile}`,
        mediaUrl: rendered.clipUrl,
        mediaType: 'video',
        posterUrl: rendered.storyboardUrl,
        queueCount: details.scenes.length,
      });

      res.json({
        success: true,
        scene: updatedScene,
        engineUsed: rendered.engineUsed,
        broadcast: broadcastSnapshot,
        details: cinemaDb.getProjectDetails(scene.projectId),
      });
    } catch (e: any) {
      cinemaDb.updateScene(sceneId, { status: 'Error' });
      res.status(500).json({ success: false, error: e?.message || 'Error renderizando toma' });
    }
  });

  app.post('/api/cinema8k/projects/:id/render-all', async (req: Request, res: Response) => {
    try {
      const projectId = Number(req.params.id);
      const details = cinemaDb.getProjectDetails(projectId);
      if (!details) return res.status(404).json({ success: false, error: 'Proyecto no encontrado' });

      const connector = (req.body?.connector || 'builtin_8k') as VideoConnectorId;
      const renderedCount = [];

      for (const sc of details.scenes) {
        cinemaDb.updateScene(sc.id, { status: 'Grabando' });
        const speaker =
          details.characters.find((c) => c.name.toLowerCase() === sc.speakerName.toLowerCase()) ||
          details.characters[0];

        const rendered = await renderSceneClipMp4({
          rootDir: deps.rootDir,
          mediaDir: cinemaDb.getMediaDir(),
          project: details.project,
          scene: sc,
          speakerChar: speaker,
          connector,
          synthesizeVocal: deps.synthesizeVocal,
        });

        cinemaDb.updateScene(sc.id, {
          storyboardPath: rendered.storyboardUrl,
          clipPath: rendered.clipUrl,
          audioPath: rendered.audioUrl,
          status: 'Renderizado',
        });
        renderedCount.push(sc.id);

        dualBroadcast.pushToAirWhileRecording({
          lineId: details.project.studioLine,
          title: `${details.project.title} — ${sc.title}`,
          format: `${details.project.formatType} · ${details.project.targetResolution}`,
          mediaUrl: rendered.clipUrl,
          mediaType: 'video',
          posterUrl: rendered.storyboardUrl,
          queueCount: details.scenes.length,
        });
      }

      cinemaDb.pruneCinemaMedia(10);

      res.json({
        success: true,
        renderedShots: renderedCount.length,
        broadcast: dualBroadcast.getSnapshot(),
        details: cinemaDb.getProjectDetails(projectId),
      });
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error en render por lotes' });
    }
  });

  // 6. Exportación MP4 / 4K / 8K UHD (7680x4320 Lanczos) / Guion TXT / SRT / JSON / Master ZIP
  app.get('/api/cinema8k/projects/:id/export', async (req: Request, res: Response) => {
    try {
      const projectId = Number(req.params.id);
      const format = String(req.query.format || 'zip').toLowerCase();
      const details = cinemaDb.getProjectDetails(projectId);
      if (!details) return res.status(404).json({ success: false, error: 'Proyecto no encontrado' });

      const safeTitle = (details.project.title || 'BASA_8K').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);

      if (format === 'script') {
        const txt = buildProjectScriptTxt(details.project, details.characters, details.scenes);
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}_GUION_8K.txt"`);
        return res.send(txt);
      }

      if (format === 'srt') {
        const srt = buildProjectSrt(details.scenes);
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}_SUBTITULOS.srt"`);
        return res.send(srt);
      }

      if (format === 'json') {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}_SNAPSHOT.json"`);
        return res.send(JSON.stringify(details, null, 2));
      }

      if (format === 'mp4' || format === 'mp4_4k' || format === 'mp4_8k') {
        const assembled = await assembleProjectTimelineMp4({
          mediaDir: cinemaDb.getMediaDir(),
          project: details.project,
          scenes: details.scenes,
          quality: format as 'mp4' | 'mp4_4k' | 'mp4_8k',
        });
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Disposition', `attachment; filename="${assembled.filename}"`);
        const stream = fs.createReadStream(assembled.outPath);
        stream.on('close', () => {
          fs.rmSync(assembled.tmpDirToCleanup, { recursive: true, force: true });
        });
        return stream.pipe(res);
      }

      // Default Master ZIP package (Script + SRT + JSON Snapshot + HD MP4 if available)
      const entries: ZipEntryInput[] = [
        {
          name: `${safeTitle}_GUION_TECNICO_8K.txt`,
          data: buildProjectScriptTxt(details.project, details.characters, details.scenes),
        },
        {
          name: `${safeTitle}_SUBTITULOS.srt`,
          data: buildProjectSrt(details.scenes),
        },
        {
          name: `${safeTitle}_PROYECTO_AUTOSAVE.json`,
          data: JSON.stringify(details, null, 2),
        },
      ];

      let tmpDirToClean = '';
      try {
        const hasClips = details.scenes.some((s) => s.clipPath && fs.existsSync(path.join(cinemaDb.getMediaDir(), path.basename(s.clipPath))));
        if (hasClips) {
          const assembled = await assembleProjectTimelineMp4({
            mediaDir: cinemaDb.getMediaDir(),
            project: details.project,
            scenes: details.scenes,
            quality: 'mp4',
          });
          tmpDirToClean = assembled.tmpDirToCleanup;
          entries.push({ name: assembled.filename, data: fs.readFileSync(assembled.outPath) });
        }
      } finally {
        if (tmpDirToClean) fs.rmSync(tmpDirToClean, { recursive: true, force: true });
      }

      const zipBuf = buildZipBuffer(entries);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="${safeTitle}_HOLLYWOOD_MASTER_PACK.zip"`);
      return res.send(zipBuf);
    } catch (e: any) {
      res.status(500).json({ success: false, error: e?.message || 'Error exportando paquete 8K' });
    }
  });

  // 7. Download Standalone Python Studio Ultra 8K Suite + .bat Installer ZIP
  app.get('/api/cinema8k/python-suite-zip', (_req: Request, res: Response) => {
    const pyDir = path.join(deps.rootDir, 'studio_ultra_8k');
    if (!fs.existsSync(pyDir)) {
      return res.status(404).json({ success: false, error: 'Carpeta studio_ultra_8k no encontrada' });
    }
    const files = fs.readdirSync(pyDir);
    const entries: ZipEntryInput[] = [];
    for (const f of files) {
      const full = path.join(pyDir, f);
      if (fs.statSync(full).isFile()) {
        entries.push({ name: `studio_ultra_8k/${f}`, data: fs.readFileSync(full) });
      }
    }
    const zipBuf = buildZipBuffer(entries);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="BASA_HOLLYWOOD_ULTRA_8K_PYTHON_SUITE.zip"');
    return res.send(zipBuf);
  });

  // 8. Dual-Line Live Broadcast & Autonomous Failover Endpoints
  app.get('/api/broadcast/dual/status', (_req: Request, res: Response) => {
    res.json({ success: true, broadcast: dualBroadcast.getSnapshot() });
  });

  app.post('/api/broadcast/dual/mode', (req: Request, res: Response) => {
    const mode = String(req.body?.mode || 'simultaneous') as BroadcastOperationMode;
    if (!['simultaneous', 'independent', 'auto_failover'].includes(mode)) {
      return res.status(400).json({ success: false, error: 'Modo inválido' });
    }
    const broadcast = dualBroadcast.setOperationMode(mode);
    res.json({ success: true, broadcast });
  });

  app.post('/api/broadcast/dual/fault', (req: Request, res: Response) => {
    const lineId = req.body?.lineId === 'A' ? 'A' : 'B';
    const fault = Boolean(req.body?.fault);
    const broadcast = dualBroadcast.simulateLineFault(lineId, fault);
    res.json({ success: true, broadcast });
  });

  app.patch('/api/broadcast/dual/line/:lineId', (req: Request, res: Response) => {
    const lineId = req.params.lineId === 'A' ? 'A' : 'B';
    const broadcast = dualBroadcast.updateLineState(lineId, req.body || {});
    res.json({ success: true, broadcast });
  });

  return { cinemaDb, dualBroadcast };
}
