import { useEffect, useRef, useState } from 'react';
import { envelopeNow, onEnvelopeReady } from '../../engine/lipSync';
import type { Id } from '../../model/types';
import styles from './Timeline.module.css';

/** Canvases wider than this are stretched rather than drawn wider (zoomed-in long clips). */
const MAX_WIDTH = 4096;

/**
 * The clip's sound as a waveform: one bar per pixel, the loudest frame under it, mirrored
 * around the middle. Drawn from the loudness envelope lip-sync already computes, so it costs
 * no extra decoding.
 */
export function Waveform({ assetId, fps, inPoint, outPoint, width, gain = 1 }: { assetId: Id; fps: number; inPoint: number; outPoint: number; width: number; gain?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [, setVersion] = useState(0);
  useEffect(() => onEnvelopeReady(() => setVersion((v) => v + 1)), []);
  const envelope = envelopeNow(assetId, fps);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !envelope || width < 2) return;
    const w = Math.min(MAX_WIDTH, Math.round(width));
    const h = 32;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = getComputedStyle(canvas).color;
    const frames = Math.max(1, outPoint - inPoint);
    const scale = Math.min(1.6, gain);
    for (let x = 0; x < w; x++) {
      const from = inPoint + Math.floor((x / w) * frames);
      const to = Math.max(from + 1, inPoint + Math.floor(((x + 1) / w) * frames));
      let level = 0;
      for (let f = from; f < to; f++) level = Math.max(level, envelope[f] ?? 0);
      const bar = Math.max(1, Math.min(1, level * scale) * (h - 2));
      ctx.fillRect(x, (h - bar) / 2, 1, bar);
    }
  }, [envelope, width, inPoint, outPoint, gain]);

  if (!envelope) return null;
  return <canvas ref={ref} className={styles.waveform} aria-hidden="true" />;
}
