import { addClip, CHARACTER_CLIP_SECONDS, characterClip, SCENE_CLIP_SECONDS, sceneClip, moveClip, removeClips, rippleDelete, setTransition, splitClip, textClip, trimEdgeTo } from '../../commands/clipCommands';
import { defaultCharacterStyle } from '../../model/characters';
import { newTrackCommand } from '../library/libraryActions';
import { previousAdjacent } from '../../engine/scene';
import { applyCommand, type Command } from '../../commands/commands';
import { adjacentTrack, clipAt, firstFreeStart, overlapsOnTrack } from '../../model/timeline';
import { clipEnd, type CharacterDesign, type CharacterStyle, type Clip, type Id, type Project, type SceneDesign } from '../../model/types';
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

const looksLikeVoice = (project: Project, clip: Clip) =>
  /voice|narrat|speech|dialog|vo\b/i.test(`${clip.name} ${clip.assetId ? (project.assets[clip.assetId]?.name ?? '') : ''}`);

/**
 * The voice a new character should follow: the sound playing under the playhead, preferring
 * a clip that looks like a voiceover, then the lowest audio track (where voiceovers land).
 */
export function voiceUnder(project: Project, frame: number): Clip | undefined {
  const order = new Map(project.tracks.map((t, i) => [t.id, i]));
  const candidates = Object.values(project.clips)
    .filter((c) => c.kind === 'audio' && c.assetId && c.start <= frame && frame < clipEnd(c))
    .sort((a, b) => (order.get(b.trackId) ?? 0) - (order.get(a.trackId) ?? 0));
  return candidates.find((c) => looksLikeVoice(project, c)) ?? candidates[0];
}

/**
 * Adds a talking character at the playhead. It follows the voice under the playhead and
 * lasts as long as that voice (or 5 seconds), on a text track that is free there; when all
 * are busy, a new track is added. Selected, so its look can be picked in the inspector.
 */
export function addCharacterAtPlayhead(design: CharacterDesign = 'sam', base?: CharacterStyle, name?: string): boolean {
  const { project, playhead, dispatch, select } = useEditor.getState();
  const voice = voiceUnder(project, playhead);
  // Match the voice's length only when it looks like speech, not a long music bed.
  const firstAudio = project.tracks.find((t) => t.kind === 'audio')?.id;
  const speech = voice && (looksLikeVoice(project, voice) || voice.trackId !== firstAudio);
  const length = speech ? Math.max(project.fps, clipEnd(voice) - playhead) : CHARACTER_CLIP_SECONDS * project.fps;
  const id = createId('character');
  const style = base ? { ...base, voice: voice?.id ?? 'auto' } : defaultCharacterStyle(design, voice?.id ?? 'auto');
  const free = project.tracks.find((t) => t.kind === 'text' && !overlapsOnTrack(project, t.id, playhead, playhead + length));
  let ok: boolean;
  if (free) {
    const add = addClip(project, characterClip(free.id, playhead, length, id, style, name));
    ok = Boolean(add) && dispatch(add!);
  } else {
    const addTrack = newTrackCommand(project, 'text');
    const withTrack = applyCommand(project, addTrack);
    const add = addClip(withTrack, characterClip(addTrack.track.id, playhead, length, id, style, name));
    ok = Boolean(add) && dispatch({ type: 'batch', label: 'Add character', commands: [addTrack, add!] });
  }
  if (ok) select([id]);
  return ok;
}

/**
 * Adds a drawn background at the playhead on the lowest video track that is free there (or
 * a new one under it). It lasts as long as the characters on screen, or 5 seconds.
 */
export function addSceneAtPlayhead(design: SceneDesign = 'kitchen'): boolean {
  const { project, playhead, dispatch, select } = useEditor.getState();
  const characters = Object.values(project.clips).filter((c) => c.kind === 'character' && c.start <= playhead && playhead < clipEnd(c));
  const until = Math.max(0, ...characters.map(clipEnd));
  const length = until > playhead ? until - playhead : SCENE_CLIP_SECONDS * project.fps;
  const id = createId('scene');
  const videoTracks = project.tracks.filter((t) => t.kind === 'video').reverse();
  const free = videoTracks.find((t) => !overlapsOnTrack(project, t.id, playhead, playhead + length));
  let ok: boolean;
  if (free) {
    const add = addClip(project, sceneClip(free.id, playhead, length, id, design));
    ok = Boolean(add) && dispatch(add!);
  } else {
    const addTrack = newTrackCommand(project, 'video');
    const withTrack = applyCommand(project, addTrack);
    const add = addClip(withTrack, sceneClip(addTrack.track.id, playhead, length, id, design));
    ok = Boolean(add) && dispatch({ type: 'batch', label: 'Add background', commands: [addTrack, add!] });
  }
  if (ok) select([id]);
  return ok;
}
