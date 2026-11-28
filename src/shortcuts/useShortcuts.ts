import { useEffect, useLayoutEffect, useRef } from 'react';
import { buildLookup, eventToChords, isMacPlatform, type ActionId } from './keymap';
import { useKeymap } from './keymapStore';

export type ShortcutHandlers = Partial<Record<ActionId, () => void>>;

/** Typing in a field, or anything inside an open dialog, never triggers editor shortcuts. */
const isTypingTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  if (target.closest('dialog[open]')) return true;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
};

/** Listens for chords of the keymap in use on the window and runs the matching handler. */
export function useShortcuts(handlers: ShortcutHandlers): void {
  const keymap = useKeymap((s) => s.keymap);
  const handlersRef = useRef(handlers);
  useLayoutEffect(() => {
    handlersRef.current = handlers;
  });

  useEffect(() => {
    const lookup = buildLookup(keymap);
    const isMac = isMacPlatform();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || isTypingTarget(event.target)) return;
      const chord = eventToChords(event, isMac).find((c) => lookup.has(c));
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
