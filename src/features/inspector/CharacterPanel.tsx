import { useEffect, useRef, useState } from 'react';
import { setCharacter } from '../../commands/clipCommands';
import { drawCharacter } from '../../engine/characterArt';
import { onPhotoReady } from '../../engine/photoCache';
import { usePhotoDialog } from '../photo/photoDialogStore';
import { ACTIONS, CHARACTER_DESIGNS, EXPRESSIONS, moves, OFF_SCREEN, SKIN_TONES, withDesign } from '../../model/characters';
import type { CharacterAction, CharacterStyle, Clip, Id } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import styles from './Inspector.module.css';

/** A small drawing of a design, for the picker. */
export function CharacterThumb({ style }: { style: CharacterStyle }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const draw = () => {
      const ctx = ref.current?.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, 96, 96);
      drawCharacter(ctx, { ...style, flip: false, framing: 'bust' }, { mouth: 0, blink: false, bob: 0 }, 48, 50, 84);
    };
    draw();
    // Photo characters draw once their picture has loaded.
    return onPhotoReady(draw);
  }, [style]);
  return <canvas ref={ref} width={96} height={96} className={styles.thumb} aria-hidden="true" />;
}

type SliderKey = 'x' | 'y' | 'toX' | 'toY' | 'size' | 'sensitivity';
const percent = (v: number) => `${Math.round(v * 100)}%`;
const POSITION = { min: -OFF_SCREEN, max: 1 + OFF_SCREEN, format: percent };

const SLIDERS: { key: SliderKey; label: string; min: number; max: number; format: (v: number) => string; moving?: boolean }[] = [
  { key: 'size', label: 'Size', min: 0.1, max: 1, format: percent },
  { key: 'x', label: 'Left – right', ...POSITION },
  { key: 'y', label: 'Up – down', ...POSITION },
  { key: 'toX', label: 'Ends at left – right', ...POSITION, moving: true },
  { key: 'toY', label: 'Ends at up – down', ...POSITION, moving: true },
  { key: 'sensitivity', label: 'Mouth movement', min: 0.5, max: 2, format: (v) => `${v.toFixed(1)}×` },
];

/** Little stick figures for the action tiles. */
const ACTION_FIGURES: Record<CharacterAction, string> = {
  idle: 'M8 2.5v.01M8 5v5M8 10l-2 4M8 10l2 4M5 7h6',
  walk: 'M9 2.5v.01M8.5 5 7 9l-2 4M8.5 5l2 3 2 .5M7 9l3 2 1 3M8.5 5 6 6.5 5 8.5',
  wave: 'M7 2.5v.01M7 5v5M7 10l-2 4M7 10l2 4M7 6.5 4.5 8M7 6.5l3-3.5 1.5-1',
  point: 'M5 2.5v.01M5 5v5M5 10l-2 4M5 10l2 4M5 6.5h8',
  jump: 'M8 1.5v.01M8 4v4.5M8 8.5 6 11M8 8.5l2 2.5M5 3.5l3 2 3-2M3 14.5h10',
  dance: 'M8 2.5v.01M8 5v5M8 10l-3 2.5M8 10l2.5 4M8 6.5 4.5 4M8 6.5l3.5 1',
  cheer: 'M8 4v.01M8 6.5v4M8 10.5l-2 3.5M8 10.5l2 3.5M8 7.5 5 2.5M8 7.5l3-5',
};

/**
 * A talking character: who it is, its colours and mood, where it stands in the frame and
 * which sound moves its mouth.
 */
