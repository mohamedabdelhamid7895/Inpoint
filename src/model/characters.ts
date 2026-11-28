import type { CharacterDesign, CharacterStyle, Expression } from './types';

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
];

export const designInfo = (id: CharacterDesign): DesignInfo => CHARACTER_DESIGNS.find((d) => d.id === id) ?? CHARACTER_DESIGNS[0];

/** Skin tones offered for people. */
export const SKIN_TONES = ['#f1c8a5', '#e3b48f', '#d9a27c', '#c98d63', '#b5774f', '#8d5a3b', '#7a4a2e', '#5a3622'];

export const EXPRESSIONS: { value: Expression; label: string }[] = [
  { value: 'happy', label: 'Happy' },
  { value: 'neutral', label: 'Calm' },
  { value: 'surprised', label: 'Surprised' },
  { value: 'sad', label: 'Sad' },
  { value: 'angry', label: 'Angry' },
];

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
  };
}

/** Switching design keeps placement, mood and voice, and takes the new design's colours. */
export function withDesign(style: CharacterStyle, design: CharacterDesign): CharacterStyle {
  const info = designInfo(design);
  return { ...style, design, color: info.color, accent: info.accent, outfit: info.outfit };
}
