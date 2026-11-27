import type { Id, Project } from '../model/types';

/**
 * A small IndexedDB wrapper. Two stores: "projects" holds the project JSON, "media" holds
 * the imported files as Blobs, so a reload brings both back.
 */

const DB_NAME = 'inpoint';
const VERSION = 1;
const PROJECTS = 'projects';
const MEDIA = 'media';
const CURRENT = 'current';

export interface StoredMedia {
  blob: Blob;
  name: string;
  type: string;
}

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB is not available'));
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECTS)) db.createObjectStore(PROJECTS);
      if (!db.objectStoreNames.contains(MEDIA)) db.createObjectStore(MEDIA);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  opening.catch(() => (opening = null));
  return opening;
}

async function run<T>(store: string, mode: IDBTransactionMode, action: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = action(tx.objectStore(store));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error ?? request.error);
    tx.onabort = () => reject(tx.error ?? new Error('Transaction aborted'));
  });
}

export const saveProject = (project: Project) => run(PROJECTS, 'readwrite', (s) => s.put(project, CURRENT));

export const loadProject = () => run<Project | undefined>(PROJECTS, 'readonly', (s) => s.get(CURRENT));

export const saveMedia = (id: Id, file: File) =>
  run(MEDIA, 'readwrite', (s) => s.put({ blob: file, name: file.name, type: file.type } satisfies StoredMedia, id));

export const loadMedia = (id: Id) => run<StoredMedia | undefined>(MEDIA, 'readonly', (s) => s.get(id));

export const mediaIds = () => run<IDBValidKey[]>(MEDIA, 'readonly', (s) => s.getAllKeys());

export const deleteMedia = (id: Id) => run(MEDIA, 'readwrite', (s) => s.delete(id));

export const clearMedia = () => run(MEDIA, 'readwrite', (s) => s.clear());

/** For tests: close the connection so the database can be deleted and reopened. */
export async function resetConnection() {
  const db = await opening?.catch(() => null);
  db?.close();
  opening = null;
}
