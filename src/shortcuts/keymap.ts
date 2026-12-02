/**
 * Keyboard shortcuts. Actions have stable ids; a keymap maps each action to one or
 * more key chords. Switching to another editor's keymap (Premiere Pro, Final Cut Pro)
 * swaps the whole map in one step, and any action can be rebound.
 *
 * Chords are written "Mod+Shift+Alt+Key". "Mod" is ⌘ on macOS and Ctrl elsewhere.
 * Letter, digit and punctuation keys are read by position (event.code), so shortcuts
 * keep working with an Arabic or any other keyboard layout switched on.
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
  'clip.addCharacter': { label: 'Add a talking character at playhead' },
  'clip.addScene': { label: 'Add a drawn background at playhead' },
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
  'help.shortcuts': { label: 'Show keyboard shortcuts' },
  'view.focus': { label: 'Hide or show both side panels' },
  'view.toggleLibrary': { label: 'Hide or show the library' },
  'view.toggleInspector': { label: 'Hide or show the inspector' },
} as const satisfies Record<string, { label: string }>;

export type ActionId = keyof typeof ACTIONS;

export type Keymap = { name: string; bindings: Record<ActionId, string[]> };

/** Groups for the shortcuts list. */
export const ACTION_GROUPS: { title: string; actions: ActionId[] }[] = [
  { title: 'Edit', actions: ['edit.undo', 'edit.redo', 'edit.delete', 'edit.rippleDelete', 'edit.selectAll', 'edit.deselect', 'media.import'] },
  {
    title: 'Clips',
    actions: ['timeline.split', 'clip.trimStart', 'clip.trimEnd', 'clip.nudgeLeft', 'clip.nudgeRight', 'clip.nudgeLeft1s', 'clip.nudgeRight1s', 'clip.moveUp', 'clip.moveDown', 'clip.addText', 'clip.addTransition', 'clip.addCharacter', 'clip.addScene'],
  },
  { title: 'Playback and navigation', actions: ['playback.toggle', 'playhead.prevFrame', 'playhead.nextFrame', 'playhead.back1s', 'playhead.forward1s', 'playhead.start', 'playhead.end', 'timeline.zoomIn', 'timeline.zoomOut', 'help.shortcuts'] },
  { title: 'View', actions: ['view.focus', 'view.toggleLibrary', 'view.toggleInspector'] },
];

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
    'clip.addCharacter': ['Shift+C'],
    'clip.addScene': ['Shift+B'],
    'clip.trimStart': ['Q'],
    'clip.trimEnd': ['W'],
    'media.import': ['Mod+I'],
    'timeline.zoomIn': ['=', 'Shift+='],
    'timeline.zoomOut': ['-'],
    'playback.toggle': ['Space'],
    'playhead.prevFrame': ['ArrowLeft'],
    'playhead.nextFrame': ['ArrowRight'],
    'playhead.back1s': ['Shift+ArrowLeft'],
    'playhead.forward1s': ['Shift+ArrowRight'],
    'playhead.start': ['Home'],
    'playhead.end': ['End'],
    'help.shortcuts': ['Shift+/', '?'],
    'view.focus': ['\\'],
    'view.toggleLibrary': ['Shift+['],
    'view.toggleInspector': ['Shift+]'],
  },
};

/**
 * Premiere Pro's defaults for the same actions. Where Premiere moves 5 frames, Inpoint's
 * closest action moves 1 second.
 */
export const premiereKeymap: Keymap = {
  name: 'Premiere Pro',
  bindings: {
    ...defaultKeymap.bindings,
    'edit.redo': ['Mod+Shift+Z'],
    'edit.delete': ['Backspace'],
    'edit.rippleDelete': ['Shift+Delete', 'Alt+Backspace'],
    'edit.deselect': ['Mod+Shift+A'],
    'timeline.split': ['Mod+K'],
    'clip.trimStart': ['Q'],
    'clip.trimEnd': ['W'],
    'clip.addText': ['T'],
    'clip.addTransition': ['Mod+D'],
    'playback.toggle': ['Space', 'L'],
    'playhead.back1s': ['Shift+ArrowLeft'],
    'playhead.forward1s': ['Shift+ArrowRight'],
    'playhead.start': ['Home', 'ArrowUp'],
    'playhead.end': ['End', 'ArrowDown'],
  },
};

/**
 * Final Cut Pro's defaults. FCP's ⌘T (add transition) opens a new tab in browsers, so
 * Inpoint uses ⌥T; the same goes for ⌃T (title), which becomes ⇧⌥T.
 */
