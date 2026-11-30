import { applyCommand, type Command } from '../../commands/commands';
import { removePauses, setCaptions, setClipAudio, setMotion, setTranscript, trimEdgeTo } from '../../commands/clipCommands';
import { clipAudio, hasSound } from '../../engine/audioMix';
import { wordsFor } from '../../engine/captions';
import { coverZoom } from '../../engine/motion';
import { speechRanges } from '../../engine/pauses';
import { clipEnd, type ClipMotion, type Id, type Project } from '../../model/types';

export interface ReelOptions {
  /** Switch to 9:16 and zoom the video to fill it. */
  vertical: boolean;
  /** Cut pauses longer than this many seconds; 0 keeps them. */
  pauses: number;
  /** Zoom in closer on every other cut, so jump cuts feel deliberate. */
  punchIn: boolean;
  /** Turn captions on (needs a transcript). */
  captions: boolean;
  /** Lower the other audio clips (music) under the voice, and end them with it. */
  duckMusic: boolean;
}

export const DEFAULT_REEL: ReelOptions = { vertical: true, pauses: 0.5, punchIn: true, captions: true, duckMusic: true };

export interface ReelResult {
  command: Command | null;
  /** What was done, for the message after. */
  steps: string[];
}

const PUNCH = 1.22;

/**
 * Turns a talking clip into a Reel in one undo step: 9:16, the video filling the frame,
 * pauses cut out, a punch-in on every other cut, captions on, music lowered under the voice.
 * `envelope` is the clip's loudness (see lipSync); `newId` makes ids for the cut pieces.
 */
export function makeReel(project: Project, clipId: Id, envelope: ArrayLike<number> | null, options: ReelOptions, newId: () => Id): ReelResult {
  const clip = project.clips[clipId];
  if (!clip) return { command: null, steps: [] };
  let work = project;
  const commands: Command[] = [];
  const steps: string[] = [];
  const run = (command: Command | null) => {
    if (!command) return false;
    commands.push(command);
    work = applyCommand(work, command);
    return true;
  };

  if (options.vertical && (project.width !== 1080 || project.height !== 1920)) {
    run({ type: 'project/format', label: 'Format 9:16', before: { width: project.width, height: project.height }, after: { width: 1080, height: 1920 } });
    steps.push('made it vertical (9:16)');
  }

  // Typed captions are timed across the clip as it is; pin the words down before cutting it.
  if (options.pauses > 0 && clip.transcript?.text.trim() && !clip.transcript.words?.length && envelope) {
    run(setTranscript(work, clipId, { ...clip.transcript, words: wordsFor(work, clip) }));
  }

  let pieces: Id[] = [clipId];
  if (options.pauses > 0 && envelope) {
    const keep = speechRanges(envelope, clip.inPoint, clip.outPoint, { minPause: Math.round(options.pauses * work.fps), pad: Math.round(0.12 * work.fps) });
    const ids: Id[] = [];
    const cut = removePauses(work, clipId, keep, () => {
      const id = newId();
      ids.push(id);
      return id;
    });
    if (run(cut)) {
      const kept = keep.reduce((sum, r) => sum + r.to - r.from, 0);
      steps.push(`cut the pauses (${((clip.outPoint - clip.inPoint - kept) / work.fps).toFixed(1)} s shorter)`);
      pieces = [clipId, ...ids];
    }
  }

  const asset = clip.assetId ? work.assets[clip.assetId] : undefined;
  if (clip.kind === 'video' && asset?.width && asset.height && (options.vertical || options.punchIn)) {
    const cover = coverZoom(asset.width, asset.height, work.width, work.height);
    pieces.forEach((id, i) => {
      const zoom = Math.min(5, options.punchIn && i % 2 === 1 ? cover * PUNCH : cover);
      // Punch-ins frame a little higher, where faces usually are.
      const framing = { zoom, x: 0, y: zoom > cover ? -0.25 : 0 };
      const motion: ClipMotion = { from: framing, to: framing, ease: false };
      run(setMotion(work, id, motion, 'Fill the frame'));
    });
    steps.push(options.punchIn && pieces.length > 1 ? 'filled the frame with a punch-in on every other cut' : 'filled the frame');
  }

  if (options.captions && clip.transcript?.text.trim()) {
    run(setCaptions(work, { show: true, style: 'bold', position: 'bottom' }));
    steps.push('put captions on');
  }

  // The Reel ends with the talking: music running past it is cut there and fades out.
  const end = Math.max(...pieces.map((id) => work.clips[id].start + work.clips[id].outPoint - work.clips[id].inPoint));
  const longer = options.duckMusic ? Object.values(work.clips).filter((c) => !pieces.includes(c.id) && hasSound(work, c) && c.start < end && clipEnd(c) > end) : [];
  for (const m of longer) {
    run(trimEdgeTo(work, m.id, 'end', end));
    run(setClipAudio(work, m.id, { fadeOut: Math.min(work.fps, Math.floor((end - m.start) / 2)) }));
  }
  if (longer.length) steps.push('ended the music with the voice');

  if (options.duckMusic) {
    const music = Object.values(work.clips).filter((c) => !pieces.includes(c.id) && hasSound(work, c) && !c.transcript && !clipAudio(c).duck);
    for (const m of music) run(setClipAudio(work, m.id, { duck: true }));
    if (music.length) steps.push(`lowered ${music.length === 1 ? 'the music' : `${music.length} music clips`} under the voice`);
  }

  if (!commands.length) return { command: null, steps };
  return { command: { type: 'batch', label: 'Make a Reel', commands }, steps };
}
