import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react';

const DELAY_MS = 350;
const INTERVAL_MS = 50;

/**
 * Press once to run an action; press and hold to repeat it, like a key held down.
 * Keyboard activation (Enter or Space on the focused button) runs it once.
 */
export function useRepeatPress(action: () => void) {
  const actionRef = useRef(action);
  const timers = useRef<{ delay?: ReturnType<typeof setTimeout>; repeat?: ReturnType<typeof setInterval> }>({});

  useEffect(() => {
    actionRef.current = action;
  });

  const stop = () => {
    clearTimeout(timers.current.delay);
    clearInterval(timers.current.repeat);
    timers.current = {};
  };

  useEffect(() => stop, []);

  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      stop();
      actionRef.current();
      timers.current.delay = setTimeout(() => {
        timers.current.repeat = setInterval(() => actionRef.current(), INTERVAL_MS);
      }, DELAY_MS);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
    // A long press on touch screens would otherwise open the context menu.
    onContextMenu: (event: MouseEvent) => event.preventDefault(),
    // Pointer presses are handled above; `detail === 0` means the keyboard clicked it.
    onClick: (event: MouseEvent) => {
      if (event.detail === 0) actionRef.current();
    },
  };
}
