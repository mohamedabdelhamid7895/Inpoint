import { describe, expect, it } from 'vitest';
import { applyCommand, revertCommand } from '../../commands/commands';
import { captionSettings } from '../../engine/captions';
import { createDemoProject } from '../../store/demoProject';
import { DEFAULT_REEL, makeReel } from './makeReel';

function talkingProject() {
  const project = createDemoProject();
  // A landscape interview with typed words, so captions and filling the frame have something to do.
  project.assets.interview = { ...project.assets.interview, width: 1920, height: 1080 };
  project.clips['c-interview'] = { ...project.clips['c-interview'], transcript: { text: 'Hello there. This is my new video.', source: 'typed' } };
  return project;
}

// Speech in the interview's used part (source 60–360) with two long pauses.
const envelope = new Float32Array(600);
envelope.fill(0.7, 60, 120);
envelope.fill(0.7, 170, 250);
envelope.fill(0.7, 300, 360);

describe('Make a Reel', () => {
  it('does every step as one undo', () => {
    const project = talkingProject();
    let n = 0;
    const { command, steps } = makeReel(project, 'c-interview', envelope, DEFAULT_REEL, () => `piece-${++n}`);
    expect(command?.type).toBe('batch');
    const reel = applyCommand(project, command!);

    expect([reel.width, reel.height]).toEqual([1080, 1920]);
    // Cut into three pieces, end to end.
    const pieces = ['c-interview', 'piece-1', 'piece-2'].map((id) => reel.clips[id]);
    expect(pieces.every(Boolean)).toBe(true);
    expect(pieces[1].start).toBe(pieces[0].start + pieces[0].outPoint - pieces[0].inPoint);
    // Filling a 9:16 frame with a 16:9 video, and closer on the middle piece.
    const fill = (1920 / 1080) * (1920 / 1080);
    expect(pieces[0].motion?.from.zoom).toBeCloseTo(Math.min(5, fill));
    expect(pieces[1].motion!.from.zoom).toBeGreaterThanOrEqual(pieces[0].motion!.from.zoom);
    // Captions on, words pinned so each piece shows only its own.
    expect(captionSettings(reel).show).toBe(true);
    expect(reel.clips['c-interview'].transcript?.words?.length).toBeGreaterThan(0);
    // The music is lowered under the voice.
    expect(reel.clips['c-music'].audio?.duck).toBe(true);
    // …and ends with the voice, fading out.
    const last = pieces[2];
    expect(reel.clips['c-music'].start + reel.clips['c-music'].outPoint - reel.clips['c-music'].inPoint).toBe(last.start + last.outPoint - last.inPoint);
    expect(reel.clips['c-music'].audio?.fadeOut).toBe(30);
    expect(steps.join(' ')).toMatch(/vertical.*pauses.*captions.*music/);

    const undone = revertCommand(reel, command!);
    expect(undone).toEqual(project);
  });

  it('only does what is switched on', () => {
    const project = talkingProject();
    const { command } = makeReel(project, 'c-interview', envelope, { ...DEFAULT_REEL, vertical: false, pauses: 0, duckMusic: false, punchIn: false, captions: false }, () => 'x');
    expect(command).toBeNull();
  });
});
