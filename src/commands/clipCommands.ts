import { overlapsOnTrack } from '../model/timeline';
import {
  clampGrade,
  clipDuration,
  clipEnd,
  DEFAULT_AUDIO,
  DEFAULT_TEXT,
  type ClipAudio,
  type ClipMotion,
  gradeOf,
  isNeutralGrade,
  MAX_TRANSITION_SECONDS,
  type ColorGrade,
  type Transition,
  IMAGE_CLIP_SECONDS,
  TEXT_SIZE_MAX,
  TEXT_SIZE_MIN,
  textLabel,
  textStyleOf,
  trackAccepts,
  type CharacterStyle,
  type Clip,
  type Id,
  type Project,
  type TextStyle,
  type SceneDesign,
  type Transcript,
  type CustomCharacter,
  type CaptionSettings,
  DEFAULT_CAPTIONS,
} from '../model/types';
import { designInfo, moves, OFF_SCREEN, placeAt } from '../model/characters';
import { sceneName } from '../model/scenes';
import type { ClipPlacement, Command } from './commands';

/**
 * Command factories. Each one validates the edit against the current project and
 * returns a Command, or null when the edit isn't allowed (overlap, out of range…).
 */

const placementOf = (clip: Clip): ClipPlacement => ({
  trackId: clip.trackId,
  start: clip.start,
  inPoint: clip.inPoint,
  outPoint: clip.outPoint,
});

/** How far a clip's source can extend; text clips and images have no limit. */
function sourceLength(project: Project, clip: Clip): number {
  const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
  return asset?.durationFrames ?? Number.POSITIVE_INFINITY;
}

export function addClip(project: Project, clip: Clip): Command | null {
  const track = project.tracks.find((t) => t.id === clip.trackId);
  if (!track || !trackAccepts(track.kind, clip.kind) || clipDuration(clip) < 1 || clip.start < 0) return null;
  if (overlapsOnTrack(project, clip.trackId, clip.start, clipEnd(clip))) return null;
  return { type: 'clip/add', label: `Add ${clip.name}`, clip };
}

export function removeClips(project: Project, clipIds: Id[]): Command | null {
  const clips = clipIds.map((id) => project.clips[id]).filter((c): c is Clip => Boolean(c));
  if (clips.length === 0) return null;
  const commands: Command[] = clips.map((clip) => ({ type: 'clip/remove', label: `Delete ${clip.name}`, clip }));
  return commands.length === 1
    ? commands[0]
    : { type: 'batch', label: `Delete ${clips.length} clips`, commands };
}

export function moveClip(
  project: Project,
  clipId: Id,
  to: { trackId: Id; start: number },
  mergeKey?: string,
): Command | null {
  const clip = project.clips[clipId];
  const track = project.tracks.find((t) => t.id === to.trackId);
  if (!clip || !track || !trackAccepts(track.kind, clip.kind)) return null;
  const start = Math.max(0, Math.round(to.start));
  if (start === clip.start && to.trackId === clip.trackId) return null;
  if (overlapsOnTrack(project, to.trackId, start, start + clipDuration(clip), clip.id)) return null;
  return {
    type: 'clip/update',
    label: `Move ${clip.name}`,
    clipId,
    before: placementOf(clip),
    after: { ...placementOf(clip), trackId: to.trackId, start },
    mergeKey,
  };
}

/**
 * Trims one edge by `delta` frames. Trimming the start edge moves the clip's start and
 * in-point together, so the frames that stay on screen don't shift.
 */
export function trimClip(
  project: Project,
  clipId: Id,
  edge: 'start' | 'end',
  delta: number,
  mergeKey?: string,
): Command | null {
  const clip = project.clips[clipId];
  if (!clip || delta === 0) return null;
  const d = Math.round(delta);
  let after: ClipPlacement;
  if (edge === 'start') {
    const inPoint = Math.min(Math.max(clip.inPoint + d, 0, clip.inPoint - clip.start), clip.outPoint - 1);
    const shift = inPoint - clip.inPoint;
    after = { ...placementOf(clip), inPoint, start: clip.start + shift };
  } else {
    const outPoint = Math.max(Math.min(clip.outPoint + d, sourceLength(project, clip)), clip.inPoint + 1);
    after = { ...placementOf(clip), outPoint };
  }
  if (after.inPoint === clip.inPoint && after.outPoint === clip.outPoint) return null;
  const end = after.start + (after.outPoint - after.inPoint);
  if (overlapsOnTrack(project, clip.trackId, after.start, end, clip.id)) return null;
  return { type: 'clip/update', label: `Trim ${clip.name}`, clipId, before: placementOf(clip), after, mergeKey };
}

