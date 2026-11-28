import type { SceneDesign } from '../model/types';
import { shade } from './characterArt';

/**
 * Backgrounds drawn with Canvas 2D for character videos. Each one fills any frame shape
 * (landscape, vertical, square): the floor starts at the same height everywhere, so
 * characters standing at the default spot have their feet on it.
 */

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

/** A small seeded random generator, so a scene looks the same on every frame and export. */
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function vertical(ctx: Ctx, y0: number, y1: number, stops: string[]) {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

function rect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string | CanvasGradient, radius = 0) {
  ctx.beginPath();
  if (radius) ctx.roundRect(x, y, w, h, radius);
  else ctx.rect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fill();
}

function circle(ctx: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** Where the floor (or ground) starts, as a fraction of the height. */
export const HORIZON = 0.6;

function cloud(ctx: Ctx, x: number, y: number, s: number) {
  for (const [dx, dy, r] of [
    [0, 0, 1],
    [0.9, 0.15, 0.75],
    [-0.9, 0.2, 0.7],
    [0.35, -0.45, 0.75],
  ]) {
    circle(ctx, x + dx * s, y + dy * s, r * s, 'rgba(255,255,255,0.92)');
  }
}

function studio(ctx: Ctx, w: number, h: number) {
  const g = ctx.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, Math.max(w, h) * 0.75);
  g.addColorStop(0, '#5b5fd6');
  g.addColorStop(1, '#1d1b4a');
  rect(ctx, 0, 0, w, h, g);
  rect(ctx, 0, h * HORIZON, w, h * (1 - HORIZON), vertical(ctx, h * HORIZON, h, ['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.45)']));
  ctx.beginPath();
  ctx.ellipse(w / 2, h * 0.86, Math.min(w, h) * 0.42, Math.min(w, h) * 0.06, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
}

function kitchen(ctx: Ctx, w: number, h: number) {
  const u = Math.min(w, h);
  const floor = h * HORIZON;
  rect(ctx, 0, 0, w, floor, '#f4ead7');
  // Tiles behind the counter.
  const tile = u * 0.07;
  ctx.strokeStyle = '#e2d3b8';
  ctx.lineWidth = Math.max(1, u * 0.003);
  for (let y = floor - u * 0.22; y < floor; y += tile) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let x = 0; x < w; x += tile) {
    ctx.beginPath();
    ctx.moveTo(x, floor - u * 0.22);
    ctx.lineTo(x, floor);
    ctx.stroke();
  }
  // Window and cabinets.
  rect(ctx, w * 0.5 - u * 0.2, floor - u * 0.62, u * 0.4, u * 0.3, '#9ad7f5', u * 0.01);
  ctx.lineWidth = u * 0.015;
  ctx.strokeStyle = '#ffffff';
  ctx.strokeRect(w * 0.5 - u * 0.2, floor - u * 0.62, u * 0.4, u * 0.3);
  ctx.beginPath();
  ctx.moveTo(w * 0.5, floor - u * 0.62);
  ctx.lineTo(w * 0.5, floor - u * 0.32);
  ctx.stroke();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const x = w * 0.5 + side * (u * 0.26 + i * u * 0.24) - (side < 0 ? u * 0.22 : 0);
      rect(ctx, x, floor - u * 0.66, u * 0.22, u * 0.3, '#5f9e8f', u * 0.012);
      circle(ctx, x + (side < 0 ? u * 0.18 : u * 0.04), floor - u * 0.42, u * 0.01, '#f4ead7');
    }
  }
  // Counter.
  rect(ctx, 0, floor - u * 0.02, w, u * 0.04, '#b07a4f');
  rect(ctx, 0, floor + u * 0.02, w, h - floor, '#e9dcc6');
  // Checkered floor.
  const sq = u * 0.09;
  for (let y = floor + u * 0.06, row = 0; y < h; y += sq, row++) {
    for (let x = 0, col = 0; x < w; x += sq, col++) {
      if ((row + col) % 2) rect(ctx, x, y, sq, sq, '#d5c4a8');
    }
  }
  rect(ctx, 0, floor + u * 0.02, w, u * 0.04, '#7a5236');
}

