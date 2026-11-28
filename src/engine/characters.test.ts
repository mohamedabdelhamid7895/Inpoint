import { beforeEach, describe, expect, it } from 'vitest';
import { applyCommand } from '../commands/commands';
import { addClip, characterClip, moveClip, setCharacter } from '../commands/clipCommands';
import { emptyHistory } from '../commands/history';
import { addCharacterAtPlayhead, voiceUnder } from '../features/timeline/editActions';
import { CHARACTER_DESIGNS, defaultCharacterStyle, withDesign } from '../model/characters';
import { trackAccepts, type Project } from '../model/types';
import { createDemoProject } from '../store/demoProject';
import { useEditor } from '../store/editorStore';
import { poseAt } from './characterFrames';
import { shade } from './characterArt';
import { computeEnvelope, mouthOpenness, setEnvelope, voiceAssets } from './lipSync';

const FPS = 30;

/** A demo project with a character on T1 from 5s to 10s, following the music clip. */
function withCharacter(voice: string = 'c-music'): Project {
  const project = createDemoProject();
  const add = addClip(project, characterClip('T1', 5 * FPS, 5 * FPS, 'ch', defaultCharacterStyle('apple', voice)));
  return applyCommand(project, add!);
}

describe('characters on the timeline', () => {
  it('go on text tracks only', () => {
    expect(trackAccepts('text', 'character')).toBe(true);
    expect(trackAccepts('video', 'character')).toBe(false);
    expect(trackAccepts('audio', 'character')).toBe(false);
    expect(trackAccepts('text', 'video')).toBe(false);
    const project = withCharacter();
    expect(moveClip(project, 'ch', { trackId: 'V2', start: 5 * FPS })).toBeNull();
  });

  it('change style as one undoable command, clamped, renamed with the design', () => {
    const project = withCharacter();
    const command = setCharacter(project, 'ch', { ...withDesign(project.clips.ch.character!, 'mona'), size: 4, x: -1 })!;
    const next = applyCommand(project, command);
    expect(next.clips.ch.name).toBe('Mona');
    expect(next.clips.ch.character).toMatchObject({ design: 'mona', size: 1, x: -0.35 });
    expect(setCharacter(next, 'ch', { size: 1 })).toBeNull();
    expect(setCharacter(next, 'title', { size: 1 })).toBeNull();
  });
});

describe('lip-sync', () => {
  it('turns speech into a per-frame loudness that rises with the voice', () => {
    const rate = 3000;
    const samples = new Float32Array(rate); // 1 second: silence, then speech
    for (let i = rate / 2; i < rate; i++) samples[i] = Math.sin(i / 3) * 0.4;
    const envelope = computeEnvelope([samples], rate, FPS);
    expect(envelope).toHaveLength(FPS);
    expect(envelope[2]).toBe(0);
    expect(envelope[25]).toBeGreaterThan(0.9);
  });

  it('opens the mouth only while the linked voice is loud', () => {
    const project = withCharacter();
    const envelope = new Float32Array(60 * FPS);
    envelope.fill(1, 6 * FPS, 7 * FPS);
    setEnvelope('music', FPS, envelope);
    const character = project.clips.ch;
    expect(mouthOpenness(project, character, 5 * FPS)).toBe(0);
    expect(mouthOpenness(project, character, 6 * FPS + 10)).toBe(1);
    expect(poseAt(project, character, 6 * FPS + 10).mouth).toBe(1);
    // A quiet character ignores the sound.
    const quiet = { ...character, character: { ...character.character!, voice: 'none' as const } };
    expect(mouthOpenness(project, quiet, 6 * FPS + 10)).toBe(0);
    // Less sensitivity, less movement.
    const calm = { ...character, character: { ...character.character!, sensitivity: 0.5 } };
    expect(mouthOpenness(project, calm, 6 * FPS + 10)).toBeLessThan(1);
  });

  it('lists the sounds to load before export', () => {
    expect(voiceAssets(withCharacter())).toEqual(['music']);
    expect(voiceAssets(withCharacter('none'))).toEqual([]);
    expect(voiceAssets(createDemoProject())).toEqual([]);
  });

  it('blinks now and then, the same way every time', () => {
    const project = withCharacter('none');
    const blinks = Array.from({ length: 10 * FPS }, (_, f) => poseAt(project, project.clips.ch, 5 * FPS + f).blink);
    expect(blinks.some(Boolean)).toBe(true);
    expect(blinks.filter(Boolean).length).toBeLessThan(blinks.length / 5);
    expect(poseAt(project, project.clips.ch, 200)).toEqual(poseAt(project, project.clips.ch, 200));
  });

  it('has Yara among the people', () => {
    expect(CHARACTER_DESIGNS.find((d) => d.id === 'yara')).toMatchObject({ name: 'Yara', group: 'people' });
  });

  it('shades colours', () => {
    expect(shade('#808080', -0.5)).toBe('#404040');
    expect(shade('#000000', 1)).toBe('#ffffff');
  });
});

