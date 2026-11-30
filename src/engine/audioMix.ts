import { clipDuration, DEFAULT_AUDIO, type Clip, type ClipAudio, type Id, type Project } from '../model/types';
import { envelopeNow } from './lipSync';

/**
 * How loud each clip plays at each frame: its volume, its fades, and (for background music)
 * ducking under voices. One function for preview and export, so they sound the same.
 */

export { DEFAULT_AUDIO };
/** Ducked music plays at this fraction of its volume (about −12 dB) while someone talks. */
export const DUCK_TO = 0.25;
/** Loudness (0–1, see lipSync) above which a clip counts as someone talking. */
const TALKING = 0.12;
/** Ducking starts this many frames before the voice and lets go this many after, so it doesn't pump. */
const DUCK_LEAD = 4;
const DUCK_HOLD = 10;

export const clipAudio = (clip: Clip): ClipAudio => ({ ...DEFAULT_AUDIO, ...clip.audio });

export const hasSound = (project: Project, clip: Clip) => {
  const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
  return Boolean(asset && asset.kind !== 'image' && (clip.kind === 'audio' || clip.kind === 'video'));
};

/** Fades only: 0 at the clip's edges, rising to 1 over the fade lengths. */
export function fadeGain(clip: Clip, frame: number): number {
  const { fadeIn, fadeOut } = clipAudio(clip);
  const t = frame - clip.start;
  const left = clipDuration(clip) - t;
  let gain = 1;
  if (fadeIn > 0) gain = Math.min(gain, Math.max(0, t / fadeIn));
  if (fadeOut > 0) gain = Math.min(gain, Math.max(0, left / fadeOut));
  return gain;
}

/** The clips whose voices duck music: other clips with sound that aren't muted or ducked themselves. */
export function voiceClips(project: Project, except?: Id): Clip[] {
  return Object.values(project.clips).filter((c) => c.id !== except && hasSound(project, c) && !clipAudio(c).muted && !clipAudio(c).duck);
}

/** How loud the voices are around a frame, 0–1 (looks a little ahead and holds a little after). */
export function voiceLevel(project: Project, frame: number, voices: Clip[]): number {
  let level = 0;
  for (const voice of voices) {
    if (frame + DUCK_LEAD < voice.start || frame - DUCK_HOLD >= voice.start + clipDuration(voice)) continue;
    const envelope = envelopeNow(voice.assetId!, project.fps);
    if (!envelope) continue;
    for (let f = frame - DUCK_HOLD; f <= frame + DUCK_LEAD; f++) {
      if (f < voice.start || f >= voice.start + clipDuration(voice)) continue;
      level = Math.max(level, envelope[f - voice.start + voice.inPoint] ?? 0);
    }
  }
  return level;
}

/** Ducking only: 1 when nobody talks, DUCK_TO while someone does, with a short soft ramp. */
export function duckGain(project: Project, clip: Clip, frame: number, voices = voiceClips(project, clip.id)): number {
  if (!clipAudio(clip).duck) return 1;
  const talking = Math.min(1, Math.max(0, (voiceLevel(project, frame, voices) - TALKING) / 0.15));
  return 1 - (1 - DUCK_TO) * talking;
}

/** The clip's gain at a timeline frame: volume × fades × ducking (0 when muted). */
export function clipGain(project: Project, clip: Clip, frame: number, voices?: Clip[]): number {
  const audio = clipAudio(clip);
  if (audio.muted) return 0;
  return audio.volume * fadeGain(clip, frame) * duckGain(project, clip, frame, voices);
}

/** One gain per frame of the clip, for scheduling the export's mix. */
export function gainCurve(project: Project, clip: Clip): Float32Array {
  const voices = voiceClips(project, clip.id);
  const length = Math.max(1, clipDuration(clip));
  const curve = new Float32Array(length + 1);
  for (let i = 0; i <= length; i++) curve[i] = clipGain(project, clip, clip.start + Math.min(i, length - 1), voices);
  return curve;
}

/** Assets whose loudness ducking needs (to load before export). */
export function duckAssets(project: Project): Id[] {
  if (!Object.values(project.clips).some((c) => clipAudio(c).duck)) return [];
  return [...new Set(voiceClips(project).map((c) => c.assetId!))];
}
