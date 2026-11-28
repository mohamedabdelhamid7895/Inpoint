import { mediaFile } from '../media/mediaRegistry';
import type { Id, Project } from '../model/types';

/** Decoded pictures for photo characters, loaded once per asset. */

type Picture = ImageBitmap | HTMLImageElement;
const pictures = new Map<Id, Picture | null>();
const pending = new Map<Id, Promise<Picture | null>>();
const listeners = new Set<() => void>();

/** Called when a picture finishes loading, so the preview can redraw. */
export function onPhotoReady(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function decode(file: Blob): Promise<Picture> {
  if (typeof createImageBitmap === 'function') return createImageBitmap(file);
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Loads (once) a picture. Resolves to null if it can't be read. */
export function loadPhoto(assetId: Id): Promise<Picture | null> {
  if (pictures.has(assetId)) return Promise.resolve(pictures.get(assetId)!);
  let job = pending.get(assetId);
  if (!job) {
    const file = mediaFile(assetId);
    job = (file ? decode(file) : Promise.reject(new Error('missing')))
      .catch(() => null)
      .then((picture) => {
        pictures.set(assetId, picture);
        pending.delete(assetId);
        listeners.forEach((l) => l());
        return picture;
      });
    pending.set(assetId, job);
  }
  return job;
}

/** The picture if it's loaded; otherwise starts loading it and returns undefined. */
export function photoNow(assetId: Id): Picture | null | undefined {
  if (pictures.has(assetId)) return pictures.get(assetId);
  void loadPhoto(assetId);
  return undefined;
}

/** For tests: put a picture in the cache. */
export function setPhoto(assetId: Id, picture: Picture | null) {
  pictures.set(assetId, picture);
}

/** Every picture a project's photo characters use (to load before export). */
export function photoAssets(project: Project): Id[] {
  const ids = new Set<Id>();
  for (const clip of Object.values(project.clips)) if (clip.character?.photo) ids.add(clip.character.photo.assetId);
  return [...ids];
}
