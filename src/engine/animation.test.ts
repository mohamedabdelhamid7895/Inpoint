import { beforeEach, describe, expect, it } from 'vitest';
import { applyCommand, revertCommand } from '../commands/commands';
import { addClip, characterClip, setScene, splitClip } from '../commands/clipCommands';
import { emptyHistory } from '../commands/history';
import { exportSize } from '../export/size';
import { addSceneAtPlayhead } from '../features/timeline/editActions';
import { defaultCharacterStyle, placeAt } from '../model/characters';
import type { Project } from '../model/types';
import { createDemoProject } from '../store/demoProject';
import { useEditor } from '../store/editorStore';
import { bodyMotion, poseAt } from './characterFrames';

const FPS = 30;

function walker(): Project {
  const project = createDemoProject();
  const style = { ...defaultCharacterStyle('apple', 'none'), action: 'walk' as const, x: -0.2, toX: 0.8 };
  return applyCommand(project, addClip(project, characterClip('T1', 5 * FPS, 4 * FPS + 1, 'w', style))!);
}

describe('project formats', () => {
  it('switch to vertical and back as one undo step', () => {
    const project = createDemoProject();
    const command = { type: 'project/format' as const, label: 'Format 9:16', before: { width: 1920, height: 1080 }, after: { width: 1080, height: 1920 } };
    const vertical = applyCommand(project, command);
    expect([vertical.width, vertical.height]).toEqual([1080, 1920]);
    expect(revertCommand(vertical, command).width).toBe(1920);
  });

  it('export at the project shape', () => {
    expect(exportSize(1920, 1080, 720)).toEqual({ width: 1280, height: 720 });
    expect(exportSize(1080, 1920, 720)).toEqual({ width: 720, height: 1280 });
    expect(exportSize(1080, 1080, 1080)).toEqual({ width: 1080, height: 1080 });
  });
});

describe('moving characters', () => {
  it('walk from start to end at a steady pace, facing where they go', () => {
    const project = walker();
    const clip = project.clips.w;
    const style = clip.character!;
    expect(placeAt(style, clip, clip.start).x).toBeCloseTo(-0.2);
    expect(placeAt(style, clip, clip.start + 2 * FPS).x).toBeCloseTo(0.3);
    expect(placeAt(style, clip, clip.start + 4 * FPS).x).toBeCloseTo(0.8);
    expect(placeAt(style, clip, clip.start).flip).toBe(false);
    expect(placeAt({ ...style, x: 0.8, toX: 0.1 }, clip, clip.start).flip).toBe(true);
  });

  it('keep walking across a split without jumping', () => {
    const project = walker();
    const cut = 7 * FPS;
    const before = placeAt(project.clips.w.character!, project.clips.w, cut);
    const split = applyCommand(project, splitClip(project, 'w', cut, 'w2')!);
    const left = split.clips.w;
    const right = split.clips.w2;
    expect(right.character!.x).toBeCloseTo(before.x);
    expect(left.character!.toX).toBeCloseTo(before.x);
    expect(placeAt(right.character!, right, cut).x).toBeCloseTo(before.x);
    expect(placeAt(right.character!, right, 9 * FPS).x).toBeCloseTo(0.8);
    // The walk cycle continues too: legs are where they were.
    expect(poseAt(split, right, cut).legL).toEqual(poseAt(project, project.clips.w, cut).legL);
  });

  it('move differently for each action', () => {
    const at = (action: Parameters<typeof bodyMotion>[0]) => JSON.stringify(bodyMotion(action, 0.4, 0, 0.5));
    const actions = ['idle', 'walk', 'wave', 'point', 'jump', 'dance', 'cheer'] as const;
    expect(new Set(actions.map(at)).size).toBe(actions.length);
    // Waving and cheering raise arms above the shoulder; jumping leaves the ground.
    expect(bodyMotion('wave', 0.4, 0, 0).armR!.angle).toBeGreaterThan(Math.PI / 2);
    expect(bodyMotion('cheer', 0.4, 0, 0).armL!.angle).toBeLessThan(-Math.PI / 2);
    expect(bodyMotion('jump', 0.6, 0, 0).bob).toBeLessThan(-0.1);
  });

  it('keep the old head-and-shoulders look for characters saved before full bodies', () => {
    const project = walker();
    const clip = { ...project.clips.w, character: { ...project.clips.w.character!, framing: undefined } };
    expect(poseAt(project, clip, 6 * FPS).legL).toBeUndefined();
  });
});

describe('backgrounds', () => {
  beforeEach(() => {
    useEditor.setState({ project: createDemoProject(), history: emptyHistory(), selection: [], playhead: 0, playing: false });
  });

  it('go under everything, on a new bottom video track when the others are busy', () => {
    useEditor.setState({ playhead: 2 * FPS });
    expect(addSceneAtPlayhead('beach')).toBe(true);
    const { project, selection } = useEditor.getState();
    const scene = project.clips[selection[0]];
    // V1 and V2: V2 is free at 2s, but V1 is the bottom one and it's busy, so V2 is used.
    expect(scene).toMatchObject({ kind: 'scene', name: 'Beach', trackId: 'V2', start: 2 * FPS });
    const changed = applyCommand(project, setScene(project, scene.id, 'stage')!);
    expect(changed.clips[scene.id]).toMatchObject({ name: 'Stage', scene: { design: 'stage' } });
    expect(setScene(changed, scene.id, 'stage')).toBeNull();
  });

  it('last as long as the character on screen', () => {
    const project = walker();
    useEditor.setState({ project, playhead: 6 * FPS });
    expect(addSceneAtPlayhead()).toBe(true);
    const state = useEditor.getState();
    const scene = state.project.clips[state.selection[0]];
    expect(scene.start + scene.outPoint).toBe(9 * FPS + 1);
  });
});
