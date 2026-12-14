import { SavedMediaProject } from '../types';

const DB_NAME = 'basa_studio_projects_v1';
const STORE_NAME = 'projects';
const LS_FALLBACK_KEY = 'basa_studio_projects_fallback_v1';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB not supported'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed opening IndexedDB'));
  });
}

function readLocalFallback(): SavedMediaProject[] {
  try {
    const raw = localStorage.getItem(LS_FALLBACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalFallback(items: SavedMediaProject[]): void {
  try {
    // Store lightweight index / metadata so localStorage never crashes on big media blobs
    const compact = items.slice(0, 25).map((item) => ({
      ...item,
      mediaDataUrl:
        item.mediaDataUrl && item.mediaDataUrl.length < 180000 ? item.mediaDataUrl : undefined,
      previewUrl:
        item.previewUrl && item.previewUrl.length < 180000 ? item.previewUrl : undefined,
    }));
    localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(compact));
  } catch {
    // ignore quota issues
  }
}

export async function listProjects(): Promise<SavedMediaProject[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? (req.result as SavedMediaProject[]) : [];
        items.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        resolve(items);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return readLocalFallback();
  }
}

export async function saveProject(
  project: Omit<SavedMediaProject, 'createdAt' | 'updatedAt'> & {
    createdAt?: string;
    updatedAt?: string;
  }
): Promise<SavedMediaProject> {
  const now = new Date().toISOString();
  const full: SavedMediaProject = {
    ...project,
    createdAt: project.createdAt || now,
    updatedAt: now,
  };

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(full);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // fallback handled below
  }

  const all = await listProjects().catch(() => readLocalFallback());
  const existsIdx = all.findIndex((x) => x.id === full.id);
  const next = existsIdx >= 0 ? all.map((x, idx) => (idx === existsIdx ? full : x)) : [full, ...all];
  writeLocalFallback(next);

  return full;
}

export async function deleteProject(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
  const next = readLocalFallback().filter((item) => item.id !== id);
  writeLocalFallback(next);
}

/**
 * Triggers clean browser download for PNG, JPG, WAV, MP3, MP4, WEBM, TXT or JSON.
 */
export function downloadProjectAsset(project: SavedMediaProject, formatHint?: string): void {
  const safeSlug = (project.title || 'proyecto_basa')
    .toLowerCase()
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_|_$/g, '');

  const url = project.mediaDataUrl || project.previewUrl;
  if (url) {
    const ext =
      formatHint ||
      (url.includes('.mp4')
        ? 'mp4'
        : url.includes('.webm')
        ? 'webm'
        : url.includes('.wav')
        ? 'wav'
        : url.includes('.mp3')
        ? 'mp3'
        : url.includes('image/jpeg') || url.includes('.jpg') || url.includes('.jpeg')
        ? 'jpg'
        : 'png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeSlug}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return;
  }

  const textBody = project.textContent || JSON.stringify(project.payload || project, null, 2);
  const blob = new Blob([textBody], { type: 'text/plain;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = `${safeSlug}.${project.type === 'character' ? 'json' : 'txt'}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2000);
}
