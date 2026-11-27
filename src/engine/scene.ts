import { clipEnd, type Clip, type Project } from '../model/types';

/** One clip visible or audible at a given frame. */
export interface Layer {
  clip: Clip;
  /** Position inside the source media, in seconds. */
  sourceTime: number;
}

/**
 * The clips active at `frame`, in draw order: bottom track first, so the top track of
 * the timeline ends up on top of the picture. Audio clips are included (they don't
 * draw, but the media pool plays them).
 */
export function activeLayers(project: Project, frame: number): Layer[] {
  const layers: Layer[] = [];
  for (let i = project.tracks.length - 1; i >= 0; i--) {
    for (const id of project.tracks[i].clipIds) {
      const clip = project.clips[id];
      if (clip && clip.start <= frame && frame < clipEnd(clip)) {
        layers.push({ clip, sourceTime: sourceTimeAt(clip, frame, project.fps) });
      }
    }
  }
  return layers;
}

/** Where in its source a clip is at a timeline frame, in seconds. */
export const sourceTimeAt = (clip: Clip, frame: number, fps: number): number =>
  (frame - clip.start + clip.inPoint) / fps;

/**
 * Size and position of a source drawn "contain" inside a frame, in WebGL clip space:
 * `scale` multiplies a -1..1 quad.
 */
export function containScale(srcW: number, srcH: number, dstW: number, dstH: number): [number, number] {
  if (!srcW || !srcH || !dstW || !dstH) return [1, 1];
  const s = Math.min(dstW / srcW, dstH / srcH);
  return [(srcW * s) / dstW, (srcH * s) / dstH];
}

/** True when a media element has drifted far enough from the clock to need a seek. */
export function needsSeek(current: number, target: number, playing: boolean, fps: number): boolean {
  const tolerance = playing ? 0.15 : 0.5 / fps;
  return Math.abs(current - target) > tolerance;
}

/** Playback position for a clock anchored at (`anchorFrame`, `anchorMs`). */
export const clockFrame = (anchorFrame: number, anchorMs: number, nowMs: number, fps: number): number =>
  anchorFrame + ((nowMs - anchorMs) / 1000) * fps;
