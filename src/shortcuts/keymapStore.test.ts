import { beforeEach, describe, expect, it } from 'vitest';
import { KEYMAPS } from './keymap';
import { useKeymap } from './keymapStore';

beforeEach(() => {
  localStorage.clear();
  useKeymap.getState().switchBase('inpoint');
});

describe('keymap store', () => {
  it('switches to another editor’s keymap and remembers it', () => {
    useKeymap.getState().switchBase('premiere');
    expect(useKeymap.getState().keymap.bindings['timeline.split']).toEqual(['Mod+K']);
    expect(JSON.parse(localStorage.getItem('inpoint.keymap')!).base).toBe('premiere');
  });

  it('rebinds an action and resets it, giving the chord back', () => {
    useKeymap.getState().rebind('timeline.split', 'Q');
    expect(useKeymap.getState().keymap.bindings['timeline.split']).toEqual(['Q']);
    expect(useKeymap.getState().keymap.bindings['clip.trimStart']).toEqual([]);

    useKeymap.getState().resetAction('timeline.split');
    expect(useKeymap.getState().keymap.bindings['timeline.split']).toEqual(['S']);
    useKeymap.getState().resetAction('clip.trimStart');
    expect(useKeymap.getState().keymap.bindings['clip.trimStart']).toEqual(['Q']);
  });

  it('resets everything to the base keymap', () => {
    useKeymap.getState().switchBase('finalcut');
    useKeymap.getState().rebind('playback.toggle', 'K');
    useKeymap.getState().resetAll();
    expect(useKeymap.getState().keymap).toEqual(KEYMAPS.finalcut);
  });
});