describe('adding a character', () => {
  beforeEach(() => {
    useEditor.setState({ project: createDemoProject(), history: emptyHistory(), selection: [], playhead: 0, playing: false });
  });

  it('follows the voice under the playhead and lasts as long as it', () => {
    useEditor.setState({ playhead: 4 * FPS });
    expect(voiceUnder(useEditor.getState().project, 4 * FPS)?.id).toBe('c-music');
    // T1 is busy with the title at 1–3s, but free from 4s.
    expect(addCharacterAtPlayhead('layla')).toBe(true);
    const { project, selection } = useEditor.getState();
    const added = project.clips[selection[0]];
    expect(added).toMatchObject({ kind: 'character', trackId: 'T1', start: 4 * FPS, name: 'Layla' });
    expect(added.character?.voice).toBe('c-music');
    // A music bed isn't speech, so the character gets the default length.
    expect(added.outPoint - added.inPoint).toBe(5 * FPS);
  });

  it('lasts as long as a voiceover under the playhead', () => {
    const { project } = useEditor.getState();
    useEditor.setState({
      playhead: 2 * FPS,
      project: {
        ...project,
        assets: { ...project.assets, vo: { id: 'vo', name: 'Voiceover 1.wav', kind: 'audio', durationFrames: 8 * FPS } },
        tracks: [...project.tracks, { id: 'A2', kind: 'audio', name: 'A2', clipIds: ['vo-clip'] }],
        clips: { ...project.clips, 'vo-clip': { id: 'vo-clip', trackId: 'A2', kind: 'audio', name: 'Voiceover 1.wav', assetId: 'vo', start: FPS, inPoint: 0, outPoint: 8 * FPS } },
      },
    });
    expect(addCharacterAtPlayhead()).toBe(true);
    const added = useEditor.getState().project.clips[useEditor.getState().selection[0]];
    expect(added.character?.voice).toBe('vo-clip');
    expect(added.start).toBe(2 * FPS);
    expect(added.outPoint - added.inPoint).toBe(7 * FPS);
  });

  it('adds a track when the text tracks are busy, in one undo step', () => {
    useEditor.setState({ playhead: 2 * FPS });
    expect(addCharacterAtPlayhead()).toBe(true);
    const { project, selection, history } = useEditor.getState();
    expect(project.clips[selection[0]].trackId).toBe('T2');
    expect(history.past).toHaveLength(1);
    useEditor.getState().undo();
    expect(useEditor.getState().project.tracks.some((t) => t.id === 'T2')).toBe(false);
  });

  it('lasts 5 seconds and follows any sound when nothing plays', () => {
    useEditor.setState({ playhead: 30 * FPS });
    expect(addCharacterAtPlayhead('banana')).toBe(true);
    const { project, selection } = useEditor.getState();
    const added = project.clips[selection[0]];
    expect(added.outPoint - added.inPoint).toBe(5 * FPS);
    expect(added.character?.voice).toBe('auto');
  });
});
