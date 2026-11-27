import { sortClipIds } from '../model/timeline';
import type { Clip, Id, Project } from '../model/types';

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
  | { type: 'batch'; label: string; commands: Command[] };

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
    case 'batch':
      return [...command.commands].reverse().reduce(revertCommand, project);
  }
}

/**
 * Merges `next` into `previous` when both are updates of the same clip with the same
 * merge key: the result goes from the first update's `before` to the last one's `after`.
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
  return null;
}