export const finalCutKeymap: Keymap = {
  name: 'Final Cut Pro',
  bindings: {
    ...defaultKeymap.bindings,
    'edit.redo': ['Mod+Shift+Z'],
    // In Final Cut, Delete closes the gap and ⇧Delete leaves one.
    'edit.delete': ['Shift+Delete', 'Shift+Backspace'],
    'edit.rippleDelete': ['Delete', 'Backspace'],
    'edit.deselect': ['Mod+Shift+A'],
    'timeline.split': ['Mod+B'],
    'clip.nudgeLeft': [','],
    'clip.nudgeRight': ['.'],
    'clip.nudgeLeft1s': ['Shift+,'],
    'clip.nudgeRight1s': ['Shift+.'],
    'clip.trimStart': ['Alt+['],
    'clip.trimEnd': ['Alt+]'],
    'clip.addText': ['Shift+Alt+T'],
    'clip.addTransition': ['Alt+T'],
    'timeline.zoomIn': ['Mod+='],
    'timeline.zoomOut': ['Mod+-'],
    'playback.toggle': ['Space'],
    'playhead.start': ['Home'],
    'playhead.end': ['End'],
  },
};

export type KeymapId = 'inpoint' | 'premiere' | 'finalcut';

export const KEYMAPS: Record<KeymapId, Keymap> = {
  inpoint: defaultKeymap,
  premiere: premiereKeymap,
  finalcut: finalCutKeymap,
};

/** Chords browsers keep for themselves; a page can't receive them. */
const RESERVED = new Set(['Mod+T', 'Mod+N', 'Mod+W', 'Mod+Shift+T', 'Mod+Shift+N', 'Mod+Shift+W', 'Mod+Q', 'Mod+L', 'Mod+Tab', 'Mod+Shift+Tab']);

export const isReservedChord = (chord: string): boolean => RESERVED.has(chord);

/** The action that already uses a chord, if any (ignoring `except`). */
export function actionForChord(keymap: Keymap, chord: string, except?: ActionId): ActionId | undefined {
  return (Object.keys(keymap.bindings) as ActionId[]).find((a) => a !== except && keymap.bindings[a].includes(chord));
}

/**
 * Gives an action a new chord, replacing its current ones. The chord is taken away from
 * any other action that had it, so the keymap never has conflicts.
 */
export function rebind(keymap: Keymap, action: ActionId, chord: string): Keymap {
  const bindings = { ...keymap.bindings };
  for (const other of Object.keys(bindings) as ActionId[]) {
    if (other !== action && bindings[other].includes(chord)) bindings[other] = bindings[other].filter((c) => c !== chord);
  }
  bindings[action] = [chord];
  return { ...keymap, bindings };
}

export const isMacPlatform = (): boolean =>
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

type KeyLike = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'> & { code?: string };

const PUNCTUATION: Record<string, string> = {
  BracketLeft: '[',
  BracketRight: ']',
  Comma: ',',
  Period: '.',
  Minus: '-',
  Equal: '=',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  Backslash: '\\',
  Backquote: '`',
};

/** The unshifted US-layout name of a physical key, e.g. "KeyS" → "S", "Comma" → ",". */
function keyFromCode(code: string | undefined): string | undefined {
  if (!code) return undefined;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  return PUNCTUATION[code];
}

const MODIFIER_KEYS = ['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock'];

function chordOf(event: KeyLike, isMac: boolean, name: string): string {
  const parts: string[] = [];
  if (isMac ? event.metaKey : event.ctrlKey) parts.push('Mod');
  if (event.shiftKey) parts.push('Shift');
  if (event.altKey) parts.push('Alt');
  parts.push(name);
  return parts.join('+');
}

const nameOfKey = (key: string) => (key === ' ' ? 'Space' : key === '+' ? '=' : key.length === 1 ? key.toUpperCase() : key);

/**
 * Turns a keyboard event into a chord string, e.g. "Mod+Shift+Z". Letters, digits and
 * punctuation are named by their physical key, so the chord is the same in any layout.
 */
export function eventToChord(event: KeyLike, isMac: boolean): string | null {
  if (MODIFIER_KEYS.includes(event.key)) return null;
  return chordOf(event, isMac, keyFromCode(event.code) ?? nameOfKey(event.key));
}

/**
 * Every chord an event could mean: by physical key first, then by the character typed,
 * so "?" works whether it's bound as Shift+/ or typed somewhere else on the keyboard.
 */
export function eventToChords(event: KeyLike, isMac: boolean): string[] {
  const physical = eventToChord(event, isMac);
  if (!physical) return [];
  const typed = chordOf(event, isMac, nameOfKey(event.key));
  const typedPlain = event.shiftKey && event.key.length === 1 ? chordOf({ ...event, shiftKey: false }, isMac, nameOfKey(event.key)) : null;
  return [...new Set([physical, typed, typedPlain].filter((c): c is string => Boolean(c)))];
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
