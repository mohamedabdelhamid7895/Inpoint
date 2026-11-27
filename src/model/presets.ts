import { clampGrade, type ColorGrade } from './types';

export interface Preset {
  id: string;
  name: string;
  grade: Partial<ColorGrade>;
  /** Built-in presets can't be deleted. */
  builtIn?: boolean;
}

/** One-click looks. Each one sets several controls at once; anything not listed is neutral. */
export const BUILT_IN_PRESETS: Preset[] = [
  { id: 'cinematic', name: 'Cinematic', builtIn: true, grade: { exposure: -0.1, contrast: 0.2, saturation: -0.15, temperature: -0.1, highlights: -0.2, shadows: -0.1, vignette: 0.35 } },
  { id: 'punchy', name: 'Punchy', builtIn: true, grade: { exposure: 0.05, contrast: 0.3, saturation: 0.35 } },
  { id: 'vintage', name: 'Vintage', builtIn: true, grade: { contrast: -0.15, saturation: -0.35, temperature: 0.3, tint: 0.1, shadows: 0.2, vignette: 0.4 } },
  { id: 'faded', name: 'Faded', builtIn: true, grade: { contrast: -0.3, saturation: -0.2, shadows: 0.3, highlights: -0.1 } },
  { id: 'warm', name: 'Warm', builtIn: true, grade: { temperature: 0.4, saturation: 0.1 } },
  { id: 'cool', name: 'Cool', builtIn: true, grade: { temperature: -0.4, tint: -0.05 } },
  { id: 'bw', name: 'Black & white', builtIn: true, grade: { saturation: -1, contrast: 0.2 } },
];

const STORAGE_KEY = 'inpoint.presets';

/** Presets the user saved, kept in this browser. */
export function loadUserPresets(): Preset[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p): p is Preset => typeof p?.id === 'string' && typeof p?.name === 'string' && typeof p?.grade === 'object')
      .map((p) => ({ id: p.id, name: p.name.slice(0, 40), grade: clampGrade({ ...defaultsOf(), ...p.grade }) }));
  } catch {
    return [];
  }
}

const defaultsOf = (): ColorGrade => ({ exposure: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, highlights: 0, shadows: 0, vignette: 0 });

export function saveUserPresets(presets: Preset[]): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(presets.map(({ id, name, grade }) => ({ id, name, grade }))));
    return true;
  } catch {
    return false;
  }
}

/** A preset's full grade: listed values, everything else neutral. */
export const presetGrade = (preset: Preset): ColorGrade => clampGrade({ ...defaultsOf(), ...preset.grade });