/** Splits a clip at a timeline frame into two clips. `newId` names the right-hand clip. */
export function splitClip(project: Project, clipId: Id, frame: number, newId: Id): Command | null {
  const clip = project.clips[clipId];
  if (!clip || frame <= clip.start || frame >= clipEnd(clip)) return null;
  const splitSource = clip.inPoint + (frame - clip.start);
  const right: Clip = { ...clip, id: newId, start: frame, inPoint: splitSource };
  // A character walking somewhere: the first half ends, and the second starts, where it is at the cut.
  const path: Command[] = [];
  if (clip.character && moves(clip.character)) {
    const at = placeAt(clip.character, clip, frame);
    const point = { x: at.x, y: at.y };
    right.character = { ...clip.character, ...point };
    path.push({
      type: 'clip/props',
      label: `Split ${clip.name}`,
      clipId,
      before: { character: clip.character },
      after: { character: { ...clip.character, toX: point.x, toY: point.y } },
    });
  }
  return {
    type: 'batch',
    label: `Split ${clip.name}`,
    commands: [
      ...path,
      {
        type: 'clip/update',
        label: `Split ${clip.name}`,
        clipId,
        before: placementOf(clip),
        after: { ...placementOf(clip), outPoint: splitSource },
      },
      { type: 'clip/add', label: `Split ${clip.name}`, clip: right },
    ],
  };
}

/**
 * Deletes clips and closes the gaps they leave: later clips on the same track move left
 * by the length that was removed before them.
 */
export function rippleDelete(project: Project, clipIds: Id[]): Command | null {
  const removed = clipIds.map((id) => project.clips[id]).filter((c): c is Clip => Boolean(c));
  if (removed.length === 0) return null;
  const removedIds = new Set(removed.map((c) => c.id));
  const shifts: Command[] = [];
  for (const track of project.tracks) {
    const gone = removed.filter((c) => c.trackId === track.id);
    if (gone.length === 0) continue;
    for (const id of track.clipIds) {
      const clip = project.clips[id];
      if (!clip || removedIds.has(id)) continue;
      const shift = gone.filter((g) => clipEnd(g) <= clip.start).reduce((sum, g) => sum + clipDuration(g), 0);
      if (shift === 0) continue;
      shifts.push({
        type: 'clip/update',
        label: `Move ${clip.name}`,
        clipId: id,
        before: placementOf(clip),
        after: { ...placementOf(clip), start: clip.start - shift },
      });
    }
  }
  const removes: Command[] = removed.map((clip) => ({ type: 'clip/remove', label: `Delete ${clip.name}`, clip }));
  const label = removed.length === 1 ? `Ripple delete ${removed[0].name}` : `Ripple delete ${removed.length} clips`;
  return { type: 'batch', label, commands: [...removes, ...shifts] };
}

/** Moves one edge of a clip to a timeline frame (e.g. the playhead). */
export function trimEdgeTo(project: Project, clipId: Id, edge: 'start' | 'end', frame: number): Command | null {
  const clip = project.clips[clipId];
  if (!clip) return null;
  const delta = edge === 'start' ? frame - clip.start : frame - clipEnd(clip);
  return trimClip(project, clipId, edge, delta);
}

/** Builds a clip for an asset; images get a default length. */
export function clipFromAsset(
  project: Project,
  asset: { id: Id; name: string; kind: 'video' | 'audio' | 'image'; durationFrames: number | null },
  trackId: Id,
  start: number,
  id: Id,
): Clip {
  const length = asset.durationFrames ?? IMAGE_CLIP_SECONDS * project.fps;
  return {
    id,
    trackId,
    kind: asset.kind === 'audio' ? 'audio' : 'video',
    name: asset.name,
    assetId: asset.id,
    start,
    inPoint: 0,
    outPoint: Math.max(1, length),
  };
}