function street(ctx: Ctx, w: number, h: number) {
  const u = Math.min(w, h);
  const ground = h * HORIZON;
  rect(ctx, 0, 0, w, ground, vertical(ctx, 0, ground, ['#7ec8f5', '#cdeaf8']));
  cloud(ctx, w * 0.2, h * 0.12, u * 0.05);
  cloud(ctx, w * 0.75, h * 0.08, u * 0.04);
  const next = random(7);
  const colours = ['#e8916b', '#f2c66d', '#9fb7d9', '#d98a9c', '#a7cf8f', '#c9a37f'];
  for (let x = -u * 0.05, i = 0; x < w; i++) {
    const bw = u * (0.22 + next() * 0.14);
    const bh = u * (0.35 + next() * 0.45);
    const colour = colours[i % colours.length];
    rect(ctx, x, ground - bh, bw - u * 0.01, bh, colour);
    for (let wy = ground - bh + u * 0.05; wy < ground - u * 0.12; wy += u * 0.09) {
      for (let wx = x + u * 0.035; wx < x + bw - u * 0.06; wx += u * 0.07) {
        rect(ctx, wx, wy, u * 0.04, u * 0.05, shade(colour, -0.35), u * 0.005);
      }
    }
    rect(ctx, x + bw / 2 - u * 0.035, ground - u * 0.1, u * 0.07, u * 0.1, shade(colour, -0.5), u * 0.008);
    x += bw;
  }
  rect(ctx, 0, ground, w, u * 0.12, '#c8c4bd');
  rect(ctx, 0, ground + u * 0.12, w, h - ground, '#55585e');
  ctx.strokeStyle = '#f2f2f2';
  ctx.lineWidth = u * 0.012;
  ctx.setLineDash([u * 0.08, u * 0.06]);
  ctx.beginPath();
  ctx.moveTo(0, ground + u * 0.12 + (h - ground) * 0.45);
  ctx.lineTo(w, ground + u * 0.12 + (h - ground) * 0.45);
  ctx.stroke();
  ctx.setLineDash([]);
}

function park(ctx: Ctx, w: number, h: number) {
  const u = Math.min(w, h);
  const ground = h * HORIZON;
  rect(ctx, 0, 0, w, ground, vertical(ctx, 0, ground, ['#62b7f0', '#c4e8fb']));
  cloud(ctx, w * 0.3, h * 0.12, u * 0.06);
  cloud(ctx, w * 0.82, h * 0.2, u * 0.045);
  circle(ctx, w * 0.12, h * 0.1, u * 0.06, '#ffd95a');
  ctx.beginPath();
  ctx.moveTo(0, ground);
  for (let x = 0; x <= w; x += w / 40) ctx.lineTo(x, ground - u * 0.08 - Math.sin((x / w) * Math.PI * 2) * u * 0.05);
  ctx.lineTo(w, ground);
  ctx.closePath();
  ctx.fillStyle = '#7cc46a';
  ctx.fill();
  const next = random(3);
  for (let x = u * 0.08; x < w; x += u * (0.3 + next() * 0.25)) {
    const top = ground - u * (0.25 + next() * 0.15);
    rect(ctx, x - u * 0.02, top, u * 0.04, ground - top, '#7a5236');
    const green = ['#3f9a4a', '#4fae55', '#358a44'][Math.floor(next() * 3)];
    circle(ctx, x, top, u * 0.1, green);
    circle(ctx, x - u * 0.07, top + u * 0.04, u * 0.07, green);
    circle(ctx, x + u * 0.07, top + u * 0.04, u * 0.07, green);
  }
  rect(ctx, 0, ground, w, h - ground, vertical(ctx, ground, h, ['#6cba5a', '#4f9a44']));
  ctx.fillStyle = '#88cf74';
  for (let i = 0; i < 120; i++) {
    const gx = next() * w;
    const gy = ground + u * 0.03 + next() * (h - ground);
    ctx.fillRect(gx, gy, u * 0.004, u * 0.02);
  }
}

