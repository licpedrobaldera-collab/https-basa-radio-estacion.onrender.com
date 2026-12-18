import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export type StudioMode = 'agent' | 'custom' | 'remix';
export type VersionVariant = 'original' | 'acustica' | 'bailable' | 'remix' | 'extended';
export type StemType = 'lead_vocal' | 'backing_vocals' | 'bass' | 'percussion' | 'harmony';

export interface ProjectRow {
  id: string;
  title: string;
  mode: StudioMode;
  genres: string[];
  region: string;
  bpm: number;
  musicalKey: string;
  targetDurationSec: number;
  vocalType: string;
  language: string;
  prompt: string;
  lyrics: string;
  tags: string[];
  referenceId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StemAssetRow {
  id: string;
  versionId: string;
  stemType: StemType;
  label: string;
  fileUrl: string;
  gainDb: number;
  pan: number;
  muted: boolean;
  soloed: boolean;
  createdAt: string;
}

export interface TrackVersionRow {
  id: string;
  projectId: string;
  title: string;
  variantLabel: string;
  variantSlug: VersionVariant;
  status: 'queued' | 'rendering' | 'ready' | 'failed';
  bpm: number;
  musicalKey: string;
  durationSec: number;
  lufsIntegrated: number;
  engineUsed: string;
  masterMp3Url: string;
  masterWavUrl: string;
  instrumentalUrl: string;
  vocalUrl: string;
  videoMp4Url: string;
  coverUrl: string;
  waveform: number[];
  lyrics: string;
  genres: string[];
  vocalType: string;
  language: string;
  stems: StemAssetRow[];
  createdAt: string;
}

export interface PromptHistoryRow {
  id: string;
  projectId: string;
  mode: StudioMode;
  modelUsed: string;
  promptText: string;
  genres: string[];
  createdAt: string;
}

export interface AudioReferenceRow {
  id: string;
  filename: string;
  sourceType: 'upload' | 'hum_20s';
  durationSec: number;
  detectedBpm: number;
  fileUrl: string;
  pitchContour: number[];
  createdAt: string;
}

export class YoelfriStudioDb {
  private db: DatabaseSync;
  private snapshotPath: string;
  private mediaDir: string;

  constructor(dataDir: string) {
    fs.mkdirSync(dataDir, { recursive: true });
    this.mediaDir = path.join(dataDir, 'yoelfri_media');
    fs.mkdirSync(this.mediaDir, { recursive: true });
    this.snapshotPath = path.join(dataDir, 'yoelfri_snapshots.json');

    const dbFile = path.join(dataDir, 'yoelfri_studio.db');
    this.db = new DatabaseSync(dbFile);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.initSchema();
  }

