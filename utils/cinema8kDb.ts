import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type CinemaFormat = 'Película' | 'Serie' | 'Telenovela' | 'Muñequitos 2D/3D/Anime';
export type StudioAssignment = 'A' | 'B';

export interface CinemaProjectRow {
  id: number;
  title: string;
  studioLine: StudioAssignment;
  formatType: CinemaFormat;
  visualStyle: string;
  aspectRatio: '16:9' | '9:16';
  targetResolution: string;
  fps: 24 | 30 | 60;
  synopsis: string;
  bible: Record<string, any>;
  dubbingLanguage: string;
  lutProfile: string;
  updatedAt: string;
}

export interface CinemaCharacterRow {
  id: number;
  projectId: number;
  name: string;
  role: string;
  appearance: string;
  wardrobe: string;
  voiceProfile: string;
  seedLock: number;
  refImagePath: string;
}

export interface CinemaSceneRow {
  id: number;
  projectId: number;
  chapterNum: number;
  shotOrder: number;
  title: string;
  location: string;
  cameraLens: string;
  cameraMove: string;
  lighting: string;
  environmentFx: string;
  dialogue: string;
  speakerName: string;
  vocalEmotion: string;
  visualPrompt: string;
  musicMood: string;
  foleyFx: string;
  durationSec: number;
  storyboardPath: string;
  clipPath: string;
  audioPath: string;
  status: 'Pendiente' | 'Grabando' | 'Renderizado' | 'Error';
}

export class Cinema8kDatabase {
  private db: DatabaseSync;
  private mediaDir: string;
  private snapshotsDir: string;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.mediaDir = path.join(dataDir, 'cinema_8k_media');
    this.snapshotsDir = path.join(dataDir, 'cinema_snapshots');
    fs.mkdirSync(this.mediaDir, { recursive: true });
    fs.mkdirSync(this.snapshotsDir, { recursive: true });

