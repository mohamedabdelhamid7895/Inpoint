import { useEffect, useRef } from 'react';
import { setCharacter } from '../../commands/clipCommands';
import { drawCharacter } from '../../engine/characterArt';
import { CHARACTER_DESIGNS, EXPRESSIONS, SKIN_TONES, withDesign } from '../../model/characters';
import type { CharacterStyle, Clip, Id } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import styles from './Inspector.module.css';

/** A small drawing of a design, for the picker. */
function Thumb({ style }: { style: CharacterStyle }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, 96, 96);
    drawCharacter(ctx, { ...style, flip: false }, { mouth: 0, blink: false, bob: 0 }, 48, 50, 84);
  }, [style]);
  return <canvas ref={ref} width={96} height={96} className={styles.thumb} aria-hidden="true" />;
}

const SLIDERS: { key: 'x' | 'y' | 'size' | 'sensitivity'; label: string; min: number; max: number; format: (v: number) => string }[] = [
  { key: 'size', label: 'Size', min: 0.1, max: 1, format: (v) => `${Math.round(v * 100)}%` },
  { key: 'x', label: 'Left – right', min: 0, max: 1, format: (v) => `${Math.round(v * 100)}%` },
  { key: 'y', label: 'Up – down', min: 0, max: 1, format: (v) => `${Math.round(v * 100)}%` },
  { key: 'sensitivity', label: 'Mouth movement', min: 0.5, max: 2, format: (v) => `${v.toFixed(1)}×` },
];

/**
 * A talking character: who it is, its colours and mood, where it stands in the frame and
 * which sound moves its mouth.
 */
export function CharacterPanel({ clip }: { clip: Clip }) {
  const project = useEditor((s) => s.project);
  const session = useRef(0);
  const style = clip.character;
  if (!style) return null;
  const isPerson = CHARACTER_DESIGNS.find((d) => d.id === style.design)?.group === 'people';

  const change = (patch: Partial<CharacterStyle>, merge?: string) => {
    const { project: p, dispatch } = useEditor.getState();
    const command = setCharacter(p, clip.id, patch, merge);
    if (command) dispatch(command);
  };
  const sliding = (key: string) => `character-${clip.id}-${key}-${session.current}`;
  const startSession = () => (session.current += 1);

  const voices = Object.values(project.clips).filter((c) => (c.kind === 'audio' || c.kind === 'video') && c.assetId);
  const linked: Id | 'auto' | 'none' = style.voice;
  const linkedMissing = linked !== 'auto' && linked !== 'none' && !project.clips[linked];

  return (
    <div className={styles.panel}>
      <h3 className="type-label">Character</h3>
      {(['people', 'fruit'] as const).map((group) => (
        <fieldset key={group} className={styles.field}>
          <legend className="type-label">{group === 'people' ? 'People' : 'Fruit'}</legend>
          <div className={styles.thumbs}>
            {CHARACTER_DESIGNS.filter((d) => d.group === group).map((d) => (
              <button
                key={d.id}
                type="button"
                className={styles.thumbButton}
                aria-pressed={style.design === d.id}
                title={d.name}
                onClick={() => change(withDesign(style, d.id))}
              >
                <Thumb style={withDesign(style, d.id)} />
                <span className="type-caption">{d.name}</span>
              </button>
            ))}
          </div>
        </fieldset>
      ))}

      <fieldset className={styles.field}>
        <legend className="type-label">Mood</legend>
        <ul className={styles.presets}>
          {EXPRESSIONS.map((e) => (
            <li key={e.value} className={styles.presetItem}>
              <button type="button" className={`${styles.chip} type-caption`} aria-pressed={style.expression === e.value} onClick={() => change({ expression: e.value })}>
                {e.label}
              </button>
            </li>
          ))}
        </ul>
      </fieldset>

      {isPerson && (
        <fieldset className={styles.field}>
          <legend className="type-label">Skin</legend>
          <ul className={styles.presets}>
            {SKIN_TONES.map((tone) => (
              <li key={tone} className={styles.presetItem}>
                <button
                  type="button"
                  className={styles.swatch}
                  style={{ background: tone }}
                  aria-pressed={style.color === tone}
                  aria-label={`Skin tone ${tone}`}
                  onClick={() => change({ color: tone })}
                />
              </li>
            ))}
          </ul>
        </fieldset>
      )}

      <div className={styles.colorRow}>
        <label className={styles.field}>
          <span className="type-label">{isPerson ? 'Skin' : 'Body'}</span>
          <input type="color" className={styles.color} value={style.color} onChange={(e) => change({ color: e.target.value }, sliding('color'))} onFocus={startSession} />
        </label>
        <label className={styles.field}>
          <span className="type-label">{isPerson ? (style.design === 'mona' ? 'Scarf' : 'Hair') : 'Leaf'}</span>
          <input type="color" className={styles.color} value={style.accent} onChange={(e) => change({ accent: e.target.value }, sliding('accent'))} onFocus={startSession} />
        </label>
        {isPerson && (
          <label className={styles.field}>
            <span className="type-label">Shirt</span>
            <input type="color" className={styles.color} value={style.outfit} onChange={(e) => change({ outfit: e.target.value }, sliding('outfit'))} onFocus={startSession} />
          </label>
        )}
        <label className={styles.checkbox}>
          <input type="checkbox" checked={style.flip} onChange={(e) => change({ flip: e.target.checked })} />
          <span className="type-body">Face left</span>
        </label>
      </div>

      <label className={styles.field}>
        <span className="type-label">Talks with</span>
        <select
          className={`${styles.input} type-body`}
          value={linkedMissing ? 'none' : linked}
          onChange={(e) => change({ voice: e.target.value as CharacterStyle['voice'] })}
        >
          <option value="auto">Any sound playing</option>
          {voices.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name} ({v.trackId})
            </option>
          ))}
          <option value="none">Nothing (stays quiet)</option>
        </select>
      </label>
      {linkedMissing && <p className={`type-body ${styles.muted}`}>The sound it followed was removed. Pick another one.</p>}

      <div className={styles.controls}>
        {SLIDERS.map(({ key, label, min, max, format }) => (
          <label key={key} className={styles.field}>
            <span className="type-label">
              {label} <span className={styles.value}>{format(style[key])}</span>
            </span>
            <input
              type="range"
              className={styles.range}
              min={min}
              max={max}
              step={0.01}
              value={style[key]}
              aria-valuetext={format(style[key])}
              onPointerDown={startSession}
              onFocus={startSession}
              onChange={(e) => change({ [key]: Number(e.target.value) }, sliding(key))}
            />
          </label>
        ))}
      </div>
    </div>
  );
}
