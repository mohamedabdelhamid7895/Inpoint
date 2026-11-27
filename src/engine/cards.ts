/**
 * Canvas-drawn sources for layers that have no media of their own: text clips, and a
 * slate for clips whose media isn't loaded (the sample project, or a file that wasn't
 * saved). Each card is drawn once and cached by its content.
 */

const cache = new Map<string, HTMLCanvasElement>();
const MAX_CACHE = 64;

function remember(key: string, draw: () => HTMLCanvasElement): HTMLCanvasElement {
  let canvas = cache.get(key);
  if (!canvas) {
    canvas = draw();
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
    cache.set(key, canvas);
  }
  return canvas;
}

function canvasOf(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext('2d') };
}

const FONT = 'Inter, system-ui, sans-serif';

/** A title over a transparent frame, sized to the project. */
export function textCard(text: string, width: number, height: number): HTMLCanvasElement {
  return remember(`text|${text}|${width}x${height}`, () => {
    const { canvas, ctx } = canvasOf(width, height);
    if (!ctx) return canvas;
    const size = Math.round(height * 0.09);
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = size * 0.25;
    ctx.fillStyle = '#ffffff';
    // Lower third, where titles usually sit over footage.
    ctx.fillText(text, width / 2, height * 0.8, width * 0.9);
    return canvas;
  });
}

const SLATE_COLORS: Record<string, string> = { video: '#1f5f58', audio: '#3f5a27', image: '#1f5f58' };

/** A placeholder frame naming the clip, for media that isn't available. */
export function slateCard(name: string, kind: string, note: string, width: number, height: number): HTMLCanvasElement {
  return remember(`slate|${name}|${kind}|${note}|${width}x${height}`, () => {
    const { canvas, ctx } = canvasOf(width, height);
    if (!ctx) return canvas;
    ctx.fillStyle = SLATE_COLORS[kind] ?? '#2a2e38';
    ctx.fillRect(0, 0, width, height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#eceef2';
    ctx.font = `600 ${Math.round(height * 0.07)}px ${FONT}`;
    ctx.fillText(name, width / 2, height * 0.46, width * 0.9);
    ctx.fillStyle = 'rgba(236, 238, 242, 0.7)';
    ctx.font = `500 ${Math.round(height * 0.035)}px ${FONT}`;
    ctx.fillText(note, width / 2, height * 0.58, width * 0.9);
    return canvas;
  });
}
