import type { MediaAsset, MediaKind } from '../model/types';
import { secondsToFrames } from '../model/time';
import { createId } from '../utils/id';
import { registerMedia, releaseMedia } from './mediaRegistry';

const EXTENSIONS: Record<string, MediaKind> = {
  mp4: 'video', mov: 'video', webm: 'video', m4v: 'video', mkv: 'video',
  mp3: 'audio', wav: 'audio', m4a: 'audio', aac: 'audio', ogg: 'audio', flac: 'audio', opus: 'audio',
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', avif: 'image', svg: 'image',
};

/** Works out a file's media kind from its MIME type, falling back to its extension. */
export function mediaKindOf(file: { type: string; name: string }): MediaKind | null {
  const top = file.type.split('/')[0];
  if (top === 'video' || top === 'audio' || top === 'image') return top;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSIONS[ext] ?? null;
}

export const ACCEPTED_TYPES = 'video/*,audio/*,image/*';

const THUMB_W = 160;
const THUMB_H = 90;
const LOAD_TIMEOUT_MS = 15_000;

function waitFor(target: EventTarget, event: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => cleanup(new Error('Timed out reading the file')), LOAD_TIMEOUT_MS);
    const onOk = () => cleanup();
    const onError = () => cleanup(new Error('The browser could not decode this file'));
    function cleanup(error?: Error) {
      clearTimeout(timer);
      target.removeEventListener(event, onOk);
      target.removeEventListener('error', onError);
      if (error) reject(error);
      else resolve();
    }
    target.addEventListener(event, onOk, { once: true });
    target.addEventListener('error', onError, { once: true });
  });
}

/** Draws a source into a 16:9 thumbnail, cropped to cover. */
function thumbnailFrom(source: CanvasImageSource, width: number, height: number): string | undefined {
  const canvas = document.createElement('canvas');
  canvas.width = THUMB_W;
  canvas.height = THUMB_H;
  const ctx = canvas.getContext('2d');
  if (!ctx || !width || !height) return undefined;
  const scale = Math.max(THUMB_W / width, THUMB_H / height);
  const w = width * scale;
  const h = height * scale;
  ctx.drawImage(source, (THUMB_W - w) / 2, (THUMB_H - h) / 2, w, h);
  return canvas.toDataURL('image/jpeg', 0.7);
}

async function readVideo(url: string) {
  const video = document.createElement('video');
  video.preload = 'metadata';
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  await waitFor(video, 'loadedmetadata');
  if (!Number.isFinite(video.duration) || video.duration <= 0) throw new Error('Could not read the video length');
  video.currentTime = Math.min(1, video.duration / 10);
  await waitFor(video, 'seeked');
  const thumbnail = thumbnailFrom(video, video.videoWidth, video.videoHeight);
  const result = { duration: video.duration, width: video.videoWidth, height: video.videoHeight, thumbnail };
  video.removeAttribute('src');
  video.load();
  return result;
}

async function readAudio(url: string) {
  const audio = document.createElement('audio');
  audio.preload = 'metadata';
  audio.src = url;
  await waitFor(audio, 'loadedmetadata');
  if (!Number.isFinite(audio.duration) || audio.duration <= 0) throw new Error('Could not read the audio length');
  return { duration: audio.duration };
}

async function readImage(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return { width: image.naturalWidth, height: image.naturalHeight, thumbnail: thumbnailFrom(image, image.naturalWidth, image.naturalHeight) };
}

export interface ImportResult {
  assets: MediaAsset[];
  errors: string[];
}

/** Reads each file's length, size and thumbnail. Files that fail are reported, not thrown. */
export async function importFiles(files: File[], fps: number): Promise<ImportResult> {
  const assets: MediaAsset[] = [];
  const errors: string[] = [];
  for (const file of files) {
    const kind = mediaKindOf(file);
    if (!kind) {
      errors.push(`${file.name}: not a video, audio or image file`);
      continue;
    }
    const id = createId('asset');
    const url = registerMedia(id, file);
    try {
      if (kind === 'video') {
        const meta = await readVideo(url);
        assets.push({ id, name: file.name, kind, durationFrames: secondsToFrames(meta.duration, fps), width: meta.width, height: meta.height, thumbnail: meta.thumbnail });
      } else if (kind === 'audio') {
        const meta = await readAudio(url);
        assets.push({ id, name: file.name, kind, durationFrames: secondsToFrames(meta.duration, fps) });
      } else {
        const meta = await readImage(url);
        assets.push({ id, name: file.name, kind, durationFrames: null, ...meta });
      }
    } catch (error) {
      releaseMedia(id);
      errors.push(`${file.name}: ${error instanceof Error ? error.message : 'could not be imported'}`);
    }
  }
  return { assets, errors };
}