/** Default length of a new text clip, in seconds. */
export const TEXT_CLIP_SECONDS = 3;

/** Builds a new text clip; the caller places it with addClip. */
export function textClip(project: Project, trackId: Id, start: number, id: Id, content = DEFAULT_TEXT.content): Clip {
  const text: TextStyle = { ...DEFAULT_TEXT, content };
  return {
    id,
    trackId,
    kind: 'text',
    name: textLabel(content),
    assetId: null,
    start,
    inPoint: 0,
    outPoint: TEXT_CLIP_SECONDS * project.fps,
    text,
  };
}

/** Changes a text clip's content or look. Size is kept within the allowed range. */
export function updateText(project: Project, clipId: Id, patch: Partial<TextStyle>, mergeKey?: string): Command | null {
  const clip = project.clips[clipId];
  if (!clip || clip.kind !== 'text') return null;
  const before = textStyleOf(clip);
  const after: TextStyle = { ...before, ...patch };
  after.size = Math.min(Math.max(after.size, TEXT_SIZE_MIN), TEXT_SIZE_MAX);
  if (JSON.stringify(after) === JSON.stringify(before)) return null;
  const label = patch.content !== undefined ? 'Edit text' : 'Style text';
  return {
    type: 'clip/text',
    label,
    clipId,
    before: { name: clip.name, text: before },
    after: { name: textLabel(after.content), text: after },
    mergeKey,
  };
}

/**
 * Sets a video or image clip's colour grade. A patch changes some controls; `null`
 * resets the clip to its original colours.
 */
export function setGrade(
  project: Project,
  clipId: Id,
  patch: Partial<ColorGrade> | null,
  options: { label?: string; mergeKey?: string } = {},
): Command | null {
  const clip = project.clips[clipId];
  if (!clip || (clip.kind !== 'video' || !clip.assetId)) return null;
  const current = gradeOf(clip);
  const next = patch === null ? null : clampGrade({ ...current, ...patch });
  const after = next && !isNeutralGrade(next) ? next : null;
  if (JSON.stringify(after) === JSON.stringify(clip.grade ?? null)) return null;
  return {
    type: 'clip/props',
    label: options.label ?? (patch === null ? 'Reset colour' : 'Adjust colour'),
    clipId,
    before: { grade: clip.grade ?? null },
    after: { grade: after },
    mergeKey: options.mergeKey,
  };
}

/** Longest a transition into this clip can be: its own length, capped at a few seconds. */
export const maxTransitionFrames = (project: Project, clip: Clip): number =>
  Math.max(1, Math.min(clipDuration(clip), MAX_TRANSITION_SECONDS * project.fps));

/** Sets or removes the transition into a clip from the clip before it. */
export function setTransition(
  project: Project,
  clipId: Id,
  transition: Transition | null,
  mergeKey?: string,
): Command | null {
  const clip = project.clips[clipId];
  if (!clip || clip.kind !== 'video') return null;
  const after = transition
    ? { type: transition.type, duration: Math.round(Math.min(Math.max(transition.duration, 1), maxTransitionFrames(project, clip))) }
    : null;
  if (JSON.stringify(after) === JSON.stringify(clip.transitionIn ?? null)) return null;
  return {
    type: 'clip/props',
    label: after ? (clip.transitionIn ? 'Change transition' : 'Add transition') : 'Remove transition',
    clipId,
    before: { transitionIn: clip.transitionIn ?? null },
    after: { transitionIn: after },
    mergeKey,
  };
}

/** Default length of a character with no voice to follow, in seconds. */
export const CHARACTER_CLIP_SECONDS = 5;

/** Builds a character clip; the caller places it with addClip. */
export function characterClip(
  trackId: Id,
  start: number,
  length: number,
  id: Id,
  style: CharacterStyle,
  name?: string,
): Clip {
  return {
    id,
    trackId,
    kind: 'character',
    name: name ?? designInfo(style.design).name,
    assetId: null,
    start,
    inPoint: 0,
    outPoint: Math.max(1, Math.round(length)),
    character: style,
  };
}

