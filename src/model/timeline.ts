import { clipEnd, type Clip, type Id, type Project } from './types';

/** Clips on a track, in timeline order. */
export function clipsOnTrack(project: Project, trackId: Id): Clip[] {
  const track = project.tracks.find((t) => t.id === trackId);
  if (!track) return [];
  return track.clipIds.map((id) => project.clips[id]).filter((c): c is Clip => Boolean(c));
}

/** True if [start, end) on the track overlaps any clip other than `ignoreId`. */
export function overlapsOnTrack(project: Project, trackId: Id, start: number, end: number, ignoreId?: Id): boolean {
  return clipsOnTrack(project, trackId).some((c) => c.id !== ignoreId && start < clipEnd(c) && c.start < end);
}

/** The clip on a track that covers `frame`, if any. */
export function clipAt(project: Project, trackId: Id, frame: number): Clip | undefined {
  return clipsOnTrack(project, trackId).find((c) => c.start <= frame && frame < clipEnd(c));
}

/** Returns track clip ids sorted by start frame. */
export function sortClipIds(project: Project, ids: Id[]): Id[] {
  return [...ids].sort((a, b) => (project.clips[a]?.start ?? 0) - (project.clips[b]?.start ?? 0));
}

/**
 * Snap a frame to the nearest target within `thresholdFrames`.
 * Targets are clip edges and the playhead. Returns the frame unchanged if nothing is close.
 */
export function snapFrame(frame: number, targets: number[], thresholdFrames: number): number {
  let best = frame;
  let bestDistance = thresholdFrames + 1;
  for (const target of targets) {
    const distance = Math.abs(target - frame);
    if (distance <= thresholdFrames && distance < bestDistance) {
      best = target;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * The first start frame at or after `from` where a clip of `duration` fits on the track
 * without overlapping. Used when dropping media onto a busy track.
 */
export function firstFreeStart(project: Project, trackId: Id, from: number, duration: number, ignoreId?: Id): number {
  let start = Math.max(0, Math.round(from));
  for (const clip of clipsOnTrack(project, trackId)) {
    if (clip.id === ignoreId) continue;
    if (start < clipEnd(clip) && clip.start < start + duration) start = clipEnd(clip);
  }
  return start;
}

/** The end of the last clip on a track, or 0 for an empty track. */
export function trackEnd(project: Project, trackId: Id): number {
  return clipsOnTrack(project, trackId).reduce((max, c) => Math.max(max, clipEnd(c)), 0);
}

/** The nearest track above (-1) or below (+1) with the same kind, if any. */
export function adjacentTrack(project: Project, trackId: Id, direction: -1 | 1): Id | undefined {
  const index = project.tracks.findIndex((t) => t.id === trackId);
  const kind = project.tracks[index]?.kind;
  for (let i = index + direction; i >= 0 && i < project.tracks.length; i += direction) {
    if (project.tracks[i].kind === kind) return project.tracks[i].id;
  }
  return undefined;
}

/** All clip edges in the project, optionally excluding one clip. Used as snap targets. */
export function clipEdges(project: Project, excludeId?: Id): number[] {
  return Object.values(project.clips)
    .filter((c) => c.id !== excludeId)
    .flatMap((c) => [c.start, clipEnd(c)]);
}

/**
 * Snaps a moving clip so either its start or its end lands on a target (clip edge or
 * playhead), whichever is closer.
 */
export function snapClipStart(start: number, duration: number, targets: number[], threshold: number): number {
  const byStart = snapFrame(start, targets, threshold);
  const byEnd = snapFrame(start + duration, targets, threshold) - duration;
  const dStart = byStart === start ? Infinity : Math.abs(byStart - start);
  const dEnd = byEnd === start ? Infinity : Math.abs(byEnd - start);
  if (dStart === Infinity && dEnd === Infinity) return start;
  return dStart <= dEnd ? byStart : byEnd;
}

const STEPS_SECONDS = [1, 2, 5, 10, 15, 30, 60, 120, 300];
const MIN_LABEL_GAP_PX = 80;

/** Picks the smallest tick step that keeps labels at least 80px apart. */
export function tickStepSeconds(pxPerSecond: number): number {
  return STEPS_SECONDS.find((step) => step * pxPerSecond >= MIN_LABEL_GAP_PX) ?? STEPS_SECONDS.at(-1)!;
}