  public getMediaDir(): string {
    return this.mediaDir;
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS audio_references (
        id TEXT PRIMARY KEY,
        filename TEXT NOT NULL,
        source_type TEXT NOT NULL,
        duration_sec REAL NOT NULL,
        detected_bpm INTEGER NOT NULL,
        file_url TEXT NOT NULL,
        pitch_contour_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS projects (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        mode TEXT NOT NULL,
        genres_json TEXT NOT NULL,
        region TEXT NOT NULL,
        bpm INTEGER NOT NULL,
        musical_key TEXT NOT NULL,
        target_duration_sec INTEGER NOT NULL,
        vocal_type TEXT NOT NULL,
        language TEXT NOT NULL,
        prompt TEXT NOT NULL,
        lyrics TEXT NOT NULL,
        tags_json TEXT NOT NULL,
        reference_id TEXT,
        snapshot_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS track_versions (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        title TEXT NOT NULL,
        variant_label TEXT NOT NULL,
        variant_slug TEXT NOT NULL,
        status TEXT NOT NULL,
        bpm INTEGER NOT NULL,
        musical_key TEXT NOT NULL,
        duration_sec REAL NOT NULL,
        lufs_integrated REAL NOT NULL,
        engine_used TEXT NOT NULL,
        master_mp3_url TEXT NOT NULL,
        master_wav_url TEXT NOT NULL,
        instrumental_url TEXT NOT NULL,
        vocal_url TEXT NOT NULL,
        video_mp4_url TEXT NOT NULL,
        cover_url TEXT NOT NULL,
        waveform_json TEXT NOT NULL,
        lyrics TEXT NOT NULL,
        genres_json TEXT NOT NULL,
        vocal_type TEXT NOT NULL,
        language TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS prompt_history (
        id TEXT PRIMARY KEY,
        project_id TEXT NOT NULL,
        mode TEXT NOT NULL,
        model_used TEXT NOT NULL,
        prompt_text TEXT NOT NULL,
        genres_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS stem_assets (
        id TEXT PRIMARY KEY,
        version_id TEXT NOT NULL,
        stem_type TEXT NOT NULL,
        label TEXT NOT NULL,
        file_url TEXT NOT NULL,
        gain_db REAL NOT NULL DEFAULT 0,
        pan REAL NOT NULL DEFAULT 0,
        muted INTEGER NOT NULL DEFAULT 0,
        soloed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        FOREIGN KEY (version_id) REFERENCES track_versions(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_versions_project ON track_versions(project_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_stems_version ON stem_assets(version_id);
      CREATE INDEX IF NOT EXISTS idx_prompts_project ON prompt_history(project_id, created_at DESC);
    `);
  }

  private safeJsonParse<T>(raw: unknown, fallback: T): T {
    if (typeof raw !== 'string' || !raw) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  public upsertProject(input: Partial<ProjectRow> & { id: string }): ProjectRow {
    const now = new Date().toISOString();
    const existing = this.getProject(input.id);
    const merged: ProjectRow = {
      id: input.id,
      title: String(input.title ?? existing?.title ?? 'SESIÓN BASA × YOELFRI'),
      mode: (input.mode ?? existing?.mode ?? 'agent') as StudioMode,
      genres: Array.isArray(input.genres) ? input.genres.slice(0, 3) : existing?.genres ?? ['Bachata Moderna / Urbana'],
      region: String(input.region ?? existing?.region ?? 'República Dominicana'),
      bpm: Number(input.bpm ?? existing?.bpm ?? 126),
      musicalKey: String(input.musicalKey ?? existing?.musicalKey ?? 'A Minor'),
      targetDurationSec: Number(input.targetDurationSec ?? existing?.targetDurationSec ?? 48),
      vocalType: String(input.vocalType ?? existing?.vocalType ?? 'Masculina Juvenil'),
      language: String(input.language ?? existing?.language ?? 'es'),
      prompt: String(input.prompt ?? existing?.prompt ?? ''),
      lyrics: String(input.lyrics ?? existing?.lyrics ?? ''),
      tags: Array.isArray(input.tags) ? input.tags : existing?.tags ?? ['48kHz', '-14 LUFS', 'Fusion IA'],
      referenceId: input.referenceId !== undefined ? input.referenceId : existing?.referenceId ?? null,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    };

    const stmt = this.db.prepare(`
      INSERT INTO projects (
        id, title, mode, genres_json, region, bpm, musical_key,
        target_duration_sec, vocal_type, language, prompt, lyrics,
        tags_json, reference_id, snapshot_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        title=excluded.title,
        mode=excluded.mode,
        genres_json=excluded.genres_json,
        region=excluded.region,
        bpm=excluded.bpm,
        musical_key=excluded.musical_key,
        target_duration_sec=excluded.target_duration_sec,
        vocal_type=excluded.vocal_type,
        language=excluded.language,
        prompt=excluded.prompt,
        lyrics=excluded.lyrics,
        tags_json=excluded.tags_json,
        reference_id=excluded.reference_id,
        snapshot_json=excluded.snapshot_json,
        updated_at=excluded.updated_at
    `);

    stmt.run(
      merged.id,
      merged.title,
      merged.mode,
      JSON.stringify(merged.genres),
      merged.region,
      merged.bpm,
      merged.musicalKey,
      merged.targetDurationSec,
      merged.vocalType,
      merged.language,
      merged.prompt,
      merged.lyrics,
      JSON.stringify(merged.tags),
      merged.referenceId,
      JSON.stringify(merged),
      merged.createdAt,
      merged.updatedAt
    );

    this.writeReactiveSnapshotFile();
    return merged;
  }

  public getProject(id: string): ProjectRow | null {
    const row = this.db.prepare('SELECT * FROM projects WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      title: String(row.title),
      mode: String(row.mode) as StudioMode,
      genres: this.safeJsonParse<string[]>(row.genres_json, []),
      region: String(row.region),
      bpm: Number(row.bpm),
      musicalKey: String(row.musical_key),
      targetDurationSec: Number(row.target_duration_sec),
      vocalType: String(row.vocal_type),
      language: String(row.language),
      prompt: String(row.prompt),
      lyrics: String(row.lyrics),
      tags: this.safeJsonParse<string[]>(row.tags_json, []),
      referenceId: row.reference_id ? String(row.reference_id) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    };
  }

  public listProjects(limit = 30): ProjectRow[] {
    const rows = this.db.prepare('SELECT * FROM projects ORDER BY updated_at DESC LIMIT ?').all(limit) as Record<
      string,
      unknown
    >[];
    return rows.map((row) => ({
      id: String(row.id),
      title: String(row.title),
      mode: String(row.mode) as StudioMode,
      genres: this.safeJsonParse<string[]>(row.genres_json, []),
      region: String(row.region),
      bpm: Number(row.bpm),
      musicalKey: String(row.musical_key),
      targetDurationSec: Number(row.target_duration_sec),
      vocalType: String(row.vocal_type),
      language: String(row.language),
      prompt: String(row.prompt),
      lyrics: String(row.lyrics),
      tags: this.safeJsonParse<string[]>(row.tags_json, []),
      referenceId: row.reference_id ? String(row.reference_id) : null,
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }));
  }

  public addPromptHistory(entry: Omit<PromptHistoryRow, 'createdAt'>): PromptHistoryRow {
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO prompt_history (id, project_id, mode, model_used, prompt_text, genres_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.id,
        entry.projectId,
        entry.mode,
        entry.modelUsed,
        entry.promptText,
        JSON.stringify(entry.genres),
        createdAt
      );
    this.writeReactiveSnapshotFile();
    return { ...entry, createdAt };
  }

  public listPromptHistory(limit = 40): PromptHistoryRow[] {
    const rows = this.db
      .prepare('SELECT * FROM prompt_history ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      projectId: String(r.project_id),
      mode: String(r.mode) as StudioMode,
      modelUsed: String(r.model_used),
      promptText: String(r.prompt_text),
      genres: this.safeJsonParse<string[]>(r.genres_json, []),
      createdAt: String(r.created_at),
    }));
  }

  public upsertAudioReference(ref: Omit<AudioReferenceRow, 'createdAt'>): AudioReferenceRow {
    const createdAt = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO audio_references (id, filename, source_type, duration_sec, detected_bpm, file_url, pitch_contour_json, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
          filename=excluded.filename,
          duration_sec=excluded.duration_sec,
          detected_bpm=excluded.detected_bpm,
          file_url=excluded.file_url,
          pitch_contour_json=excluded.pitch_contour_json`
      )
      .run(
        ref.id,
        ref.filename,
        ref.sourceType,
        ref.durationSec,
        ref.detectedBpm,
        ref.fileUrl,
        JSON.stringify(ref.pitchContour),
        createdAt
      );
    this.writeReactiveSnapshotFile();
    return { ...ref, createdAt };
  }

  public listAudioReferences(limit = 20): AudioReferenceRow[] {
    const rows = this.db
      .prepare('SELECT * FROM audio_references ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Record<string, unknown>[];
    return rows.map((r) => ({
      id: String(r.id),
      filename: String(r.filename),
      sourceType: String(r.source_type) as 'upload' | 'hum_20s',
      durationSec: Number(r.duration_sec),
      detectedBpm: Number(r.detected_bpm),
      fileUrl: String(r.file_url),
      pitchContour: this.safeJsonParse<number[]>(r.pitch_contour_json, []),
      createdAt: String(r.created_at),
    }));
  }

  public getAudioReference(id: string): AudioReferenceRow | null {
    const r = this.db.prepare('SELECT * FROM audio_references WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!r) return null;
    return {
      id: String(r.id),
      filename: String(r.filename),
      sourceType: String(r.source_type) as 'upload' | 'hum_20s',
      durationSec: Number(r.duration_sec),
      detectedBpm: Number(r.detected_bpm),
      fileUrl: String(r.file_url),
      pitchContour: this.safeJsonParse<number[]>(r.pitch_contour_json, []),
      createdAt: String(r.created_at),
    };
  }

  public upsertTrackVersion(
    v: Omit<TrackVersionRow, 'stems' | 'createdAt'> & { stems?: Omit<StemAssetRow, 'createdAt'>[] }
  ): TrackVersionRow {
    const existing = this.getTrackVersion(v.id);
    const createdAt = existing?.createdAt ?? new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO track_versions (
          id, project_id, title, variant_label, variant_slug, status, bpm, musical_key,
          duration_sec, lufs_integrated, engine_used, master_mp3_url, master_wav_url,
          instrumental_url, vocal_url, video_mp4_url, cover_url, waveform_json, lyrics,
          genres_json, vocal_type, language, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          title=excluded.title,
          variant_label=excluded.variant_label,
          status=excluded.status,
          bpm=excluded.bpm,
          musical_key=excluded.musical_key,
          duration_sec=excluded.duration_sec,
          lufs_integrated=excluded.lufs_integrated,
          engine_used=excluded.engine_used,
          master_mp3_url=excluded.master_mp3_url,
          master_wav_url=excluded.master_wav_url,
          instrumental_url=excluded.instrumental_url,
          vocal_url=excluded.vocal_url,
          video_mp4_url=excluded.video_mp4_url,
          cover_url=excluded.cover_url,
          waveform_json=excluded.waveform_json,
          lyrics=excluded.lyrics,
          genres_json=excluded.genres_json,
          vocal_type=excluded.vocal_type,
          language=excluded.language`
      )
      .run(
        v.id,
        v.projectId,
        v.title,
        v.variantLabel,
        v.variantSlug,
        v.status,
        v.bpm,
        v.musicalKey,
        v.durationSec,
        v.lufsIntegrated,
        v.engineUsed,
        v.masterMp3Url,
        v.masterWavUrl,
        v.instrumentalUrl,
        v.vocalUrl,
        v.videoMp4Url,
        v.coverUrl,
        JSON.stringify(v.waveform),
        v.lyrics,
        JSON.stringify(v.genres),
        v.vocalType,
        v.language,
        createdAt
      );

    if (Array.isArray(v.stems)) {
      this.db.prepare('DELETE FROM stem_assets WHERE version_id = ?').run(v.id);
      const insertStem = this.db.prepare(
        `INSERT INTO stem_assets (id, version_id, stem_type, label, file_url, gain_db, pan, muted, soloed, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const s of v.stems) {
        insertStem.run(
          s.id,
          v.id,
          s.stemType,
          s.label,
          s.fileUrl,
          s.gainDb,
          s.pan,
          s.muted ? 1 : 0,
          s.soloed ? 1 : 0,
          createdAt
        );
      }
    }

    this.writeReactiveSnapshotFile();
    return this.getTrackVersion(v.id)!;
  }

  public getStemsForVersion(versionId: string): StemAssetRow[] {
    const rows = this.db.prepare('SELECT * FROM stem_assets WHERE version_id = ?').all(versionId) as Record<
      string,
      unknown
    >[];
    return rows.map((r) => ({
      id: String(r.id),
      versionId: String(r.version_id),
      stemType: String(r.stem_type) as StemType,
      label: String(r.label),
      fileUrl: String(r.file_url),
      gainDb: Number(r.gain_db),
      pan: Number(r.pan),
      muted: Boolean(r.muted),
      soloed: Boolean(r.soloed),
      createdAt: String(r.created_at),
    }));
  }

  public getTrackVersion(id: string): TrackVersionRow | null {
    const r = this.db.prepare('SELECT * FROM track_versions WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!r) return null;
    return this.mapTrackVersionRow(r);
  }

  public listTrackVersions(limit = 36): TrackVersionRow[] {
    const rows = this.db
      .prepare('SELECT * FROM track_versions ORDER BY created_at DESC LIMIT ?')
      .all(limit) as Record<string, unknown>[];
    return rows.map((r) => this.mapTrackVersionRow(r));
  }

  private mapTrackVersionRow(r: Record<string, unknown>): TrackVersionRow {
    const id = String(r.id);
    return {
      id,
      projectId: String(r.project_id),
      title: String(r.title),
      variantLabel: String(r.variant_label),
      variantSlug: String(r.variant_slug) as VersionVariant,
      status: String(r.status) as TrackVersionRow['status'],
      bpm: Number(r.bpm),
      musicalKey: String(r.musical_key),
      durationSec: Number(r.duration_sec),
      lufsIntegrated: Number(r.lufs_integrated),
      engineUsed: String(r.engine_used),
      masterMp3Url: String(r.master_mp3_url),
      masterWavUrl: String(r.master_wav_url),
      instrumentalUrl: String(r.instrumental_url),
      vocalUrl: String(r.vocal_url),
      videoMp4Url: String(r.video_mp4_url),
      coverUrl: String(r.cover_url),
      waveform: this.safeJsonParse<number[]>(r.waveform_json, []),
      lyrics: String(r.lyrics),
      genres: this.safeJsonParse<string[]>(r.genres_json, []),
      vocalType: String(r.vocal_type),
      language: String(r.language),
      stems: this.getStemsForVersion(id),
      createdAt: String(r.created_at),
    };
  }

  /**
   * Keeps data/yoelfri_media compact (< 14 MB) so the production build stays well under 250 MB.
   */
  public pruneMediaFiles(maxVersionsToKeep = 6) {
    try {
      const keepUrls = new Set<string>();
      const recent = this.listTrackVersions(maxVersionsToKeep);
      for (const v of recent) {
        [v.masterMp3Url, v.masterWavUrl, v.instrumentalUrl, v.vocalUrl, v.videoMp4Url].forEach((u) => {
          if (u) keepUrls.add(path.basename(u));
        });
        v.stems.forEach((s) => {
          if (s.fileUrl) keepUrls.add(path.basename(s.fileUrl));
        });
      }
      for (const ref of this.listAudioReferences(4)) {
        if (ref.fileUrl) keepUrls.add(path.basename(ref.fileUrl));
      }

      if (!fs.existsSync(this.mediaDir)) return;
      for (const fname of fs.readdirSync(this.mediaDir)) {
        if (!keepUrls.has(fname)) {
          try {
            fs.unlinkSync(path.join(this.mediaDir, fname));
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // ignore prune issues
    }
  }

  private writeReactiveSnapshotFile() {
    try {
      const snapshot = {
        savedAt: new Date().toISOString(),
        projects: this.listProjects(12),
        versionsCount: this.listTrackVersions(30).length,
        referencesCount: this.listAudioReferences(10).length,
      };
      fs.writeFileSync(this.snapshotPath, JSON.stringify(snapshot, null, 2), 'utf-8');
    } catch {
      // ignore snapshot failure
    }
  }
}
