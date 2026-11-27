/**
 * Keyboard shortcuts. Actions have stable ids; a keymap maps each action to one or
 * more key chords. Switching to another editor's keymap (Premiere Pro, Final Cut Pro —
 * phase 5) swaps the whole map in one step.
 *
 * Chords are written "Mod+Shift+Alt+Key". "Mod" is ⌘ on macOS and Ctrl elsewhere.
 */

export const ACTIONS = {
  'edit.undo': { label: 'Undo' },
  'edit.redo': { label: 'Redo' },
  'edit.delete': { label: 'Delete selected clips' },
  'edit.rippleDelete': { label: 'Ripple delete (close the gap)' },
  'edit.selectAll': { label: 'Select all clips' },
  'edit.deselect': { label: 'Clear selection' },
  'timeline.split': { label: 'Split at playhead' },
  'clip.nudgeLeft': { label: 'Move clip 1 frame left' },
  'clip.nudgeRight': { label: 'Move clip 1 frame right' },
  'clip.nudgeLeft1s': { label: 'Move clip 1 second left' },
  'clip.nudgeRight1s': { label: 'Move clip 1 second right' },
  'clip.moveUp': { label: 'Move clip to the track above' },
  'clip.moveDown': { label: 'Move clip to the track below' },
  'clip.addText': { label: 'Add text at playhead' },
  'clip.addTransition': { label: 'Add a crossfade at the nearest cut' },
  'clip.trimStart': { label: 'Trim clip start to playhead' },
  'clip.trimEnd': { label: 'Trim clip end to playhead' },
  'media.import': { label: 'Import media' },
  'timeline.zoomIn': { label: 'Zoom in' },
  'timeline.zoomOut': { label: 'Zoom out' },
  'playback.toggle': { label: 'Play / pause' },
  'playhead.prevFrame': { label: 'Previous frame' },
  'playhead.nextFrame': { label: 'Next frame' },
  'playhead.back1s': { label: 'Back 1 second' },
  'playhead.forward1s': { label: 'Forward 1 second' },
  'playhead.start': { label: 'Go to start' },
  'playhead.end': { label: 'Go to end' },
} as const satisfies Record<string, { label: string }>;

export type ActionId = keyof typeof ACTIONS;

export type Keymap = { name: string; bindings: Record<ActionId, string[]> };

export const defaultKeymap: Keymap = {
  name: 'Inpoint',
  bindings: {
    'edit.undo': ['Mod+Z'],
    'edit.redo': ['Mod+Shift+Z', 'Mod+Y'],
    'edit.delete': ['Delete', 'Backspace'],
    'edit.rippleDelete': ['Shift+Delete', 'Shift+Backspace'],
    'edit.selectAll': ['Mod+A'],
    'edit.deselect': ['Escape'],
    'timeline.split': ['S'],
    'clip.nudgeLeft': ['Alt+ArrowLeft'],
    'clip.nudgeRight': ['Alt+ArrowRight'],
    'clip.nudgeLeft1s': ['Shift+Alt+ArrowLeft'],
    'clip.nudgeRight1s': ['Shift+Alt+ArrowRight'],
    'clip.moveUp': ['Alt+ArrowUp'],
    'clip.moveDown': ['Alt+ArrowDown'],
    'clip.addText': ['T'],
    'clip.addTransition': ['Shift+T'],
    'clip.trimStart': ['Q'],
    'clip.trimEnd': ['W'],
    'media.import': ['Mod+I'],
    'timeline.zoomIn': ['='],
    'timeline.zoomOut': ['-'],
    'playback.toggle': ['Space'],
    'playhead.prevFrame': ['ArrowLeft'],
    'playhead.nextFrame': ['ArrowRight'],
    'playhead.back1s': ['Shift+ArrowLeft'],
    'playhead.forward1s': ['Shift+ArrowRight'],
    'playhead.start': ['Home'],
    'playhead.end': ['End'],
  },
};

export const isMacPlatform = (): boolean =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

type KeyLike = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'>;

/** Turns a keyboard event into a chord string, e.g. "Mod+Shift+Z". */
export function eventToChord(event: KeyLike, isMac: boolean): string | null {
  const { key } = event;
  if (['Shift', 'Control', 'Alt', 'Meta'].includes(key)) return null;
  const parts: string[] = [];
  if (isMac ? event.metaKey : event.ctrlKey) parts.push('Mod');
  if (event.shiftKey) parts.push('Shift');
  if (event.altKey) parts.push('Alt');
  const name = key === ' ' ? 'Space' : key === '+' ? '=' : key.length === 1 ? key.toUpperCase() : key;
  parts.push(name);
  return parts.join('+');
}

/** Builds a chord → action lookup. Later bindings for the same chord win. */
export function buildLookup(keymap: Keymap): Map<string, ActionId> {
  const lookup = new Map<string, ActionId>();
  for (const [action, chords] of Object.entries(keymap.bindings) as [ActionId, string[]][]) {
    for (const chord of chords) lookup.set(chord, action);
  }
  return lookup;
}

/** Actions that share a chord with another action. Used by the rebinding UI. */
export function findConflicts(keymap: Keymap): Map<string, ActionId[]> {
  const byChord = new Map<string, ActionId[]>();
  for (const [action, chords] of Object.entries(keymap.bindings) as [ActionId, string[]][]) {
    for (const chord of chords) byChord.set(chord, [...(byChord.get(chord) ?? []), action]);
  }
  return new Map([...byChord].filter(([, actions]) => actions.length > 1));
}

/** Human-readable chord for menus and tooltips: "Mod+Shift+Z" → "⌘⇧Z" or "Ctrl+Shift+Z". */
export function formatChord(chord: string, isMac: boolean): string {
  const symbols: Record<string, string> = isMac
    ? { Mod: '⌘', Shift: '⇧', Alt: '⌥', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Backspace: '⌫', Delete: '⌦', Escape: 'Esc' }
    : { Mod: 'Ctrl', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Escape: 'Esc' };
  const parts = chord.split('+').map((p) => symbols[p] ?? p);
  return isMac ? parts.join('') : parts.join('+');
}
