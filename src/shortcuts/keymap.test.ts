import { describe, expect, it } from 'vitest';
import { buildLookup, defaultKeymap, eventToChord, findConflicts, formatChord } from './keymap';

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
