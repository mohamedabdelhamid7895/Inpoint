import { describe, expect, it } from 'vitest';
import { applyCommand, revertCommand } from './commands';
import { addClip, clipFromAsset, moveClip, removeClips, rippleDelete, splitClip, TEXT_CLIP_SECONDS, textClip, trimClip, trimEdgeTo, updateText } from './clipCommands';
import { emptyHistory, execute, undo } from './history';
import { clipDuration, clipEnd, IMAGE_CLIP_SECONDS, textLabel, textStyleOf, type Clip } from '../model/types';
import { createDemoProject } from '../store/demoProject';

const project = createDemoProject();
const s = (seconds: number) => seconds * project.fps;

describe('addClip', () => {
  const clip: Clip = { id: 'new', trackId: 'T1', kind: 'text', name: 'Lower third', assetId: null, start: s(5), inPoint: 0, outPoint: s(2) };

  it('adds a clip and keeps the track sorted', () => {
    const next = applyCommand(project, addClip(project, clip)!);
    expect(next.clips.new).toEqual(clip);
    expect(next.tracks[0].clipIds).toEqual(['title', 'new']);
  });

  it('rejects overlaps, wrong track kinds and empty clips', () => {
    expect(addClip(project, { ...clip, start: s(2) })).toBeNull();
    expect(addClip(project, { ...clip, trackId: 'V1' })).toBeNull();
    expect(addClip(project, { ...clip, outPoint: 0 })).toBeNull();
  });
});

describe('moveClip', () => {
  it('moves a clip into a free gap', () => {
    const next = applyCommand(project, moveClip(project, 'c-broll', { trackId: 'V1', start: s(20) })!);
    expect(next.clips['c-broll'].start).toBe(s(20));
  });

  it('refuses a move that overlaps another clip', () => {
    expect(moveClip(project, 'c-broll', { trackId: 'V1', start: s(10) })).toBeNull();
  });

  it('refuses a move to a track of another kind', () => {
    expect(moveClip(project, 'c-broll', { trackId: 'A1', start: s(30) })).toBeNull();
  });

  it('clamps negative starts to zero and ignores no-op moves', () => {
    const p = applyCommand(project, removeClips(project, ['c-intro'])!);
    const command = moveClip(p, 'c-interview', { trackId: 'V1', start: -50 })!;
    expect(applyCommand(p, command).clips['c-interview'].start).toBe(0);
    expect(moveClip(project, 'c-broll', { trackId: 'V1', start: project.clips['c-broll'].start })).toBeNull();
  });
});

describe('trimClip', () => {
  it('trims the end edge within the source length', () => {
    const next = applyCommand(project, trimClip(project, 'c-broll', 'end', s(-2))!);
    expect(clipDuration(next.clips['c-broll'])).toBe(s(3));
  });

  it('does not extend past the end of the source', () => {
    const command = trimClip(project, 'c-broll', 'end', s(100))!;
    expect(applyCommand(project, command).clips['c-broll'].outPoint).toBe(project.assets.broll.durationFrames);
  });

  it('trims the start edge by moving start and in-point together', () => {
    const before = project.clips['c-interview'];
    const next = applyCommand(project, trimClip(project, 'c-interview', 'start', s(1))!).clips['c-interview'];
    expect(next.start).toBe(before.start + s(1));
    expect(next.inPoint).toBe(before.inPoint + s(1));
    expect(clipEnd(next)).toBe(clipEnd(before));
  });

  it('keeps at least one frame', () => {
    const next = applyCommand(project, trimClip(project, 'c-broll', 'end', s(-100))!);
    expect(clipDuration(next.clips['c-broll'])).toBe(1);
  });

  it('refuses a start trim that would overlap the previous clip', () => {
    expect(trimClip(project, 'c-interview', 'start', s(-1))).toBeNull();
  });
});

describe('splitClip', () => {
  it('splits a clip into two that cover the same frames', () => {
    const original = project.clips['c-interview'];
    const at = original.start + s(3);
    const next = applyCommand(project, splitClip(project, 'c-interview', at, 'right')!);
    const left = next.clips['c-interview'];
    const right = next.clips.right;
    expect(clipEnd(left)).toBe(at);
    expect(right.start).toBe(at);
    expect(right.inPoint).toBe(left.outPoint);
    expect(clipEnd(right)).toBe(clipEnd(original));
    expect(next.tracks.find((t) => t.id === 'V1')?.clipIds).toEqual(['c-intro', 'c-interview', 'right', 'c-broll']);
  });

  it('reverts a split exactly', () => {
    const command = splitClip(project, 'c-interview', s(6), 'right')!;
    expect(revertCommand(applyCommand(project, command), command)).toEqual(project);
  });

  it('refuses to split at a clip edge or outside it', () => {
    const clip = project.clips['c-interview'];
    expect(splitClip(project, 'c-interview', clip.start, 'x')).toBeNull();
    expect(splitClip(project, 'c-interview', clipEnd(clip), 'x')).toBeNull();
  });
});

