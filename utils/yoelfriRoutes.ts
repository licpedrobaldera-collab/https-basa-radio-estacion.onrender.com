import express, { Express, Request, Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync, execFileSync } from 'node:child_process';
import { YoelfriStudioDb, StudioMode, TrackVersionRow } from './studioDb';
import { getMusicEngineStatus, renderVariantPackage, VocalSynthesizerFn } from './musicEngineAdapter';
import { FusionVariant, ProSynthPreset } from './proMusicEngine';
import { buildZipBuffer, ZipEntryInput } from './zipBuilder';

export interface YoelfriRouterDeps {
  dataDir: string;
  staticImagesDir: string;
  allGenres: Record<string, { bpm: string; base: string; prompt: string; key: string; preset: ProSynthPreset }>;
  languageMeta: Record<string, { name: string; ttsLang: string }>;
  generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
  generateTextWithPollinations: (prompt: string, timeoutMs?: number) => Promise<string | null>;
  synthesizeVocal: VocalSynthesizerFn;
}

function getDurationFromProbe(filePath: string): number {
  try {
    const out = execFileSync('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ])
      .toString()
      .trim();
    const val = parseFloat(out);
    return Number.isFinite(val) && val > 0.2 ? Number(val.toFixed(1)) : 12;
  } catch {
    return 12;
  }
}

function extractContourFromAudioFile(filePath: string, numPoints = 32): number[] {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yoelfri-ref-'));
  try {
    const rawPcm = path.join(tmpDir, 'mono.s16');
    const res = spawnSync(
      'ffmpeg',
      ['-y', '-i', filePath, '-ac', '1', '-ar', '8000', '-f', 's16le', rawPcm],
      { stdio: 'ignore' }
    );
    if (res.status !== 0 || !fs.existsSync(rawPcm)) {
      return Array.from({ length: numPoints }, (_, i) => Number((0.35 + 0.4 * Math.abs(Math.sin(i * 0.4))).toFixed(3)));
    }
    const buf = fs.readFileSync(rawPcm);
    const totalSamples = Math.floor(buf.length / 2);
    const block = Math.max(1, Math.floor(totalSamples / numPoints));
    const contour: number[] = [];
    let maxAmp = 1;
    for (let i = 0; i < numPoints; i++) {
      let sum = 0;
      const start = i * block;
      const end = Math.min(totalSamples, start + block);
      for (let s = start; s < end; s++) {
        sum += Math.abs(buf.readInt16LE(s * 2));
      }
      const avg = sum / Math.max(1, end - start);
      if (avg > maxAmp) maxAmp = avg;
      contour.push(avg);
    }
    return contour.map((v) => Number(Math.max(0.1, Math.min(1, v / maxAmp)).toFixed(3)));
  } catch {
    return Array.from({ length: numPoints }, (_, i) => Number((0.4 + 0.35 * Math.sin(i * 0.35)).toFixed(3)));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function buildStructuredLyricsFallback(params: {
  title: string;
  genres: string[];
  region: string;
  language: string;
  idea: string;
  vocalType: string;
}): { title: string; lyrics: string } {
  const cleanTitle = (params.title || '').trim();
  const genreStr = params.genres.join(' + ') || 'Bachata Moderna';
  const idea = params.idea.trim() || 'Ritmo nocturno, luces cian y pasión desde el estudio';

  if (params.language === 'en') {
    return {
      title: cleanTitle || `CYAN NIGHTS (${params.genres[0]?.split('/')[0]?.trim().toUpperCase() || 'FUSION'})`,
      lyrics: `[Intro]
(${genreStr} · ${params.region} · ${params.vocalType})
Lights low, 48kHz clarity... feel the groove start.

[Verso 1]
Walking through the avenue under neon cyan glow,
${idea},
Every heartbeat locks into the bassline down below,
Turning quiet moments into timeless studio flow.

[Pre-Coro]
Wait until the rhythm drops and pulls us closer in,
Turn the faders higher, let the real sound begin.

[Coro]
Move with the fusion tonight, don't ever let go,
From ${params.region} lighting up every radio show!
${genreStr} vibrating deep inside your soul,
Hands up high — we got complete control.

[Puente]
Strip it down to guitar strings, breathing in the space,
Every voice harmonizing in a golden embrace.

[Mambo/Solo]
(Lead Guitar & Brass Fusion Interlude — High Energy Groove)

[Outro]
YOELFRI MUSIC AI STUDIO FULL · BASA AUDIO VISIÓN INTERNACIONAL.`,
    };
  }

  return {
    title: cleanTitle || `FRECUENCIA CIAN (${params.genres[0]?.split('/')[0]?.trim().toUpperCase() || 'FUSIÓN'})`,
    lyrics: `[Intro]
(${genreStr} · ${params.region} · ${params.vocalType})
Consola encendida a 48kHz... siente el golpe limpio en el pecho.

[Verso 1]
Cuando cae la noche y se enciende la ciudad,
${idea},
Cada acorde cuenta una historia de verdad,
El bajo marca el paso con pura claridad.

[Pre-Coro]
Sube el fader un poco más, que ya viene la explosión,
Se juntan tres culturas en una sola vibración.

[Coro]
¡Que suene esta fusión desde ${params.region} pal mundo entero!
Con el sello de calidad que se siente verdadero.
${genreStr} prendiendo cada esquina y estación,
¡Báilalo pegado, que esta noche es de campeón!

[Puente]
Bajan las luces, queda la guitarra y tu voz respirando,
Coro celestial en armonía mientras seguimos creando.

[Mambo/Solo]
(Solo Instrumental de Requinto / Piano Montuno y Metales en Fusión)

[Outro]
YOELFRI MUSIC AI STUDIO FULL · BASA AUDIO VISIÓN INTERNACIONAL.`,
  };
}

function renderCoverWaveformMp4(params: {
  audioPath: string;
  outMp4Path: string;
  title: string;
  subtitle: string;
  bgImagePath: string;
}): boolean {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yoelfri-vid-'));
  try {
    if (!fs.existsSync(params.audioPath)) return false;
    const fHead = path.join(tmpDir, 'h.txt');
    const fTitle = path.join(tmpDir, 't.txt');
    const fSub = path.join(tmpDir, 's.txt');
    fs.writeFileSync(fHead, 'YOELFRI MUSIC AI STUDIO FULL  •  BASA AUDIO VISIÓN', 'utf-8');
    fs.writeFileSync(fTitle, String(params.title || 'MASTER AUDIO').slice(0, 42), 'utf-8');
    fs.writeFileSync(fSub, String(params.subtitle || '48kHz • -14 LUFS').slice(0, 68), 'utf-8');

    const esc = (p: string) => p.replace(/\\/g, '/').replace(/:/g, '\\:');
    const hasImg = fs.existsSync(params.bgImagePath);
    const inputArgs = hasImg
      ? ['-loop', '1', '-i', params.bgImagePath, '-i', params.audioPath]
      : ['-f', 'lavfi', '-i', 'color=c=0x0d1112:s=1280x720:r=24', '-i', params.audioPath];

    const filterComplex =
      `[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,` +
      `drawbox=x=0:y=0:w=1280:h=720:color=black@0.65:t=fill,` +
      `drawbox=x=60:y=56:w=1160:h=3:color=0x48e1eb@0.9:t=fill,` +
      `drawbox=x=60:y=654:w=1160:h=3:color=0x48e1eb@0.9:t=fill[bg];` +
      `[1:a]showwaves=s=1160x180:mode=cline:colors=0x48e1eb|0xFFD700:rate=24[w];` +
      `[bg][w]overlay=60:425[vw];` +
      `[vw]drawtext=textfile='${esc(fHead)}':fontcolor=0x48e1eb:fontsize=22:x=(w-text_w)/2:y=92,` +
      `drawtext=textfile='${esc(fTitle)}':fontcolor=white:fontsize=46:x=(w-text_w)/2:y=170,` +
      `drawtext=textfile='${esc(fSub)}':fontcolor=0xD4D4D8:fontsize=24:x=(w-text_w)/2:y=245[vout]`;

    const res = spawnSync(
      'ffmpeg',
      [
        '-y',
        ...inputArgs,
        '-filter_complex',
        filterComplex,
        '-map',
        '[vout]',
        '-map',
        '1:a',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-tune',
        'stillimage',
        '-pix_fmt',
        'yuv420p',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        '-movflags',
        '+faststart',
        params.outMp4Path,
      ],
      { stdio: 'ignore', timeout: 60_000 }
    );
    return res.status === 0 && fs.existsSync(params.outMp4Path);
  } catch {
    return false;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export function mountYoelfriStudio(app: Express, deps: YoelfriRouterDeps) {
  const studioDb = new YoelfriStudioDb(deps.dataDir);
  const mediaDir = studioDb.getMediaDir();
  const coverDefaultUrl = '/src/assets/images/basa_studio_console_1794460217001.jpg';
  const coverDefaultDisk = path.join(deps.staticImagesDir, 'basa_studio_console_1794460217001.jpg');

  // Serve Yoelfri runtime media with CORP cross-origin header so /studio COEP require-corp loads cleanly
  app.use(
    '/yoelfri_media',
    (_req, res, next) => {
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      next();
    },
    express.static(mediaDir, { acceptRanges: true, maxAge: '1h' })
  );

  // Bootstrap state for DAW
  app.get('/api/yoelfri/bootstrap', (_req: Request, res: Response) => {
    try {
      res.json({
        success: true,
        projects: studioDb.listProjects(20),
        versions: studioDb.listTrackVersions(30),
        promptHistory: studioDb.listPromptHistory(30),
        references: studioDb.listAudioReferences(15),
        engineStatus: getMusicEngineStatus(),
      });
    } catch (err) {
      res.status(500).json({ success: false, error: 'No se pudo cargar el estudio Yoelfri' });
    }
  });

  // Get single project + versions
  app.get('/api/yoelfri/project/:id', (req: Request, res: Response) => {
    const project = studioDb.getProject(req.params.id);
    if (!project) return res.status(404).json({ success: false, error: 'Proyecto no encontrado' });
    const versions = studioDb.listTrackVersions(40).filter((v) => v.projectId === project.id);
    res.json({ success: true, project, versions });
  });

  // Reactive Auto-Save Project Snapshot
  app.post('/api/yoelfri/projects/autosave', (req: Request, res: Response) => {
    try {
      const b = req.body || {};
      const id = String(b.id || `proj-${Date.now()}`);
      const project = studioDb.upsertProject({
        id,
        title: b.title,
        mode: b.mode,
        genres: Array.isArray(b.genres) ? b.genres.slice(0, 3) : undefined,
        region: b.region,
        bpm: Number(b.bpm) || 126,
        musicalKey: b.musicalKey,
        targetDurationSec: Number(b.targetDurationSec) || 48,
        vocalType: b.vocalType,
        language: b.language,
        prompt: b.prompt,
        lyrics: b.lyrics,
        tags: b.tags,
        referenceId: b.referenceId,
      });
      res.json({ success: true, project });
    } catch {
      res.status(500).json({ success: false, error: 'Error guardando instantánea del proyecto' });
    }
  });

  // Structured AI Lyrics Builder ([Intro], [Verso 1], [Pre-Coro], [Coro], [Puente], [Mambo/Solo], [Outro])
  app.post('/api/yoelfri/lyrics-structure', async (req: Request, res: Response) => {
    try {
      const {
        title = '',
        prompt = '',
        rawLyrics = '',
        genres = ['Bachata Moderna / Urbana'],
        region = 'República Dominicana',
        language = 'es',
        vocalType = 'Masculina Juvenil',
        bpm = 126,
        modelPreference = 'gemini-3.5-flash-lite',
      } = req.body || {};

      const langName = deps.languageMeta[language]?.name || 'Español';
      const genreStr = Array.isArray(genres) ? genres.slice(0, 3).join(' + ') : String(genres);

      const aiPrompt = `Eres compositor profesional en YOELFRI MUSIC AI STUDIO FULL (${modelPreference}).
Estructurarás o crearás una canción comercial de nivel internacional 100% en idioma ${langName} (${language}).
Parámetros:
- Fusión musical (hasta 3 géneros): ${genreStr}
- País / Región: ${region}
- BPM: ${bpm} | Voz: ${vocalType}
- Concepto: ${prompt || title || 'Éxito nocturno bailable'}
${rawLyrics ? `- Letra borrador del usuario para reestructurar y mejorar:\n${rawLyrics}` : ''}

Usa OBLIGATORIAMENTE exactamente estas etiquetas de sección:
[Intro]
[Verso 1]
[Pre-Coro]
[Coro]
[Puente]
[Mambo/Solo]
[Outro]

Responde ÚNICAMENTE en JSON válido:
{
  "title": "TÍTULO COMERCIAL EN MAYÚSCULAS",
  "lyrics": "letra completa con las 7 etiquetas exactas"
}`;

      let parsed = await deps.generateJsonWithGemini(aiPrompt, 9000);
      if (!parsed?.lyrics) {
        const poly = await deps.generateTextWithPollinations(
          `Return ONLY valid JSON {"title":"...","lyrics":"..."} with [Intro], [Verso 1], [Pre-Coro], [Coro], [Puente], [Mambo/Solo], [Outro] in ${langName} for ${genreStr} (${region}). Idea: ${prompt || title}`,
          9500
        );
        if (poly) {
          const m = poly.match(/\{[\s\S]*\}/);
          if (m) {
            try {
              parsed = JSON.parse(m[0]);
            } catch {
              parsed = null;
            }
          }
        }
      }

      const fallback = buildStructuredLyricsFallback({
        title,
        genres: Array.isArray(genres) ? genres : [String(genres)],
        region,
        language,
        idea: prompt || rawLyrics,
        vocalType,
      });

      res.json({
        success: true,
        modelUsed: parsed?.lyrics ? modelPreference : 'BASA Structured Lyrist',
        title: String(parsed?.title || fallback.title).toUpperCase(),
        lyrics: String(parsed?.lyrics || fallback.lyrics),
      });
    } catch {
      res.status(500).json({ success: false, error: 'Error estructurando letra IA' });
    }
  });

  // Reference Audio Upload (MP3/WAV) OR 20s Voice/Hum Capture
  app.post('/api/yoelfri/reference', (req: Request, res: Response) => {
    try {
      const { filename = 'tarareo_20s.webm', sourceType = 'hum_20s', audioBase64 = '' } = req.body || {};
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        return res.status(400).json({ success: false, error: 'Audio de referencia vacío' });
      }
      const cleanB64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
      const buf = Buffer.from(cleanB64, 'base64');
      if (buf.byteLength < 256) {
        return res.status(400).json({ success: false, error: 'Archivo de audio inválido' });
      }

      const ext = filename.toLowerCase().endsWith('.wav')
        ? 'wav'
        : filename.toLowerCase().endsWith('.mp3')
        ? 'mp3'
        : 'webm';
      const id = `ref-${Date.now()}`;
      const diskName = `${id}.${ext}`;
      const diskPath = path.join(mediaDir, diskName);
      fs.writeFileSync(diskPath, buf);

      const durationSec = Math.min(25, getDurationFromProbe(diskPath));
      const pitchContour = extractContourFromAudioFile(diskPath, 32);
      const peaksCount = pitchContour.filter((v, idx, arr) => idx > 0 && v > 0.65 && v > arr[idx - 1]).length;
      const detectedBpm = Math.max(76, Math.min(168, Math.round(92 + peaksCount * 4)));

      const reference = studioDb.upsertAudioReference({
        id,
        filename: String(filename).slice(0, 64),
        sourceType: sourceType === 'upload' ? 'upload' : 'hum_20s',
        durationSec,
        detectedBpm,
        fileUrl: `/yoelfri_media/${diskName}`,
        pitchContour,
      });

      res.json({ success: true, reference });
    } catch (err) {
      console.error('Reference upload error:', err);
      res.status(500).json({ success: false, error: 'No se pudo procesar el audio de referencia' });
    }
  });

  // Helper to resolve presets for up to 3 simultaneous genres
  const resolvePresetsForGenres = (genres: string[]): ProSynthPreset[] => {
    const out: ProSynthPreset[] = [];
    for (const g of genres.slice(0, 3)) {
      const exact = deps.allGenres[g];
      if (exact) {
        out.push(exact.preset);
        continue;
      }
      const lower = g.toLowerCase();
      if (lower.includes('bachata')) out.push('bachata');
      else if (lower.includes('merengue') || lower.includes('ripiao')) out.push('ripiao');
      else if (lower.includes('dembow')) out.push('dembow');
      else if (lower.includes('salsa')) out.push('salsa');
      else if (lower.includes('jazz') || lower.includes('r&b') || lower.includes('soul')) out.push('rnb_jazz');
      else if (lower.includes('trap') || lower.includes('drill') || lower.includes('hip')) out.push('trap_drill');
      else if (lower.includes('afro')) out.push('afrobeat');
      else if (lower.includes('reggaeton') || lower.includes('urbano')) out.push('reggaeton');
      else if (lower.includes('mambo') || lower.includes('edm') || lower.includes('house')) out.push('mambo');
      else if (lower.includes('orquest')) out.push('orchestral');
      else out.push('pop_rock');
    }
    return out.length > 0 ? out : ['bachata'];
  };

  // Async Multi-Version Generation (Original + Acústica + Bailable)
  app.post('/api/yoelfri/generate', (req: Request, res: Response) => {
    try {
      const b = req.body || {};
      const projectId = String(b.projectId || `proj-${Date.now()}`);
      const genres: string[] = Array.isArray(b.genres) && b.genres.length > 0 ? b.genres.slice(0, 3) : ['Bachata Moderna / Urbana'];
      const mode: StudioMode = b.mode === 'custom' || b.mode === 'remix' ? b.mode : 'agent';
      const bpm = Math.max(68, Math.min(185, Number(b.bpm) || 126));
      const musicalKey = String(b.musicalKey || 'A Minor');
      const targetDurationSec = Math.max(24, Math.min(180, Number(b.targetDurationSec) || 44));
      const vocalType = String(b.vocalType || 'Masculina Juvenil');
      const language = String(b.language || 'es');
      const region = String(b.region || 'República Dominicana');
      const prompt = String(b.prompt || `Fusión ${genres.join(' + ')} en ${region}`).trim();

      const fallbackLyrics = buildStructuredLyricsFallback({
        title: String(b.title || ''),
        genres,
        region,
        language,
        idea: prompt,
        vocalType,
      });

      const title = String(b.title || fallbackLyrics.title).toUpperCase();
      const lyrics = String(b.lyrics || '').trim() || fallbackLyrics.lyrics;
      const referenceId = b.referenceId ? String(b.referenceId) : null;
      const reference = referenceId ? studioDb.getAudioReference(referenceId) : null;

      const project = studioDb.upsertProject({
        id: projectId,
        title,
        mode,
        genres,
        region,
        bpm,
        musicalKey,
        targetDurationSec,
        vocalType,
        language,
        prompt,
        lyrics,
        tags: [genres[0], `${bpm} BPM`, musicalKey, '-14 LUFS'],
        referenceId,
      });

      studioDb.addPromptHistory({
        id: `ph-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        projectId: project.id,
        mode,
        modelUsed: String(b.modelUsed || 'Mureka/BASA-V11 + Gemini'),
        promptText: prompt,
        genres,
      });

      const variants: { slug: FusionVariant; label: string }[] = [
        { slug: 'original', label: 'Original' },
        { slug: 'acustica', label: 'Acústica' },
        { slug: 'bailable', label: 'Bailable' },
      ];

      const batchSeed = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
      const queuedVersions: TrackVersionRow[] = variants.map((v) =>
        studioDb.upsertTrackVersion({
          id: `ver_${batchSeed}_${v.slug}`,
          projectId: project.id,
          title: `${title}`,
          variantLabel: v.label,
          variantSlug: v.slug,
          status: 'rendering',
          bpm,
          musicalKey,
          durationSec: targetDurationSec,
          lufsIntegrated: -14,
          engineUsed: getMusicEngineStatus().label,
          masterMp3Url: '',
          masterWavUrl: '',
          instrumentalUrl: '',
          vocalUrl: '',
          videoMp4Url: '',
          coverUrl: coverDefaultUrl,
          waveform: Array.from({ length: 64 }, () => 0.2),
          lyrics,
          genres,
          vocalType,
          language,
          stems: [],
        })
      );

      // Respond immediately with queued 3 versions; render asynchronously
      res.json({ success: true, project, versions: queuedVersions });

      const presets = resolvePresetsForGenres(genres);
      const langMeta = deps.languageMeta[language] || { name: 'Español', ttsLang: 'es-US' };

      (async () => {
        for (const qv of queuedVersions) {
          try {
            const pkg = await renderVariantPackage({
              mediaDir,
              versionId: qv.id,
              title,
              genres,
              presets,
              variant: qv.variantSlug,
              bpm,
              musicalKey,
              targetDurationSec,
              vocalType,
              language,
              ttsLang: langMeta.ttsLang,
              lyrics,
              prompt,
              melodyContour: reference?.pitchContour,
              synthesizeVocal: deps.synthesizeVocal,
            });

            studioDb.upsertTrackVersion({
              id: qv.id,
              projectId: project.id,
              title,
              variantLabel: pkg.variantLabel,
              variantSlug: pkg.variant,
              status: 'ready',
              bpm: pkg.bpm,
              musicalKey: pkg.musicalKey,
              durationSec: pkg.durationSec,
              lufsIntegrated: pkg.lufsIntegrated,
              engineUsed: pkg.engineUsed,
              masterMp3Url: pkg.masterMp3Url,
              masterWavUrl: pkg.masterWavUrl,
              instrumentalUrl: pkg.instrumentalUrl,
              vocalUrl: pkg.vocalUrl,
              videoMp4Url: '',
              coverUrl: coverDefaultUrl,
              waveform: pkg.waveform,
              lyrics,
              genres,
              vocalType,
              language,
              stems: pkg.stems.map((s, idx) => ({
                id: `${qv.id}_stem_${idx}`,
                versionId: qv.id,
                stemType: s.stemType,
                label: s.label,
                fileUrl: s.fileUrl,
                gainDb: s.gainDb,
                pan: s.pan,
                muted: false,
                soloed: false,
              })),
            });
            studioDb.pruneMediaFiles(2);
          } catch (err) {
            console.error(`Failed rendering variant ${qv.variantSlug}:`, err);
            studioDb.upsertTrackVersion({
              ...qv,
              status: 'failed',
            });
          }
        }
      })();
    } catch (err) {
      console.error('Yoelfri generate error:', err);
      res.status(500).json({ success: false, error: 'Error iniciando generación musical' });
    }
  });

  // Track Actions: Remix, Extend Region, Separate Stems, Create Video
  app.post('/api/yoelfri/track/:versionId/action', async (req: Request, res: Response) => {
    try {
      const parent = studioDb.getTrackVersion(req.params.versionId);
      if (!parent) return res.status(404).json({ success: false, error: 'Versión no encontrada' });

      const action = String(req.body?.action || '');
      if (action === 'separate-stems') {
        return res.json({ success: true, version: parent, stems: parent.stems });
      }

      if (action === 'create-video') {
        const audioDisk = path.join(mediaDir, path.basename(parent.masterMp3Url));
        const vidName = `${parent.id}_video.mp4`;
        const vidDisk = path.join(mediaDir, vidName);
        const ok = renderCoverWaveformMp4({
          audioPath: audioDisk,
          outMp4Path: vidDisk,
          title: `${parent.title} (${parent.variantLabel})`,
          subtitle: `${parent.genres.join(' + ')} · ${parent.bpm} BPM · ${parent.musicalKey}`,
          bgImagePath: coverDefaultDisk,
        });
        if (!ok) {
          return res.status(500).json({ success: false, error: 'No se pudo renderizar el video MP4' });
        }
        const updated = studioDb.upsertTrackVersion({
          ...parent,
          videoMp4Url: `/yoelfri_media/${vidName}`,
        });
        studioDb.pruneMediaFiles(2);
        return res.json({ success: true, version: updated });
      }

      if (action === 'remix' || action === 'extend') {
        const variant: FusionVariant = action === 'remix' ? 'remix' : 'extended';
        const label = action === 'remix' ? 'Remix Club' : 'Extensión (+35%)';
        const newId = `ver_${Date.now().toString(36)}_${variant}`;
        const newBpm = action === 'remix' ? Math.min(180, parent.bpm + 8) : parent.bpm;
        const newDur = action === 'extend' ? Math.min(180, Math.round(parent.durationSec * 1.4)) : parent.durationSec;

        const queued = studioDb.upsertTrackVersion({
          ...parent,
          id: newId,
          variantLabel: label,
          variantSlug: variant,
          status: 'rendering',
          bpm: newBpm,
          durationSec: newDur,
          masterMp3Url: '',
          masterWavUrl: '',
          instrumentalUrl: '',
          vocalUrl: '',
          videoMp4Url: '',
          stems: [],
        });

        res.json({ success: true, version: queued });

        const presets = resolvePresetsForGenres(parent.genres);
        const langMeta = deps.languageMeta[parent.language] || { name: 'Español', ttsLang: 'es-US' };
        (async () => {
          try {
            const pkg = await renderVariantPackage({
              mediaDir,
              versionId: newId,
              title: parent.title,
              genres: parent.genres,
              presets: action === 'remix' ? [...presets.slice(0, 2), 'dembow'] : presets,
              variant,
              bpm: newBpm,
              musicalKey: parent.musicalKey,
              targetDurationSec: newDur,
              vocalType: parent.vocalType,
              language: parent.language,
              ttsLang: langMeta.ttsLang,
              lyrics: parent.lyrics,
              prompt: `${parent.genres.join(' + ')} ${label}`,
              synthesizeVocal: deps.synthesizeVocal,
            });
            studioDb.upsertTrackVersion({
              ...queued,
              status: 'ready',
              bpm: pkg.bpm,
              durationSec: pkg.durationSec,
              lufsIntegrated: pkg.lufsIntegrated,
              engineUsed: pkg.engineUsed,
              masterMp3Url: pkg.masterMp3Url,
              masterWavUrl: pkg.masterWavUrl,
              instrumentalUrl: pkg.instrumentalUrl,
              vocalUrl: pkg.vocalUrl,
              waveform: pkg.waveform,
              stems: pkg.stems.map((s, idx) => ({
                id: `${newId}_stem_${idx}`,
                versionId: newId,
                stemType: s.stemType,
                label: s.label,
                fileUrl: s.fileUrl,
                gainDb: s.gainDb,
                pan: s.pan,
                muted: false,
                soloed: false,
              })),
            });
            studioDb.pruneMediaFiles(2);
          } catch {
            studioDb.upsertTrackVersion({ ...queued, status: 'failed' });
          }
        })();
        return;
      }

      res.status(400).json({ success: false, error: 'Acción no reconocida' });
    } catch (err) {
      console.error('Track action error:', err);
      res.status(500).json({ success: false, error: 'Error ejecutando acción en pista' });
    }
  });

  // Save DAW Stem Mixer State (Mute/Solo/Gain)
  app.patch('/api/yoelfri/stems/:versionId', (req: Request, res: Response) => {
    const parent = studioDb.getTrackVersion(req.params.versionId);
    if (!parent) return res.status(404).json({ success: false, error: 'Versión no encontrada' });
    const incoming = Array.isArray(req.body?.stems) ? req.body.stems : [];
    const updated = studioDb.upsertTrackVersion({
      ...parent,
      stems: parent.stems.map((s) => {
        const patch = incoming.find((i: any) => i.id === s.id || i.stemType === s.stemType);
        if (!patch) return s;
        return {
          ...s,
          gainDb: typeof patch.gainDb === 'number' ? patch.gainDb : s.gainDb,
          pan: typeof patch.pan === 'number' ? patch.pan : s.pan,
          muted: typeof patch.muted === 'boolean' ? patch.muted : s.muted,
          soloed: typeof patch.soloed === 'boolean' ? patch.soloed : s.soloed,
        };
      }),
    });
    res.json({ success: true, version: updated });
  });

  // Exports: MP3 (320kbps), WAV (24-bit / 48kHz), MP4 con portada, ZIP (Stems + Letra)
  app.get('/api/yoelfri/export/:versionId', (req: Request, res: Response) => {
    try {
      const version = studioDb.getTrackVersion(req.params.versionId);
      if (!version) return res.status(404).json({ success: false, error: 'Pista no encontrada' });

      const format = String(req.query.format || 'mp3').toLowerCase();
      const baseSlug = `${version.title}_${version.variantSlug}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .slice(0, 42);

      if (format === 'mp3') {
        const mp3Path = path.join(mediaDir, path.basename(version.masterMp3Url));
        if (!fs.existsSync(mp3Path)) return res.status(404).json({ success: false, error: 'MP3 no disponible aún' });
        res.setHeader('Content-Disposition', `attachment; filename="${baseSlug}_320kbps_-14LUFS.mp3"`);
        res.setHeader('Content-Type', 'audio/mpeg');
        return fs.createReadStream(mp3Path).pipe(res);
      }

      if (format === 'wav24' || format === 'wav') {
        const wavPath = path.join(mediaDir, path.basename(version.masterWavUrl));
        if (fs.existsSync(wavPath)) {
          res.setHeader('Content-Disposition', `attachment; filename="${baseSlug}_24bit_48kHz_-14LUFS.wav"`);
          res.setHeader('Content-Type', 'audio/wav');
          return fs.createReadStream(wavPath).pipe(res);
        }
        const mp3Path = path.join(mediaDir, path.basename(version.masterMp3Url));
        if (!fs.existsSync(mp3Path)) return res.status(404).json({ success: false, error: 'Fuente de audio no disponible' });
        const tmpWav = path.join(os.tmpdir(), `${baseSlug}_24bit.wav`);
        spawnSync('ffmpeg', ['-y', '-i', mp3Path, '-c:a', 'pcm_s24le', '-ar', '48000', tmpWav], { stdio: 'ignore' });
        if (!fs.existsSync(tmpWav)) return res.status(500).json({ success: false, error: 'No se pudo convertir a WAV 24-bit' });
        res.setHeader('Content-Disposition', `attachment; filename="${baseSlug}_24bit_48kHz.wav"`);
        res.setHeader('Content-Type', 'audio/wav');
        const stream = fs.createReadStream(tmpWav);
        stream.on('close', () => fs.rmSync(tmpWav, { force: true }));
        return stream.pipe(res);
      }

      if (format === 'mp4') {
        let vidPath = version.videoMp4Url ? path.join(mediaDir, path.basename(version.videoMp4Url)) : '';
        if (!vidPath || !fs.existsSync(vidPath)) {
          const mp3Path = path.join(mediaDir, path.basename(version.masterMp3Url));
          const vidName = `${version.id}_video.mp4`;
          vidPath = path.join(mediaDir, vidName);
          const ok = renderCoverWaveformMp4({
            audioPath: mp3Path,
            outMp4Path: vidPath,
            title: `${version.title} (${version.variantLabel})`,
            subtitle: `${version.genres.join(' + ')} · ${version.bpm} BPM`,
            bgImagePath: coverDefaultDisk,
          });
          if (!ok) return res.status(500).json({ success: false, error: 'Error renderizando MP4' });
          studioDb.upsertTrackVersion({ ...version, videoMp4Url: `/yoelfri_media/${vidName}` });
        }
        res.setHeader('Content-Disposition', `attachment; filename="${baseSlug}_studio_video.mp4"`);
        res.setHeader('Content-Type', 'video/mp4');
        return fs.createReadStream(vidPath).pipe(res);
      }

      if (format === 'zip') {
        const entries: ZipEntryInput[] = [
          {
            name: 'letra_y_estructura.txt',
            data: `${version.title} — ${version.variantLabel}\nGéneros: ${version.genres.join(' + ')}\nBPM: ${version.bpm} | Tonalidad: ${version.musicalKey} | Loudness: -14 LUFS\n\n${version.lyrics}\n`,
          },
          {
            name: 'ficha_tecnica_basa_yoelfri.txt',
            data: `ESTUDIO: YOELFRI MUSIC AI STUDIO FULL x BASA AUDIO VISIÓN INTERNACIONAL\nMOTOR: ${version.engineUsed}\nFORMATO: 48 kHz Stereo · -14 LUFS Streaming Ready\n`,
          },
        ];

        const masterMp3Path = path.join(mediaDir, path.basename(version.masterMp3Url));
        if (fs.existsSync(masterMp3Path)) {
          entries.push({ name: '00_MASTER_320kbps_-14LUFS.mp3', data: fs.readFileSync(masterMp3Path) });
        }
        const instPath = path.join(mediaDir, path.basename(version.instrumentalUrl));
        if (fs.existsSync(instPath)) {
          entries.push({ name: '00_INSTRUMENTAL_SIN_VOZ.mp3', data: fs.readFileSync(instPath) });
        }

        version.stems.forEach((stem, idx) => {
          const sp = path.join(mediaDir, path.basename(stem.fileUrl));
          if (fs.existsSync(sp)) {
            const cleanLabel = stem.label.toLowerCase().replace(/[^a-z0-9]+/g, '_');
            entries.push({ name: `stems/0${idx + 1}_${cleanLabel}.mp3`, data: fs.readFileSync(sp) });
          }
        });

        const zipBuf = buildZipBuffer(entries);
        res.setHeader('Content-Disposition', `attachment; filename="${baseSlug}_stems_y_letra.zip"`);
        res.setHeader('Content-Type', 'application/zip');
        return res.send(zipBuf);
      }

      res.status(400).json({ success: false, error: 'Formato inválido (usa mp3, wav24, mp4 o zip)' });
    } catch (err) {
      console.error('Export error:', err);
      res.status(500).json({ success: false, error: 'Error exportando archivo' });
    }
  });
}
