import { describe, expect, it } from 'vitest';
import { applyCommand } from '../commands/commands';
import { setTransition } from '../commands/clipCommands';
import type { Project } from '../model/types';
import { createDemoProject } from '../store/demoProject';
import { activeEnd, activeLayers, effectiveTransition, previousAdjacent, transitionLook, transitionTail } from './scene';

const base = createDemoProject();
// Intro (0–4s) is followed directly by Interview (4–14s) on V1.
const withFade = applyCommand(base, setTransition(base, 'c-interview', { type: 'crossfade', duration: 30 })!);

describe('transitions in the scene', () => {
  it('finds the clip that ends where another starts', () => {
    expect(previousAdjacent(base, base.clips['c-interview'])?.id).toBe('c-intro');
    expect(previousAdjacent(base, base.clips['c-intro'])).toBeUndefined();
  });

  it('keeps the outgoing clip on screen through the transition', () => {
    expect(transitionTail(withFade, withFade.clips['c-intro'])).toBe(30);
    expect(activeEnd(withFade, withFade.clips['c-intro'])).toBe(4 * 30 + 30);
    expect(activeEnd(base, base.clips['c-intro'])).toBe(4 * 30);
  });

  it('draws outgoing then incoming, with progress through the transition', () => {
    const v1 = activeLayers(withFade, 4 * 30 + 15).filter((l) => l.clip.trackId === 'V1');
    expect(v1.map((l) => [l.clip.id, l.transition?.role, l.transition?.progress])).toEqual([
      ['c-intro', 'out', 0.5],
      ['c-interview', 'in', 0.5],
    ]);
    // The outgoing clip keeps running in its source past its out-point.
    expect(v1[0].sourceTime).toBeCloseTo(4.5);
  });

  it('is back to one layer once the transition ends', () => {
    const v1 = activeLayers(withFade, 4 * 30 + 30).filter((l) => l.clip.trackId === 'V1');
    expect(v1.map((l) => l.clip.id)).toEqual(['c-interview']);
    expect(v1[0].transition).toBeUndefined();
  });

  it('ignores a transition when the clips no longer touch', () => {
    const moved: Project = { ...withFade, clips: { ...withFade.clips, 'c-intro': { ...withFade.clips['c-intro'], outPoint: 90 } } };
    expect(effectiveTransition(moved, moved.clips['c-interview'])).toBeUndefined();
    expect(transitionTail(moved, moved.clips['c-intro'])).toBe(0);
  });
});

describe('transitionLook', () => {
  it('leaves layers outside a transition untouched', () => {
    expect(transitionLook(undefined)).toMatchObject({ visible: true, opacity: 1, brightness: 1, wipe: 1, offsetX: 0, scale: 1 });
  });

  it('fades the incoming clip in a crossfade', () => {
    expect(transitionLook({ type: 'crossfade', progress: 0.25, role: 'in' }).opacity).toBe(0.25);
    expect(transitionLook({ type: 'crossfade', progress: 0.25, role: 'out' }).opacity).toBe(1);
  });

  it('dips out to black, then in from black', () => {
    expect(transitionLook({ type: 'dip', progress: 0.25, role: 'out' }).brightness).toBe(0.5);
    expect(transitionLook({ type: 'dip', progress: 0.25, role: 'in' }).visible).toBe(false);
    expect(transitionLook({ type: 'dip', progress: 0.75, role: 'in' }).brightness).toBe(0.5);
    expect(transitionLook({ type: 'dip', progress: 0.75, role: 'out' }).visible).toBe(false);
  });

  it('wipes, slides and zooms', () => {
    expect(transitionLook({ type: 'wipe', progress: 0.4, role: 'in' }).wipe).toBe(0.4);
    expect(transitionLook({ type: 'slide', progress: 0.25, role: 'in' }).offsetX).toBe(0.75);
    expect(transitionLook({ type: 'slide', progress: 0.25, role: 'out' }).offsetX).toBe(-0.25);
    expect(transitionLook({ type: 'zoom', progress: 0, role: 'in' }).scale).toBeCloseTo(0.85);
  });
});
