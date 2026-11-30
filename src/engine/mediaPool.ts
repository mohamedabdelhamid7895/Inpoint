import { mediaUrl } from '../media/mediaRegistry';
import type { Clip, Id, Project } from '../model/types';
import { clipGain } from './audioMix';
import { buildDrawItems } from './drawItems';
import type { DrawItem } from './renderer';
import { activeEnd, needsSeek, sourceTimeAt } from './scene';

const PRELOAD_SECONDS = 2;
/** While playing, don't seek the same element more often than this. */
const MIN_SEEK_INTERVAL_MS = 500;

interface MediaEntry {
  element: HTMLVideoElement | HTMLAudioElement;
  assetId: Id;
  lastSeekMs: number;
  /** Routes the element's sound through Web Audio so it can go above 100%. */
  gain?: GainNode;
}

/**
 * What the playback clock should follow:
 * - `media`: an element is playing; follow its time so picture and sound stay together
 * - `waiting`: an active element is buffering or seeking; hold the clock
 * - `free`: nothing with media is active; run on wall-clock time
 */
export type ClockSource = { kind: 'media'; frame: number } | { kind: 'waiting' } | { kind: 'free' };

/**
 * Keeps one media element per video or audio clip and syncs it to the playhead.
 * While playing, the clock follows the media (see `clockSource`) and elements are only
 * corrected when they drift; while paused, elements are seeked to the exact frame.
 *
 * Elements live in a hidden container inside the page: mobile browsers stop decoding
 * video frames for elements that aren't in the document, which froze the preview.
 */
/** Whether a media element has played to the end of its file at (or before) `time`. */
export function sourceExhausted(element: Pick<HTMLMediaElement, 'duration'>, time: number, fps: number): boolean {
  // Judged by time, not `ended`: playing again from the start must still work.
  return Number.isFinite(element.duration) && element.duration > 0 && time >= element.duration - 0.5 / fps;
}

export class MediaPool {
  private readonly media = new Map<Id, MediaEntry>();
  private readonly images = new Map<Id, HTMLImageElement>();
  private readonly onChange: () => void;
  private readonly container: HTMLElement | null;
  private audio: AudioContext | null = null;