function room(ctx: Ctx, w: number, h: number) {
  const u = Math.min(w, h);
  const floor = h * HORIZON;
  rect(ctx, 0, 0, w, floor, '#e9c9b5');
  // Picture frame and lamp.
  rect(ctx, w * 0.5 - u * 0.16, floor - u * 0.6, u * 0.32, u * 0.22, '#6b4a3a', u * 0.01);
  rect(ctx, w * 0.5 - u * 0.14, floor - u * 0.58, u * 0.28, u * 0.18, vertical(ctx, floor - u * 0.58, floor - u * 0.4, ['#ffb36b', '#e8677a']));
  circle(ctx, w * 0.5 + u * 0.05, floor - u * 0.5, u * 0.03, '#ffe27a');
  const lampX = Math.min(w - u * 0.1, w * 0.5 + u * 0.55);
  rect(ctx, lampX - u * 0.006, floor - u * 0.42, u * 0.012, u * 0.42, '#3c3c3c');
  ctx.beginPath();
  ctx.moveTo(lampX - u * 0.07, floor - u * 0.4);
  ctx.lineTo(lampX + u * 0.07, floor - u * 0.4);
  ctx.lineTo(lampX + u * 0.045, floor - u * 0.5);
  ctx.lineTo(lampX - u * 0.045, floor - u * 0.5);
  ctx.closePath();
  ctx.fillStyle = '#f6e3a1';
  ctx.fill();
  // Plant.
  const potX = Math.max(u * 0.1, w * 0.5 - u * 0.55);
  rect(ctx, potX - u * 0.05, floor - u * 0.1, u * 0.1, u * 0.1, '#c0603e', u * 0.01);
  for (const [dx, a] of [
    [-0.03, -0.5],
    [0, 0],
    [0.03, 0.5],
  ]) {
    ctx.save();
    ctx.translate(potX + dx * u, floor - u * 0.1);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.ellipse(0, -u * 0.08, u * 0.03, u * 0.08, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#3f9a4a';
    ctx.fill();
    ctx.restore();
  }
  rect(ctx, 0, floor - u * 0.015, w, u * 0.03, '#ffffff');
  rect(ctx, 0, floor + u * 0.015, w, h - floor, '#b9835a');
  ctx.strokeStyle = '#a06f4b';
  ctx.lineWidth = Math.max(1, u * 0.004);
  for (let y = floor + u * 0.07; y < h; y += u * 0.07) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
}

function beach(ctx: Ctx, w: number, h: number) {
  const u = Math.min(w, h);
  const sea = h * 0.45;
  const sand = h * HORIZON;
  rect(ctx, 0, 0, w, sea, vertical(ctx, 0, sea, ['#3fa4ef', '#bde6fb']));
  circle(ctx, w * 0.78, h * 0.14, u * 0.08, '#ffe066');
  cloud(ctx, w * 0.25, h * 0.1, u * 0.045);
  rect(ctx, 0, sea, w, sand - sea, vertical(ctx, sea, sand, ['#1f87c8', '#46b8d8']));
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = u * 0.008;
  for (let y = sea + u * 0.04; y < sand - u * 0.01; y += u * 0.05) {
    ctx.beginPath();
    for (let x = 0; x <= w; x += u * 0.04) ctx.lineTo(x, y + Math.sin(x / (u * 0.04) + y) * u * 0.006);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, sand);
  for (let x = 0; x <= w; x += w / 30) ctx.lineTo(x, sand - Math.sin((x / w) * Math.PI * 4) * u * 0.012);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fillStyle = '#f2d59b';
  ctx.fill();
  const next = random(11);
  ctx.fillStyle = '#e0bf80';
  for (let i = 0; i < 80; i++) {
    ctx.beginPath();
    ctx.arc(next() * w, sand + u * 0.03 + next() * (h - sand), u * 0.004, 0, Math.PI * 2);
    ctx.fill();
  }
  // A palm tree on one side.
  const px = w * 0.1;
  ctx.strokeStyle = '#8a5a35';
  ctx.lineWidth = u * 0.035;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px, sand + u * 0.05);
  ctx.quadraticCurveTo(px + u * 0.08, sand - u * 0.25, px + u * 0.02, sand - u * 0.45);
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    ctx.save();
    ctx.translate(px + u * 0.02, sand - u * 0.45);
    ctx.rotate(-Math.PI / 2 + (i - 2) * 0.7);
    ctx.beginPath();
    ctx.ellipse(u * 0.12, 0, u * 0.13, u * 0.035, 0.3, 0, Math.PI * 2);
    ctx.fillStyle = '#3c9a46';
    ctx.fill();
    ctx.restore();
  }
}

