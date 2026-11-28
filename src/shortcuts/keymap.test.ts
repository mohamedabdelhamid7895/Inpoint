import { describe, expect, it } from 'vitest';
import { ACTION_GROUPS, ACTIONS, actionForChord, buildLookup, defaultKeymap, eventToChord, eventToChords, findConflicts, formatChord, isReservedChord, KEYMAPS, rebind } from './keymap';

const key = (k: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey', boolean>> = {}) => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  ...mods,
});

describe('eventToChord', () => {
  it('maps ⌘ to Mod on macOS and Ctrl to Mod elsewhere', () => {
    expect(eventToChord(key('z', { metaKey: true }), true)).toBe('Mod+Z');
    expect(eventToChord(key('z', { ctrlKey: true }), false)).toBe('Mod+Z');
    expect(eventToChord(key('z', { ctrlKey: true }), true)).toBe('Z');
  });

  it('orders modifiers and names special keys', () => {
    expect(eventToChord(key('Z', { metaKey: true, shiftKey: true }), true)).toBe('Mod+Shift+Z');
    expect(eventToChord(key(' '), false)).toBe('Space');
    expect(eventToChord(key('ArrowLeft', { shiftKey: true }), false)).toBe('Shift+ArrowLeft');
  });

  it('ignores lone modifier presses', () => {
    expect(eventToChord(key('Shift', { shiftKey: true }), false)).toBeNull();
  });
});

describe('keymaps', () => {
  it('has no conflicting chords in the default keymap', () => {
    expect(findConflicts(defaultKeymap).size).toBe(0);
  });

  it('finds conflicts when two actions share a chord', () => {
    const keymap = { ...defaultKeymap, bindings: { ...defaultKeymap.bindings, 'timeline.split': ['Mod+Z'] } };
    expect(findConflicts(keymap).get('Mod+Z')).toEqual(['edit.undo', 'timeline.split']);
  });

  it('looks up actions by chord', () => {
    const lookup = buildLookup(defaultKeymap);
    expect(lookup.get('S')).toBe('timeline.split');
    expect(lookup.get('Mod+Y')).toBe('edit.redo');
  });

  it('formats chords per platform', () => {
    expect(formatChord('Mod+Shift+Z', true)).toBe('⌘⇧Z');
    expect(formatChord('Mod+Shift+Z', false)).toBe('Ctrl+Shift+Z');
  });
});

describe('physical keys', () => {
  it('reads letters by position, so other keyboard layouts still work', () => {
    // An Arabic layout sends "س" for the S key.
    expect(eventToChord({ ...key('س'), code: 'KeyS' }, false)).toBe('S');
    expect(eventToChord({ ...key('“', { altKey: true }), code: 'BracketLeft' }, true)).toBe('Alt+[');
    expect(eventToChord({ ...key('?', { shiftKey: true }), code: 'Slash' }, false)).toBe('Shift+/');
  });

  it('falls back to the key name for keys without a position mapping', () => {
    expect(eventToChord({ ...key(' '), code: 'Space' }, false)).toBe('Space');
    expect(eventToChord({ ...key('ArrowLeft'), code: 'ArrowLeft' }, false)).toBe('ArrowLeft');
  });
});

describe('editor keymaps', () => {
  it.each(Object.entries(KEYMAPS))('%s has no conflicts and binds every action', (_, keymap) => {
    expect(findConflicts(keymap).size).toBe(0);
    for (const action of Object.keys(ACTIONS)) expect(keymap.bindings[action as keyof typeof ACTIONS].length).toBeGreaterThan(0);
  });

  it('uses each editor’s split key', () => {
    expect(KEYMAPS.premiere.bindings['timeline.split']).toEqual(['Mod+K']);
    expect(KEYMAPS.finalcut.bindings['timeline.split']).toEqual(['Mod+B']);
  });

  it('never binds a chord the browser keeps', () => {
    for (const keymap of Object.values(KEYMAPS)) {
      for (const chords of Object.values(keymap.bindings)) for (const chord of chords) expect(isReservedChord(chord)).toBe(false);
    }
  });

  it('lists every action in exactly one group', () => {
    const grouped = ACTION_GROUPS.flatMap((g) => g.actions);
    expect(new Set(grouped).size).toBe(grouped.length);
    expect([...grouped].sort()).toEqual(Object.keys(ACTIONS).sort());
  });
});

describe('rebind', () => {
  it('moves a chord to a new action and takes it from the old one', () => {
    const next = rebind(defaultKeymap, 'timeline.split', 'Mod+Z');
    expect(next.bindings['timeline.split']).toEqual(['Mod+Z']);
    expect(next.bindings['edit.undo']).toEqual([]);
    expect(findConflicts(next).size).toBe(0);
    expect(actionForChord(next, 'Mod+Z')).toBe('timeline.split');
    expect(actionForChord(next, 'Mod+Z', 'timeline.split')).toBeUndefined();
  });
});

describe('eventToChords', () => {
  it('offers the physical chord first, then the typed character', () => {
    expect(eventToChords({ ...key('?', { shiftKey: true }), code: 'Slash' }, false)).toEqual(['Shift+/', 'Shift+?', '?']);
    expect(eventToChords({ ...key('Shift', { shiftKey: true }), code: 'ShiftLeft' }, false)).toEqual([]);
  });
});
