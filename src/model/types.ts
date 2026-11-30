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
/**
 * Characters are drawn over the picture, so they share the overlay (T) tracks with titles.
 * Scenes are drawn backgrounds that stand in for footage, so they go on video tracks.
 */
export type ClipKind = TrackKind | 'character' | 'scene';

/** Which clip kinds a track can hold. */
export const trackAccepts = (trackKind: TrackKind, clipKind: ClipKind): boolean =>
  trackKind === clipKind || (trackKind === 'text' && clipKind === 'character') || (trackKind === 'video' && clipKind === 'scene');

/** Frame shapes a project can have. */
export const PROJECT_FORMATS = [
  { id: 'landscape', label: '16:9', description: 'YouTube, landscape', width: 1920, height: 1080 },
  { id: 'vertical', label: '9:16', description: 'TikTok, Reels, Shorts', width: 1080, height: 1920 },
  { id: 'square', label: '1:1', description: 'Square posts', width: 1080, height: 1080 },
] as const;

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
  /** Colour grade of a video or image clip. Absent means untouched. */
  grade?: ColorGrade;
  /** Transition from the clip just before this one on the same track. */
  transitionIn?: Transition;
  /** Look, place and voice of a character clip. */
  character?: CharacterStyle;
  /** Which drawn background a scene clip shows. */
  scene?: SceneStyle;
  /** What is said in an audio or video clip, for captions. */
  transcript?: Transcript;
  /** Volume, fades and ducking of a clip's sound. Absent means as recorded. */
  audio?: ClipAudio;
  /** A slow zoom and pan across an image or video clip (Ken Burns). Absent means still. */
  motion?: ClipMotion;
  /** Sound made from another clip by ElevenLabs (clean voice, new voice, dub): that clip's id. */
  madeFrom?: Id;
}

export interface ClipAudio {
  /** 0 (silent) to 2 (twice as loud); 1 is as recorded. */
  volume: number;
  /** Fade lengths in frames. */
  fadeIn: number;
  fadeOut: number;
  muted: boolean;
  /** Lower this clip (background music) while other clips have someone talking. */
  duck: boolean;
}

export const DEFAULT_AUDIO: ClipAudio = { volume: 1, fadeIn: 0, fadeOut: 0, muted: false, duck: false };

/** Framing at the clip's first and last frame: zoom 1 = fitted, x/y = centre offset (−1…1). */
export interface Framing {
  zoom: number;
  x: number;
  y: number;
}

export interface ClipMotion {
  from: Framing;
  to: Framing;
  /** Ease in and out instead of a steady move. */
  ease: boolean;
}

/** One spoken word, timed in frames of the clip's source (so trims and splits keep it in place). */
export interface CaptionWord {
  text: string;
  start: number;
  end: number;
}

export interface Transcript {
  text: string;
  /** Where the words came from: typed by the user, the voiceover's script, or AI transcription. */
  source: 'typed' | 'script' | 'ai';
  /** Word timings from AI transcription. Without them, words are timed to the voice's loudness. */
  words?: CaptionWord[];
}

export type CaptionStyleId = 'bold' | 'box' | 'clean';
export type CaptionPosition = 'bottom' | 'middle' | 'top';

export interface CaptionSettings {
  show: boolean;
  style: CaptionStyleId;
  position: CaptionPosition;
}

export const DEFAULT_CAPTIONS: CaptionSettings = { show: true, style: 'bold', position: 'bottom' };

export type SceneDesign = 'studio' | 'kitchen' | 'street' | 'park' | 'room' | 'beach' | 'stage' | 'night';

export interface SceneStyle {
  design: SceneDesign;
}

export type CharacterDesign =
  | 'apple'
  | 'orange'
  | 'strawberry'
  | 'banana'
  | 'avocado'
  | 'tomato'
  | 'sam'
  | 'layla'
  | 'omar'
  | 'mona'
  | 'zane'
  | 'yara'
  /** Made from the user's own picture (see CharacterStyle.photo). */
  | 'photo';

export type Expression = 'happy' | 'neutral' | 'surprised' | 'sad' | 'angry';

/** A character made from the user's picture: which picture, and where its eyes and mouth go. */
export interface PhotoFace {
  /** The picture (usually a cut-out with a transparent background). */
  assetId: Id;
  /** The point between the eyes and the mouth's centre, as fractions of the picture. */
  eyes: { x: number; y: number };
  mouth: { x: number; y: number };
  /** Size of the drawn features, as a fraction of the picture's width. */
  feature: number;
  /** Draw cartoon eyes (fruit, objects) or keep the photo's own eyes (people). */
  cartoonEyes: boolean;
  /**
   * 'person': the picture is just the head, cut out as an oval, drawn on a body with the real
   * mouth opening as they talk. 'object' (or missing): the whole picture is the character.
   */
  kind?: 'object' | 'person';
  /** People: the skin tone picked from the photo, for the neck and hands. */
  skin?: string;
  /** People: the original picture and settings, so the face can be changed again. */
  source?: PhotoSource;
}

