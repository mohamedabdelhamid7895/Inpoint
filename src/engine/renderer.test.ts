import { describe, expect, it } from 'vitest';
import { quadPlacement } from './renderer';

describe('layer placement', () => {
  it('fills the frame when a layer has no rect', () => {
    expect(quadPlacement({ width: 1920, height: 1080 }, 1920, 1080)).toEqual({ sx: 1, sy: 1, cx: 0, cy: 0 });
  });

  it('puts a small layer where its rect says, in clip space', () => {
    // The right half of a 1920×1080 frame, top quarter.
    const q = quadPlacement({ width: 960, height: 270, rect: { x: 960, y: 0, w: 960, h: 270, frameWidth: 1920, frameHeight: 1080 } }, 1920, 1080);
    expect(q.sx).toBeCloseTo(0.5);
    expect(q.sy).toBeCloseTo(0.25);
    expect(q.cx).toBeCloseTo(0.5);
    expect(q.cy).toBeCloseTo(0.75);
  });
});