function stage(ctx: Ctx, w: number, h: number) {
  const u = Math.min(w, h);
  const floor = h * HORIZON;
  rect(ctx, 0, 0, w, h, '#1a0f1c');
  // Spotlight.
  const g = ctx.createRadialGradient(w / 2, floor + u * 0.25, 0, w / 2, floor + u * 0.25, u * 0.6);
  g.addColorStop(0, 'rgba(255,240,200,0.55)');
  g.addColorStop(1, 'rgba(255,240,200,0)');
  rect(ctx, 0, 0, w, h, g);
  // Curtains.
  for (const side of [-1, 1]) {
    const edge = side < 0 ? 0 : w;
    const inner = w / 2 + side * u * 0.42;
    ctx.beginPath();
    ctx.moveTo(edge, 0);
    ctx.lineTo(inner + side * u * 0.05, 0);
    ctx.quadraticCurveTo(inner - side * u * 0.04, floor * 0.6, inner + side * u * 0.12, floor + u * 0.05);
    ctx.lineTo(edge, floor + u * 0.05);
    ctx.closePath();
    ctx.fillStyle = vertical(ctx, 0, floor, ['#b3192b', '#7a0f1c']);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = u * 0.006;
    for (let k = 1; k < 5; k++) {
      const x = edge + (inner - edge) * (k / 5);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + side * u * 0.03, floor);
      ctx.stroke();
    }
  }
  rect(ctx, 0, 0, w, u * 0.1, '#b3192b');
  rect(ctx, 0, floor, w, h - floor, vertical(ctx, floor, h, ['#8a5a35', '#5a3a22']));
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = Math.max(1, u * 0.004);
  for (let y = floor + u * 0.06; y < h; y += u * 0.06) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(w / 2, floor + (h - floor) * 0.55, u * 0.35, u * 0.07, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,240,200,0.18)';
  ctx.fill();
}

function night(ctx: Ctx, w: number, h: number) {
  const u = Math.min(w, h);
  const ground = h * HORIZON;
  rect(ctx, 0, 0, w, ground, vertical(ctx, 0, ground, ['#0b1030', '#2c2a68']));
  const next = random(5);
  for (let i = 0; i < 90; i++) circle(ctx, next() * w, next() * ground * 0.8, u * (0.002 + next() * 0.003), 'rgba(255,255,255,0.85)');
  circle(ctx, w * 0.8, h * 0.13, u * 0.07, '#f5f1d6');
  circle(ctx, w * 0.8 + u * 0.03, h * 0.13 - u * 0.02, u * 0.065, '#1a1d48');
  for (let x = 0; x < w; ) {
    const bw = u * (0.12 + next() * 0.12);
    const bh = u * (0.2 + next() * 0.4);
    rect(ctx, x, ground - bh, bw, bh, '#161a3b');
    for (let wy = ground - bh + u * 0.04; wy < ground - u * 0.04; wy += u * 0.06) {
      for (let wx = x + u * 0.02; wx < x + bw - u * 0.03; wx += u * 0.05) {
        if (next() > 0.55) rect(ctx, wx, wy, u * 0.022, u * 0.03, '#ffd66b');
      }
    }
    x += bw + u * 0.01;
  }
  rect(ctx, 0, ground, w, h - ground, vertical(ctx, ground, h, ['#2a2c45', '#15162a']));
}

const PAINTERS: Record<SceneDesign, (ctx: Ctx, w: number, h: number) => void> = {
  studio,
  kitchen,
  street,
  park,
  room,
  beach,
  stage,
  night,
};

/** Paints a scene filling a `w` × `h` frame. */
export function drawScene(ctx: Ctx, design: SceneDesign, w: number, h: number) {
  ctx.save();
  (PAINTERS[design] ?? studio)(ctx, w, h);
  ctx.restore();
}

const cache = new Map<string, HTMLCanvasElement>();

/** A scene as a canvas the size of the frame; scenes don't move, so each size is drawn once. */
export function sceneCanvas(design: SceneDesign, w: number, h: number): HTMLCanvasElement | null {
  const key = `${design}:${w}x${h}`;
  const cached = cache.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawScene(ctx, design, w, h);
  cache.set(key, canvas);
  if (cache.size > 24) cache.delete(cache.keys().next().value!);
  return canvas;
}
