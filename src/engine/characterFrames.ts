import { placeAt } from '../model/characters';
import type { CharacterAction, Clip, Project } from '../model/types';
import { drawCharacter, type Limb, type Pose } from './characterArt';
import { mouthOpenness } from './lipSync';

/** A stable number from a clip id, so each character blinks on its own rhythm. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
}

const TAU = Math.PI * 2;
const arm = (angle: number, bend = 0.08): Limb => ({ angle, bend });

/** Arm, leg and body motion for an action, `t` seconds into it. `talk` is the mouth (0–1). */
export function bodyMotion(action: CharacterAction, t: number, talk: number, seed: number): Partial<Pose> {
  const breathe = Math.sin(t * Math.PI * 0.9 + seed * 6);
  // Hands move a little while talking.
  const gesture = talk * 0.3 * Math.sin(t * 5 + seed * 3);
  switch (action) {
    case 'walk': {
      const w = t * TAU * 1.1;
      const s = Math.sin(w);
      return {
        legL: { angle: 0.42 * s, bend: -0.12 * Math.max(0, s), lift: 0.035 * Math.max(0, Math.cos(w)) },
        legR: { angle: -0.42 * s, bend: -0.12 * Math.max(0, -s), lift: 0.035 * Math.max(0, -Math.cos(w)) },
        armL: arm(-0.1 - 0.4 * s),
        armR: arm(0.1 - 0.4 * s, -0.08),
        bob: -Math.abs(Math.sin(w)) * 0.02,
        lean: 0.05,
      };
    }
    case 'wave':
      return {
        armL: arm(-0.14 - gesture * 0.3),
        armR: arm(Math.PI - 0.55 + 0.35 * Math.sin(t * 9), 0.15),
        lean: -0.03,
        bob: breathe * 0.005,
      };
    case 'point':
      return {
        armL: arm(-0.14 + gesture * 0.3),
        armR: arm(Math.PI / 2 + 0.06 * Math.sin(t * 2), 0),
        lean: 0.04,
        bob: breathe * 0.005,
      };
    case 'jump': {
      const p = (t % 1.1) / 1.1;
      const air = p > 0.2 ? Math.sin(((p - 0.2) / 0.8) * Math.PI) : 0;
      const crouch = p <= 0.2 ? Math.sin((p / 0.2) * Math.PI) : 0;
      return {
        bob: -air * 0.28 + crouch * 0.02,
        squash: 1 - crouch * 0.12 + air * 0.05,
        armL: arm(-(0.3 + air * 2.3)),
        armR: arm(0.3 + air * 2.3, -0.08),
        legL: { angle: -0.12 * air, bend: 0.2 * air },
        legR: { angle: 0.12 * air, bend: -0.2 * air },
      };
    }
    case 'dance': {
      const beat = t * TAU;
      const up = Math.sin(beat * 2);
      return {
        sway: Math.sin(beat) * 0.05,
        lean: Math.sin(beat) * 0.12,
        bob: -Math.abs(up) * 0.025,
        armL: arm(-(up > 0 ? 2.5 + 0.3 * up : 0.5), 0.2),
        armR: arm(up < 0 ? 2.5 - 0.3 * up : 0.5, -0.2),
        legL: { angle: -0.15 + 0.12 * Math.sin(beat), bend: 0.1 },
        legR: { angle: 0.15 + 0.12 * Math.sin(beat), bend: -0.1 },
      };
    }
    case 'cheer':
      return {
        armL: arm(-(Math.PI - 0.5) + 0.15 * Math.sin(t * 12), -0.1),
        armR: arm(Math.PI - 0.5 + 0.15 * Math.sin(t * 12 + 1), 0.1),
        bob: -Math.abs(Math.sin(t * 6)) * 0.03,
      };
    case 'idle':
    default:
      return {
        armL: arm(-0.14 - gesture),
        armR: arm(0.14 + gesture * 1.4, -0.08),
        bob: breathe * 0.006,
      };
  }
}

/**
 * A character's pose at a frame: mouth from its voice, a blink every few seconds, and the
 * body motion of its action. Depends only on the frame, so preview and export match.
 */
export function poseAt(project: Project, clip: Clip, frame: number): Pose {
  const mouth = mouthOpenness(project, clip, frame);
  // Count from the clip's source start, so a split clip keeps moving without a jump.
  const seconds = (frame - clip.start + clip.inPoint) / project.fps;
  const seed = hash(clip.id);
  const period = 3.2 + seed * 1.6;
  const blink = (seconds + seed * period) % period < 0.13;
  const style = clip.character;
  if (style?.framing !== 'full') {
    const breathing = Math.sin(seconds * Math.PI * 0.9 + seed * 6) * 0.006;
    return { mouth, blink, bob: breathing - mouth * 0.018 };
  }
  const motion = bodyMotion(style.action ?? 'idle', seconds, mouth, seed);
  return { mouth, blink, bob: 0, ...motion };
}

const canvases = new Map<string, HTMLCanvasElement>();

/**
 * The room a character needs around its centre, in character heights: raised arms, a
 * pointing hand, a jump and a dance's lean all stay inside it.
 */
export const CHARACTER_BOX = { left: 0.8, right: 0.8, top: 0.95, bottom: 0.6 };

export interface CharacterLayer {
  canvas: HTMLCanvasElement;
  /** Where the canvas goes in the frame, in pixels. */
  rect: { x: number; y: number; w: number; h: number };
}

/**
 * The picture of a character clip at a frame, drawn into a canvas just big enough for it
 * (not the whole frame), with where that canvas goes. Uploading a small texture each frame
 * is what keeps playback smooth with several characters on screen.
 */
export function characterFrame(project: Project, clip: Clip, frame: number, width: number, height: number): CharacterLayer | null {
  const style = clip.character;
  if (!style) return null;
  const size = style.size * Math.min(width, height);
  const w = Math.max(1, Math.ceil(size * (CHARACTER_BOX.left + CHARACTER_BOX.right)));
  const h = Math.max(1, Math.ceil(size * (CHARACTER_BOX.top + CHARACTER_BOX.bottom)));
  const key = `${clip.id}:${w}x${h}`;
  let canvas = canvases.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvases.set(key, canvas);
    if (canvases.size > 32) canvases.delete(canvases.keys().next().value!);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const place = placeAt(style, clip, frame);
  const x = Math.round(place.x * width - size * CHARACTER_BOX.left);
  const y = Math.round(place.y * height - size * CHARACTER_BOX.top);
  ctx.clearRect(0, 0, w, h);
  drawCharacter(ctx, { ...style, flip: place.flip }, poseAt(project, clip, frame), place.x * width - x, place.y * height - y, size);
  return { canvas, rect: { x, y, w, h } };
}
