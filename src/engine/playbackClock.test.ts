import { describe, expect, it } from 'vitest';
import { MAX_WAIT_MS, tickClock, type ClockState } from './playbackClock';

const start: ClockState = { anchorFrame: 100, anchorMs: 1000, waitingSinceMs: null };

describe('tickClock', () => {
  it('runs on wall-clock time when no media is playing', () => {
    expect(tickClock(start, { kind: 'free' }, 100, 2000, 30).frame).toBe(130);
  });

  it('follows playing media and re-anchors to it', () => {
    const next = tickClock(start, { kind: 'media', frame: 112.5 }, 110, 2000, 30);
    expect(next.frame).toBe(112.5);
    expect(next.state).toEqual({ anchorFrame: 112.5, anchorMs: 2000, waitingSinceMs: null, mediaFrame: 112.5, mediaSinceMs: 2000 });
  });

  it('holds while media buffers', () => {
    const held = tickClock(start, { kind: 'waiting' }, 105, 2000, 30);
    expect(held.frame).toBe(105);
    expect(held.state.waitingSinceMs).toBe(2000);
    const stillHeld = tickClock(held.state, { kind: 'waiting' }, 105, 2000 + MAX_WAIT_MS - 1, 30);
    expect(stillHeld.frame).toBe(105);
  });

  it('carries on after waiting too long', () => {
    const held = tickClock(start, { kind: 'waiting' }, 105, 2000, 30);
    const late = tickClock(held.state, { kind: 'waiting' }, 105, 2000 + MAX_WAIT_MS + 1000, 30);
    expect(late.frame).toBeGreaterThan(105);
  });
});

describe('media that runs out early', () => {
  it('counts as finished only near the end of its file', async () => {
    const { sourceExhausted } = await import('./mediaPool');
    const fps = 30;
    expect(sourceExhausted({ duration: 1.34 }, 40 / fps, fps)).toBe(true);
    expect(sourceExhausted({ duration: 1.34 }, 0, fps)).toBe(false);
    expect(sourceExhausted({ duration: 1.34 }, 1.2, fps)).toBe(false);
    expect(sourceExhausted({ duration: NaN }, 40 / fps, fps)).toBe(false);
  });
});

describe('frozen media', () => {
  it('stops following media whose position stops moving, and runs on to the end', async () => {
    const { MAX_STALL_MS } = await import('./playbackClock');
    const fps = 30;
    let state: ClockState = { anchorFrame: 0, anchorMs: 0, waitingSinceMs: null };
    let frame = 0;
    // The file plays to frame 40.4, then keeps reporting 40.4 as if still playing.
    for (let ms = 0; ms <= 3000; ms += 16) {
      const reported = Math.min(40.4, (ms / 1000) * fps);
      const next = tickClock(state, { kind: 'media', frame: reported }, frame, ms, fps);
      state = next.state;
      frame = next.frame;
    }
    expect(frame).toBeGreaterThan(41);
    // Moving media is still followed exactly.
    const live = tickClock({ anchorFrame: 0, anchorMs: 0, waitingSinceMs: null, mediaFrame: 10, mediaSinceMs: 0 }, { kind: 'media', frame: 10.5 }, 10, MAX_STALL_MS * 2, fps);
    expect(live.frame).toBe(10.5);
  });
});
