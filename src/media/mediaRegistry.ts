import type { Id } from '../model/types';

/**
 * Imported files live outside the project model: a File and its object URL can't be
 * serialized. The project keeps the asset's metadata; this registry keeps the bytes.
 */
interface MediaSource {
  file: File;
  url: string;
}

const sources = new Map<Id, MediaSource>();

export function registerMedia(id: Id, file: File): string {
  const url = URL.createObjectURL(file);
  sources.set(id, { file, url });
  return url;
}

export const mediaUrl = (id: Id): string | undefined => sources.get(id)?.url;

export const mediaFile = (id: Id): File | undefined => sources.get(id)?.file;

/** Releases every registered file (used when starting a new project). */
export function releaseAllMedia(): void {
  for (const id of [...sources.keys()]) releaseMedia(id);
}

export function releaseMedia(id: Id): void {
  const source = sources.get(id);
  if (source) URL.revokeObjectURL(source.url);
  sources.delete(id);
}
