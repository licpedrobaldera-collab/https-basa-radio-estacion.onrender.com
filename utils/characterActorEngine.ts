import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { LUT_COLOR_FILTERS } from './cinema8kRenderer';
import type { VocalSynthFn } from './multiAiOrchestrator';

export interface CharacterActorRecord {
  id: string;
  name: string;
  role: string;
  description: string;
  traits: string;
  backstory: string;
  catchphrase: string;
  voiceName: 'Fenrir' | 'Aoede' | 'Puck' | 'Kore' | 'Charon' | 'Orus';
  pitchFactor: number;
  visualPrompt: string;
  mediaKind: 'photo' | 'video';
  mediaUrl: string;
  posterUrl: string;
  mediaSource: 'user_upload' | 'ai_flux' | 'real_photo';
  lastSpeakingVideoUrl?: string;
  lastSpokenLine?: string;
  injectedSeriesIds: string[];
  createdAt: string;
}

const FONT_BOLD = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';
const FONT_REG = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
const FONT_MONO = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf';
const USER_AGENT = 'Mozilla/5.0 (compatible; BASA-Studio-Actors/11.0)';

const VOICE_OPTIONS: { voiceName: CharacterActorRecord['voiceName']; pitchFactor: number; label: string }[] = [
  { voiceName: 'Charon', pitchFactor: 0.94, label: 'Voz Grave Masculina / Líder' },
  { voiceName: 'Fenrir', pitchFactor: 0.98, label: 'Voz Masculina Intensa / Protagonista' },
  { voiceName: 'Puck', pitchFactor: 1.03, label: 'Voz Joven Ágil / Urbano' },
  { voiceName: 'Aoede', pitchFactor: 1.0, label: 'Voz Femenina Cálida / Protagonista' },
  { voiceName: 'Kore', pitchFactor: 1.04, label: 'Voz Femenina Firme / Ejecutiva' },
  { voiceName: 'Orus', pitchFactor: 0.92, label: 'Voz Veterana / Narrador Cine' },
];

function runFfmpegAsync(args: string[], label: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn('ffmpeg', ['-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
    let errBuf = '';
    child.stderr?.on('data', (d) => {
      errBuf += d.toString();
      if (errBuf.length > 1500) errBuf = errBuf.slice(-1500);
    });
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch { /* ignore */ }
      console.warn(`Actor FFmpeg timeout (${label})`);
      resolve(false);
    }, 60000);
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) console.warn(`Actor FFmpeg fail (${label}):`, errBuf.slice(-260));
      resolve(code === 0);
    });
    child.on('error', () => {
      clearTimeout(timer);
      resolve(false);
    });
  });
}

function probeDurationSec(filePath: string): number {
  try {
    if (!fs.existsSync(filePath)) return 0;
    const r = spawnSync(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
      { encoding: 'utf8', timeout: 5000 }
    );
    const val = parseFloat((r.stdout || '').trim());
    return Number.isFinite(val) && val > 0 ? val : 0;
  } catch {
    return 0;
  }
}

function wrapText(text: string, maxChars = 60, maxLines = 2): string {
  const words = String(text || '').replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length <= maxChars) cur = (cur + ' ' + w).trim();
    else {
      if (cur) lines.push(cur);
      cur = w;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines.join('\n');
}

