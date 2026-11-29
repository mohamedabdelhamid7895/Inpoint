/**
 * Removes a plain background from a picture: everything connected to the picture's edges
 * that is close in colour to the edges becomes transparent. Good for product shots and
 * photos on a wall or table; instant, private, no AI download. The result is trimmed to
 * what's left.
 */

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

/** Average colour of a small square at (x, y). */
function patch(p: Pixels, x0: number, y0: number, size: number): [number, number, number] {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (let y = y0; y < Math.min(p.height, y0 + size); y++) {
    for (let x = x0; x < Math.min(p.width, x0 + size); x++) {
      const i = (y * p.width + x) * 4;
      r += p.data[i];
      g += p.data[i + 1];
      b += p.data[i + 2];
      n++;
    }
  }
  return [r / n, g / n, b / n];
}

/**
 * Makes the background transparent. `tolerance` (0–100) is how different from the edge
 * colours a pixel can be and still count as background.
 */
export function removePlainBackground(p: Pixels, tolerance: number): Pixels {
  const { width, height } = p;
  const out = new Uint8ClampedArray(p.data);
  const s = Math.max(1, Math.round(Math.min(width, height) * 0.04));
  const refs = [patch(p, 0, 0, s), patch(p, width - s, 0, s), patch(p, 0, height - s, s), patch(p, width - s, height - s, s)];
  const limit = (10 + tolerance * 1.6) ** 2;
  const isBackground = (i: number) => {
    const r = p.data[i];
    const g = p.data[i + 1];
    const b = p.data[i + 2];
    if (p.data[i + 3] < 16) return true;
    return refs.some(([rr, gg, bb]) => (r - rr) ** 2 + (g - gg) ** 2 + (b - bb) ** 2 <= limit);
  };
  // Flood from the edges, so the same colour inside the subject (a white shirt) stays.
  const seen = new Uint8Array(width * height);
  const queue: number[] = [];
  const push = (x: number, y: number) => {
    const k = y * width + x;
    if (seen[k]) return;
    seen[k] = 1;
    if (isBackground(k * 4)) queue.push(k);
  };
  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }
  const background = new Uint8Array(width * height);
  while (queue.length) {
    const k = queue.pop()!;
    background[k] = 1;
    const x = k % width;
    const y = (k - x) / width;
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }
  for (let k = 0; k < width * height; k++) {
    if (background[k]) out[k * 4 + 3] = 0;
    else {
      // Soften the edge: pixels touching the background get partly see-through.
      const x = k % width;
      const edge = (x > 0 && background[k - 1]) || (x < width - 1 && background[k + 1]) || background[k - width] || background[k + width];
      if (edge) out[k * 4 + 3] = Math.min(out[k * 4 + 3], 170);
    }
  }
  return { data: out, width, height };
}

/** The smallest box around the visible pixels (with a small margin), or null if none. */
export function contentBox(p: Pixels, margin = 2): { x: number; y: number; w: number; h: number } | null {
  let minX = p.width;
  let minY = p.height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      if (p.data[(y * p.width + x) * 4 + 3] > 24) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  const x = Math.max(0, minX - margin);
  const y = Math.max(0, minY - margin);
  return { x, y, w: Math.min(p.width, maxX + margin + 1) - x, h: Math.min(p.height, maxY + margin + 1) - y };
}

/** Loads a picture into a canvas no bigger than `max` on its long side. */
export async function pictureCanvas(file: Blob, max = 1024): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

/** The picture with its background removed (when `remove` is on), trimmed to the subject. */
export function processPicture(source: HTMLCanvasElement, tolerance: number, remove: boolean): HTMLCanvasElement {
  const ctx = source.getContext('2d')!;
  let pixels: Pixels = ctx.getImageData(0, 0, source.width, source.height);
  if (remove) pixels = removePlainBackground(pixels, tolerance);
  const box = contentBox(pixels) ?? { x: 0, y: 0, w: source.width, h: source.height };
  const full = document.createElement('canvas');
  full.width = pixels.width;
  full.height = pixels.height;
  full.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height), 0, 0);
  const out = document.createElement('canvas');
  out.width = box.w;
  out.height = box.h;
  out.getContext('2d')!.drawImage(full, box.x, box.y, box.w, box.h, 0, 0, box.w, box.h);
  return out;
}