export interface PhotoSource {
  assetId: Id;
  eyes: { x: number; y: number };
  mouth: { x: number; y: number };
  /** How much of the head to keep, 1 = face and hair. */
  head: number;
  removeBackground: boolean;
  tolerance: number;
}

/** A photo character saved in the project, to add again from the People panel. */
export interface CustomCharacter {
  id: Id;
  name: string;
  photo: PhotoFace;
  /** Arms and legs, or just the picture. */
  framing: 'bust' | 'full';
}

/** What a full-body character does during its clip. */
export type CharacterAction = 'idle' | 'walk' | 'wave' | 'point' | 'jump' | 'dance' | 'cheer';

export interface CharacterStyle {
  design: CharacterDesign;
  /** Body colour for fruit, skin tone for people. */
  color: string;
  /** Hair or headscarf colour (people), leaf colour (fruit). */
  accent: string;
  /** Shirt colour (people). */
  outfit: string;
  expression: Expression;
  /** Centre of the character, as fractions of the frame (0–1). */
  x: number;
  y: number;
  /** Height as a fraction of the frame's short side. */
  size: number;
  flip: boolean;
  /** The audio clip that moves the mouth: a clip id, 'auto' (loudest audio under it) or 'none'. */
  voice: Id | 'auto' | 'none';
  /** How easily the mouth opens, 0.5–2. */
  sensitivity: number;
  /** Head and shoulders, or the whole body with arms and legs. Missing means bust (older projects). */
  framing?: 'bust' | 'full';
  /** What a full-body character does. Missing means idle. */
  action?: CharacterAction;
  /** For characters made from a photo: the picture and where its face is. */
  photo?: PhotoFace;
  /** Where it ends up by the end of the clip (walks there); missing means it stays at x, y. */
  toX?: number;
  toY?: number;
}

export interface ColorGrade {
  /** Stops of light, -2 to 2. */
  exposure: number;
  /** The rest run -1 to 1, except vignette (0 to 1). 0 means no change. */
  contrast: number;
  saturation: number;
  temperature: number;
  tint: number;
  highlights: number;
  shadows: number;
  vignette: number;
}

export type GradeKey = keyof ColorGrade;

export const NEUTRAL_GRADE: ColorGrade = {
  exposure: 0,
  contrast: 0,
  saturation: 0,
  temperature: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
  vignette: 0,
};

/** Slider ranges for each grade control. */
export const GRADE_RANGES: Record<GradeKey, { min: number; max: number; step: number }> = {
  exposure: { min: -2, max: 2, step: 0.05 },
  contrast: { min: -1, max: 1, step: 0.01 },
  saturation: { min: -1, max: 1, step: 0.01 },
  temperature: { min: -1, max: 1, step: 0.01 },
  tint: { min: -1, max: 1, step: 0.01 },
  highlights: { min: -1, max: 1, step: 0.01 },
  shadows: { min: -1, max: 1, step: 0.01 },
  vignette: { min: 0, max: 1, step: 0.01 },
};

export const gradeOf = (clip: Clip): ColorGrade => ({ ...NEUTRAL_GRADE, ...clip.grade });

export const isNeutralGrade = (grade: ColorGrade): boolean =>
  (Object.keys(NEUTRAL_GRADE) as GradeKey[]).every((k) => Math.abs(grade[k]) < 1e-6);

/** Keeps every value inside its range. */
export function clampGrade(grade: ColorGrade): ColorGrade {
  const out = { ...grade };
  for (const key of Object.keys(GRADE_RANGES) as GradeKey[]) {
    const { min, max } = GRADE_RANGES[key];
    out[key] = Math.min(Math.max(Number.isFinite(out[key]) ? out[key] : 0, min), max);
  }
  return out;
}

export type TransitionType = 'crossfade' | 'dip' | 'wipe' | 'slide' | 'zoom';

export const TRANSITION_TYPES: { value: TransitionType; label: string }[] = [
  { value: 'crossfade', label: 'Crossfade' },
  { value: 'dip', label: 'Dip to black' },
  { value: 'wipe', label: 'Wipe' },
  { value: 'slide', label: 'Slide' },
  { value: 'zoom', label: 'Zoom' },
];

export interface Transition {
  type: TransitionType;
  /** Length in frames, starting at the cut. */
  duration: number;
}

/** Longest transition, in seconds. */
export const MAX_TRANSITION_SECONDS = 3;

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
  /** How captions look and whether they show. Missing means the defaults (shown). */
  captions?: CaptionSettings;
  /** Characters the user made from their own pictures. */
  customCharacters?: CustomCharacter[];
}

export const clipDuration = (clip: Pick<Clip, 'inPoint' | 'outPoint'>): number => clip.outPoint - clip.inPoint;

export const clipEnd = (clip: Clip): number => clip.start + clipDuration(clip);

/** Last frame of the project: the end of the latest clip. */
export const projectDuration = (project: Project): number =>
  Object.values(project.clips).reduce((max, clip) => Math.max(max, clipEnd(clip)), 0);
