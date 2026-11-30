import { describe, expect, it } from 'vitest';
import { applyCommand, revertCommand } from '../commands/commands';
import { removePauses, setClipAudio } from '../commands/clipCommands';
import { createDemoProject } from '../store/demoProject';
import { clipGain, duckGain, DUCK_TO, fadeGain, gainCurve } from './audioMix';
import { setEnvelope } from './lipSync';
import { speechRanges } from './pauses';

const fps = 30;
const withAudio = (patch: Parameters<typeof setClipAudio>[2], id = 'c-music') => {
  const project = createDemoProject();
  return applyCommand(project, setClipAudio(project, id, patch)!);
};

describe('clip sound', () => {
  it('plays at its volume, and not at all when muted', () => {
    const loud = withAudio({ volume: 1.5 });
    expect(clipGain(loud, loud.clips['c-music'], 30)).toBeCloseTo(1.5);
    const muted = withAudio({ muted: true });
    expect(clipGain(muted, muted.clips['c-music'], 30)).toBe(0);
  });

  it('fades in from silence and out to silence', () => {
    const project = withAudio({ fadeIn: 30, fadeOut: 60 });
    const clip = project.clips['c-music']; // 0 … 570
    expect(fadeGain(clip, 0)).toBe(0);
    expect(fadeGain(clip, 15)).toBeCloseTo(0.5);
    expect(fadeGain(clip, 200)).toBe(1);
    expect(fadeGain(clip, 570 - 30)).toBeCloseTo(0.5);
  });

  it('is one undo step per slider drag, and back to plain when reset', () => {
    const project = createDemoProject();
    const command = setClipAudio(project, 'c-music', { volume: 0.5 }, 'drag')!;
    const after = applyCommand(project, command);
    expect(after.clips['c-music'].audio?.volume).toBe(0.5);
    expect(revertCommand(after, command).clips['c-music'].audio).toBeUndefined();
    const reset = applyCommand(after, setClipAudio(after, 'c-music', { volume: 1 })!);
    expect(reset.clips['c-music'].audio).toBeUndefined();
    expect(setClipAudio(project, 'title', { volume: 2 })).toBeNull();
  });

  it('lowers ducked music while someone talks, and only then', () => {
    const project = withAudio({ duck: true });
    // The interview (on the timeline from 120, source from 60) talks for its source frames 150–210.
    const voice = new Float32Array(30 * fps);
    voice.fill(0.8, 150, 210);
    setEnvelope('interview', fps, voice);
    setEnvelope('intro', fps, new Float32Array(30 * fps));
    setEnvelope('broll', fps, new Float32Array(30 * fps));
    const music = project.clips['c-music'];
    const talkingAt = 120 + (180 - 60);
    expect(duckGain(project, music, talkingAt)).toBeCloseTo(DUCK_TO);
    expect(duckGain(project, music, 60)).toBe(1);
    // It starts dipping just before the voice, so the first word isn't covered.
    expect(duckGain(project, music, 120 + (150 - 60) - 2)).toBeLessThan(1);
    // The export's per-frame curve carries the dip.
    const curve = gainCurve(project, music);
    expect(curve[talkingAt]).toBeCloseTo(DUCK_TO);
    expect(curve[60]).toBe(1);
  });
});

describe('removing pauses', () => {
  // Speech at 0–30, a long pause, speech at 60–90, a short pause, speech at 96–120, then quiet.
  const envelope = new Float32Array(150);
  envelope.fill(0.6, 0, 30);
  envelope.fill(0.6, 60, 90);
  envelope.fill(0.6, 96, 120);

  it('keeps the speech with a little air around it', () => {
    expect(speechRanges(envelope, 0, 150, { minPause: 15, pad: 4 })).toEqual([
      { from: 0, to: 34 },
      { from: 56, to: 124 },
    ]);
    // A shorter setting cuts the short pause too.
    expect(speechRanges(envelope, 0, 150, { minPause: 5, pad: 1 })).toHaveLength(3);
  });

  it('only looks inside the clip', () => {
    expect(speechRanges(envelope, 60, 120, { minPause: 15, pad: 4 })).toEqual([{ from: 60, to: 120 }]);
  });

  it('rebuilds the clip end to end and moves later clips up, as one undo step', () => {
    const project = createDemoProject();
    // The interview: timeline 120–420, source 60–360. Keep source 60–120 and 200–260.
    const command = removePauses(project, 'c-interview', [
      { from: 60, to: 120 },
      { from: 200, to: 260 },
    ], () => 'piece')!;
    const after = applyCommand(project, command);
    expect(after.clips['c-interview']).toMatchObject({ start: 120, inPoint: 60, outPoint: 120 });
    expect(after.clips.piece).toMatchObject({ start: 180, inPoint: 200, outPoint: 260, trackId: 'V1' });
    // The B-roll after it moves up by the 180 frames that were cut.
    expect(after.clips['c-broll'].start).toBe(420 - 180);
    expect(after.tracks.find((t) => t.id === 'V1')!.clipIds).toContain('piece');
    const undone = revertCommand(after, command);
    expect(undone.clips.piece).toBeUndefined();
    expect(undone.clips['c-broll'].start).toBe(420);
    expect(undone.clips['c-interview']).toEqual(project.clips['c-interview']);
  });
});
