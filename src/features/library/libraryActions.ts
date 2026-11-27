import { addClip, clipFromAsset } from '../../commands/clipCommands';
import { firstFreeStart, trackEnd } from '../../model/timeline';
import { trackKindFor, type Id } from '../../model/types';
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