    const dbPath = path.join(dataDir, 'basa_studio_8k.db');
    this.db = new DatabaseSync(dbPath);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.initSchema();
  }

  public getMediaDir(): string {
    return this.mediaDir;
  }

  public getSnapshotsDir(): string {
    return this.snapshotsDir;
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS cinema_projects (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        studio_line TEXT NOT NULL DEFAULT 'B',
        format_type TEXT NOT NULL DEFAULT 'Película',
        visual_style TEXT NOT NULL DEFAULT 'Cine Fotorrealista IMAX 70mm',
        aspect_ratio TEXT NOT NULL DEFAULT '16:9',
        target_resolution TEXT NOT NULL DEFAULT '8K UHD (7680x4320)',
        fps INTEGER NOT NULL DEFAULT 24,
        synopsis TEXT NOT NULL DEFAULT '',
        bible_json TEXT NOT NULL DEFAULT '{}',
        dubbing_language TEXT NOT NULL DEFAULT 'es',
        lut_profile TEXT NOT NULL DEFAULT 'Hollywood Teal & Gold',
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS cinema_characters (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'Protagonista',
        appearance TEXT NOT NULL DEFAULT '',
        wardrobe TEXT NOT NULL DEFAULT '',
        voice_profile TEXT NOT NULL DEFAULT 'Voz Cinematográfica Neutra',
        seed_lock INTEGER NOT NULL DEFAULT 777100,
        ref_image_path TEXT NOT NULL DEFAULT '',
        FOREIGN KEY (project_id) REFERENCES cinema_projects(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS cinema_scenes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        project_id INTEGER NOT NULL,
        chapter_num INTEGER NOT NULL DEFAULT 1,
        shot_order INTEGER NOT NULL DEFAULT 1,
        title TEXT NOT NULL DEFAULT 'Escena 1',
        location TEXT NOT NULL DEFAULT 'Exterior Día',
        camera_lens TEXT NOT NULL DEFAULT '35mm Anamórfico',
        camera_move TEXT NOT NULL DEFAULT 'Travelling Frontal',
        lighting TEXT NOT NULL DEFAULT 'Hora Dorada Volumétrica',
        environment_fx TEXT NOT NULL DEFAULT 'Polvo en Suspensión + Luz Volumétrica',
        dialogue TEXT NOT NULL DEFAULT '',
        speaker_name TEXT NOT NULL DEFAULT 'Narrador',
        vocal_emotion TEXT NOT NULL DEFAULT 'Épica',
        visual_prompt TEXT NOT NULL DEFAULT '',
        music_mood TEXT NOT NULL DEFAULT 'Orquesta Sinfónica Épica',
        foley_fx TEXT NOT NULL DEFAULT 'Ambiente Urbano + Pasos',
        duration_sec REAL NOT NULL DEFAULT 4.0,
        storyboard_path TEXT NOT NULL DEFAULT '',
        clip_path TEXT NOT NULL DEFAULT '',
        audio_path TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'Pendiente',
        FOREIGN KEY (project_id) REFERENCES cinema_projects(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_cinema_chars_proj ON cinema_characters(project_id);
      CREATE INDEX IF NOT EXISTS idx_cinema_scenes_proj ON cinema_scenes(project_id, chapter_num, shot_order);
    `);
  }

  private safeJson<T>(raw: unknown, fallback: T): T {
    if (typeof raw !== 'string' || !raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  private mapProject(r: Record<string, unknown>): CinemaProjectRow {
    return {
      id: Number(r.id),
      title: String(r.title),
      studioLine: (String(r.studio_line) === 'A' ? 'A' : 'B') as StudioAssignment,
      formatType: String(r.format_type) as CinemaFormat,
      visualStyle: String(r.visual_style),
      aspectRatio: (String(r.aspect_ratio) === '9:16' ? '9:16' : '16:9'),
      targetResolution: String(r.target_resolution),
      fps: (Number(r.fps) === 60 ? 60 : Number(r.fps) === 30 ? 30 : 24) as 24 | 30 | 60,
      synopsis: String(r.synopsis),
      bible: this.safeJson<Record<string, any>>(r.bible_json, {}),
      dubbingLanguage: String(r.dubbing_language || 'es'),
      lutProfile: String(r.lut_profile || 'Hollywood Teal & Gold'),
      updatedAt: String(r.updated_at),
    };
  }

  private mapCharacter(r: Record<string, unknown>): CinemaCharacterRow {
    return {
      id: Number(r.id),
      projectId: Number(r.project_id),
      name: String(r.name),
      role: String(r.role),
      appearance: String(r.appearance),
      wardrobe: String(r.wardrobe),
      voiceProfile: String(r.voice_profile),
      seedLock: Number(r.seed_lock),
      refImagePath: String(r.ref_image_path),
    };
  }

  private mapScene(r: Record<string, unknown>): CinemaSceneRow {
    return {
      id: Number(r.id),
      projectId: Number(r.project_id),
      chapterNum: Number(r.chapter_num),
      shotOrder: Number(r.shot_order),
      title: String(r.title),
      location: String(r.location),
      cameraLens: String(r.camera_lens),
      cameraMove: String(r.camera_move),
      lighting: String(r.lighting),
      environmentFx: String(r.environment_fx),
      dialogue: String(r.dialogue),
      speakerName: String(r.speaker_name),
      vocalEmotion: String(r.vocal_emotion),
      visualPrompt: String(r.visual_prompt),
      musicMood: String(r.music_mood),
      foleyFx: String(r.foley_fx),
      durationSec: Number(r.duration_sec),
      storyboardPath: String(r.storyboard_path),
      clipPath: String(r.clip_path),
      audioPath: String(r.audio_path),
      status: String(r.status) as CinemaSceneRow['status'],
    };
  }

  public syncProjectJson(projectId: number) {
    const details = this.getProjectDetails(projectId);
    if (!details) return;
    const snapFile = path.join(this.snapshotsDir, `proyecto_${projectId}_autosave.json`);
    fs.writeFileSync(
      snapFile,
      JSON.stringify(
        {
          ...details.project,
          characters: details.characters,
          scenes: details.scenes,
          autosavedAt: new Date().toISOString(),
        },
        null,
        2
      ),
      'utf-8'
    );
  }

  public listProjects(): CinemaProjectRow[] {
    const rows = this.db.prepare('SELECT * FROM cinema_projects ORDER BY updated_at DESC').all() as Record<
      string,
      unknown
    >[];
    return rows.map((r) => this.mapProject(r));
  }

  public getProjectDetails(
    projectId: number
  ): { project: CinemaProjectRow; characters: CinemaCharacterRow[]; scenes: CinemaSceneRow[] } | null {
    const pRow = this.db.prepare('SELECT * FROM cinema_projects WHERE id = ?').get(projectId) as
      | Record<string, unknown>
      | undefined;
    if (!pRow) return null;
    const charRows = this.db
      .prepare('SELECT * FROM cinema_characters WHERE project_id = ? ORDER BY id ASC')
      .all(projectId) as Record<string, unknown>[];
    const sceneRows = this.db
      .prepare('SELECT * FROM cinema_scenes WHERE project_id = ? ORDER BY chapter_num ASC, shot_order ASC, id ASC')
      .all(projectId) as Record<string, unknown>[];
    return {
      project: this.mapProject(pRow),
      characters: charRows.map((c) => this.mapCharacter(c)),
      scenes: sceneRows.map((s) => this.mapScene(s)),
    };
  }

  public createProject(input: Partial<CinemaProjectRow>): CinemaProjectRow {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO cinema_projects (
          title, studio_line, format_type, visual_style, aspect_ratio, target_resolution,
          fps, synopsis, bible_json, dubbing_language, lut_profile, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(input.title || 'EL FORENSE: CÓDIGO EN 8K'),
        input.studioLine === 'A' ? 'A' : 'B',
        String(input.formatType || 'Película'),
        String(input.visualStyle || 'Cine Fotorrealista IMAX 70mm'),
        input.aspectRatio === '9:16' ? '9:16' : '16:9',
        String(input.targetResolution || '8K UHD (7680x4320)'),
        Number(input.fps) || 24,
        String(input.synopsis || ''),
        JSON.stringify(input.bible || {}),
        String(input.dubbingLanguage || 'es'),
        String(input.lutProfile || 'Hollywood Teal & Gold'),
        now
      );
    const id = Number(res.lastInsertRowid);
    this.syncProjectJson(id);
    return this.getProjectDetails(id)!.project;
  }

  public updateProject(id: number, patch: Partial<CinemaProjectRow>): CinemaProjectRow | null {
    const cur = this.getProjectDetails(id)?.project;
    if (!cur) return null;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE cinema_projects SET
          title = ?, studio_line = ?, format_type = ?, visual_style = ?, aspect_ratio = ?,
          target_resolution = ?, fps = ?, synopsis = ?, bible_json = ?,
          dubbing_language = ?, lut_profile = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(
        patch.title ?? cur.title,
        patch.studioLine ?? cur.studioLine,
        patch.formatType ?? cur.formatType,
        patch.visualStyle ?? cur.visualStyle,
        patch.aspectRatio ?? cur.aspectRatio,
        patch.targetResolution ?? cur.targetResolution,
        patch.fps ?? cur.fps,
        patch.synopsis ?? cur.synopsis,
        JSON.stringify(patch.bible ?? cur.bible),
        patch.dubbingLanguage ?? cur.dubbingLanguage,
        patch.lutProfile ?? cur.lutProfile,
        now,
        id
      );
    this.syncProjectJson(id);
    return this.getProjectDetails(id)!.project;
  }

  public deleteProject(id: number) {
    this.db.prepare('DELETE FROM cinema_projects WHERE id = ?').run(id);
    const snapFile = path.join(this.snapshotsDir, `proyecto_${id}_autosave.json`);
    if (fs.existsSync(snapFile)) fs.unlinkSync(snapFile);
  }

  public replaceProjectCastAndScenes(
    projectId: number,
    characters: Partial<CinemaCharacterRow>[],
    scenes: Partial<CinemaSceneRow>[]
  ) {
    this.db.prepare('DELETE FROM cinema_characters WHERE project_id = ?').run(projectId);
    this.db.prepare('DELETE FROM cinema_scenes WHERE project_id = ?').run(projectId);

    const insChar = this.db.prepare(
      `INSERT INTO cinema_characters (project_id, name, role, appearance, wardrobe, voice_profile, seed_lock, ref_image_path)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    characters.forEach((c, idx) => {
      insChar.run(
        projectId,
        String(c.name || `Personaje ${idx + 1}`),
        String(c.role || 'Protagonista'),
        String(c.appearance || ''),
        String(c.wardrobe || ''),
        String(c.voiceProfile || 'Voz Cinematográfica'),
        Number(c.seedLock) || 777100 + idx * 17,
        String(c.refImagePath || '')
      );
    });

    const insScene = this.db.prepare(
      `INSERT INTO cinema_scenes (
        project_id, chapter_num, shot_order, title, location, camera_lens, camera_move,
        lighting, environment_fx, dialogue, speaker_name, vocal_emotion, visual_prompt,
        music_mood, foley_fx, duration_sec, storyboard_path, clip_path, audio_path, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    scenes.forEach((s, idx) => {
      insScene.run(
        projectId,
        Number(s.chapterNum) || 1,
        Number(s.shotOrder) || idx + 1,
        String(s.title || `Toma ${idx + 1}`),
        String(s.location || 'Santo Domingo Studio Stage'),
        String(s.cameraLens || '35mm Anamórfico'),
        String(s.cameraMove || 'Travelling Frontal'),
        String(s.lighting || 'Hora Dorada Volumétrica'),
        String(s.environmentFx || 'Atmósfera Cinematográfica'),
        String(s.dialogue || ''),
        String(s.speakerName || 'Alex Rivera'),
        String(s.vocalEmotion || 'Dramática'),
        String(s.visualPrompt || ''),
        String(s.musicMood || 'Orquesta Sinfónica Épica'),
        String(s.foleyFx || 'Ambiente de Estudio + Impacto'),
        Number(s.durationSec) || 4.0,
        String(s.storyboardPath || ''),
        String(s.clipPath || ''),
        String(s.audioPath || ''),
        String(s.status || 'Pendiente')
      );
    });

    this.db.prepare('UPDATE cinema_projects SET updated_at = ? WHERE id = ?').run(new Date().toISOString(), projectId);
    this.syncProjectJson(projectId);
  }

  public addCharacter(projectId: number, c: Partial<CinemaCharacterRow>): CinemaCharacterRow {
    const res = this.db
      .prepare(
        `INSERT INTO cinema_characters (project_id, name, role, appearance, wardrobe, voice_profile, seed_lock, ref_image_path)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        projectId,
        String(c.name || 'Nuevo Personaje'),
        String(c.role || 'Reparto'),
        String(c.appearance || 'Rasgos cinematográficos definidos'),
        String(c.wardrobe || 'Vestuario de producción'),
        String(c.voiceProfile || 'Voz Principal'),
        Number(c.seedLock) || Math.floor(100000 + Math.random() * 899999),
        String(c.refImagePath || '')
      );
    this.syncProjectJson(projectId);
    const row = this.db.prepare('SELECT * FROM cinema_characters WHERE id = ?').get(Number(res.lastInsertRowid)) as Record<
      string,
      unknown
    >;
    return this.mapCharacter(row);
  }

  public updateCharacter(charId: number, patch: Partial<CinemaCharacterRow>): CinemaCharacterRow | null {
    const curRow = this.db.prepare('SELECT * FROM cinema_characters WHERE id = ?').get(charId) as
      | Record<string, unknown>
      | undefined;
    if (!curRow) return null;
    const cur = this.mapCharacter(curRow);
    this.db
      .prepare(
        `UPDATE cinema_characters SET name=?, role=?, appearance=?, wardrobe=?, voice_profile=?, seed_lock=?, ref_image_path=? WHERE id=?`
      )
      .run(
        patch.name ?? cur.name,
        patch.role ?? cur.role,
        patch.appearance ?? cur.appearance,
        patch.wardrobe ?? cur.wardrobe,
        patch.voiceProfile ?? cur.voiceProfile,
        patch.seedLock ?? cur.seedLock,
        patch.refImagePath ?? cur.refImagePath,
        charId
      );
    this.syncProjectJson(cur.projectId);
    const updated = this.db.prepare('SELECT * FROM cinema_characters WHERE id = ?').get(charId) as Record<
      string,
      unknown
    >;
    return this.mapCharacter(updated);
  }

  public deleteCharacter(charId: number) {
    const row = this.db.prepare('SELECT project_id FROM cinema_characters WHERE id = ?').get(charId) as
      | { project_id: number }
      | undefined;
    this.db.prepare('DELETE FROM cinema_characters WHERE id = ?').run(charId);
    if (row) this.syncProjectJson(row.project_id);
  }

  public addScene(projectId: number, s: Partial<CinemaSceneRow>): CinemaSceneRow {
    const res = this.db
      .prepare(
        `INSERT INTO cinema_scenes (
          project_id, chapter_num, shot_order, title, location, camera_lens, camera_move,
          lighting, environment_fx, dialogue, speaker_name, vocal_emotion, visual_prompt,
          music_mood, foley_fx, duration_sec, storyboard_path, clip_path, audio_path, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        projectId,
        Number(s.chapterNum) || 1,
        Number(s.shotOrder) || 99,
        String(s.title || 'Nueva Toma'),
        String(s.location || 'Interior Estudio BASA'),
        String(s.cameraLens || '50mm Cine Prime'),
        String(s.cameraMove || 'Dolly In Lento'),
        String(s.lighting || 'Neon Cyan + Dorado'),
        String(s.environmentFx || 'Lluvia Ligera / Reflejos'),
        String(s.dialogue || 'La escena comienza ahora.'),
        String(s.speakerName || 'Alex Rivera'),
        String(s.vocalEmotion || 'Determinado'),
        String(s.visualPrompt || 'Cinematic wide shot, 8K film look, dramatic lighting'),
        String(s.musicMood || 'Orquesta Sinfónica Épica'),
        String(s.foleyFx || 'Viento + Pasos'),
        Number(s.durationSec) || 4.0,
        String(s.storyboardPath || ''),
        String(s.clipPath || ''),
        String(s.audioPath || ''),
        String(s.status || 'Pendiente')
      );
    this.syncProjectJson(projectId);
    const row = this.db.prepare('SELECT * FROM cinema_scenes WHERE id = ?').get(Number(res.lastInsertRowid)) as Record<
      string,
      unknown
    >;
    return this.mapScene(row);
  }

  public getScene(sceneId: number): CinemaSceneRow | null {
    const row = this.db.prepare('SELECT * FROM cinema_scenes WHERE id = ?').get(sceneId) as
      | Record<string, unknown>
      | undefined;
    return row ? this.mapScene(row) : null;
  }

  public updateScene(sceneId: number, patch: Partial<CinemaSceneRow>): CinemaSceneRow | null {
    const cur = this.getScene(sceneId);
    if (!cur) return null;
    this.db
      .prepare(
        `UPDATE cinema_scenes SET
          chapter_num=?, shot_order=?, title=?, location=?, camera_lens=?, camera_move=?,
          lighting=?, environment_fx=?, dialogue=?, speaker_name=?, vocal_emotion=?,
          visual_prompt=?, music_mood=?, foley_fx=?, duration_sec=?,
          storyboard_path=?, clip_path=?, audio_path=?, status=?
         WHERE id=?`
      )
      .run(
        patch.chapterNum ?? cur.chapterNum,
        patch.shotOrder ?? cur.shotOrder,
        patch.title ?? cur.title,
        patch.location ?? cur.location,
        patch.cameraLens ?? cur.cameraLens,
        patch.cameraMove ?? cur.cameraMove,
        patch.lighting ?? cur.lighting,
        patch.environmentFx ?? cur.environmentFx,
        patch.dialogue ?? cur.dialogue,
        patch.speakerName ?? cur.speakerName,
        patch.vocalEmotion ?? cur.vocalEmotion,
        patch.visualPrompt ?? cur.visualPrompt,
        patch.musicMood ?? cur.musicMood,
        patch.foleyFx ?? cur.foleyFx,
        patch.durationSec ?? cur.durationSec,
        patch.storyboardPath ?? cur.storyboardPath,
        patch.clipPath ?? cur.clipPath,
        patch.audioPath ?? cur.audioPath,
        patch.status ?? cur.status,
        sceneId
      );
    this.syncProjectJson(cur.projectId);
    return this.getScene(sceneId);
  }

  public deleteScene(sceneId: number) {
    const cur = this.getScene(sceneId);
    this.db.prepare('DELETE FROM cinema_scenes WHERE id = ?').run(sceneId);
    if (cur) this.syncProjectJson(cur.projectId);
  }

  public pruneCinemaMedia(maxFiles = 18) {
    try {
      const keep = new Set<string>();
      const rows = this.db.prepare('SELECT storyboard_path, clip_path, audio_path FROM cinema_scenes').all() as {
        storyboard_path: string;
        clip_path: string;
        audio_path: string;
      }[];
      rows.forEach((r) => {
        [r.storyboard_path, r.clip_path, r.audio_path].forEach((u) => {
          if (u) keep.add(path.basename(u));
        });
      });

      if (!fs.existsSync(this.mediaDir)) return;
      const diskFiles = fs
        .readdirSync(this.mediaDir)
        .map((n) => {
          const full = path.join(this.mediaDir, n);
          return { name: n, full, mtime: fs.statSync(full).mtimeMs };
        })
        .sort((a, b) => b.mtime - a.mtime);

      // Keep referenced files up to maxFiles limit, delete older unreferenced clips
      let unkeptDeleted = 0;
      diskFiles.forEach((f, idx) => {
        if ((!keep.has(f.name) && unkeptDeleted >= 0) || idx >= maxFiles + 12) {
          try {
            fs.unlinkSync(f.full);
            unkeptDeleted += 1;
          } catch {
            // ignore
          }
        }
      });
    } catch {
      // ignore prune issues
    }
  }
}