const clamp01 = (v: number, min = 0, max = 1) => Math.min(Math.max(Number.isFinite(v) ? v : min, min), max);

/** Changes a character's look, place or voice. Values are kept in range. */
export function setCharacter(project: Project, clipId: Id, patch: Partial<CharacterStyle>, mergeKey?: string): Command | null {
  const clip = project.clips[clipId];
  if (!clip || clip.kind !== 'character' || !clip.character) return null;
  const next: CharacterStyle = { ...clip.character, ...patch };
  const lo = -OFF_SCREEN;
  const hi = 1 + OFF_SCREEN;
  next.x = clamp01(next.x, lo, hi);
  next.y = clamp01(next.y, lo, hi);
  if (next.toX !== undefined) next.toX = clamp01(next.toX, lo, hi);
  if (next.toY !== undefined) next.toY = clamp01(next.toY, lo, hi);
  next.size = clamp01(next.size, 0.1, 1);
  next.sensitivity = clamp01(next.sensitivity, 0.5, 2);
  if (JSON.stringify(next) === JSON.stringify(clip.character)) return null;
  const name = designInfo(next.design).name;
  // Only a new design renames the clip, so a name the user gave it stays.
  const renamed = patch.design !== undefined && patch.design !== clip.character.design && name !== clip.name;
  return {
    type: 'clip/props',
    label: patch.design ? `Change character to ${name}` : 'Adjust character',
    clipId,
    before: { character: clip.character, ...(renamed ? { name: clip.name } : {}) },
    after: { character: next, ...(renamed ? { name } : {}) },
    mergeKey,
  };
}

/** Default length of a drawn background, in seconds. */
export const SCENE_CLIP_SECONDS = 5;

/** Builds a scene (drawn background) clip; the caller places it with addClip. */
export function sceneClip(trackId: Id, start: number, length: number, id: Id, design: SceneDesign): Clip {
  return {
    id,
    trackId,
    kind: 'scene',
    name: sceneName(design),
    assetId: null,
    start,
    inPoint: 0,
    outPoint: Math.max(1, Math.round(length)),
    scene: { design },
  };
}

/** Swaps the background a scene clip shows. */
export function setScene(project: Project, clipId: Id, design: SceneDesign): Command | null {
  const clip = project.clips[clipId];
  if (!clip || clip.kind !== 'scene' || clip.scene?.design === design) return null;
  const name = sceneName(design);
  return {
    type: 'clip/props',
    label: `Change background to ${name}`,
    clipId,
    before: { scene: clip.scene ?? null, name: clip.name },
    after: { scene: { design }, name },
  };
}

/** Sets (or, with null, removes) what is said in an audio or video clip, for captions. */
export function setTranscript(project: Project, clipId: Id, transcript: Transcript | null, mergeKey?: string): Command | null {
  const clip = project.clips[clipId];
  if (!clip || (clip.kind !== 'audio' && clip.kind !== 'video')) return null;
  const next = transcript && transcript.text.trim() ? transcript : null;
  if (JSON.stringify(clip.transcript ?? null) === JSON.stringify(next)) return null;
  return {
    type: 'clip/props',
    label: next ? `Captions for ${clip.name}` : `Remove captions from ${clip.name}`,
    clipId,
    before: { transcript: clip.transcript ?? null },
    after: { transcript: next },
    mergeKey,
  };
}

/** Changes how captions look or whether they show, as one undoable step. */
export function setCaptions(project: Project, patch: Partial<CaptionSettings>): Command | null {
  const before = project.captions;
  const after = { ...(before ?? DEFAULT_CAPTIONS), ...patch };
  if (JSON.stringify(before ?? DEFAULT_CAPTIONS) === JSON.stringify(after)) return null;
  const label = 'show' in patch ? (after.show ? 'Show captions' : 'Hide captions') : 'Caption style';
  return { type: 'project/captions', label, before, after };
}

