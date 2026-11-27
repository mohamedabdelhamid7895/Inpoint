import { useEffect, useLayoutEffect, useRef } from 'react';
import { buildLookup, defaultKeymap, eventToChord, isMacPlatform, type ActionId, type Keymap } from './keymap';

export type ShortcutHandlers = Partial<Record<ActionId, () => void>>;

const isTypingTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
};

/** Listens for keymap chords on the window and runs the matching handler. */
export function useShortcuts(handlers: ShortcutHandlers, keymap: Keymap = defaultKeymap): void {
  const handlersRef = useRef(handlers);
  useLayoutEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    const lookup = buildLookup(keymap);
    const isMac = isMacPlatform();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTypingTarget(event.target)) return;
      const chord = eventToChord(event, isMac);
      const action = chord ? lookup.get(chord) : undefined;
      const handler = action ? handlersRef.current[action] : undefined;
      if (!handler) return;
      event.preventDefault();
      handler();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keymap]);
}
