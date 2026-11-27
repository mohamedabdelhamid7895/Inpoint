import { clipEnd, type Clip, type Project, type TransitionType } from '../model/types';

/** Where a layer is in a transition: the clip coming in, or the one going out. */
export interface LayerTransition {
  type: TransitionType;
  /** 0 at the cut, 1 when the transition ends. */
  progress: number;
  role: 'in' | 'out';
}

/** One clip visible or audible at a given frame. */
export interface Layer {
  clip: Clip;
  /** Position inside the source media, in seconds. */
  sourceTime: number;
  transition?: LayerTransition;
}

/** The clip that ends exactly where `clip` starts, on the same track. */
export function previousAdjacent(project: Project, clip: Clip): Clip | undefined {
  const track = project.tracks.find((t) => t.id === clip.trackId);
  if (!track) return undefined;
  return track.clipIds.map((id) => project.clips[id]).find((c) => c && c.id !== clip.id && clipEnd(c) === clip.start);
}

/** The transition into `clip` if it actually applies (the clips touch and the kinds draw). */
export function effectiveTransition(project: Project, clip: Clip) {
  if (!clip.transitionIn || clip.kind !== 'video') return undefined;
  const previous = previousAdjacent(project, clip);
  return previous && previous.kind === 'video' ? { previous, transition: clip.transitionIn } : undefined;
}

/**
 * How long a clip keeps playing past its end: through the transition into the next
 * clip, so the two can blend.
 */
export function transitionTail(project: Project, clip: Clip): number {
  const track = project.tracks.find((t) => t.id === clip.trackId);
  const end = clipEnd(clip);
  const next = track?.clipIds.map((id) => project.clips[id]).find((c) => c && c.start === end && c.id !== clip.id);
  const effect = next ? effectiveTransition(project, next) : undefined;
  return effect && effect.previous.id === clip.id ? effect.transition.duration : 0;
}

/** Frame where a clip stops being on screen or audible, including a transition tail. */
export const activeEnd = (project: Project, clip: Clip): number => clipEnd(clip) + transitionTail(project, clip);

/**
 * The clips active at `frame`, in draw order: bottom track first, so the top track of
 * the timeline ends up on top of the picture. During a transition the outgoing clip is
 * drawn first and the incoming one over it. Audio clips are included (they don't draw,
 * but the media pool plays them).
 */
export function activeLayers(project: Project, frame: number): Layer[] {
  const layers: Layer[] = [];
  for (let i = project.tracks.length - 1; i >= 0; i--) {
    for (const id of project.tracks[i].clipIds) {
      const clip = project.clips[id];
      if (!clip || frame < clip.start) continue;
      const end = clipEnd(clip);
      const sourceTime = sourceTimeAt(clip, frame, project.fps);
      if (frame < end) {
        const effect = effectiveTransition(project, clip);
        const progress = effect ? (frame - clip.start) / effect.transition.duration : 1;
        layers.push(
          effect && progress < 1
            ? { clip, sourceTime, transition: { type: effect.transition.type, progress, role: 'in' } }
            : { clip, sourceTime },
        );
      } else {
        const tail = transitionTail(project, clip);
        if (frame < end + tail) {
          const progress = (frame - end) / tail;
          const next = project.clips[project.tracks[i].clipIds.find((cid) => project.clips[cid]?.start === end)!];
          layers.push({ clip, sourceTime, transition: { type: next.transitionIn!.type, progress, role: 'out' } });
        }
      }
    }
  }
  return layers;
}

/** How a layer is drawn at a point in a transition. */
export interface TransitionLook {
  visible: boolean;
  opacity: number;
  /** Multiplies the colour; 0 is black. */
  brightness: number;
  /** Fraction of the picture shown, revealed from the left. */
  wipe: number;
  /** Horizontal shift in frame widths. */
  offsetX: number;
  scale: number;
}

const FULL: TransitionLook = { visible: true, opacity: 1, brightness: 1, wipe: 1, offsetX: 0, scale: 1 };

/** The look for a layer in a transition; layers outside a transition are drawn as they are. */
export function transitionLook(transition: LayerTransition | undefined): TransitionLook {
  if (!transition) return FULL;
  const p = Math.min(Math.max(transition.progress, 0), 1);
  const incoming = transition.role === 'in';
  switch (transition.type) {
    case 'crossfade':
      return incoming ? { ...FULL, opacity: p } : FULL;
    case 'dip':
      // Out to black over the first half, in from black over the second.
      if (incoming) return p < 0.5 ? { ...FULL, visible: false } : { ...FULL, brightness: 2 * p - 1 };
      return p < 0.5 ? { ...FULL, brightness: 1 - 2 * p } : { ...FULL, visible: false };
    case 'wipe':
      return incoming ? { ...FULL, wipe: p } : FULL;
    case 'slide':
      return incoming ? { ...FULL, offsetX: 1 - p } : { ...FULL, offsetX: -p };
    case 'zoom':
      return incoming ? { ...FULL, opacity: p, scale: 0.85 + 0.15 * p } : { ...FULL, scale: 1 + 0.15 * p };
  }
}

/** Where in its source a clip is at a timeline frame, in seconds. */
export const sourceTimeAt = (clip: Clip, frame: number, fps: number): number =>
  (frame - clip.start + clip.inPoint) / fps;

/**
 * Size and position of a source drawn "contain" inside a frame, in WebGL clip space:
 * `scale` multiplies a -1..1 quad.
 */
export function containScale(srcW: number, srcH: number, dstW: number, dstH: number): [number, number] {
  if (!srcW || !srcH || !dstW || !dstH) return [1, 1];
  const s = Math.min(dstW / srcW, dstH / srcH);
  return [(srcW * s) / dstW, (srcH * s) / dstH];
}

/** True when a media element has drifted far enough from the clock to need a seek. */
export function needsSeek(current: number, target: number, playing: boolean, fps: number): boolean {
  const tolerance = playing ? 0.15 : 0.5 / fps;
  return Math.abs(current - target) > tolerance;
}

