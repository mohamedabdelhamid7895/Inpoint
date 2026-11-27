import type { ClockSource } from './mediaPool';

/**
 * The preview registers a provider that reports what the playback clock should follow
 * (playing media, buffering media, or nothing). The playback hook reads it every tick.
 */
let provider: ((frame: number) => ClockSource) | null = null;

export function setClockProvider(next: ((frame: number) => ClockSource) | null): void {
  provider = next;
}

export const readClockSource = (frame: number): ClockSource => provider?.(frame) ?? { kind: 'free' };

/** How long the clock holds for buffering media before it carries on regardless. */
export const MAX_WAIT_MS = 3000;

export interface ClockState {
  anchorFrame: number;
  anchorMs: number;
  waitingSinceMs: number | null;
}

/**
 * One clock tick: follow playing media, hold while media buffers (up to MAX_WAIT_MS),
 * otherwise advance on wall-clock time from the anchor. Returns the new frame and state.
 */
export function tickClock(state: ClockState, source: ClockSource, current: number, nowMs: number, fps: number) {
  if (source.kind === 'media') {
    return { frame: source.frame, state: { anchorFrame: source.frame, anchorMs: nowMs, waitingSinceMs: null } };
  }
  if (source.kind === 'waiting') {
    const since = state.waitingSinceMs ?? nowMs;
    if (nowMs - since < MAX_WAIT_MS) {
      return { frame: current, state: { anchorFrame: current, anchorMs: nowMs, waitingSinceMs: since } };
    }
  }
  const frame = state.anchorFrame + ((nowMs - state.anchorMs) / 1000) * fps;
  return { frame, state: { ...state, waitingSinceMs: source.kind === 'waiting' ? state.waitingSinceMs : null } };
}
