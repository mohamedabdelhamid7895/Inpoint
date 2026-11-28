import type { CaptionSettings } from '../model/types';
import type { CaptionPage } from './captions';

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const FONT = 'Geist, Inter, system-ui, -apple-system, "Segoe UI", sans-serif';
const HIGHLIGHT = '#ffd84d';
const Y: Record<CaptionSettings['position'], number> = { bottom: 0.78, middle: 0.55, top: 0.2 };

interface Line {
  words: { text: string; width: number; index: number }[];
  width: number;
}

/** Breaks a page into at most two centred lines that fit `maxWidth`. */
function layout(ctx: Ctx, page: CaptionPage, maxWidth: number, space: number): Line[] {
  const lines: Line[] = [{ words: [], width: 0 }];
  page.words.forEach((text, index) => {
    const width = ctx.measureText(text).width;
    let line = lines[lines.length - 1];
    if (line.words.length && line.width + space + width > maxWidth) {
      line = { words: [], width: 0 };
      lines.push(line);
    }
    line.width += (line.words.length ? space : 0) + width;
    line.words.push({ text, width, index });
  });
  return lines;
}

export interface CaptionBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Where a caption goes in a `width` × `height` frame, and how big its text is. The box is
 * generous (two lines across most of the frame) so one canvas fits every page.
 */
export function captionBox(settings: CaptionSettings, width: number, height: number) {
  const size = Math.round(Math.min(width, height) * (settings.style === 'clean' ? 0.066 : 0.076));
  const w = Math.round(width * 0.92);
  const h = Math.round(size * 3.4);
  const centerY = height * Y[settings.position];
  return { size, box: { x: Math.round((width - w) / 2), y: Math.round(centerY - h / 2), w, h } as CaptionBox };
}

/** Draws a caption page centred in a `w` × `h` canvas, in the chosen style. */
export function drawCaption(ctx: Ctx, page: CaptionPage, settings: CaptionSettings, w: number, h: number, size: number) {
  const weight = settings.style === 'clean' ? 600 : 800;
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const space = size * 0.28;
  const lines = layout(ctx, page, w * 0.9, space);
  const lineHeight = size * 1.22;
  const top = h / 2 - ((lines.length - 1) * lineHeight) / 2;

  if (settings.style === 'box') {
    const padX = size * 0.45;
    const padY = size * 0.28;
    const widest = Math.max(...lines.map((l) => l.width));
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.beginPath();
    ctx.roundRect(w / 2 - widest / 2 - padX, top - lineHeight / 2 - padY + size * 0.1, widest + padX * 2, lines.length * lineHeight + padY * 2 - size * 0.2, size * 0.3);
    ctx.fill();
  }

  lines.forEach((line, row) => {
    let x = w / 2 - line.width / 2;
    const y = top + row * lineHeight;
    for (const word of line.words) {
      const active = word.index === page.active;
      if (settings.style === 'bold') {
        ctx.lineWidth = size * 0.18;
        ctx.strokeStyle = '#000000';
        ctx.strokeText(word.text, x, y);
        ctx.fillStyle = active ? HIGHLIGHT : '#ffffff';
        ctx.fillText(word.text, x, y);
      } else if (settings.style === 'box') {
        if (active) {
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.roundRect(x - size * 0.12, y - size * 0.58, word.width + size * 0.24, size * 1.12, size * 0.2);
          ctx.fill();
        }
        ctx.fillStyle = active ? '#111111' : '#ffffff';
        ctx.fillText(word.text, x, y);
      } else {
        // A soft dark halo keeps light text readable on any background.
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
        ctx.shadowBlur = size * 0.4;
        ctx.lineWidth = size * 0.07;
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.strokeText(word.text, x, y);
        ctx.restore();
        ctx.fillStyle = active || page.active < 0 ? '#ffffff' : 'rgba(255, 255, 255, 0.82)';
        ctx.fillText(word.text, x, y);
      }
      x += word.width + space;
    }
  });
}