async function fetchActorPortrait(prompt: string, outPath: string): Promise<'ai_flux' | 'real_photo' | ''> {
  const seed = Math.floor(1000 + Math.random() * 900000);
  const fluxUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.slice(0, 220))}?width=800&height=800&nologo=true&model=flux&seed=${seed}`;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 14000);
    const r = await fetch(fluxUrl, { signal: ctrl.signal, headers: { 'User-Agent': USER_AGENT, Accept: 'image/*' } });
    clearTimeout(t);
    if (r.ok && (r.headers.get('content-type') || '').includes('image')) {
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.byteLength > 10000) {
        fs.writeFileSync(outPath, buf);
        return 'ai_flux';
      }
    }
  } catch {
    // fallback to Wikipedia portrait search
  }

  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const q = encodeURIComponent('portrait actor cinema studio dramatic light');
    const r = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${q}&gsrlimit=6&gsrnamespace=0&prop=pageimages&piprop=thumbnail&pithumbsize=900&format=json`,
      { signal: ctrl.signal, headers: { 'User-Agent': USER_AGENT } }
    );
    clearTimeout(t);
    if (r.ok) {
      const d: any = await r.json();
      const urls = Object.values(d?.query?.pages || {})
        .map((p: any) => p?.thumbnail?.source)
        .filter((u: any) => typeof u === 'string' && !/svg|flag|logo/i.test(u));
      for (const u of urls.slice(0, 3)) {
        const ir = await fetch(String(u), { headers: { 'User-Agent': USER_AGENT } });
        if (ir.ok) {
          const buf = Buffer.from(await ir.arrayBuffer());
          if (buf.byteLength > 10000) {
            fs.writeFileSync(outPath, buf);
            return 'real_photo';
          }
        }
      }
    }
  } catch {
    // ignore
  }
  return '';
}

export class CharacterActorManager {
  private filePath: string;
  private mediaDir: string;
  private rootDir: string;
  private actors: CharacterActorRecord[] = [];

  constructor(dataDir: string, rootDir: string) {
    this.rootDir = rootDir;
    fs.mkdirSync(dataDir, { recursive: true });
    this.mediaDir = path.join(dataDir, 'actor_media');
    fs.mkdirSync(this.mediaDir, { recursive: true });
    this.filePath = path.join(dataDir, 'basa_custom_characters.json');
    this.actors = this.load();
  }

  public getMediaDir(): string {
    return this.mediaDir;
  }

  public getActors(): CharacterActorRecord[] {
    return this.actors;
  }

  private load(): CharacterActorRecord[] {
    try {
      if (fs.existsSync(this.filePath)) {
        const p = JSON.parse(fs.readFileSync(this.filePath, 'utf-8'));
        if (Array.isArray(p) && p.length > 0) return p;
      }
    } catch {
      // reset clean
    }
    // Seed 2 real BASA flagship characters using bundled real assets
    const now = new Date().toISOString();
    return [
      {
        id: 'actor_lic_pedro_baldera',
        name: 'Lic. Pedro Aníbal Baldera',
        role: 'Showrunner · Protagonista Forense',
        description: 'Director visionario, auditor forense y narrador principal de BASA Studio.',
        traits: 'Firme, sereno, analítico y profundamente humano.',
        backstory: 'Transforma hechos reales y tecnología avanzada en historias memorables para el mundo.',
        catchphrase: 'La verdad siempre deja evidencia; solo hay que saber escucharla.',
        voiceName: 'Charon',
        pitchFactor: 0.95,
        visualPrompt: 'Photorealistic cinema portrait of a distinguished Dominican executive director in dark suit, moody warm studio lighting, 85mm lens',
        mediaKind: 'photo',
        mediaUrl: '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
        posterUrl: '/assets/aistudio/lic_pedro_baldera_bd36bbf0.jpeg',
        mediaSource: 'user_upload',
        injectedSeriesIds: [],
        createdAt: now,
      },
      {
        id: 'actor_elena_vidal',
        name: 'Dra. Elena Vidal',
        role: 'Científica Principal · Especialista IA',
        description: 'Investigadora brillante que descubre conspiraciones digitales y anomalías orbitales.',
        traits: 'Valiente, directa, intuitiva y rigurosa.',
        backstory: 'Lidera el laboratorio forense donde cada dato real cambia el rumbo de la temporada.',
        catchphrase: 'Los números no mienten… pero sí delatan a quien los borró.',
        voiceName: 'Aoede',
        pitchFactor: 1.0,
        visualPrompt: 'Photorealistic cinema portrait of a sharp Latina AI scientist in a dark laboratory with subtle cyan rim light, 85mm anamorphic lens',
        mediaKind: 'photo',
        posterUrl: '/assets/aistudio/2-CONSEJO_MADRE_6abd3218.jpg',
        mediaUrl: '/assets/aistudio/2-CONSEJO_MADRE_6abd3218.jpg',
        mediaSource: 'real_photo',
        injectedSeriesIds: [],
        createdAt: now,
      },
    ];
  }

