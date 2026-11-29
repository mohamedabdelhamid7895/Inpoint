import type { CharacterDesign, CharacterStyle, Expression } from '../model/types';
import { photoNow } from './photoCache';

/**
 * Draws Inpoint's characters with Canvas 2D paths: original cartoon fruit and people.
 * Everything is drawn in a unit box where 1 is the character's height and (0, 0) its
 * centre, so one drawing works at any size, in the preview and in the export.
 */

/** One arm or leg: angle from hanging straight down (positive swings toward +x), and a bend. */
export interface Limb {
  angle: number;
  /** Elbow or knee bend, as a fraction of the limb's length (sideways). */
  bend: number;
  /** Lifts a foot off the ground (legs only), in character heights. */
  lift?: number;
}

export interface Pose {
  /** How open the mouth is, 0 (closed) to 1 (wide). */
  mouth: number;
  blink: boolean;
  /** Small vertical shift, in character heights (talking bob, idle breathing, jumps). */
  bob: number;
  /** Full body only: limbs, body tilt (radians), sideways sway and squash (1 = none). */
  armL?: Limb;
  armR?: Limb;
  legL?: Limb;
  legR?: Limb;
  lean?: number;
  sway?: number;
  squash?: number;
}

const REST_ARM_L: Limb = { angle: -0.14, bend: 0.06 };
const REST_ARM_R: Limb = { angle: 0.14, bend: -0.06 };
const REST_LEG: Limb = { angle: 0, bend: 0 };

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** Darkens (negative) or lightens (positive) a hex colour. */
export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const channel = (shift: number) => {
    const c = (n >> shift) & 255;
    const v = amount < 0 ? c * (1 + amount) : c + (255 - c) * amount;
    return Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(16)}${channel(8)}${channel(0)}`;
}

const INK = '#231a1c';

interface FaceLayout {
  /** Photo characters: horizontal centre of the eyes and of the mouth, and no cartoon eyes. */
  eyeX?: number;
  mouthX?: number;
  noEyes?: boolean;
  eyeY: number;
  eyeDX: number;
  eyeRX: number;
  eyeRY: number;
  mouthY: number;
  mouthW: number;
  brow: string;
  blush: boolean;
}

function eyes(ctx: Ctx, f: FaceLayout, expression: Expression, blink: boolean) {
  const pupil = f.eyeRX * (expression === 'surprised' ? 0.42 : 0.55);
  for (const side of [-1, 1]) {
    const x = side * f.eyeDX;
    if (blink) {
      ctx.beginPath();
      ctx.moveTo(x - f.eyeRX, f.eyeY);
      ctx.quadraticCurveTo(x, f.eyeY + f.eyeRY * 0.6, x + f.eyeRX, f.eyeY);
      ctx.lineWidth = 0.013;
      ctx.strokeStyle = INK;
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.ellipse(x, f.eyeY, f.eyeRX, f.eyeRY * (expression === 'surprised' ? 1.12 : 1), 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 0.008;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, f.eyeY + f.eyeRY * 0.1, pupil, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + pupil * 0.35, f.eyeY - pupil * 0.25, pupil * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    }
    // Eyebrows carry most of the expression.
    const inner = x - side * f.eyeRX * 0.9;
    const outer = x + side * f.eyeRX * 1.1;
    let y = f.eyeY - f.eyeRY - 0.035;
    let innerY = y;
    let lift = -0.012;
    if (expression === 'surprised') {
      y -= 0.03;
      innerY = y;
      lift = -0.02;
    } else if (expression === 'sad') innerY = y - 0.028;
    else if (expression === 'angry') {
      innerY = y + 0.025;
      lift = 0;
    } else if (expression === 'neutral') lift = -0.004;
    ctx.beginPath();
    ctx.moveTo(inner, innerY);
    ctx.quadraticCurveTo((inner + outer) / 2, (innerY + y) / 2 + lift, outer, y);
    ctx.lineWidth = 0.017;
    ctx.lineCap = 'round';
    ctx.strokeStyle = f.brow;
    ctx.stroke();
  }
  if (f.blush) {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * (f.eyeDX + f.eyeRX * 0.5), f.eyeY + f.eyeRY + 0.05, 0.045, 0.028, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 120, 140, 0.35)';
      ctx.fill();
    }
  }
}

function mouth(ctx: Ctx, f: FaceLayout, expression: Expression, open: number) {
  const { mouthY: y, mouthW: w } = f;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  if (open < 0.06) {
    ctx.beginPath();
    if (expression === 'surprised') {
      ctx.ellipse(0, y + 0.01, w * 0.16, w * 0.2, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#5c1d2a';
      ctx.fill();
      ctx.lineWidth = 0.01;
      ctx.stroke();
      return;
    }
    const half = expression === 'neutral' || expression === 'angry' ? w * 0.32 : w * 0.5;
    const curve = { happy: w * 0.45, neutral: w * 0.05, sad: -w * 0.35, angry: -w * 0.12, surprised: 0 }[expression];
    ctx.moveTo(-half, y);
    ctx.quadraticCurveTo(0, y + curve, half, y);
    ctx.lineWidth = 0.015;
    ctx.stroke();
    return;
  }
  const h = w * (0.22 + 0.95 * open);
  const ww = w * (expression === 'happy' ? 1.08 : 0.95) * (1 - 0.15 * open);
  const shape = () => {
    ctx.beginPath();
    if (expression === 'happy') {
      // A "D" mouth: flat on top, round underneath.
      ctx.moveTo(-ww / 2, y);
      ctx.quadraticCurveTo(0, y - h * 0.08, ww / 2, y);
      ctx.bezierCurveTo(ww / 2, y + h * 0.8, -ww / 2, y + h * 0.8, -ww / 2, y);
      ctx.closePath();
    } else {
      ctx.ellipse(0, y + h * 0.3, ww / 2, h / 2, 0, 0, Math.PI * 2);
    }
  };
  ctx.save();
  shape();
  ctx.fillStyle = '#5c1d2a';
  ctx.fill();
  ctx.clip();
  if (open > 0.25) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-ww / 2, y - h * 0.25, ww, h * 0.28);
  }
  ctx.beginPath();
  ctx.ellipse(0, y + h * 0.72, ww * 0.32, h * 0.3, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#e0717e';
  ctx.fill();
  ctx.restore();
  shape();
  ctx.lineWidth = 0.011;
  ctx.stroke();
}

function body(ctx: Ctx, color: string, path: (c: Ctx) => void) {
  path(ctx);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 0.014;
  ctx.strokeStyle = shade(color, -0.4);
  ctx.stroke();
}

function shine(ctx: Ctx, x: number, y: number, rx: number, ry: number) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, -0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.fill();
}

function leaf(ctx: Ctx, x: number, y: number, length: number, angle: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(length * 0.5, -length * 0.35, length, 0);
  ctx.quadraticCurveTo(length * 0.5, length * 0.35, 0, 0);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 0.01;
  ctx.strokeStyle = shade(color, -0.35);
  ctx.stroke();
  ctx.restore();
}

/** Draws a fruit and returns where its face goes. */
function fruit(ctx: Ctx, design: CharacterDesign, s: CharacterStyle): FaceLayout {
  const brow = shade(s.color, -0.6);
  const face = (eyeY: number, eyeDX: number, mouthY: number, mouthW: number, eyeRX = 0.062, eyeRY = 0.078): FaceLayout => ({
    eyeY,
    eyeDX,
    eyeRX,
    eyeRY,
    mouthY,
    mouthW,
    brow,
    blush: s.expression === 'happy',
  });
  switch (design) {
    case 'apple':
      body(ctx, s.color, (c) => {
        c.beginPath();
        c.moveTo(0, -0.28);
        c.bezierCurveTo(0.12, -0.42, 0.48, -0.36, 0.46, 0.02);
        c.bezierCurveTo(0.45, 0.36, 0.2, 0.47, 0, 0.42);
        c.bezierCurveTo(-0.2, 0.47, -0.45, 0.36, -0.46, 0.02);
        c.bezierCurveTo(-0.48, -0.36, -0.12, -0.42, 0, -0.28);
        c.closePath();
      });
      shine(ctx, -0.24, -0.12, 0.06, 0.12);
      ctx.beginPath();
      ctx.moveTo(0, -0.27);
      ctx.quadraticCurveTo(0.01, -0.38, 0.05, -0.46);
      ctx.lineWidth = 0.03;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#6b4a24';
      ctx.stroke();
      leaf(ctx, 0.04, -0.4, 0.2, -0.45, s.accent);
      return face(-0.02, 0.13, 0.15, 0.17);
    case 'orange':
      body(ctx, s.color, (c) => {
        c.beginPath();
        c.arc(0, 0.04, 0.43, 0, Math.PI * 2);
      });
      ctx.fillStyle = shade(s.color, -0.12);
      for (let i = 0; i < 26; i++) {
        const a = i * 2.39996;
        const r = 0.12 + ((i * 37) % 28) / 100;
        const px = Math.cos(a) * r;
        const py = 0.04 + Math.sin(a) * r;
        if (Math.abs(px) < 0.24 && py > -0.15 && py < 0.28) continue;
        ctx.beginPath();
        ctx.arc(px, py, 0.008, 0, Math.PI * 2);
        ctx.fill();
      }
      shine(ctx, -0.22, -0.14, 0.06, 0.11);
      leaf(ctx, 0.02, -0.38, 0.18, -0.6, s.accent);
      return face(0, 0.13, 0.16, 0.17);
    case 'strawberry': {
      body(ctx, s.color, (c) => {
        c.beginPath();
        c.moveTo(0, -0.3);
        c.bezierCurveTo(0.3, -0.36, 0.46, -0.2, 0.4, 0.05);
        c.bezierCurveTo(0.33, 0.3, 0.12, 0.48, 0, 0.5);
        c.bezierCurveTo(-0.12, 0.48, -0.33, 0.3, -0.4, 0.05);
        c.bezierCurveTo(-0.46, -0.2, -0.3, -0.36, 0, -0.3);
        c.closePath();
      });
      ctx.fillStyle = '#ffe17a';
      for (let row = 0; row < 6; row++) {
        for (let col = -4; col <= 4; col++) {
          const px = col * 0.085 + (row % 2) * 0.042;
          const py = -0.2 + row * 0.11;
          const inside = Math.abs(px) < 0.42 - row * 0.055;
          const onFace = Math.abs(px) < 0.22 && py > -0.12 && py < 0.28;
          if (!inside || onFace) continue;
          ctx.beginPath();
          ctx.ellipse(px, py, 0.009, 0.016, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      for (let i = 0; i < 5; i++) leaf(ctx, 0, -0.31, 0.17, -Math.PI / 2 + (i - 2) * 0.62, s.accent);
      return face(0, 0.12, 0.16, 0.15);
    }
    case 'banana':
      body(ctx, s.color, (c) => {
        c.beginPath();
        c.moveTo(-0.05, -0.47);
        c.bezierCurveTo(0.24, -0.4, 0.32, 0.1, 0.18, 0.42);
        c.bezierCurveTo(0.12, 0.52, -0.12, 0.52, -0.18, 0.4);
        c.bezierCurveTo(-0.32, 0.1, -0.3, -0.34, -0.05, -0.47);
        c.closePath();
      });
      shine(ctx, -0.15, -0.05, 0.035, 0.16);
      ctx.fillStyle = s.accent;
      ctx.fillRect(-0.08, -0.53, 0.06, 0.08);
      ctx.beginPath();
      ctx.ellipse(0, 0.47, 0.05, 0.025, 0, 0, Math.PI * 2);
      ctx.fillStyle = shade(s.accent, -0.2);
      ctx.fill();
      return face(-0.08, 0.085, 0.08, 0.12, 0.05, 0.065);
    case 'avocado':
      body(ctx, shade(s.accent, -0.1), (c) => {
        c.beginPath();
        c.moveTo(0, -0.46);
        c.bezierCurveTo(0.2, -0.46, 0.24, -0.15, 0.36, 0.1);
        c.bezierCurveTo(0.46, 0.36, 0.25, 0.5, 0, 0.5);
        c.bezierCurveTo(-0.25, 0.5, -0.46, 0.36, -0.36, 0.1);
        c.bezierCurveTo(-0.24, -0.15, -0.2, -0.46, 0, -0.46);
        c.closePath();
      });
      ctx.save();
      ctx.translate(0, 0.06);
      ctx.scale(0.84, 0.86);
      ctx.beginPath();
      ctx.moveTo(0, -0.46);
      ctx.bezierCurveTo(0.2, -0.46, 0.24, -0.15, 0.36, 0.1);
      ctx.bezierCurveTo(0.46, 0.36, 0.25, 0.5, 0, 0.5);
      ctx.bezierCurveTo(-0.25, 0.5, -0.46, 0.36, -0.36, 0.1);
      ctx.bezierCurveTo(-0.24, -0.15, -0.2, -0.46, 0, -0.46);
      ctx.fillStyle = s.color;
      ctx.fill();
      ctx.restore();
      return face(0.08, 0.11, 0.24, 0.13);
    case 'tomato':
      body(ctx, s.color, (c) => {
        c.beginPath();
        c.ellipse(0, 0.06, 0.46, 0.38, 0, 0, Math.PI * 2);
      });
      shine(ctx, -0.24, -0.08, 0.07, 0.1);
      for (let i = 0; i < 5; i++) leaf(ctx, 0, -0.3, 0.16, -Math.PI / 2 + (i - 2) * 0.75, s.accent);
      ctx.beginPath();
      ctx.moveTo(0, -0.31);
      ctx.lineTo(0.02, -0.4);
      ctx.lineWidth = 0.025;
      ctx.strokeStyle = shade(s.accent, -0.2);
      ctx.stroke();
      return face(0.02, 0.14, 0.17, 0.18);
    default:
      return face(0, 0.12, 0.15, 0.16);
  }
}

/** A small hair bow. */
function bow(ctx: Ctx, x: number, y: number, color: string) {
  ctx.fillStyle = color;
  ctx.strokeStyle = shade(color, -0.4);
  ctx.lineWidth = 0.008;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + side * 0.065, y - 0.04);
    ctx.lineTo(x + side * 0.065, y + 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(x, y, 0.02, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

/** Draws a person (head and shoulders) and returns where the face goes. */
function person(ctx: Ctx, design: CharacterDesign, s: CharacterStyle): FaceLayout {
  const skin = s.color;
  const hair = s.accent;
  const hijab = design === 'mona';
  const headScale = hijab ? 0.86 : 1;

  // Long hair and headscarves fall behind the shoulders.
  if (design === 'layla') {
    ctx.beginPath();
    ctx.moveTo(-0.29, 0.3);
    ctx.bezierCurveTo(-0.39, -0.1, -0.31, -0.47, 0, -0.45);
    ctx.bezierCurveTo(0.31, -0.47, 0.39, -0.1, 0.29, 0.3);
    ctx.quadraticCurveTo(0, 0.36, -0.29, 0.3);
    ctx.fillStyle = hair;
    ctx.fill();
  }

  shoulders(ctx, s.outfit);

  if (hijab) {
    ctx.beginPath();
    ctx.moveTo(-0.34, 0.34);
    ctx.bezierCurveTo(-0.41, -0.1, -0.33, -0.47, 0, -0.47);
    ctx.bezierCurveTo(0.33, -0.47, 0.41, -0.1, 0.34, 0.34);
    ctx.quadraticCurveTo(0, 0.44, -0.34, 0.34);
    ctx.fillStyle = hair;
    ctx.fill();
    ctx.lineWidth = 0.012;
    ctx.strokeStyle = shade(hair, -0.3);
    ctx.stroke();
  } else {
    // Neck, then ears behind the head.
    ctx.fillStyle = shade(skin, -0.12);
    ctx.fillRect(-0.08, 0.08, 0.16, 0.16);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 0.25, -0.07, 0.045, 0.065, 0, 0, Math.PI * 2);
      ctx.fillStyle = skin;
      ctx.fill();
      ctx.lineWidth = 0.01;
      ctx.strokeStyle = shade(skin, -0.3);
      ctx.stroke();
    }
  }

  if (design === 'yara') {
    // Two pigtails behind the head, tied with bows in her outfit colour.
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 0.31, 0.0, 0.085, 0.14, side * -0.35, 0, Math.PI * 2);
      ctx.fillStyle = hair;
      ctx.fill();
      ctx.lineWidth = 0.01;
      ctx.strokeStyle = shade(hair, -0.3);
      ctx.stroke();
    }
  }

  // Head.
  ctx.beginPath();
  ctx.ellipse(0, -0.09, 0.25 * headScale, 0.3 * headScale, 0, 0, Math.PI * 2);
  ctx.fillStyle = skin;
  ctx.fill();
  ctx.lineWidth = 0.012;
  ctx.strokeStyle = shade(skin, -0.3);
  ctx.stroke();

  if (hijab) {
    // The scarf's edge around the face.
    ctx.beginPath();
    ctx.ellipse(0, -0.09, 0.23, 0.28, 0, 0, Math.PI * 2);
    ctx.lineWidth = 0.035;
    ctx.strokeStyle = shade(hair, 0.12);
    ctx.stroke();
  }

  // Hair on top.
  ctx.fillStyle = hair;
  if (design === 'sam' || design === 'omar') {
    ctx.beginPath();
    ctx.moveTo(-0.265, -0.05);
    ctx.bezierCurveTo(-0.31, -0.58, 0.31, -0.58, 0.265, -0.05);
    ctx.lineTo(0.24, -0.14);
    ctx.quadraticCurveTo(0.12, design === 'omar' ? -0.22 : -0.19, 0.02, -0.21);
    ctx.quadraticCurveTo(-0.14, design === 'omar' ? -0.25 : -0.22, -0.24, -0.13);
    ctx.closePath();
    ctx.fill();
  } else if (design === 'layla') {
    ctx.beginPath();
    ctx.moveTo(-0.26, -0.03);
    ctx.bezierCurveTo(-0.31, -0.56, 0.25, -0.6, 0.27, -0.1);
    ctx.quadraticCurveTo(0.06, -0.3, -0.18, -0.16);
    ctx.quadraticCurveTo(-0.22, -0.1, -0.26, -0.03);
    ctx.closePath();
    ctx.fill();
  } else if (design === 'yara') {
    // Hair parted in the middle, swept to both sides.
    ctx.beginPath();
    ctx.moveTo(-0.265, -0.02);
    ctx.bezierCurveTo(-0.31, -0.56, 0.31, -0.56, 0.265, -0.02);
    ctx.quadraticCurveTo(0.22, -0.2, 0.02, -0.25);
    ctx.lineTo(0, -0.21);
    ctx.lineTo(-0.02, -0.25);
    ctx.quadraticCurveTo(-0.22, -0.2, -0.265, -0.02);
    ctx.closePath();
    ctx.fill();
    for (const side of [-1, 1]) bow(ctx, side * 0.255, -0.17, s.outfit);
  } else if (design === 'zane') {
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * (1.02 + (i / 12) * 0.96);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 0.25, -0.12 + Math.sin(a) * 0.27, 0.085, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(0, -0.3, 0.22, 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const layout: FaceLayout = {
    eyeY: -0.1,
    eyeDX: 0.1 * headScale,
    eyeRX: 0.042,
    eyeRY: 0.05,
    mouthY: 0.07 * headScale,
    mouthW: 0.12,
    brow: hijab ? '#3b2616' : shade(hair, 0.05),
    blush: s.expression === 'happy',
  };

  if (design === 'omar') {
    // A short beard around the jaw, leaving room for the mouth.
    ctx.beginPath();
    ctx.moveTo(-0.245, -0.03);
    ctx.quadraticCurveTo(-0.24, 0.25, 0, 0.22);
    ctx.quadraticCurveTo(0.24, 0.25, 0.245, -0.03);
    ctx.lineTo(0.19, 0.0);
    ctx.quadraticCurveTo(0.13, 0.15, 0, 0.15);
    ctx.quadraticCurveTo(-0.13, 0.15, -0.19, 0.0);
    ctx.closePath();
    ctx.fillStyle = hair;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-0.07, 0.045);
    ctx.quadraticCurveTo(0, 0.02, 0.07, 0.045);
    ctx.lineWidth = 0.022;
    ctx.lineCap = 'round';
    ctx.strokeStyle = hair;
    ctx.stroke();
  }

  // Nose.
  ctx.beginPath();
  ctx.moveTo(-0.018, -0.005);
  ctx.quadraticCurveTo(0, 0.018, 0.018, -0.005);
  ctx.lineWidth = 0.01;
  ctx.lineCap = 'round';
  ctx.strokeStyle = shade(skin, -0.35);
  ctx.stroke();
  return layout;
}

export const isPerson = (design: CharacterDesign) => ['sam', 'layla', 'omar', 'mona', 'zane', 'yara'].includes(design);

/** A character made from a photo of a person: their real head on a drawn body. */
const isPhotoPerson = (style: CharacterStyle) => style.design === 'photo' && style.photo?.kind === 'person';

/** The shirt's shoulders at the bottom of the unit box, as the drawn people have. */
function shoulders(ctx: Ctx, outfit: string) {
  ctx.beginPath();
  ctx.moveTo(-0.44, 0.52);
  ctx.lineTo(-0.44, 0.38);
  ctx.quadraticCurveTo(-0.42, 0.23, -0.18, 0.21);
  ctx.lineTo(0.18, 0.21);
  ctx.quadraticCurveTo(0.42, 0.23, 0.44, 0.38);
  ctx.lineTo(0.44, 0.52);
  ctx.closePath();
  ctx.fillStyle = outfit;
  ctx.fill();
  ctx.lineWidth = 0.012;
  ctx.strokeStyle = shade(outfit, -0.35);
  ctx.stroke();
}

/**
 * A person's real head from their photo, on a neck and shoulders. While they talk the part of
 * the face below the mouth stretches down (the jaw drops) and a dark opening shows between the
 * lips, so it reads as their own mouth moving.
 */
function photoPerson(ctx: Ctx, style: CharacterStyle, pose: Pose) {
  const face = style.photo!;
  shoulders(ctx, style.outfit);
  ctx.fillStyle = shade(style.color, -0.12);
  ctx.fillRect(-0.08, 0.02, 0.16, 0.22);
  const picture = photoNow(face.assetId);
  if (!picture) return;
  const H = 0.72;
  const W = H * (picture.width / picture.height);
  const top = 0.22 - H;
  const left = -W / 2;
  const split = Math.round(face.mouth.y * picture.height);
  const mouthY = top + (split / picture.height) * H;
  const mouthX = left + face.mouth.x * W;
  // Eyes to mouth: the face's own scale.
  const d = Math.max(0.04, (face.mouth.y - face.eyes.y) * H);
  const jaw = Math.min(1, Math.max(0, pose.mouth)) * d * 0.3;
  if (jaw < 0.002) {
    ctx.drawImage(picture, left, top, W, H);
    return;
  }
  // Above the mouth as it is, running a few pixels past it; then everything below the mouth
  // stretched down by the jaw, drawn over that overlap so no seam shows.
  const px = H / picture.height;
  const over = Math.min(4, picture.height - split);
  ctx.drawImage(picture, 0, 0, picture.width, split + over, left, top, W, (split + over) * px);
  ctx.drawImage(picture, 0, split, picture.width, picture.height - split, left, mouthY, W, top + H - mouthY + jaw);
  // The open mouth: a dark, soft-edged oval between the lips.
  const rx = d * 0.36;
  const ry = jaw * 0.6 + 0.003;
  ctx.save();
  ctx.translate(mouthX, mouthY + jaw * 0.42);
  ctx.scale(1, ry / rx);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  gradient.addColorStop(0, 'rgba(38, 10, 14, 0.96)');
  gradient.addColorStop(0.72, 'rgba(58, 16, 22, 0.9)');
  gradient.addColorStop(1, 'rgba(58, 16, 22, 0)');
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  // A hint of top teeth.
  ctx.beginPath();
  ctx.ellipse(0, -rx * 0.55, rx * 0.55, rx * 0.2, 0, 0, Math.PI);
  ctx.fillStyle = 'rgba(240, 236, 228, 0.55)';
  ctx.fill();
  ctx.restore();
}

/**
 * A photo character's picture, fitted in the unit box (1 tall, centred), and where its face
 * features go. Returns null while the picture loads.
 */
function photo(ctx: Ctx, style: CharacterStyle): FaceLayout | null {
  const face = style.photo;
  const picture = face ? photoNow(face.assetId) : null;
  if (!face || !picture) return null;
  const ratio = picture.width / picture.height;
  // Fit in a 1 × 1 box: tall pictures are 1 high, wide ones 1 wide.
  const w = ratio >= 1 ? 1 : ratio;
  const h = ratio >= 1 ? 1 / ratio : 1;
  const left = -w / 2;
  const top = 0.5 - h;
  ctx.drawImage(picture, left, top, w, h);
  const feature = face.feature * w;
  return {
    eyeY: top + face.eyes.y * h,
    eyeDX: feature * 1.15,
    eyeRX: feature * 0.8,
    eyeRY: feature,
    mouthY: top + face.mouth.y * h,
    mouthW: feature * 2.2,
    brow: '#231a1c',
    blush: false,
    // Offsets so features sit where the user put them, not on the centre line.
    eyeX: left + face.eyes.x * w,
    mouthX: left + face.mouth.x * w,
    noEyes: !face.cartoonEyes,
  };
}

/** Draws the head (or the whole fruit) and its face in the unit box. */
function upper(ctx: Ctx, style: CharacterStyle, pose: Pose) {
  if (isPhotoPerson(style)) {
    photoPerson(ctx, style, pose);
    return;
  }
  if (style.design === 'photo') {
    const layout = photo(ctx, style);
    if (!layout) return;
    if (!layout.noEyes) {
      ctx.save();
      ctx.translate(layout.eyeX ?? 0, 0);
      eyes(ctx, layout, style.expression, pose.blink);
      ctx.restore();
    }
    // On a real face (no cartoon eyes), the drawn mouth shows only while talking.
    if (layout.noEyes && pose.mouth < 0.06) return;
    ctx.save();
    ctx.translate(layout.mouthX ?? 0, 0);
    mouth(ctx, layout, style.expression, pose.mouth);
    ctx.restore();
    return;
  }
  const face = isPerson(style.design) ? person(ctx, style.design, style) : fruit(ctx, style.design, style);
  eyes(ctx, face, style.expression, pose.blink);
  mouth(ctx, face, style.expression, pose.mouth);
}

/** A rubber-hose limb from (x, y): an outlined curved stroke, ending in a hand or a shoe. */
function limb(
  ctx: Ctx,
  x: number,
  y: number,
  length: number,
  pose: Limb,
  width: number,
  color: string,
  end: (ex: number, ey: number, angle: number) => void,
) {
  const ex = x + Math.sin(pose.angle) * length;
  const ey = y + Math.cos(pose.angle) * length - (pose.lift ?? 0);
  // Bend sideways from the straight line, perpendicular to it.
  const mx = (x + ex) / 2 + Math.cos(pose.angle) * pose.bend * length;
  const my = (y + ey) / 2 - Math.sin(pose.angle) * pose.bend * length;
  ctx.lineCap = 'round';
  for (const [w, c] of [
    [width + 0.016, shade(color, -0.45)],
    [width, color],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.lineWidth = w;
    ctx.strokeStyle = c;
    ctx.stroke();
  }
  end(ex, ey, pose.angle);
}

function blob(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string, rotation = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rotation, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 0.01;
  ctx.strokeStyle = shade(color, -0.45);
  ctx.stroke();
}

const SHOE = '#3a2a2a';
const GLOVE = '#ffffff';
const PANTS = '#2f3e5c';

/** A whole person: legs, shirt, the head-and-shoulders drawing scaled down, then arms. */
function fullPerson(ctx: Ctx, style: CharacterStyle, pose: Pose) {
  const dress = style.design === 'yara';
  const foot = (fx: number, fy: number) => blob(ctx, fx + 0.025, fy + 0.005, 0.055, 0.028, dress ? shade(style.outfit, -0.45) : SHOE);
  const legs = dress ? '#3b3550' : PANTS;
  limb(ctx, -0.085, 0.17, 0.3, pose.legL ?? REST_LEG, dress ? 0.06 : 0.075, legs, foot);
  limb(ctx, 0.085, 0.17, 0.3, pose.legR ?? REST_LEG, dress ? 0.06 : 0.075, legs, foot);
  // Shirt.
  ctx.beginPath();
  ctx.moveTo(-0.2, -0.02);
  ctx.lineTo(0.2, -0.02);
  ctx.lineTo(0.18, 0.2);
  ctx.quadraticCurveTo(0, 0.23, -0.18, 0.2);
  ctx.closePath();
  ctx.fillStyle = style.outfit;
  ctx.fill();
  ctx.lineWidth = 0.01;
  ctx.strokeStyle = shade(style.outfit, -0.35);
  ctx.stroke();
  if (dress) {
    // A flared skirt over the legs.
    ctx.beginPath();
    ctx.moveTo(-0.17, 0.12);
    ctx.lineTo(0.17, 0.12);
    ctx.quadraticCurveTo(0.23, 0.22, 0.26, 0.3);
    ctx.quadraticCurveTo(0, 0.34, -0.26, 0.3);
    ctx.quadraticCurveTo(-0.23, 0.22, -0.17, 0.12);
    ctx.closePath();
    ctx.fillStyle = style.outfit;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-0.18, 0.13);
    ctx.lineTo(0.18, 0.13);
    ctx.lineWidth = 0.03;
    ctx.strokeStyle = shade(style.outfit, 0.35);
    ctx.stroke();
  }
  ctx.save();
  // A real head from a photo is drawn a little bigger, so the face reads at video size.
  const headScale = isPhotoPerson(style) ? 0.6 : 0.5;
  ctx.translate(0, -0.25 - (headScale - 0.5) * 0.4);
  ctx.scale(headScale, headScale);
  upper(ctx, style, pose);
  ctx.restore();
  const hand = (hx: number, hy: number) => blob(ctx, hx, hy, 0.035, 0.035, style.color);
  limb(ctx, -0.18, -0.01, 0.22, pose.armL ?? REST_ARM_L, 0.06, style.outfit, hand);
  limb(ctx, 0.18, -0.01, 0.22, pose.armR ?? REST_ARM_R, 0.06, style.outfit, hand);
}

const FRUIT_SHOULDERS: Partial<Record<CharacterDesign, number>> = { banana: 0.11, avocado: 0.17, strawberry: 0.22, photo: 0.2 };

/** A whole fruit: thin legs and arms with gloves and shoes, cartoon style. */
function fullFruit(ctx: Ctx, style: CharacterStyle, pose: Pose) {
  const foot = (fx: number, fy: number) => blob(ctx, fx + 0.03, fy + 0.01, 0.06, 0.032, SHOE);
  // Narrow fruit get narrower shoulders and hips, so arms stay attached.
  const shoulder = FRUIT_SHOULDERS[style.design] ?? 0.24;
  const hip = Math.min(0.1, shoulder * 0.5);
  limb(ctx, -hip, 0.1, 0.36, pose.legL ?? REST_LEG, 0.026, INK, foot);
  limb(ctx, hip, 0.1, 0.36, pose.legR ?? REST_LEG, 0.026, INK, foot);
  const hand = (hx: number, hy: number) => blob(ctx, hx, hy, 0.042, 0.042, GLOVE);
  // Arms come out from behind the body.
  limb(ctx, -shoulder, -0.12, 0.26, pose.armL ?? REST_ARM_L, 0.024, INK, hand);
  limb(ctx, shoulder, -0.12, 0.26, pose.armR ?? REST_ARM_R, 0.024, INK, hand);
  ctx.save();
  ctx.translate(0, -0.15);
  ctx.scale(0.66, 0.66);
  upper(ctx, style, pose);
  ctx.restore();
}

/**
 * Draws a character centred at (cx, cy), `size` pixels tall, in the given pose.
 */
export function drawCharacter(ctx: Ctx, style: CharacterStyle, pose: Pose, cx: number, cy: number, size: number) {
  ctx.save();
  ctx.translate(cx + (pose.sway ?? 0) * size, cy + pose.bob * size);
  ctx.scale(style.flip ? -size : size, size);
  if (style.framing === 'full') {
    // Lean and squash around the feet, so jumps land and dances sway from the ground.
    ctx.translate(0, 0.5);
    ctx.rotate(pose.lean ?? 0);
    const squash = pose.squash ?? 1;
    ctx.scale(1 / Math.sqrt(squash), squash);
    ctx.translate(0, -0.5);
    if (isPerson(style.design) || isPhotoPerson(style)) fullPerson(ctx, style, pose);
    else fullFruit(ctx, style, pose);
  } else {
    upper(ctx, style, pose);
  }
  ctx.restore();
}
