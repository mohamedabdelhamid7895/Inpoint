import { useRef, useState } from 'react';
import { setGrade } from '../../commands/clipCommands';
import { BUILT_IN_PRESETS, loadUserPresets, presetGrade, saveUserPresets, type Preset } from '../../model/presets';
import { GRADE_RANGES, gradeOf, isNeutralGrade, type Clip, type GradeKey } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { createId } from '../../utils/id';
import styles from './Inspector.module.css';

const CONTROLS: { key: GradeKey; label: string }[] = [
  { key: 'exposure', label: 'Exposure' },
  { key: 'contrast', label: 'Contrast' },
  { key: 'saturation', label: 'Saturation' },
  { key: 'temperature', label: 'Temperature' },
  { key: 'tint', label: 'Tint' },
  { key: 'highlights', label: 'Highlights' },
  { key: 'shadows', label: 'Shadows' },
  { key: 'vignette', label: 'Vignette' },
];

/** Exposure reads in stops; the rest as -100…100. */
const formatValue = (key: GradeKey, value: number) => {
  const shown = key === 'exposure' ? value.toFixed(2) : String(Math.round(value * 100));
  return value > 0 ? `+${shown}` : shown;
};

const sameGrade = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Colour grading for a video or image clip: one-click presets, the individual controls,
 * reset, a before/after compare and saving the current look as a preset.
 */
export function ColorPanel({ clip }: { clip: Clip }) {
  const grade = gradeOf(clip);
  const showOriginal = useEditor((s) => s.showOriginal);
  const [userPresets, setUserPresets] = useState<Preset[]>(loadUserPresets);
  const [naming, setNaming] = useState<string | null>(null);
  const [notice, setNotice] = useState('');
  const session = useRef(0);

  const dispatchGrade = (patch: Parameters<typeof setGrade>[2], label?: string, merge?: string) => {
    const { project, dispatch } = useEditor.getState();
    dispatch(setGrade(project, clip.id, patch, { label, mergeKey: merge }));
  };

  const applyPreset = (preset: Preset) => dispatchGrade(presetGrade(preset), `Apply ${preset.name}`);

  const savePreset = () => {
    const name = (naming ?? '').trim();
    if (!name) return;
    const next = [...userPresets, { id: createId('preset'), name: name.slice(0, 40), grade }];
    setUserPresets(next);
    setNotice(saveUserPresets(next) ? `Saved “${name}”.` : 'Saved for now, but this browser would not keep it.');
    setNaming(null);
  };

  const deletePreset = (preset: Preset) => {
    const next = userPresets.filter((p) => p.id !== preset.id);
    setUserPresets(next);
    saveUserPresets(next);
    setNotice(`Deleted “${preset.name}”.`);
  };

  const presets = [...BUILT_IN_PRESETS, ...userPresets];

  return (
    <div className={styles.panel}>
      <div className={styles.panelHeader}>
        <h3 className="type-label">Colour</h3>
        <div className={styles.headerActions}>
          <button
            type="button"
            className={`${styles.chip} type-caption`}
            aria-pressed={showOriginal}
            onClick={() => useEditor.getState().setShowOriginal(!showOriginal)}
            title="Show the clip without its colour changes"
          >
            Compare
          </button>
          <button
            type="button"
            className={`${styles.chip} type-caption`}
            disabled={isNeutralGrade(grade)}
            onClick={() => dispatchGrade(null)}
          >
            Reset
          </button>
        </div>
      </div>

      <ul className={styles.presets} aria-label="Presets">
        {presets.map((preset) => (
          <li key={preset.id} className={styles.presetItem}>
            <button
              type="button"
              className={`${styles.chip} type-caption`}
              aria-pressed={sameGrade(presetGrade(preset), grade)}
              onClick={() => applyPreset(preset)}
            >
              {preset.name}
            </button>
            {!preset.builtIn && (
              <button
                type="button"
                className={`${styles.chipDelete} type-caption`}
                aria-label={`Delete preset ${preset.name}`}
                onClick={() => deletePreset(preset)}
              >
                ×
              </button>
            )}
          </li>
        ))}
      </ul>

      {naming === null ? (
        <button
          type="button"
          className={`${styles.linkButton} type-caption`}
          disabled={isNeutralGrade(grade)}
          onClick={() => setNaming('')}
        >
          Save this look as a preset
        </button>
      ) : (
        <form
          className={styles.saveRow}
          onSubmit={(e) => {
            e.preventDefault();
            savePreset();
          }}
        >
          <input
            className={`${styles.input} type-body`}
            aria-label="Preset name"
            placeholder="Preset name"
            maxLength={40}
            autoFocus
            value={naming}
            onChange={(e) => setNaming(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setNaming(null)}
          />
          <button type="submit" className={`${styles.chip} type-caption`} disabled={!naming.trim()}>
            Save
          </button>
          <button type="button" className={`${styles.chip} type-caption`} onClick={() => setNaming(null)}>
            Cancel
          </button>
        </form>
      )}
      <p role="status" className={`type-caption ${styles.notice}`}>
        {notice}
      </p>

      <div className={styles.controls}>
        {CONTROLS.map(({ key, label }) => {
          const range = GRADE_RANGES[key];
          return (
            <label key={key} className={styles.field}>
              <span className="type-label">
                {label} <span className={styles.value}>{formatValue(key, grade[key])}</span>
              </span>
              <input
                type="range"
                className={styles.range}
                min={range.min}
                max={range.max}
                step={range.step}
                value={grade[key]}
                title="Double-click to reset"
                onPointerDown={() => (session.current += 1)}
                onFocus={() => (session.current += 1)}
                onDoubleClick={() => dispatchGrade({ [key]: 0 }, `Reset ${label.toLowerCase()}`)}
                onChange={(e) => dispatchGrade({ [key]: Number(e.target.value) }, `Adjust ${label.toLowerCase()}`, `${key}-${clip.id}-${session.current}`)}
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}
