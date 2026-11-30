import type { ClipMotion, Framing } from '../model/types';

/**
 * Zoom and pan across an image or video clip (the Ken Burns effect). A framing's zoom is relative
 * to the picture fitted inside the frame (1 = whole picture visible); x and y slide the view
 * across whatever the zoom pushes outside the frame (−1 = left/top edge, 1 = right/bottom).
 */

export const MAX_ZOOM = 5;

/** Zoom at which the picture fills the frame with no bars (a vertical video in a wide frame, say). */
export function coverZoom(mediaW: number, mediaH: number, frameW: number, frameH: number): number {
  if (!mediaW || !mediaH) return 1;
  const fit = Math.min(frameW / mediaW, frameH / mediaH);
  const fill = Math.max(frameW / mediaW, frameH / mediaH);
  return fill / fit;
}

const ease = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** The framing `t` of the way through the clip (0 first frame, 1 last). */
export function framingAt(motion: ClipMotion, t: number): Framing {
  const k = Math.min(1, Math.max(0, motion.ease ? ease(t) : t));
  return { zoom: lerp(motion.from.zoom, motion.to.zoom, k), x: lerp(motion.from.x, motion.to.x, k), y: lerp(motion.from.y, motion.to.y, k) };
}

/** Where the picture goes in the frame, in frame pixels, for a framing. */
export function framingRect(framing: Framing, mediaW: number, mediaH: number, frameW: number, frameH: number) {
  const fit = Math.min(frameW / mediaW, frameH / mediaH);
  const w = mediaW * fit * framing.zoom;
  const h = mediaH * fit * framing.zoom;
  // Slide only as far as the picture reaches past the frame's edge.
  const cx = frameW / 2 - framing.x * Math.max(0, (w - frameW) / 2);
  const cy = frameH / 2 - framing.y * Math.max(0, (h - frameH) / 2);
  return { x: cx - w / 2, y: cy - h / 2, w, h, frameWidth: frameW, frameHeight: frameH };
}

export type MotionPreset = 'fill' | 'zoomIn' | 'zoomOut' | 'panRight' | 'panLeft' | 'punchIn';

export const MOTION_PRESETS: { id: MotionPreset; label: string }[] = [
  { id: 'fill', label: 'Fill the frame' },
  { id: 'zoomIn', label: 'Slow zoom in' },
  { id: 'zoomOut', label: 'Slow zoom out' },
  { id: 'panRight', label: 'Pan left to right' },
  { id: 'panLeft', label: 'Pan right to left' },
  { id: 'punchIn', label: 'Punch in' },
];

/** A preset's motion, starting from the zoom that fills the frame. */
export function motionPreset(id: MotionPreset, cover: number): ClipMotion {
  const base = Math.max(1, cover);
  const at = (zoom: number, x = 0, y = 0): Framing => ({ zoom: Math.min(MAX_ZOOM, zoom), x, y });
  switch (id) {
    case 'fill':
      return { from: at(base), to: at(base), ease: false };
    case 'zoomIn':
      return { from: at(base), to: at(base * 1.25), ease: true };
    case 'zoomOut':
      return { from: at(base * 1.25), to: at(base), ease: true };
    case 'panRight':
      return { from: at(base * 1.2, -1), to: at(base * 1.2, 1), ease: true };
    case 'panLeft':
      return { from: at(base * 1.2, 1), to: at(base * 1.2, -1), ease: true };
    case 'punchIn':
      // A tight, steady close-up for emphasis, as in talking-head videos.
      return { from: at(base * 1.35, 0, -0.3), to: at(base * 1.35, 0, -0.3), ease: false };
  }
}
