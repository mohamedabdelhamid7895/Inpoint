import { clipDuration, type CharacterAction, type CharacterDesign, type CharacterStyle, type Clip, type Expression, type Id, type PhotoFace } from './types';

export interface DesignInfo {
  id: CharacterDesign;
  name: string;
  group: 'fruit' | 'people';
  color: string;
  accent: string;
  outfit: string;
}

/** The character library: original designs, drawn in code. */
export const CHARACTER_DESIGNS: DesignInfo[] = [
  { id: 'apple', name: 'Apple', group: 'fruit', color: '#e0383b', accent: '#5aa83a', outfit: '#000000' },
  { id: 'orange', name: 'Orange', group: 'fruit', color: '#f6921e', accent: '#4f9a3a', outfit: '#000000' },
  { id: 'strawberry', name: 'Strawberry', group: 'fruit', color: '#e8344b', accent: '#3f9a3a', outfit: '#000000' },
  { id: 'banana', name: 'Banana', group: 'fruit', color: '#f7d548', accent: '#6b4a24', outfit: '#000000' },
  { id: 'avocado', name: 'Avocado', group: 'fruit', color: '#c8de7a', accent: '#3f7a37', outfit: '#000000' },
  { id: 'tomato', name: 'Tomato', group: 'fruit', color: '#ef4b36', accent: '#3d8f34', outfit: '#000000' },
  { id: 'sam', name: 'Sam', group: 'people', color: '#c98d63', accent: '#3b2616', outfit: '#3d7bd9' },
  { id: 'layla', name: 'Layla', group: 'people', color: '#e3b48f', accent: '#1d1716', outfit: '#e0614a' },
  { id: 'omar', name: 'Omar', group: 'people', color: '#b5774f', accent: '#23180f', outfit: '#3d9a6a' },
  { id: 'mona', name: 'Mona', group: 'people', color: '#d9a27c', accent: '#7d3c79', outfit: '#5b2f63' },
  { id: 'zane', name: 'Zane', group: 'people', color: '#7a4a2e', accent: '#141010', outfit: '#f2b632' },
  { id: 'yara', name: 'Yara', group: 'people', color: '#e8b896', accent: '#5a3420', outfit: '#e85d9a' },
];

const PHOTO_INFO: DesignInfo = { id: 'photo', name: 'Photo character', group: 'people', color: '#e0a080', accent: '#3b2616', outfit: '#3d7bd9' };

export const designInfo = (id: CharacterDesign): DesignInfo =>
  id === 'photo' ? PHOTO_INFO : (CHARACTER_DESIGNS.find((d) => d.id === id) ?? CHARACTER_DESIGNS[0]);

/** The style for a character made from a picture. */
export function photoCharacterStyle(photo: PhotoFace, framing: 'bust' | 'full', voice: Id | 'auto' = 'auto'): CharacterStyle {
  const base = defaultCharacterStyle('sam', voice);
  return { ...base, color: photo.skin ?? base.color, design: 'photo', photo, framing, size: framing === 'full' ? 0.6 : 0.5 };
}

/** Skin tones offered for people. */
export const SKIN_TONES = ['#f1c8a5', '#e3b48f', '#d9a27c', '#c98d63', '#b5774f', '#8d5a3b', '#7a4a2e', '#5a3622'];

export const EXPRESSIONS: { value: Expression; label: string }[] = [
  { value: 'happy', label: 'Happy' },
  { value: 'neutral', label: 'Calm' },
  { value: 'surprised', label: 'Surprised' },
  { value: 'sad', label: 'Sad' },
  { value: 'angry', label: 'Angry' },
];

export const ACTIONS: { value: CharacterAction; label: string }[] = [
  { value: 'idle', label: 'Stand' },
  { value: 'walk', label: 'Walk' },
  { value: 'wave', label: 'Wave' },
  { value: 'point', label: 'Point' },
  { value: 'jump', label: 'Jump' },
  { value: 'dance', label: 'Dance' },
  { value: 'cheer', label: 'Cheer' },
];

/** How far off the frame's edge a character can stand (to walk in or out), as a fraction. */
export const OFF_SCREEN = 0.35;

export function defaultCharacterStyle(design: CharacterDesign, voice: CharacterStyle['voice'] = 'auto'): CharacterStyle {
  const info = designInfo(design);
  return {
    design,
    color: info.color,
    accent: info.accent,
    outfit: info.outfit,
    expression: 'happy',
    x: 0.5,
    y: 0.62,
    size: 0.6,
    flip: false,
    voice,
    sensitivity: 1,
    framing: 'full',
    action: 'idle',
  };
}

/** Switching design keeps placement, mood and voice, and takes the new design's colours. */
export function withDesign(style: CharacterStyle, design: CharacterDesign): CharacterStyle {
  const info = designInfo(design);
  return { ...style, design, color: info.color, accent: info.accent, outfit: info.outfit };
}


const smooth = (t: number) => t * t * (3 - 2 * t);

/** Whether a character goes somewhere during its clip. */
export const moves = (style: CharacterStyle) =>
  (style.toX !== undefined && style.toX !== style.x) || (style.toY !== undefined && style.toY !== style.y);

/**
 * Where a character is at a frame: it goes from (x, y) to (toX, toY) over its clip, at a
 * steady pace when walking and easing in and out otherwise, and turns to face where it goes.
 */
export function placeAt(style: CharacterStyle, clip: Pick<Clip, 'start' | 'inPoint' | 'outPoint'>, frame: number) {
  const toX = style.toX ?? style.x;
  const toY = style.toY ?? style.y;
  const length = Math.max(1, clipDuration(clip) - 1);
  const linear = Math.min(1, Math.max(0, (frame - clip.start) / length));
  const t = style.action === 'walk' ? linear : smooth(linear);
  const movingLeft = toX < style.x - 1e-3;
  return { x: style.x + (toX - style.x) * t, y: style.y + (toY - style.y) * t, flip: style.flip !== movingLeft };
}
