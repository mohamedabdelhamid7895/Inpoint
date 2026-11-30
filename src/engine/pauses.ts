/**
 * Finds the parts of a recording worth keeping when pauses are cut out ("jump cuts"): every
 * stretch of silence at least `minPause` long is removed, except a short `pad` on each side so
 * words don't start or end abruptly. Works on the loudness envelope (see lipSync), in source frames.
 */
export interface PauseOptions {
  /** Shortest silence to cut, in frames. */
  minPause: number;
  /** Silence left before and after speech, in frames. */
  pad: number;
  /** Loudness (0–1) below which a frame counts as silent. */
  threshold?: number;
}

export interface Range {
  from: number;
  to: number;
}

export function speechRanges(envelope: ArrayLike<number>, inPoint: number, outPoint: number, options: PauseOptions): Range[] {
  const threshold = options.threshold ?? 0.1;
  const { minPause, pad } = options;
  const silent = (f: number) => (envelope[f] ?? 0) < threshold;
  // Collect the silences to cut.
  const cuts: Range[] = [];
  let f = inPoint;
  while (f < outPoint) {
    if (!silent(f)) {
      f++;
      continue;
    }
    const start = f;
    while (f < outPoint && silent(f)) f++;
    const atStart = start === inPoint;
    const atEnd = f === outPoint;
    // Silence at the very start or end of the clip is cut even when short, keeping the pad.
    if (f - start >= minPause || ((atStart || atEnd) && f - start > pad)) {
      const from = atStart ? start : start + pad;
      const to = atEnd ? f : f - pad;
      if (to > from) cuts.push({ from, to });
    }
  }
  // Keep what's between the cuts.
  const keep: Range[] = [];
  let at = inPoint;
  for (const cut of cuts) {
    if (cut.from - at >= 2) keep.push({ from: at, to: cut.from });
    at = cut.to;
  }
  if (outPoint - at >= 2) keep.push({ from: at, to: outPoint });
  return keep;
}
