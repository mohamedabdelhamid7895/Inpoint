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

/** How long media may report the same position while "playing" before the clock stops following it. */
export const MAX_STALL_MS = 400;

export interface ClockState {
  anchorFrame: number;
  anchorMs: number;
  waitingSinceMs: number | null;
  /** The last media position followed and when it last changed (to spot frozen media). */
  mediaFrame?: number;
  mediaSinceMs?: number;
}

/**
 * One clock tick: follow playing media, hold while media buffers (up to MAX_WAIT_MS),
 * otherwise advance on wall-clock time from the anchor. Returns the new frame and state.
 */
export function tickClock(state: ClockState, source: ClockSource, current: number, nowMs: number, fps: number) {
  if (source.kind === 'media') {
    const moved = state.mediaFrame === undefined || Math.abs(source.frame - state.mediaFrame) > 1e-6;
    const since = moved ? nowMs : (state.mediaSinceMs ?? nowMs);
    // Some browsers keep reporting a finished file as playing at its last position. If the
    // position hasn't moved for a while, stop following it and keep time on the wall clock.
    if (nowMs - since < MAX_STALL_MS) {
      return {
        frame: source.frame,
        state: { anchorFrame: source.frame, anchorMs: nowMs, waitingSinceMs: null, mediaFrame: source.frame, mediaSinceMs: since },
      };
    }
    const frame = state.anchorFrame + ((nowMs - state.anchorMs) / 1000) * fps;
    return { frame, state: { ...state, waitingSinceMs: null } };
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