export function CharacterPanel({ clip }: { clip: Clip }) {
  const project = useEditor((s) => s.project);
  const session = useRef(0);
  const [tab, setTab] = useState<'look' | 'motion' | 'voice'>('look');
  const style = clip.character;
  if (!style) return null;
  const isPerson = CHARACTER_DESIGNS.find((d) => d.id === style.design)?.group === 'people';
  const full = style.framing === 'full';
  const pronoun = style.design === 'yara' || style.design === 'layla' || style.design === 'mona' ? 'she' : isPerson ? 'he' : 'it';
  const valueOf = (key: SliderKey) => style[key] ?? (key === 'toY' ? style.y : style.x);
  const moving = moves(style);
  const ground = 0.62;
  /** Walks across the frame: in from one side to the middle. */
  const walkIn = (from: 'left' | 'right') =>
    change({ action: 'walk', framing: 'full', x: from === 'left' ? -0.2 : 1.2, toX: 0.5, y: ground, toY: ground });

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

  const tabButton = (id: typeof tab, label: string) => (
    <button
      type="button"
      role="tab"
      id={`character-tab-${id}`}
      aria-selected={tab === id}
      aria-controls={`character-panel-${id}`}
      onClick={() => setTab(id)}
    >
      {label}
    </button>
  );
  const slider = ({ key, label, min, max, format }: (typeof SLIDERS)[number]) => (
    <label key={key} className={styles.field}>
      <span className="type-label">
        {moving && (key === 'x' || key === 'y') ? `Starts at ${label.toLowerCase()}` : label}{' '}
        <span className={styles.value}>{format(valueOf(key))}</span>
      </span>
      <input
        type="range"
        className={styles.range}
        min={min}
        max={max}
        step={0.01}
        value={valueOf(key)}
        aria-valuetext={format(valueOf(key))}
        onPointerDown={startSession}
        onFocus={startSession}
        onChange={(e) => change({ [key]: Number(e.target.value) }, sliding(key))}
      />
    </label>
  );
  const pct = (v: number) => `${Math.min(100, Math.max(0, ((v + OFF_SCREEN) / (1 + 2 * OFF_SCREEN)) * 100))}%`;

  return (
    <div className={styles.panel}>
      <div className={styles.tabs} role="tablist" aria-label="Character settings">
        {tabButton('look', 'Look')}
        {tabButton('motion', 'Motion')}
        {tabButton('voice', 'Voice')}
      </div>

      {tab === 'look' && (
        <div className={styles.panel} role="tabpanel" id="character-panel-look" aria-labelledby="character-tab-look">
          {style.design === 'photo' && (
            <div className={styles.saveRow}>
              <button type="button" className={`${styles.chip} type-caption`} onClick={() => usePhotoDialog.getState().show(clip.id)}>
                Change the face or picture
              </button>
            </div>
          )}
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
                    <CharacterThumb style={withDesign(style, d.id)} />
                    <span className="type-caption">{d.name}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          ))}

          <fieldset className={styles.field}>
            <legend className="type-label">Shot</legend>
            <div className={styles.segmented} style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
              <button type="button" className="type-body" aria-pressed={full} onClick={() => change({ framing: 'full', y: Math.min(style.y, ground) })}>
                Full body
              </button>
              <button type="button" className="type-body" aria-pressed={!full} onClick={() => change({ framing: 'bust', y: Math.max(style.y, 0.7) })}>
                Close-up
              </button>
            </div>
          </fieldset>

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
              <span className="type-label">{isPerson ? 'Any skin' : 'Body'}</span>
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

        </div>
      )}

      {tab === 'motion' && (
        <div className={styles.panel} role="tabpanel" id="character-panel-motion" aria-labelledby="character-tab-motion">
          {full ? (
            <fieldset className={styles.field}>
              <legend className="type-label">What {pronoun} does</legend>
              <ul className={styles.actionGrid}>
                {ACTIONS.map((a) => (
                  <li key={a.value}>
                    <button
                      type="button"
                      className={styles.actionTile}
                      aria-pressed={(style.action ?? 'idle') === a.value}
                      onClick={() => change({ action: a.value })}
                    >
                      <svg width="20" height="20" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d={ACTION_FIGURES[a.value]} />
                      </svg>
                      <span className="type-caption">{a.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className={styles.saveRow}>
                <button type="button" className={`${styles.chip} type-caption`} onClick={() => walkIn('left')}>
                  Walk in from the left
                </button>
                <button type="button" className={`${styles.chip} type-caption`} onClick={() => walkIn('right')}>
                  Walk in from the right
                </button>
              </div>
            </fieldset>
          ) : (
            <p className={`type-body ${styles.muted}`}>Close-ups talk and blink. Switch to Full body in Look to make {pronoun === 'it' ? 'it' : 'them'} walk, wave or dance.</p>
          )}

          <label className={styles.switchRow}>
            <span className="type-body">Moves during the clip</span>
            <input
              type="checkbox"
              role="switch"
              className={styles.switch}
              checked={moving}
              onChange={(e) =>
                change(e.target.checked ? { toX: style.x < 0.5 ? style.x + 0.35 : style.x - 0.35, toY: style.y } : { toX: undefined, toY: undefined })
              }
            />
          </label>
          {moving && (
            <div className={styles.pathMap} aria-hidden="true">
              <span className={styles.pathFrame} />
              <span className={styles.pathLine} style={{ left: pct(style.x), width: `calc(${pct(valueOf('toX'))} - ${pct(style.x)})` }} />
              <span className={styles.pathStart} style={{ left: pct(style.x) }} />
              <span className={styles.pathEnd} style={{ left: pct(valueOf('toX')) }} />
            </div>
          )}
          <div className={styles.controls}>{SLIDERS.filter((sl) => sl.key !== 'sensitivity' && (!sl.moving || moving)).map(slider)}</div>
        </div>
      )}

      {tab === 'voice' && (
        <div className={styles.panel} role="tabpanel" id="character-panel-voice" aria-labelledby="character-tab-voice">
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

          <div className={styles.controls}>{SLIDERS.filter((sl) => sl.key === 'sensitivity').map(slider)}</div>
        </div>
      )}
    </div>
  );
}