/** A canvas as a PNG file. */
export async function canvasFile(canvas: HTMLCanvasElement, name: string): Promise<File> {
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture couldn’t be saved.'))), 'image/png'));
  return new File([blob], name, { type: 'image/png' });
}

type Point = { x: number; y: number };

/**
 * The oval around a person's head, in pixels, from the eyes and mouth markers (fractions of the
 * picture). Faces follow rough proportions: the top of the hair is about 1.85 eye-to-mouth
 * distances above the eyes, the chin about one below the mouth, and the head about 2.75 wide.
 * `scale` grows or shrinks the oval around the face.
 */
export function headOval(width: number, height: number, eyes: Point, mouth: Point, scale = 1) {
  const ex = eyes.x * width;
  const ey = eyes.y * height;
  const mx = mouth.x * width;
  const my = mouth.y * height;
  const d = Math.max(4, Math.hypot(mx - ex, my - ey));
  const top = ey - 1.85 * d * scale;
  const bottom = my + 0.95 * d * scale;
  return { cx: (ex + mx) / 2, cy: (top + bottom) / 2, rx: 1.38 * d * scale, ry: (bottom - top) / 2 };
}

/**
 * Cuts the head out of a picture as an oval with a soft edge, and gives the eyes and mouth as
 * fractions of the cut-out. Large heads are scaled down to at most `max` pixels tall.
 */
export function headCutout(picture: HTMLCanvasElement, eyes: Point, mouth: Point, scale = 1, max = 640) {
  const oval = headOval(picture.width, picture.height, eyes, mouth, scale);
  const k = Math.min(1, max / (oval.ry * 2));
  const w = Math.max(2, Math.round(oval.rx * 2 * k));
  const h = Math.max(2, Math.round(oval.ry * 2 * k));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const x0 = oval.cx - oval.rx;
  const y0 = oval.cy - oval.ry;
  ctx.drawImage(picture, -x0 * k, -y0 * k, picture.width * k, picture.height * k);
  // Keep only the oval, fading out over its last few percent.
  ctx.globalCompositeOperation = 'destination-in';
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(1, h / w);
  const fade = ctx.createRadialGradient(0, 0, (w / 2) * 0.9, 0, 0, w / 2);
  fade.addColorStop(0, '#000');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = fade;
  ctx.beginPath();
  ctx.arc(0, 0, w / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  const at = (p: Point) => ({ x: (p.x * picture.width - x0) / (oval.rx * 2), y: (p.y * picture.height - y0) / (oval.ry * 2) });
  return { canvas, eyes: at(eyes), mouth: at(mouth) };
}

/** The skin tone of a face: the average colour of both cheeks, as hex. */
export function skinTone(picture: HTMLCanvasElement, eyes: Point, mouth: Point): string {
  const ctx = picture.getContext('2d', { willReadFrequently: true });
  if (!ctx) return '#d9a27c';
  const ex = eyes.x * picture.width;
  const ey = eyes.y * picture.height;
  const my = mouth.y * picture.height;
  const d = Math.max(4, my - ey);
  const size = Math.max(2, Math.round(d * 0.25));
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (const side of [-1, 1]) {
    const x = Math.round(ex + side * d * 0.6 - size / 2);
    const y = Math.round(ey + d * 0.45 - size / 2);
    if (x < 0 || y < 0 || x + size > picture.width || y + size > picture.height) continue;
    const data = ctx.getImageData(x, y, size, size).data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 200) continue;
      r += data[i];
      g += data[i + 1];
      b += data[i + 2];
      n++;
    }
  }
  if (!n) return '#d9a27c';
  const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}
