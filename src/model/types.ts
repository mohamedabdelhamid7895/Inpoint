/**
 * The project model. Everything here is plain, serializable data so it can be
 * saved to IndexedDB, diffed in tests and replayed by the command history.
 *
 * All times are integer frames at the project's frame rate. Integers keep
 * split and trim math exact (no floating-point drift at frame boundaries).
 */

export type Id = string;

export type MediaKind = 'video' | 'audio' | 'image';
export type TrackKind = 'video' | 'audio' | 'text';
export type ClipKind = TrackKind;

export interface MediaAsset {
  id: Id;
  name: string;
  kind: MediaKind;
  /** Length of the source media in frames. Images have no natural length. */
  durationFrames: number | null;
  /** Pixel size of video and images. */
  width?: number;
  height?: number;
  /** Small JPEG data URL for the library and clips. */
  thumbnail?: string;
}

/** Which track kind a media kind goes on. Images sit on video tracks. */
export const trackKindFor = (kind: MediaKind): TrackKind => (kind === 'audio' ? 'audio' : 'video');

/** Default length of an image clip, in seconds. */
export const IMAGE_CLIP_SECONDS = 5;

export interface Clip {
  id: Id;
  trackId: Id;
  kind: ClipKind;
  name: string;
  /** Source media; text clips have none. */
  assetId: Id | null;
  /** Position of the clip's first frame on the timeline. */
  start: number;
  /** First frame used from the source (inclusive). */
  inPoint: number;
  /** Frame where the source stops being used (exclusive). */
  outPoint: number;
  /** Content and look of a text clip. */
  text?: TextStyle;
}

export type TextPosition = 'top' | 'center' | 'bottom';

export interface TextStyle {
  /** What the clip says; may span several lines. */
  content: string;
  /** Font size as a percentage of the frame height. */
  size: number;
  /** Hex colour, e.g. "#ffffff". */
  color: string;
  position: TextPosition;
}

export const DEFAULT_TEXT: TextStyle = { content: 'Title', size: 9, color: '#ffffff', position: 'bottom' };
export const TEXT_SIZE_MIN = 3;
export const TEXT_SIZE_MAX = 20;

/** A text clip's style; older projects stored only a name, which becomes the content. */
export const textStyleOf = (clip: Clip): TextStyle => clip.text ?? { ...DEFAULT_TEXT, content: clip.name };

/** The label a text clip shows on the timeline: its first non-empty line. */
export const textLabel = (content: string): string =>
  content.split('\n').map((line) => line.trim()).find(Boolean) ?? 'Empty text';

export interface Track {
  id: Id;
  kind: TrackKind;
  name: string;
  /** Clip ids on this track, kept sorted by start frame. */
  clipIds: Id[];
}

export interface Project {
  id: Id;
  name: string;
  fps: number;
  width: number;
  height: number;
  /** Top to bottom as shown in the timeline. */
  tracks: Track[];
  clips: Record<Id, Clip>;
  assets: Record<Id, MediaAsset>;
}

export const clipDuration = (clip: Pick<Clip, 'inPoint' | 'outPoint'>): number => clip.outPoint - clip.inPoint;

export const clipEnd = (clip: Clip): number => clip.start + clipDuration(clip);

/** Last frame of the project: the end of the latest clip. */
export const projectDuration = (project: Project): number =>
  Object.values(project.clips).reduce((max, clip) => Math.max(max, clipEnd(clip)), 0);
