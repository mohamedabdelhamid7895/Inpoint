import { addClip, moveClip, removeClips, rippleDelete, setTransition, splitClip, textClip, trimEdgeTo } from '../../commands/clipCommands';
import { previousAdjacent } from '../../engine/scene';
import { applyCommand, type Command } from '../../commands/commands';
import { adjacentTrack, clipAt, firstFreeStart } from '../../model/timeline';
import type { Id, Project } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { createId } from '../../utils/id';

/**
 * Timeline edits triggered by buttons and shortcuts. Each one turns the current selection
 * into commands and dispatches them as a single undo step.
 */

/**
 * Builds one command per clip against a project that already includes the earlier
 * commands, so edits to several clips don't block each other. Invalid ones are skipped.
 */
function forEachClip(ids: Id[], build: (project: Project, id: Id) => Command | null): Command[] {
  let project = useEditor.getState().project;
  const commands: Command[] = [];
  for (const id of ids) {
    const command = build(project, id);
    if (!command) continue;
    commands.push(command);
    project = applyCommand(project, command);
  }
  return commands;
}

function dispatchAll(commands: Command[], label: string): boolean {
  if (commands.length === 0) return false;
  return useEditor.getState().dispatch(commands.length === 1 ? commands[0] : { type: 'batch', label, commands });
}

/** Splits the selected clips at the playhead, or every clip under it when nothing is selected. */
export function splitAtPlayhead(): boolean {
  const { project, playhead, selection } = useEditor.getState();
  const targets = selection.length
    ? selection
    : project.tracks.map((t) => clipAt(project, t.id, playhead)?.id).filter((id): id is string => Boolean(id));
  const commands = forEachClip(targets, (p, id) => splitClip(p, id, playhead, createId('clip')));
  return dispatchAll(commands, `Split ${commands.length} clips`);
}

export function deleteSelection(): boolean {
  const { project, selection, dispatch } = useEditor.getState();
  return dispatch(removeClips(project, selection));
}

export function rippleDeleteSelection(): boolean {
  const { project, selection, dispatch } = useEditor.getState();
  return dispatch(rippleDelete(project, selection));
}

/** Moves the selected clips left or right by a number of frames. */
export function nudgeSelection(frames: number): boolean {
  const { selection } = useEditor.getState();
  // Move the clip nearest the direction of travel first so neighbours don't collide.
  const project = useEditor.getState().project;
  const ordered = [...selection].sort((a, b) => (project.clips[a].start - project.clips[b].start) * (frames > 0 ? -1 : 1));
  const commands = forEachClip(ordered, (p, id) => {
    const clip = p.clips[id];
    return clip ? moveClip(p, id, { trackId: clip.trackId, start: clip.start + frames }) : null;
  });
  return dispatchAll(commands, `Move ${commands.length} clips`);
}

/** Moves the selected clips to the nearest track of the same kind above or below. */
export function moveSelectionToTrack(direction: -1 | 1): boolean {
  const { selection } = useEditor.getState();
  const commands = forEachClip(selection, (p, id) => {
    const clip = p.clips[id];
    const trackId = clip ? adjacentTrack(p, clip.trackId, direction) : undefined;
    return clip && trackId ? moveClip(p, id, { trackId, start: clip.start }) : null;
  });
  return dispatchAll(commands, `Move ${commands.length} clips`);
}

/** Trims the start or end of the selected clips to the playhead. */
export function trimSelectionToPlayhead(edge: 'start' | 'end'): boolean {
  const { selection, playhead } = useEditor.getState();
  const commands = forEachClip(selection, (p, id) => trimEdgeTo(p, id, edge, playhead));
  return dispatchAll(commands, `Trim ${commands.length} clips`);
}

/** Id of the inspector's text box, focused after adding a text clip. */
export const TEXT_INPUT_ID = 'text-clip-content';

/**
 * Adds a text clip at the playhead on the first text track (or the next free gap there),
 * selects it and puts the cursor in the inspector's text box, ready to type.
 */
export function addTextAtPlayhead(): boolean {
  const { project, playhead, dispatch, select } = useEditor.getState();
  const track = project.tracks.find((t) => t.kind === 'text');
  if (!track) return false;
  const draft = textClip(project, track.id, 0, createId('text'));
  const start = firstFreeStart(project, track.id, playhead, draft.outPoint - draft.inPoint);
  if (!dispatch(addClip(project, { ...draft, start }))) return false;
  select([draft.id]);
  // Show the new text in the preview while it's being written.
  if (start !== playhead) useEditor.getState().setPlayhead(start);
  requestAnimationFrame(() => {
    const input = document.getElementById(TEXT_INPUT_ID) as HTMLTextAreaElement | null;
    if (!input) return;
    input.focus();
    input.select();
    input.scrollIntoView?.({ block: 'nearest' });
  });
  return true;
}

/** Length of a transition added with the button, in seconds. */
const QUICK_TRANSITION_SECONDS = 0.5;

/**
 * Adds a crossfade at a cut: into the selected clip if it follows another clip directly,
 * otherwise at the cut nearest the playhead (within 2 seconds). Selects the clip so its
 * transition can be changed in the inspector.
 */
export function addTransitionAtCut(): boolean {
  const { project, selection, playhead, dispatch, select, setPlayhead } = useEditor.getState();
  const isCut = (id: string) => {
    const clip = project.clips[id];
    return clip?.kind === 'video' && Boolean(previousAdjacent(project, clip));
  };
  let targetId = selection.find(isCut);
  if (!targetId) {
    const candidates = Object.values(project.clips)
      .filter((c) => isCut(c.id) && Math.abs(c.start - playhead) <= 2 * project.fps)
      .sort((a, b) => Math.abs(a.start - playhead) - Math.abs(b.start - playhead));
    targetId = candidates[0]?.id;
  }
  if (!targetId) return false;
  const clip = project.clips[targetId];
  select([targetId]);
  if (clip.transitionIn) return true;
  const ok = dispatch(setTransition(project, targetId, { type: 'crossfade', duration: Math.round(QUICK_TRANSITION_SECONDS * project.fps) }));
  if (ok) setPlayhead(clip.start);
  return ok;
}
