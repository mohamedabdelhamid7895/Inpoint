import type { Project } from '../model/types';
import { captionBox, drawCaption, type CaptionBox } from './captionArt';
import { captionAt, captionSettings } from './captions';

let canvas: HTMLCanvasElement | null = null;
let drawn = '';

/** The caption at a frame as a canvas and where it goes, or null when nothing is said. */
export function captionLayer(project: Project, frame: number, width: number, height: number): { canvas: HTMLCanvasElement; rect: CaptionBox; key: string } | null {
  const page = captionAt(project, frame);
  if (!page) return null;
  const settings = captionSettings(project);
  const { size, box } = captionBox(settings, width, height);
  if (!canvas) canvas = document.createElement('canvas');
  if (canvas.width !== box.w || canvas.height !== box.h) {
    canvas.width = box.w;
    canvas.height = box.h;
    drawn = '';
  }
  // Redraw only when the words, the highlight or the look change.
  const key = `${box.w}x${box.h}|${settings.style}|${page.active}|${page.words.join(' ')}`;
  if (key !== drawn) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, box.w, box.h);
    drawCaption(ctx, page, settings, box.w, box.h, size);
    drawn = key;
  }
  return { canvas, rect: box, key };
}
