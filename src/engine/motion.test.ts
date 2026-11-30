import { describe, expect, it } from 'vitest';
import { applyCommand, revertCommand } from '../commands/commands';
import { setMotion } from '../commands/clipCommands';
import { createDemoProject } from '../store/demoProject';
import { coverZoom, framingAt, framingRect, motionPreset } from './motion';

describe('zoom and pan', () => {
  it('knows how far to zoom a vertical video to fill a wide frame', () => {
    // 1080×1920 in 1920×1080: fitted it is 1080/1920 as tall as wide… filling needs (16/9)².
    expect(coverZoom(1080, 1920, 1920, 1080)).toBeCloseTo((16 / 9) ** 2);
    expect(coverZoom(1920, 1080, 1920, 1080)).toBe(1);
  });

  it('places the picture: fitted at zoom 1, filling and centred when zoomed to cover', () => {
    expect(framingRect({ zoom: 1, x: 0, y: 0 }, 1080, 1920, 1920, 1080)).toMatchObject({ x: 656.25, y: 0, w: 607.5, h: 1080 });
    const cover = coverZoom(1080, 1920, 1920, 1080);
    const filled = framingRect({ zoom: cover, x: 0, y: 0 }, 1080, 1920, 1920, 1080);
    expect(filled.w).toBeCloseTo(1920);
    expect(filled.x).toBeCloseTo(0);
    // y = −1 shows the top edge: the picture's top meets the frame's top.
    expect(framingRect({ zoom: cover, x: 0, y: -1 }, 1080, 1920, 1920, 1080).y).toBeCloseTo(0);
  });

  it('moves from the start framing to the end, eased at both ends', () => {
    const zoomIn = motionPreset('zoomIn', 1);
    expect(framingAt(zoomIn, 0).zoom).toBe(1);
    expect(framingAt(zoomIn, 1).zoom).toBeCloseTo(1.25);
    expect(framingAt(zoomIn, 0.5).zoom).toBeCloseTo(1.125);
    // Easing: slower than steady near the start.
    expect(framingAt(zoomIn, 0.1).zoom - 1).toBeLessThan(0.025);
    expect(framingAt({ ...zoomIn, ease: false }, 0.1).zoom).toBeCloseTo(1.025);
  });

  it('is set and removed as one undo step, only on clips with a picture', () => {
    const project = createDemoProject();
    const command = setMotion(project, 'c-intro', motionPreset('fill', 2), 'Fill the frame')!;
    const after = applyCommand(project, command);
    expect(after.clips['c-intro'].motion?.from.zoom).toBe(2);
    expect(revertCommand(after, command).clips['c-intro'].motion).toBeUndefined();
    expect(setMotion(project, 'c-music', motionPreset('fill', 2), 'x')).toBeNull();
  });
});
