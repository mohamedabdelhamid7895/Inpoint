import { beforeEach, describe, expect, it } from 'vitest';
import { applyCommand, revertCommand } from '../../commands/commands';
import { saveCustomCharacter } from '../../commands/clipCommands';
import { emptyHistory } from '../../commands/history';
import { photoAssets } from '../../engine/photoCache';
import { designInfo, photoCharacterStyle } from '../../model/characters';
import type { PhotoFace } from '../../model/types';
import { createDemoProject } from '../../store/demoProject';
import { useEditor } from '../../store/editorStore';
import { addCharacterAtPlayhead } from '../timeline/editActions';

const face: PhotoFace = { assetId: 'tomato-png', eyes: { x: 0.5, y: 0.4 }, mouth: { x: 0.5, y: 0.62 }, feature: 0.08, cartoonEyes: true };

describe('photo characters', () => {
  beforeEach(() => {
    useEditor.setState({ project: createDemoProject(), history: emptyHistory(), selection: [], playhead: 0, playing: false });
  });

  it('are saved in the project to use again, as an undoable step', () => {
    const project = createDemoProject();
    const save = saveCustomCharacter(project, { id: 'c1', name: 'Tomato Tom', photo: face, framing: 'full' });
    const saved = applyCommand(project, save);
    expect(saved.customCharacters).toEqual([{ id: 'c1', name: 'Tomato Tom', photo: face, framing: 'full' }]);
    expect(revertCommand(saved, save).customCharacters).toEqual([]);
    // Saving again with the same id updates it.
    const renamed = applyCommand(saved, saveCustomCharacter(saved, { id: 'c1', name: 'Tom', photo: face, framing: 'bust' }));
    expect(renamed.customCharacters).toHaveLength(1);
    expect(renamed.customCharacters![0].name).toBe('Tom');
  });

  it('are added at the playhead with their name, and talk like the others', () => {
    useEditor.setState({ playhead: 30 * 30 });
    expect(addCharacterAtPlayhead('photo', photoCharacterStyle(face, 'full'), 'Tomato Tom')).toBe(true);
    const { project, selection } = useEditor.getState();
    const clip = project.clips[selection[0]];
    expect(clip).toMatchObject({ kind: 'character', name: 'Tomato Tom' });
    expect(clip.character).toMatchObject({ design: 'photo', framing: 'full', photo: face, voice: 'auto' });
    expect(photoAssets(project)).toEqual(['tomato-png']);
    expect(designInfo('photo').name).toBe('Photo character');
  });
});

describe('character names', () => {
  it('stay when the character waves or moves, and change with a new design', async () => {
    const { setCharacter } = await import('../../commands/clipCommands');
    useEditor.setState({ project: createDemoProject(), playhead: 0 });
    addCharacterAtPlayhead('photo', photoCharacterStyle(face, 'full'), 'Tomato Tom');
    const id = useEditor.getState().selection[0];
    const project = useEditor.getState().project;
    const waved = applyCommand(project, setCharacter(project, id, { action: 'wave' })!);
    expect(waved.clips[id].name).toBe('Tomato Tom');
    const sam = applyCommand(waved, setCharacter(waved, id, { design: 'sam' })!);
    expect(sam.clips[id].name).toBe('Sam');
  });
});

describe('people from photos', () => {
  it('keep just the head: an oval from above the hair to below the chin', async () => {
    const { headOval } = await import('../../media/cutout');
    // Eyes at y 400, mouth at y 500 in a 1000 × 1000 picture: 100px apart.
    const o = headOval(1000, 1000, { x: 0.5, y: 0.4 }, { x: 0.5, y: 0.5 });
    expect(o.cx).toBe(500);
    expect(o.cy - o.ry).toBeCloseTo(215); // top of the hair
    expect(o.cy + o.ry).toBeCloseTo(595); // chin
    expect(o.rx).toBeCloseTo(138);
    // "How much of the head" grows the oval around the face.
    expect(headOval(1000, 1000, { x: 0.5, y: 0.4 }, { x: 0.5, y: 0.5 }, 1.2).rx).toBeGreaterThan(o.rx);
  });

  it('get their skin tone for the neck and hands', () => {
    const person = { ...face, kind: 'person' as const, cartoonEyes: false, skin: '#c98d63' };
    expect(photoCharacterStyle(person, 'full')).toMatchObject({ design: 'photo', color: '#c98d63', framing: 'full' });
  });
});