  /**
   * @param onChange called when a paused element finishes seeking or loading, so the preview can redraw
   * @param container where media elements are attached (kept tiny and invisible)
   */
  constructor(onChange: () => void, container: HTMLElement | null = null) {
    this.onChange = onChange;
    this.container = container;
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
      if (element instanceof HTMLVideoElement) {
        element.playsInline = true;
        element.setAttribute('playsinline', '');
        element.disablePictureInPicture = true;
      }
      element.addEventListener('seeked', this.onChange);
      element.addEventListener('loadeddata', this.onChange);
      element.src = url;
      this.container?.appendChild(element);
      entry = { element, assetId: clip.assetId!, lastSeekMs: 0 };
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

  /** Sets a clip's loudness. Above 100% needs Web Audio; without it, the element's volume tops out at 1. */
  private setGain(entry: MediaEntry, gain: number, playing: boolean) {
    if (playing && !this.audio && typeof AudioContext !== 'undefined') {
      // Made on the first play (after a tap), so the browser lets it run.
      try {
        this.audio = new AudioContext();
        void this.audio.resume();
      } catch {
        this.audio = null;
      }
    }
    if (!entry.gain && this.audio?.state === 'running') {
      try {
        entry.gain = this.audio.createGain();
        this.audio.createMediaElementSource(entry.element).connect(entry.gain).connect(this.audio.destination);
        entry.element.volume = 1;
      } catch {
        entry.gain = undefined;
      }
    }
    if (entry.gain) entry.gain.gain.setTargetAtTime(gain, this.audio!.currentTime, 0.015);
    else entry.element.volume = Math.min(1, Math.max(0, gain));
  }

  private release(clipId: Id) {
    const entry = this.media.get(clipId);
    if (!entry) return;
    entry.gain?.disconnect();
    entry.element.pause();
    entry.element.removeEventListener('seeked', this.onChange);
    entry.element.removeEventListener('loadeddata', this.onChange);
    entry.element.removeAttribute('src');
    entry.element.load();
    entry.element.remove();
    this.media.delete(clipId);
  }

  private play(element: HTMLMediaElement) {
    void element.play().catch((error: unknown) => {
      // Some mobile browsers refuse sound without a fresh tap; keep the picture moving muted.
      if (error instanceof DOMException && error.name === 'NotAllowedError' && !element.muted) {
        element.muted = true;
        void element.play().catch(() => {});
      }
    });
  }

  private seek(entry: MediaEntry, time: number) {
    entry.element.currentTime = time;
    entry.lastSeekMs = performance.now();
  }

  /**
   * Syncs every media element to `frame` and returns what to draw, bottom layer first.
   * With `original` set, colour grades are skipped (the before/after compare).
   */
  update(project: Project, frame: number, playing: boolean, width: number, height: number, original = false): DrawItem[] {
    const { fps } = project;

    // Drop elements for clips that no longer exist.
    for (const id of [...this.media.keys()]) if (!project.clips[id]) this.release(id);

    // Sync elements: play or seek the active ones, preload the ones about to start.
    for (const clip of Object.values(project.clips)) {
      const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
      const url = asset && asset.kind !== 'image' ? mediaUrl(asset.id) : undefined;
      if (!url) continue;
      // A clip stays active through the transition into the next one.
      const active = clip.start <= frame && frame < activeEnd(project, clip);
      const upcoming = !active && clip.start > frame && clip.start - frame <= PRELOAD_SECONDS * fps;
      if (!active && !upcoming && !this.media.has(clip.id)) continue;
      const entry = this.element(clip, url);
      const { element } = entry;

      if (!active) {
        if (!element.paused) element.pause();
        if (upcoming && !element.seeking && needsSeek(element.currentTime, clip.inPoint / fps, false, fps)) {
          this.seek(entry, clip.inPoint / fps);
        }
        continue;
      }
      this.setGain(entry, clipGain(project, clip, frame), playing);
      // Past the end of its source (a transition tail), a clip holds its last frame.
      const sourceEnd = asset?.durationFrames ? (asset.durationFrames - 1) / fps : Infinity;
      const target = Math.min(sourceTimeAt(clip, frame, fps), sourceEnd);
      // The file can end a fraction of a frame before the clip does (lengths round to whole
      // frames). Once it has run out, hold the last frame: play() on a finished element
      // would restart it from the beginning and stall the clock.
      if (playing && (sourceExhausted(element, target, fps) || (element.ended && target >= element.currentTime - 1 / fps))) {
        if (!element.paused) element.pause();
        continue;
      }
      if (playing) {
        if (element.paused) {
          if (!element.seeking && needsSeek(element.currentTime, target, false, fps)) this.seek(entry, target);
          this.play(element);
        } else if (
          !element.seeking &&
          needsSeek(element.currentTime, target, true, fps) &&
          performance.now() - entry.lastSeekMs > MIN_SEEK_INTERVAL_MS
        ) {
          this.seek(entry, target);
        }
      } else {
        if (!element.paused) element.pause();
        if (!element.seeking && needsSeek(element.currentTime, target, false, fps)) this.seek(entry, target);
      }
    }

    return buildDrawItems(
      project,
      frame,
      width,
      height,
      (clip, asset) => {
        const url = asset ? mediaUrl(asset.id) : undefined;
        if (!asset || !url) return 'missing';
        if (asset.kind === 'image') {
          const image = this.image(asset.id, url);
          return image.complete && image.naturalWidth
            ? { key: `img:${asset.id}`, source: image, width: image.naturalWidth, height: image.naturalHeight, dynamic: false }
            : null;
        }
        const video = this.media.get(clip.id)?.element;
        return video instanceof HTMLVideoElement && video.readyState >= 2 && video.videoWidth
          ? { key: `video:${clip.id}`, source: video, width: video.videoWidth, height: video.videoHeight, dynamic: true }
          : null;
      },
      original,
    );
  }

  /** What the playback clock should follow at `frame` (see ClockSource). */
  clockSource(project: Project, frame: number): ClockSource {
    let waiting = false;
    for (const [clipId, { element }] of this.media) {
      const clip = project.clips[clipId];
      if (!clip || frame < clip.start || frame >= activeEnd(project, clip)) continue;
      // A file that has run out no longer drives (or holds) the clock.
      if (element.ended || sourceExhausted(element, sourceTimeAt(clip, frame, project.fps), project.fps)) continue;
      if (!element.paused && !element.seeking && element.readyState >= 3) {
        const mediaFrame = clip.start + element.currentTime * project.fps - clip.inPoint;
        // Ignore an element that's still far off (it is about to be corrected).
        if (Math.abs(mediaFrame - frame) < project.fps) return { kind: 'media', frame: mediaFrame };
      } else if (element.seeking || element.readyState < 3) {
        waiting = true;
      }
    }
    return waiting ? { kind: 'waiting' } : { kind: 'free' };
  }

  pauseAll() {
    for (const { element } of this.media.values()) element.pause();
  }

  dispose() {
    for (const id of [...this.media.keys()]) this.release(id);
    void this.audio?.close().catch(() => {});
    this.audio = null;
    for (const image of this.images.values()) image.removeEventListener('load', this.onChange);
    this.images.clear();
  }
}
