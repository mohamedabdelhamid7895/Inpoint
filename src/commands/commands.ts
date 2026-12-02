import { sortClipIds } from '../model/timeline';
import type { CaptionSettings, ClipAudio, ClipMotion, CustomCharacter, CharacterStyle, Clip, ColorGrade, Id, Project, SceneStyle, TextStyle, Track, Transcript, Transition } from '../model/types';

/**
 * Every change to a project is a Command: plain, serializable data that knows how to
 * apply itself and how to undo itself. The UI never mutates the project directly,
 * which is what makes undo/redo reliable.
 */

/** The parts of a clip that edits change. */
export type ClipPlacement = Pick<Clip, 'trackId' | 'start' | 'inPoint' | 'outPoint'>;

export type Command =
  | { type: 'clip/add'; label: string; clip: Clip }
  | { type: 'clip/remove'; label: string; clip: Clip }
  | {
      type: 'clip/update';
      label: string;
      clipId: Id;
      before: ClipPlacement;
      after: ClipPlacement;
      /** Updates with the same key merge into one undo step (one drag = one step). */
      mergeKey?: string;
    }
  | {
      type: 'clip/text';
      label: string;
      clipId: Id;
      before: TextContent;
      after: TextContent;
      /** Edits with the same key merge, so a burst of typing is one undo step. */
      mergeKey?: string;
    }
  | {
      type: 'clip/props';
      label: string;
      clipId: Id;
      before: ClipProps;
      after: ClipProps;
      /** Edits with the same key merge (one slider drag = one undo step). */
      mergeKey?: string;
    }
  | { type: 'track/add'; label: string; track: Track; index: number }
  | { type: 'project/format'; label: string; before: FrameSize; after: FrameSize }
  | { type: 'project/rename'; label: string; before: string; after: string }
  | { type: 'project/characters'; label: string; before: CustomCharacter[]; after: CustomCharacter[] }
  | { type: 'project/captions'; label: string; before: CaptionSettings | undefined; after: CaptionSettings; mergeKey?: string }
  | { type: 'batch'; label: string; commands: Command[] };

export interface FrameSize {
  width: number;
  height: number;
}

/** Clip properties set by the colour and transition controls; null removes one. */
export interface ClipProps {
  grade?: ColorGrade | null;
  transitionIn?: Transition | null;
  character?: CharacterStyle | null;
  scene?: SceneStyle | null;
  transcript?: Transcript | null;
  audio?: ClipAudio | null;
  motion?: ClipMotion | null;
  /** The clip's label on the timeline. */
  name?: string;
}

function withProps(project: Project, clipId: Id, props: ClipProps): Project {
  const clip = project.clips[clipId];
  if (!clip) return project;
  const next: Clip = { ...clip };
  if ('grade' in props) {
    if (props.grade) next.grade = props.grade;
    else delete next.grade;
  }
  if ('transitionIn' in props) {
    if (props.transitionIn) next.transitionIn = props.transitionIn;
    else delete next.transitionIn;
  }
  if ('character' in props) {
    if (props.character) next.character = props.character;
    else delete next.character;
  }
  if ('transcript' in props) {
    if (props.transcript) next.transcript = props.transcript;
    else delete next.transcript;
  }
  if ('scene' in props) {
    if (props.scene) next.scene = props.scene;
    else delete next.scene;
  }
  if ('audio' in props) {
    if (props.audio) next.audio = props.audio;
    else delete next.audio;
  }
  if ('motion' in props) {
    if (props.motion) next.motion = props.motion;
    else delete next.motion;
  }
  if (props.name !== undefined) next.name = props.name;
  return { ...project, clips: { ...project.clips, [clipId]: next } };
}

/** What a text edit changes: the text and the clip's timeline label. */
export interface TextContent {
  name: string;
  text: TextStyle;
}

function withText(project: Project, clipId: Id, content: TextContent): Project {
  const clip = project.clips[clipId];
  if (!clip) return project;
  return { ...project, clips: { ...project.clips, [clipId]: { ...clip, name: content.name, text: content.text } } };
}

