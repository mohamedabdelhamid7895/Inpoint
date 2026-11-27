import { mediaUrl } from '../media/mediaRegistry';
import type { Clip, Id, Project } from '../model/types';
import { slateCard, textCard } from './cards';
import type { DrawItem } from './renderer';
import { activeLayers, needsSeek, sourceTimeAt } from './scene';

const PRELOAD_SECONDS = 2;

interface MediaEntry {
  element: HTMLVideoElement | HTMLAudioElement;
  assetId: Id;
}

/**
 * Keeps one media element per video or audio clip and syncs it to the playhead:
 * playing elements are corrected when they drift, paused ones are seeked to the exact
 * frame. It also turns the active layers into draw items for the renderer.
 */
export class MediaPool {
  private readonly media = new Map<Id, MediaEntry>();
  private readonly images = new Map<Id, HTMLImageElement>();
  /** Called when a paused element finishes seeking or loading, so the preview can redraw. */
  private readonly onChange: () => void;

  constructor(onChange: () => void) {
    this.onChange = onChange;
  }

  private element(clip: Clip, url: string): MediaEntry {
    let entry = this.media.get(clip.id);
    if (entry && entry.assetId !== clip.assetId) {
      this.release(clip.id);
      entry = undefined;
    }
    if (!entry) {
      const element = document.createElement(clip.kind === 'audio' ? 'audio' : 'video');
      element.preload = 'auto';
      if (element instanceof HTMLVideoElement) element.playsInline = true;
      element.addEventListener('seeked', this.onChange);
      element.addEventListener('loadeddata', this.onChange);
      element.src = url;
      entry = { element, assetId: clip.assetId! };
      this.media.set(clip.id, entry);
    }
    return entry;
  }

  private image(assetId: Id, url: string): HTMLImageElement {
    let image = this.images.get(assetId);
    if (!image) {
      image = new Image();
      image.addEventListener('load', this.onChange);
      image.src = url;
      this.images.set(assetId, image);
    }
    return image;
  }

  private release(clipId: Id) {
    const entry = this.media.get(clipId);
    if (!entry) return;
    entry.element.pause();
    entry.element.removeEventListener('seeked', this.onChange);
    entry.element.removeEventListener('loadeddata', this.onChange);
    entry.element.removeAttribute('src');
    entry.element.load();
    this.media.delete(clipId);
  }

  /** Syncs every media element to `frame` and returns what to draw, bottom layer first. */
  update(project: Project, frame: number, playing: boolean, width: number, height: number): DrawItem[] {
    const { fps } = project;

    // Drop elements for clips that no longer exist.
    for (const id of [...this.media.keys()]) if (!project.clips[id]) this.release(id);

    // Sync elements: play or seek the active ones, preload the ones about to start.
    for (const clip of Object.values(project.clips)) {
      const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
      const url = asset && asset.kind !== 'image' ? mediaUrl(asset.id) : undefined;
      if (!url) continue;
      const active = clip.start <= frame && frame < clip.start + (clip.outPoint - clip.inPoint);
      const upcoming = !active && clip.start > frame && clip.start - frame <= PRELOAD_SECONDS * fps;
      if (!active && !upcoming && !this.media.has(clip.id)) continue;
      const { element } = this.element(clip, url);

      if (!active) {
        if (!element.paused) element.pause();
        if (upcoming && needsSeek(element.currentTime, clip.inPoint / fps, false, fps)) element.currentTime = clip.inPoint / fps;
        continue;
      }
      const target = sourceTimeAt(clip, frame, fps);
      if (playing) {
        if (element.paused) {
          element.currentTime = target;
          void element.play().catch(() => {});
        } else if (needsSeek(element.currentTime, target, true, fps)) {
          element.currentTime = target;
        }
      } else {
        if (!element.paused) element.pause();
        if (!element.seeking && needsSeek(element.currentTime, target, false, fps)) element.currentTime = target;
      }
    }

    // Build draw items for the visible layers.
    const items: DrawItem[] = [];
    for (const { clip } of activeLayers(project, frame)) {
      if (clip.kind === 'audio') continue;
      if (clip.kind === 'text') {
        const card = textCard(clip.name, width, height);
        items.push({ key: `text:${clip.name}:${width}x${height}`, source: card, width, height, dynamic: false });
        continue;
      }
      const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
      const url = asset ? mediaUrl(asset.id) : undefined;
      if (!asset || !url) {
        const note = asset?.thumbnail ? 'Media offline: import the file again' : 'Sample clip: import your own media';
        const card = slateCard(clip.name, clip.kind, note, 1280, 720);
        items.push({ key: `slate:${clip.name}:${note}`, source: card, width: 1280, height: 720, dynamic: false });
        continue;
      }
      if (asset.kind === 'image') {
        const image = this.image(asset.id, url);
        if (image.complete && image.naturalWidth) {
          items.push({ key: `img:${asset.id}`, source: image, width: image.naturalWidth, height: image.naturalHeight, dynamic: false });
        }
        continue;
      }
      const video = this.media.get(clip.id)?.element;
      if (video instanceof HTMLVideoElement && video.readyState >= 2 && video.videoWidth) {
        items.push({ key: `video:${clip.id}`, source: video, width: video.videoWidth, height: video.videoHeight, dynamic: true });
      }
    }
    return items;
  }

  pauseAll() {
    for (const { element } of this.media.values()) element.pause();
  }

  dispose() {
    for (const id of [...this.media.keys()]) this.release(id);
    for (const image of this.images.values()) image.removeEventListener('load', this.onChange);
    this.images.clear();
  }
}
