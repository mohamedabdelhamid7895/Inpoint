import { applyCommand, type Command } from '../../commands/commands';
import { addClip, clipFromAsset, setClipAudio } from '../../commands/clipCommands';
import { importFiles } from '../../media/importMedia';
import { overlapsOnTrack } from '../../model/timeline';
import { clipDuration, type Clip, type Transcript } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { createId } from '../../utils/id';
import { newTrackCommand } from '../library/libraryActions';

/**
 * Puts new sound made from a clip (a clean voice, another voice, a dub) right under it on a
 * free audio track, and mutes the original's sound (and earlier versions made from it), as one undo step. With `sameWords`, the
 * new clip keeps the original's captions.
 */
export async function placeUnder(clip: Clip, file: File, label: string, sameWords: boolean): Promise<void> {
  const fps = useEditor.getState().project.fps;
  const result = await importFiles([file], fps);
  const asset = result.assets[0];
  if (!asset) throw new Error(result.errors[0] ?? 'Inpoint couldn’t open the new sound.');
  useEditor.getState().addAssets(result.assets);
  const { project, dispatch } = useEditor.getState();
  const length = Math.max(1, asset.durationFrames ?? clipDuration(clip));
  const commands: Command[] = [];
  let work = project;
  let track = project.tracks.find((t) => t.kind === 'audio' && t.id !== clip.trackId && !overlapsOnTrack(project, t.id, clip.start, clip.start + length));
  if (!track) {
    const add = newTrackCommand(project, 'audio');
    commands.push(add);
    work = applyCommand(work, add);
    track = add.track;
  }
  const next: Clip = { ...clipFromAsset(work, asset, track.id, clip.start, createId('clip')), name: asset.name, madeFrom: clip.id };
  if (sameWords && clip.transcript) next.transcript = shiftedTranscript(clip.transcript, clip.inPoint);
  const add = addClip(work, next);
  if (!add) throw new Error('There’s no room for the new sound on the timeline.');
  commands.push(add);
  work = applyCommand(work, add);
  // Only the newest version plays: the original and earlier versions made from it go quiet.
  const earlier = Object.values(work.clips).filter((c) => c.madeFrom === clip.id && c.id !== next.id);
  for (const id of [clip.id, ...earlier.map((c) => c.id)]) {
    const mute = setClipAudio(work, id, { muted: true });
    if (mute) {
      commands.push(mute);
      work = applyCommand(work, mute);
    }
  }
  dispatch({ type: 'batch', label, commands });
}

/** The new file starts where the clip did, so word times move back by the clip's in point. */
function shiftedTranscript(transcript: Transcript, inPoint: number): Transcript {
  if (!transcript.words?.length) return { text: transcript.text, source: 'typed' };
  return {
    ...transcript,
    words: transcript.words.map((w) => ({ ...w, start: w.start - inPoint, end: w.end - inPoint })).filter((w) => w.end > 0),
  };
}