  private save() {
    try {
      this.actors = this.actors.slice(0, 24);
      fs.writeFileSync(this.filePath, JSON.stringify(this.actors, null, 2), 'utf-8');
    } catch {
      // ignore
    }
  }

  private pruneSpeakingClips() {
    try {
      const files = fs
        .readdirSync(this.mediaDir)
        .filter((n) => n.startsWith('speak_') && n.endsWith('.mp4'))
        .map((name) => ({ name, full: path.join(this.mediaDir, name), mtime: fs.statSync(path.join(this.mediaDir, name)).mtimeMs }))
        .sort((a, b) => b.mtime - a.mtime);
      for (let i = 1; i < files.length; i++) {
        try { fs.unlinkSync(files[i].full); } catch { /* ignore */ }
      }
    } catch {
      // ignore
    }
  }

  private resolveDiskMediaPath(urlOrPath: string): string | null {
    if (!urlOrPath) return null;
    if (urlOrPath.startsWith('/actor_media/')) {
      const p = path.join(this.mediaDir, path.basename(urlOrPath.split('?')[0]));
      return fs.existsSync(p) ? p : null;
    }
    const cleaned = urlOrPath.split('?')[0].replace(/^\/+/, '');
    const candidates = [
      path.join(this.rootDir, 'public', cleaned),
      path.join(this.rootDir, cleaned),
    ];
    return candidates.find((p) => fs.existsSync(p)) || null;
  }

