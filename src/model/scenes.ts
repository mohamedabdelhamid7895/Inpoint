import type { SceneDesign } from './types';

/** The drawn backgrounds, in the order the picker shows them. */
export const SCENES: { id: SceneDesign; name: string }[] = [
  { id: 'kitchen', name: 'Kitchen' },
  { id: 'street', name: 'Street' },
  { id: 'park', name: 'Park' },
  { id: 'room', name: 'Living room' },
  { id: 'beach', name: 'Beach' },
  { id: 'stage', name: 'Stage' },
  { id: 'night', name: 'Night city' },
  { id: 'studio', name: 'Studio' },
];

export const sceneName = (id: SceneDesign) => SCENES.find((s) => s.id === id)?.name ?? 'Scene';