function withClip(project: Project, clip: Clip): Project {
  const clips = { ...project.clips, [clip.id]: clip };
  const next = { ...project, clips };
  return {
    ...next,
    tracks: project.tracks.map((t) =>
      t.id === clip.trackId && !t.clipIds.includes(clip.id)
        ? { ...t, clipIds: sortClipIds(next, [...t.clipIds, clip.id]) }
        : t,
    ),
  };
}

function withoutClip(project: Project, clipId: Id): Project {
  const clips = { ...project.clips };
  delete clips[clipId];
  return {
    ...project,
    clips,
    tracks: project.tracks.map((t) =>
      t.clipIds.includes(clipId) ? { ...t, clipIds: t.clipIds.filter((id) => id !== clipId) } : t,
    ),
  };
}

function withPlacement(project: Project, clipId: Id, placement: ClipPlacement): Project {
  const current = project.clips[clipId];
  if (!current) return project;
  return withClip(withoutClip(project, clipId), { ...current, ...placement });
}

export function applyCommand(project: Project, command: Command): Project {
  switch (command.type) {
    case 'clip/add':
      return withClip(project, command.clip);
    case 'clip/remove':
      return withoutClip(project, command.clip.id);
    case 'clip/update':
      return withPlacement(project, command.clipId, command.after);
    case 'clip/text':
      return withText(project, command.clipId, command.after);
    case 'clip/props':
      return withProps(project, command.clipId, command.after);
    case 'track/add': {
      const tracks = [...project.tracks];
      tracks.splice(command.index, 0, { ...command.track, clipIds: [] });
      return { ...project, tracks };
    }
    case 'project/rename':
      return { ...project, name: command.after };
    case 'project/format':
      return { ...project, ...command.after };
    case 'project/captions':
      return { ...project, captions: command.after };
    case 'project/characters':
      return { ...project, customCharacters: command.after };
    case 'batch':
      return command.commands.reduce(applyCommand, project);
  }
}

export function revertCommand(project: Project, command: Command): Project {
  switch (command.type) {
    case 'clip/add':
      return withoutClip(project, command.clip.id);
    case 'clip/remove':
      return withClip(project, command.clip);
    case 'clip/update':
      return withPlacement(project, command.clipId, command.before);
    case 'clip/text':
      return withText(project, command.clipId, command.before);
    case 'clip/props':
      return withProps(project, command.clipId, command.before);
    case 'track/add':
      return { ...project, tracks: project.tracks.filter((t) => t.id !== command.track.id) };
    case 'project/rename':
      return { ...project, name: command.before };
    case 'project/format':
      return { ...project, ...command.before };
    case 'project/characters':
      return { ...project, customCharacters: command.before };
    case 'project/captions': {
      const next = { ...project };
      if (command.before) next.captions = command.before;
      else delete next.captions;
      return next;
    }
    case 'batch':
      return [...command.commands].reverse().reduce(revertCommand, project);
  }
}

/**
 * Merges `next` into `previous` when both are updates (placement or text) of the same clip
 * with the same merge key: the result goes from the first `before` to the last `after`.
 */
export function mergeCommands(previous: Command, next: Command): Command | null {
  if (
    previous.type === 'clip/update' &&
    next.type === 'clip/update' &&
    previous.mergeKey !== undefined &&
    previous.mergeKey === next.mergeKey &&
    previous.clipId === next.clipId
  ) {
    return { ...next, before: previous.before };
  }
  if (
    previous.type === 'clip/text' &&
    next.type === 'clip/text' &&
    previous.mergeKey !== undefined &&
    previous.mergeKey === next.mergeKey &&
    previous.clipId === next.clipId
  ) {
    return { ...next, before: previous.before };
  }
  if (
    previous.type === 'clip/props' &&
    next.type === 'clip/props' &&
    previous.mergeKey !== undefined &&
    previous.mergeKey === next.mergeKey &&
    previous.clipId === next.clipId
  ) {
    return { ...next, before: previous.before };
  }
  return null;
}