  public async createFromDescription(params: {
    description: string;
    customName?: string;
    voiceName?: string;
    uploadedDataUrl?: string;
    uploadedFileName?: string;
    generateJsonWithGemini: (prompt: string, timeoutMs?: number) => Promise<any | null>;
  }): Promise<CharacterActorRecord> {
    const id = `actor_${Date.now()}_${Math.floor(Math.random() * 999)}`;
    const desc = String(params.description || 'Personaje dramático cinematográfico').trim();

    let name = params.customName?.trim() || 'Personaje Original BASA';
    let role = 'Actor de Reparto Principal';
    let traits = 'Carismático, humano, realista.';
    let backstory = desc.slice(0, 220);
    let catchphrase = 'Cada escena deja una huella imposible de borrar.';
    let visualPrompt = `Photorealistic cinema close-up portrait, 85mm lens, dramatic lighting, ${desc}`;
    let voicePick = VOICE_OPTIONS.find((v) => v.voiceName === params.voiceName) || VOICE_OPTIONS[0];

    const aiPrompt = `Eres Director de Casting de Hollywood y Showrunner en BASA STUDIO.
El usuario describió (por voz o texto) este personaje:
"${desc}"
${params.customName ? `Nombre sugerido: "${params.customName}"` : ''}

Crea una ficha de personaje cinematográfica realista y memorable en español.
Elige la mejor voz entre: Fenrir, Aoede, Puck, Kore, Charon, Orus.
Devuelve SOLO JSON válido:
{
  "name": "Nombre Realista",
  "role": "Rol en la serie/película",
  "traits": "3 rasgos psicológicos clave",
  "backstory": "Historia breve de 1-2 frases",
  "catchphrase": "Frase icónica corta para hablar en escena (máx 15 palabras)",
  "voiceName": "Fenrir",
  "visualPrompt": "Ultra detailed English cinematic portrait prompt, 85mm lens, dramatic lighting, no text"
}`;

    const gem = await params.generateJsonWithGemini(aiPrompt, 9500).catch(() => null);
    if (gem?.name) {
      name = String(params.customName?.trim() || gem.name).slice(0, 56);
      role = String(gem.role || role).slice(0, 68);
      traits = String(gem.traits || traits).slice(0, 140);
      backstory = String(gem.backstory || backstory).slice(0, 260);
      catchphrase = String(gem.catchphrase || catchphrase).slice(0, 160);
      visualPrompt = String(gem.visualPrompt || visualPrompt).slice(0, 240);
      const foundV = VOICE_OPTIONS.find((v) => v.voiceName.toLowerCase() === String(gem.voiceName || params.voiceName || '').toLowerCase());
      if (foundV) voicePick = foundV;
    } else if (/mujer|ella|doctora|chica|madre|fiscal|reina|dama/i.test(desc)) {
      voicePick = VOICE_OPTIONS[3]; // Aoede
    }

    let mediaKind: 'photo' | 'video' = 'photo';
    let mediaUrl = '/assets/aistudio/2-CONSEJO_MADRE_6abd3218.jpg';
    let posterUrl = mediaUrl;
    let mediaSource: CharacterActorRecord['mediaSource'] = 'real_photo';

    // Handle REAL user-uploaded photo or video!
    if (params.uploadedDataUrl && params.uploadedDataUrl.startsWith('data:')) {
      const m = params.uploadedDataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (m) {
        const mime = m[1].toLowerCase();
        const buf = Buffer.from(m[2], 'base64');
        if (buf.byteLength > 1000 && buf.byteLength <= 12 * 1024 * 1024) {
          if (mime.startsWith('video/')) {
            const ext = mime.includes('webm') ? '.webm' : '.mp4';
            const vidFile = `${id}_src${ext}`;
            const vidDisk = path.join(this.mediaDir, vidFile);
            fs.writeFileSync(vidDisk, buf);
            const postFile = `${id}_poster.jpg`;
            const postDisk = path.join(this.mediaDir, postFile);
            await runFfmpegAsync(
              ['-i', vidDisk, '-frames:v', '1', '-q:v', '6', '-vf', 'scale=720:-2', postDisk],
              'actor_extract_frame'
            );
            mediaKind = 'video';
            mediaUrl = `/actor_media/${vidFile}`;
            posterUrl = fs.existsSync(postDisk) ? `/actor_media/${postFile}` : '/assets/aistudio/2-CONSEJO_MADRE_6abd3218.jpg';
            mediaSource = 'user_upload';
          } else {
            const ext = mime.includes('png') ? '.png' : mime.includes('webp') ? '.webp' : '.jpg';
            const imgFile = `${id}_photo${ext}`;
            const imgDisk = path.join(this.mediaDir, imgFile);
            fs.writeFileSync(imgDisk, buf);
            mediaKind = 'photo';
            mediaUrl = `/actor_media/${imgFile}`;
            posterUrl = mediaUrl;
            mediaSource = 'user_upload';
          }
        }
      }
    } else {
      // No user upload -> generate real AI portrait (or real fallback portrait)
      const imgFile = `${id}_ai.jpg`;
      const imgDisk = path.join(this.mediaDir, imgFile);
      const srcType = await fetchActorPortrait(visualPrompt, imgDisk);
      if (srcType && fs.existsSync(imgDisk)) {
        mediaKind = 'photo';
        mediaUrl = `/actor_media/${imgFile}`;
        posterUrl = mediaUrl;
        mediaSource = srcType;
      }
    }

    const rec: CharacterActorRecord = {
      id,
      name,
      role,
      description: desc,
      traits,
      backstory,
      catchphrase,
      voiceName: voicePick.voiceName,
      pitchFactor: voicePick.pitchFactor,
      visualPrompt,
      mediaKind,
      mediaUrl,
      posterUrl,
      mediaSource,
      injectedSeriesIds: [],
      createdAt: new Date().toISOString(),
    };

    this.actors.unshift(rec);
    this.save();
    return rec;
  }

