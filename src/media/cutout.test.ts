import { describe, expect, it } from 'vitest';
import { contentBox, removePlainBackground, type Pixels } from './cutout';

/** A 20×20 white picture with a red square, and a white "shirt" inside the square. */
function picture(): Pixels {
  const width = 20;
  const height = 20;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const inSquare = x >= 5 && x < 15 && y >= 5 && y < 15;
      const shirt = x >= 9 && x < 11 && y >= 9 && y < 11;
      const [r, g, b] = inSquare && !shirt ? [220, 30, 30] : [250, 250, 248];
      data.set([r, g, b, 255], i);
    }
  }
  return { data, width, height };
}

const alpha = (p: Pixels, x: number, y: number) => p.data[(y * p.width + x) * 4 + 3];

describe('removing a plain background', () => {
  it('makes the background clear and keeps the subject, even its background-coloured parts', () => {
    const out = removePlainBackground(picture(), 30);
    expect(alpha(out, 0, 0)).toBe(0);
    expect(alpha(out, 19, 10)).toBe(0);
    expect(alpha(out, 7, 7)).toBe(255);
    // The white patch inside the square isn't connected to the edges: it stays.
    expect(alpha(out, 9, 9)).toBe(255);
    // The subject's edge is softened.
    expect(alpha(out, 5, 10)).toBe(170);
  });

  it('trims to what is left', () => {
    const out = removePlainBackground(picture(), 30);
    expect(contentBox(out, 0)).toEqual({ x: 5, y: 5, w: 10, h: 10 });
    expect(contentBox({ data: new Uint8ClampedArray(16), width: 2, height: 2 })).toBeNull();
  });
});
