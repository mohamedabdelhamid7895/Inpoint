import { addClip, clipFromAsset } from '../../commands/clipCommands';
import { applyCommand, type Command } from '../../commands/commands';
import { firstFreeStart, overlapsOnTrack, trackEnd } from '../../model/timeline';
import { trackKindFor, type Id, type Project, type TrackKind } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { createId } from '../../utils/id';

/**
 * Puts an asset on the timeline. With no track, it uses the first track of the right
 * kind; with no start, it goes after the last clip on that track. A busy spot moves the
 * clip to the next free gap. Returns false if there's no suitable track.
 */
export function placeAsset(assetId: Id, target?: { trackId: Id; start: number }): boolean {
  const { project, dispatch, select } = useEditor.getState();
  const asset = project.assets[assetId];
  if (!asset) return false;
  const kind = trackKindFor(asset.kind);
  const track = target
    ? project.tracks.find((t) => t.id === target.trackId && t.kind === kind)
    : project.tracks.find((t) => t.kind === kind);
  if (!track) return false;
  const draft = clipFromAsset(project, asset, track.id, 0, createId('clip'));
  const length = draft.outPoint - draft.inPoint;
  const start = firstFreeStart(project, track.id, target ? target.start : trackEnd(project, track.id), length);
  const ok = dispatch(addClip(project, { ...draft, start }));
  if (ok) select([draft.id]);
  return ok;
}

export const IMPORT_INPUT_ID = 'media-import-input';
export const ASSET_DRAG_TYPE = 'application/x-inpoint-asset';

/** Opens the file picker; used by the Import button and the ⌘I shortcut. */
export const requestImport = () => document.getElementById(IMPORT_INPUT_ID)?.click();

/** A new track of a kind, named and placed after the last track of that kind. */
export function newTrackCommand(project: Project, kind: TrackKind): Extract<Command, { type: 'track/add' }> {
  const prefix = { video: 'V', audio: 'A', text: 'T' }[kind];
  let n = project.tracks.filter((t) => t.kind === kind).length + 1;
  while (project.tracks.some((t) => t.id === `${prefix}${n}`)) n++;
  const lastOfKind = project.tracks.map((t) => t.kind).lastIndexOf(kind);
  const index = lastOfKind === -1 ? project.tracks.length : lastOfKind + 1;
  return { type: 'track/add', label: `Add track ${prefix}${n}`, track: { id: `${prefix}${n}`, kind, name: `${prefix}${n}`, clipIds: [] }, index };
}

/**
 * Puts an asset at the playhead on the first track of its kind that is free there, so a
 * voiceover lands under the music instead of after it. When every such track is busy, a
 * new track is added for it; both steps undo together.
 */
export function placeAssetAtPlayhead(assetId: Id): boolean {
  const { project, playhead, dispatch, select } = useEditor.getState();
  const asset = project.assets[assetId];
  if (!asset) return false;
  const kind = trackKindFor(asset.kind);
  const length = clipFromAsset(project, asset, '', 0, '').outPoint;
  const free = project.tracks.find((t) => t.kind === kind && !overlapsOnTrack(project, t.id, playhead, playhead + length));
  if (free) return placeAsset(assetId, { trackId: free.id, start: playhead });

  const addTrack = newTrackCommand(project, kind);
  const withTrack = applyCommand(project, addTrack);
  const clip = { ...clipFromAsset(withTrack, asset, addTrack.track.id, playhead, createId('clip')) };
  const addToTrack = addClip(withTrack, clip);
  if (!addToTrack) return false;
  const ok = dispatch({ type: 'batch', label: `Add ${asset.name}`, commands: [addTrack, addToTrack] });
  if (ok) select([clip.id]);
  return ok;
}
