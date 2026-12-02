import { useEffect, useState, type KeyboardEvent, type PointerEvent } from 'react';
import styles from '../../App.module.css';

const MIN = 140;
const STEP = 24;
const maxHeight = () => Math.round(window.innerHeight * 0.7);

/**
 * The handle between the preview and the timeline. Dragging it (or the arrow keys) sets the
 * timeline's height; the preview takes the rest. Double-click (or Home) goes back to the default.
 */
export function TimelineSplitter({ height, onChange }: { height: number | null; onChange: (height: number | null) => void }) {
  const [dragging, setDragging] = useState(false);
  // The timeline's real height, for screen readers and as the start of a drag.
  const [measured, setMeasured] = useState(260);
  useEffect(() => {
    const timeline = document.querySelector<HTMLElement>('[data-area="timeline"]');
    if (!timeline || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => setMeasured(timeline.offsetHeight));
    observer.observe(timeline);
    return () => observer.disconnect();
  }, []);
  const current = () => height ?? measured;
  const clamp = (v: number) => Math.round(Math.min(maxHeight(), Math.max(MIN, v)));

  const start = (event: PointerEvent<HTMLDivElement>) => {
    const target = event.currentTarget;
    target.setPointerCapture(event.pointerId);
    setDragging(true);
    const startY = event.clientY;
    const startHeight = current();
    const move = (e: globalThis.PointerEvent) => onChange(clamp(startHeight + (startY - e.clientY)));
    const up = () => {
      setDragging(false);
      target.removeEventListener('pointermove', move);
      target.removeEventListener('pointerup', up);
      target.removeEventListener('pointercancel', up);
    };
    target.addEventListener('pointermove', move);
    target.addEventListener('pointerup', up);
    target.addEventListener('pointercancel', up);
  };

  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? STEP * 4 : STEP;
    const next: Record<string, number | null> = {
      ArrowUp: clamp(current() + step),
      ArrowDown: clamp(current() - step),
      End: MIN,
      Home: null,
    };
    if (!(event.key in next)) return;
    event.preventDefault();
    onChange(next[event.key]);
  };

  const now = current();
  return (
    <div
      className={styles.splitter}
      role="separator"
      aria-orientation="horizontal"
      aria-label="Timeline height. Up and down arrows resize; Home resets."
      aria-valuemin={MIN}
      aria-valuemax={typeof window === 'undefined' ? 800 : maxHeight()}
      aria-valuenow={Math.round(now)}
      tabIndex={0}
      title="Drag to resize the timeline. Double-click to reset."
      data-dragging={dragging || undefined}
      onPointerDown={start}
      onDoubleClick={() => onChange(null)}
      onKeyDown={keys}
    />
  );
}
