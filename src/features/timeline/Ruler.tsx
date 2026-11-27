import type { PointerEventHandler } from 'react';
import { tickStepSeconds } from '../../model/timeline';
import { framesToTimecode } from '../../model/time';
import styles from './Timeline.module.css';

interface RulerProps {
  durationFrames: number;
  fps: number;
  pxPerSecond: number;
  onPointerDown: PointerEventHandler<HTMLDivElement>;
  onPointerMove: PointerEventHandler<HTMLDivElement>;
}

export function Ruler({ durationFrames, fps, pxPerSecond, onPointerDown, onPointerMove }: RulerProps) {
  const step = tickStepSeconds(pxPerSecond);
  const count = Math.ceil(durationFrames / fps / step) + 1;
  const ticks = Array.from({ length: count }, (_, i) => i * step);

  return (
    <div className={styles.ruler} onPointerDown={onPointerDown} onPointerMove={onPointerMove} aria-hidden="true">
      {ticks.map((seconds) => (
        <span key={seconds} className={`${styles.tick} type-caption`} style={{ left: seconds * pxPerSecond }}>
          {framesToTimecode(seconds * fps, fps).slice(3, 8)}
        </span>
      ))}
    </div>
  );
}