describe('removeClips', () => {
  it('removes several clips as one batch and restores them on revert', () => {
    const command = removeClips(project, ['title', 'c-music'])!;
    expect(command.type).toBe('batch');
    const next = applyCommand(project, command);
    expect(Object.keys(next.clips)).not.toContain('title');
    expect(revertCommand(next, command)).toEqual(project);
  });

  it('returns null when nothing matches', () => {
    expect(removeClips(project, ['missing'])).toBeNull();
  });
});

describe('rippleDelete', () => {
  it('closes the gap on the same track and leaves other tracks alone', () => {
    const command = rippleDelete(project, ['c-intro'])!;
    const next = applyCommand(project, command);
    expect(next.clips['c-intro']).toBeUndefined();
    expect(next.clips['c-interview'].start).toBe(0);
    expect(next.clips['c-broll'].start).toBe(project.clips['c-broll'].start - s(4));
    expect(next.clips['c-music'].start).toBe(0);
    expect(next.clips.title.start).toBe(project.clips.title.start);
  });

  it('adds up several removed clips before a later one', () => {
    const next = applyCommand(project, rippleDelete(project, ['c-intro', 'c-interview'])!);
    expect(next.clips['c-broll'].start).toBe(project.clips['c-broll'].start - s(4) - s(10));
  });

  it('reverts exactly', () => {
    const command = rippleDelete(project, ['c-intro', 'title'])!;
    expect(revertCommand(applyCommand(project, command), command)).toEqual(project);
  });

  it('returns null when nothing matches', () => {
    expect(rippleDelete(project, ['missing'])).toBeNull();
  });
});

describe('trimEdgeTo', () => {
  it('moves an edge to a frame', () => {
    const next = applyCommand(project, trimEdgeTo(project, 'c-interview', 'end', s(10))!);
    expect(clipEnd(next.clips['c-interview'])).toBe(s(10));
  });

  it('returns null for a missing clip', () => {
    expect(trimEdgeTo(project, 'missing', 'end', s(10))).toBeNull();
  });
});

describe('clipFromAsset', () => {
  it('uses the source length for video and a default length for images', () => {
    const video = clipFromAsset(project, project.assets.broll, 'V1', 0, 'a');
    expect(clipDuration(video)).toBe(project.assets.broll.durationFrames);
    const image = clipFromAsset(project, { id: 'img', name: 'Logo.png', kind: 'image', durationFrames: null }, 'V2', 0, 'b');
    expect(image.kind).toBe('video');
    expect(clipDuration(image)).toBe(IMAGE_CLIP_SECONDS * project.fps);
  });
});

describe('text clips', () => {
  it('builds a text clip with the default style', () => {
    const clip = textClip(project, 'T1', 0, 't', 'Hello\nworld');
    expect(clip.kind).toBe('text');
    expect(clip.name).toBe('Hello');
    expect(clip.text).toMatchObject({ content: 'Hello\nworld', position: 'bottom' });
    expect(clipDuration(clip)).toBe(TEXT_CLIP_SECONDS * project.fps);
  });

  it('edits the text and the timeline label, and reverts exactly', () => {
    const command = updateText(project, 'title', { content: '  \nOpening night' })!;
    const next = applyCommand(project, command);
    expect(next.clips.title.text?.content).toBe('  \nOpening night');
    expect(next.clips.title.name).toBe('Opening night');
    expect(revertCommand(next, command)).toEqual(project);
  });

  it('keeps the size in range and ignores edits that change nothing', () => {
    const next = applyCommand(project, updateText(project, 'title', { size: 99 })!);
    expect(next.clips.title.text?.size).toBe(20);
    expect(updateText(project, 'title', { position: 'bottom' })).toBeNull();
  });

  it('only edits text clips', () => {
    expect(updateText(project, 'c-intro', { content: 'x' })).toBeNull();
    expect(updateText(project, 'missing', { content: 'x' })).toBeNull();
  });

  it('merges a burst of typing into one undo step', () => {
    let state = { project, history: emptyHistory() };
    for (const content of ['H', 'Hi', 'Hi!']) {
      state = execute(state.project, state.history, updateText(state.project, 'title', { content }, 'typing-1')!);
    }
    expect(state.history.past).toHaveLength(1);
    expect(undo(state.project, state.history)!.project).toEqual(project);
  });

  it('gives old text clips without a style a default one', () => {
    const { text: _unused, ...legacy } = project.clips.title;
    expect(textStyleOf(legacy).content).toBe('Title');
    expect(textLabel('\n\n')).toBe('Empty text');
  });
});