  public async renderSpeakingSceneMp4(params: {
    actorId: string;
    line?: string;
    emotion?: string;
    synthesizeVocal: VocalSynthFn;
  }): Promise<{ actor: CharacterActorRecord; videoUrl: string; durationSec: number }> {
    const actor = this.actors.find((a) => a.id === params.actorId);
    if (!actor) throw new Error('Personaje no encontrado.');

    const line = String(params.line || actor.catchphrase || 'Estamos listos para hacer historia.').trim().slice(0, 220);
    const emotion = String(params.emotion || 'cinematográfica natural').trim();
    const srcDisk = this.resolveDiskMediaPath(actor.mediaUrl) || this.resolveDiskMediaPath(actor.posterUrl);
    if (!srcDisk) throw new Error('No se encontró la foto o video base del personaje.');

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'basa-actor-'));
    try {
      const rawVp = path.join(tmpDir, 'vraw.mp3');
      const tunedWav = path.join(tmpDir, 'vtuned.wav');
      const okVox = await params.synthesizeVocal(line, rawVp, emotion, 'es-US', 'es', actor.voiceName).catch(() => false);

      let audioPath = tunedWav;
      let dur = 5.5;
      if (okVox && fs.existsSync(rawVp) && fs.statSync(rawVp).size > 512) {
        const pf = actor.pitchFactor || 1.0;
        const okConv = await runFfmpegAsync(
          [
            '-i', rawVp,
            '-af', `aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,asetrate=48000*${pf.toFixed(3)},atempo=${(1 / pf).toFixed(3)},aresample=48000,highpass=f=85,equalizer=f=3200:t=q:w=1.1:g=2.5,acompressor=threshold=-18dB:ratio=3:attack=8:release=140,loudnorm=I=-14:TP=-1.0:LRA=11,asetpts=PTS-STARTPTS`,
            '-ac', '2', '-ar', '48000', '-c:a', 'pcm_s16le', tunedWav,
          ],
          'actor_voice_tune'
        );
        if (okConv && fs.existsSync(tunedWav)) {
          dur = Math.max(3.5, Math.min(20, Math.round((probeDurationSec(tunedWav) + 0.8) * 10) / 10));
        } else {
          audioPath = '';
        }
      } else {
        audioPath = '';
      }

      // If voice failed for any reason, generate gentle silence bed so video still plays cleanly
      if (!audioPath) {
        const silWav = path.join(tmpDir, 'sil.wav');
        await runFfmpegAsync(
          ['-f', 'lavfi', '-i', `anullsrc=r=48000:cl=stereo`, '-t', dur.toFixed(2), '-c:a', 'pcm_s16le', silWav],
          'actor_silence'
        );
        audioPath = silWav;
      }

      const nameFile = path.join(tmpDir, 'nm.txt');
      const roleFile = path.join(tmpDir, 'rl.txt');
      const subFile = path.join(tmpDir, 'sb.txt');
      fs.writeFileSync(nameFile, `● ${actor.name.toUpperCase()}`, 'utf-8');
      fs.writeFileSync(roleFile, `${actor.role} · VOZ ${actor.voiceName}`, 'utf-8');
      fs.writeFileSync(subFile, wrapText(`"${line}"`, 60, 2), 'utf-8');

      const outName = `speak_${actor.id}_${Date.now()}.mp4`;
      const outDisk = path.join(this.mediaDir, outName);
      const frames = Math.max(72, Math.round(dur * 24));
      const lut = LUT_COLOR_FILTERS['Hollywood Teal & Gold'];

      // Real speaking cinematic composite:
      //  • Keeps the user's REAL uploaded video (or photo with breathing zoompan)
      //  • Overlays real audio-driven live voice waveform bar synced to their speech!
      //  • Broadcast nameplate + synced subtitle + cinema vignette
      const vInputArgs =
        actor.mediaKind === 'video'
          ? ['-stream_loop', '-1', '-i', srcDisk]
          : ['-loop', '1', '-i', srcDisk];

      const vBaseFilter =
        actor.mediaKind === 'video'
          ? `[0:v]scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,${lut},vignette=PI/5,fps=24[vbg]`
          : `[0:v]scale=1440:810:force_original_aspect_ratio=increase,crop=1440:810,${lut},vignette=PI/5,zoompan=z='min(1.0+0.0008*on,1.10)':x='iw/2-(iw/zoom/2)':y='ih*0.38-(ih/zoom/2)':d=${frames}:s=1280x720:fps=24[vbg]`;

      const fc = [
        vBaseFilter,
        `[1:a]aformat=sample_fmts=fltp:sample_rates=48000:channel_layouts=stereo,apad=whole_dur=${dur.toFixed(2)},atrim=0:${dur.toFixed(2)},asetpts=PTS-STARTPTS,asplit=2[aout][awav]`,
        `[awav]showwaves=s=420x52:mode=cline:rate=24:colors=0xFFD700|0x48e1eb:scale=sqrt[wave]`,
        `[vbg][wave]overlay=x=32:y=H-188:format=auto,drawbox=x=0:y=0:w=iw:h=46:color=black@0.65:t=fill,drawbox=x=0:y=ih-122:w=iw:h=122:color=black@0.76:t=fill,drawtext=fontfile=${FONT_MONO}:textfile=${nameFile}:expansion=none:fontcolor=0xFFD700:fontsize=17:x=28:y=14,drawtext=fontfile=${FONT_BOLD}:textfile=${roleFile}:expansion=none:fontcolor=0x48e1eb:fontsize=13:x=w-tw-28:y=16,drawtext=fontfile=${FONT_REG}:textfile=${subFile}:expansion=none:fontcolor=white:fontsize=22:x=(w-text_w)/2:y=h-88:line_spacing=6,fade=t=in:st=0:d=0.25,fade=t=out:st=${Math.max(0.5, dur - 0.3).toFixed(2)}:d=0.3[vout]`,
      ].join(';');

      const okMp4 = await runFfmpegAsync(
        [
          ...vInputArgs,
          '-i', audioPath,
          '-filter_complex', fc,
          '-map', '[vout]',
          '-map', '[aout]',
          '-t', dur.toFixed(2),
          '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p',
          '-c:a', 'aac', '-b:a', '128k', '-ar', '48000', '-ac', '2',
          '-movflags', '+faststart',
          outDisk,
        ],
        'actor_speak_mp4'
      );

      if (!okMp4 || !fs.existsSync(outDisk)) {
        throw new Error('No se pudo renderizar el video parlante del personaje.');
      }

      this.pruneSpeakingClips();
      actor.lastSpeakingVideoUrl = `/actor_media/${outName}`;
      actor.lastSpokenLine = line;
      this.save();
      return {
        actor,
        videoUrl: actor.lastSpeakingVideoUrl,
        durationSec: Math.round(probeDurationSec(outDisk) * 10) / 10 || dur,
      };
    } finally {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  }

  public markInjectedSeries(actorId: string, seriesId: string) {
    const actor = this.actors.find((a) => a.id === actorId);
    if (!actor) return null;
    if (!actor.injectedSeriesIds.includes(seriesId)) {
      actor.injectedSeriesIds.push(seriesId);
      this.save();
    }
    return actor;
  }

  public deleteActor(actorId: string): boolean {
    const idx = this.actors.findIndex((a) => a.id === actorId);
    if (idx < 0) return false;
    this.actors.splice(idx, 1);
    this.save();
    return true;
  }
}