/** Saves a photo character in the project (or updates one with the same id), to reuse it. */
export function saveCustomCharacter(project: Project, character: CustomCharacter): Command {
  const before = project.customCharacters ?? [];
  const exists = before.some((c) => c.id === character.id);
  const after = exists ? before.map((c) => (c.id === character.id ? character : c)) : [...before, character];
  return { type: 'project/characters', label: exists ? `Update ${character.name}` : `Save ${character.name}`, before, after };
}

/** Changes a clip's volume, fades, mute or ducking, as one undoable step. */
export function setClipAudio(project: Project, clipId: Id, patch: Partial<ClipAudio>, mergeKey?: string): Command | null {
  const clip = project.clips[clipId];
  if (!clip || (clip.kind !== 'audio' && clip.kind !== 'video')) return null;
  const after: ClipAudio = { ...DEFAULT_AUDIO, ...clip.audio, ...patch };
  if (JSON.stringify({ ...DEFAULT_AUDIO, ...clip.audio }) === JSON.stringify(after)) return null;
  const label =
    'muted' in patch ? (after.muted ? `Mute ${clip.name}` : `Unmute ${clip.name}`) : 'duck' in patch ? `Duck ${clip.name}` : 'volume' in patch ? `Volume of ${clip.name}` : `Fade ${clip.name}`;
  const plain = JSON.stringify(after) === JSON.stringify(DEFAULT_AUDIO);
  return { type: 'clip/props', label, clipId, before: { audio: clip.audio ?? null }, after: { audio: plain ? null : after }, mergeKey };
}

/**
 * Cuts the pauses out of a clip: the clip keeps the first part with speech, new clips follow it
 * end to end with the rest, and later clips on the same track move left to close the gap.
 * `keep` are the source ranges to keep (see speechRanges); `ids` make the new clips' ids.
 */
export function removePauses(project: Project, clipId: Id, keep: { from: number; to: number }[], ids: () => Id): Command | null {
  const clip = project.clips[clipId];
  if (!clip || keep.length === 0) return null;
  const kept = keep.reduce((sum, r) => sum + (r.to - r.from), 0);
  const removed = clipDuration(clip) - kept;
  if (removed <= 0) return null;
  const label = `Remove pauses from ${clip.name}`;
  const audio = clip.audio;
  const commands: Command[] = [];
  const track = project.tracks.find((t) => t.id === clip.trackId);
  // Later clips on the track move left first, so the new pieces never overlap them.
  for (const id of track?.clipIds ?? []) {
    const other = project.clips[id];
    if (!other || id === clipId || other.start < clipEnd(clip)) continue;
    commands.push({ type: 'clip/update', label, clipId: id, before: placementOf(other), after: { ...placementOf(other), start: other.start - removed } });
  }
  commands.push({ type: 'clip/update', label, clipId, before: placementOf(clip), after: { ...placementOf(clip), inPoint: keep[0].from, outPoint: keep[0].to } });
  // Only the first piece fades in and only the last fades out.
  if (audio && keep.length > 1 && audio.fadeOut > 0) commands.push({ type: 'clip/props', label, clipId, before: { audio }, after: { audio: { ...audio, fadeOut: 0 } } });
  let start = clip.start + (keep[0].to - keep[0].from);
  keep.slice(1).forEach((range, i) => {
    const last = i === keep.length - 2;
    const piece: Clip = { ...clip, id: ids(), start, inPoint: range.from, outPoint: range.to };
    delete piece.transitionIn;
    if (audio) piece.audio = { ...audio, fadeIn: 0, fadeOut: last ? audio.fadeOut : 0 };
    commands.push({ type: 'clip/add', label, clip: piece });
    start += range.to - range.from;
  });
  return { type: 'batch', label, commands };
}

/** Sets (or, with null, removes) a clip's zoom and pan, as one undoable step. */
export function setMotion(project: Project, clipId: Id, motion: ClipMotion | null, label: string, mergeKey?: string): Command | null {
  const clip = project.clips[clipId];
  if (!clip || clip.kind !== 'video' || !clip.assetId) return null;
  if (JSON.stringify(clip.motion ?? null) === JSON.stringify(motion)) return null;
  return { type: 'clip/props', label, clipId, before: { motion: clip.motion ?? null }, after: { motion }, mergeKey };
}
