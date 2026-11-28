import type { Clip, Project } from '../model/types';
import { drawCharacter, type Pose } from './characterArt';
import { mouthOpenness } from './lipSync';

/** A stable number from a clip id, so each character blinks on its own rhythm. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

/**
 * A character's pose at a frame: mouth from its voice, a blink every few seconds, a small
 * bob while talking and slow breathing otherwise. Depends only on the frame.
 */
export function poseAt(project: Project, clip: Clip, frame: number): Pose {
  const mouth = mouthOpenness(project, clip, frame);
  const seconds = (frame - clip.start) / project.fps;
  const seed = hash(clip.id);
  const period = 3.2 + seed * 1.6;
  const blink = (seconds + seed * period) % period < 0.13;
  const breathing = Math.sin(seconds * Math.PI * 0.9 + seed * 6) * 0.006;
  return { mouth, blink, bob: breathing - mouth * 0.018 };
}

const canvases = new Map<string, HTMLCanvasElement>();

/** The picture of a character clip at a frame, drawn into a canvas the size of the frame. */
export function characterFrame(project: Project, clip: Clip, frame: number, width: number, height: number): HTMLCanvasElement | null {
  const style = clip.character;
  if (!style) return null;
  const key = `${clip.id}:${width}x${height}`;
  let canvas = canvases.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvases.set(key, canvas);
    if (canvases.size > 32) canvases.delete(canvases.keys().next().value!);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.clearRect(0, 0, width, height);
  drawCharacter(ctx, style, poseAt(project, clip, frame), style.x * width, style.y * height, style.size * height);
  return canvas;
}
