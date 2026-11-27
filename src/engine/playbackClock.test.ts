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
    expect(next.state).toEqual({ anchorFrame: 112.5, anchorMs: 2000, waitingSinceMs: null });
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
