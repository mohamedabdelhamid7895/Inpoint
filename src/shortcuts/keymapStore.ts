import { create } from 'zustand';
import { defaultKeymap, formatChord, isMacPlatform, KEYMAPS, rebind, type ActionId, type Keymap, type KeymapId } from './keymap';

const STORAGE_KEY = 'inpoint.keymap';

interface KeymapState {
  /** Which editor's defaults the keymap starts from. */
  base: KeymapId;
  /** The keymap in use: the base plus any changes. */
  keymap: Keymap;
  /** Switches to another editor's keymap; this drops custom changes. */
  switchBase: (base: KeymapId) => void;
  rebind: (action: ActionId, chord: string) => void;
  resetAction: (action: ActionId) => void;
  resetAll: () => void;
}

interface Saved {
  base: KeymapId;
  bindings: Partial<Record<ActionId, string[]>>;
}

function load(): { base: KeymapId; keymap: Keymap } {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Saved | null;
    if (saved && saved.base in KEYMAPS) {
      const base = KEYMAPS[saved.base];
      const bindings = { ...base.bindings };
      for (const action of Object.keys(bindings) as ActionId[]) {
        const chords = saved.bindings?.[action];
        if (Array.isArray(chords) && chords.every((c) => typeof c === 'string')) bindings[action] = chords;
      }
      return { base: saved.base, keymap: { ...base, bindings } };
    }
  } catch {
    // Fall through to the default keymap.
  }
  return { base: 'inpoint', keymap: defaultKeymap };
}

function save(base: KeymapId, keymap: Keymap) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ base, bindings: keymap.bindings } satisfies Saved));
  } catch {
    // Not saved; the keymap still works for this visit.
  }
}

export const useKeymap = create<KeymapState>()((set, get) => ({
  ...load(),
  switchBase: (base) => {
    set({ base, keymap: KEYMAPS[base] });
    save(base, KEYMAPS[base]);
  },
  rebind: (action, chord) => {
    const keymap = rebind(get().keymap, action, chord);
    set({ keymap });
    save(get().base, keymap);
  },
  resetAction: (action) => {
    const { base, keymap } = get();
    const original = KEYMAPS[base].bindings[action];
    // Put the default chords back, taking them from any action that has them now.
    let next = keymap;
    for (const chord of original) next = rebind(next, action, chord);
    next = { ...next, bindings: { ...next.bindings, [action]: [...original] } };
    set({ keymap: next });
    save(base, next);
  },
  resetAll: () => get().switchBase(get().base),
}));

/** Formats an action's first chord for tooltips, following the keymap in use. */
export function useShortcutLabel(): (action: ActionId) => string {
  const keymap = useKeymap((s) => s.keymap);
  const isMac = isMacPlatform();
  return (action) => {
    const chord = keymap.bindings[action][0];
    return chord ? formatChord(chord, isMac) : '';
  };
}
