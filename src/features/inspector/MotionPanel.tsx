import { useRef } from 'react';
import { setMotion } from '../../commands/clipCommands';
import { coverZoom, MAX_ZOOM, motionPreset, MOTION_PRESETS, type MotionPreset } from '../../engine/motion';
import type { Clip, ClipMotion, Framing } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import styles from './Inspector.module.css';

const STILL: ClipMotion = { from: { zoom: 1, x: 0, y: 0 }, to: { zoom: 1, x: 0, y: 0 }, ease: true };

/** Zoom and pan across an image or video clip: presets, then start and end framing. */
export function MotionPanel({ clip }: { clip: Clip }) {
  const project = useEditor((s) => s.project);
  const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
  const cover = asset?.width && asset.height ? coverZoom(asset.width, asset.height, project.width, project.height) : 1;
  const motion = clip.motion ?? STILL;
  const session = useRef(0);

  const apply = (next: ClipMotion | null, label: string, merge?: string) => {
    const { project: current, dispatch } = useEditor.getState();
    const command = setMotion(current, clip.id, next, label, merge ? `${merge}-${clip.id}-${session.current}` : undefined);
    if (command) dispatch(command);
  };
  const preset = (id: MotionPreset) => apply(motionPreset(id, cover), MOTION_PRESETS.find((p) => p.id === id)!.label);
  const setEnd = (end: 'from' | 'to', patch: Partial<Framing>, merge: string) =>
    apply({ ...motion, [end]: { ...motion[end], ...patch } }, end === 'from' ? 'Start framing' : 'End framing', `${end}-${merge}`);

  const slider = (end: 'from' | 'to', key: keyof Framing, label: string, min: number, max: number, step: number, show: (v: number) => string) => (
    <label className={styles.field}>
      <span className="type-label">
        {label} <span className={styles.value}>{show(motion[end][key])}</span>
      </span>
      <input
        type="range"
        className={styles.range}
        min={min}
        max={max}
        step={step}
        value={motion[end][key]}
        onPointerDown={() => (session.current += 1)}
        onFocus={() => (session.current += 1)}
        onChange={(e) => setEnd(end, { [key]: Number(e.target.value) }, key)}
      />
    </label>
  );
  const side = (v: number, low: string, high: string) => (Math.abs(v) < 0.05 ? 'Centre' : `${Math.round(Math.abs(v) * 100)}% ${v < 0 ? low : high}`);

  return (
    <div className={styles.panel}>
      <h3 className="type-label">Zoom and pan</h3>
      <ul className={styles.presets} aria-label="Zoom and pan presets">
        <li className={styles.presetItem}>
          <button type="button" className={`${styles.chip} type-caption`} aria-pressed={!clip.motion} onClick={() => apply(null, 'Remove zoom and pan')}>
            None
          </button>
        </li>
        {MOTION_PRESETS.map((p) => (
          <li key={p.id} className={styles.presetItem}>
            <button type="button" className={`${styles.chip} type-caption`} onClick={() => preset(p.id)}>
              {p.label}
            </button>
          </li>
        ))}
      </ul>
      {cover > 1.05 && !clip.motion && (
        <p className={`type-caption ${styles.muted}`}>This clip doesn’t fill the frame. “Fill the frame” zooms it in so there are no black bars.</p>
      )}
      {clip.motion && (
        <div className={styles.controls}>
          {(['from', 'to'] as const).map((end) => (
            <fieldset key={end} className={styles.fieldset}>
              <legend className="type-label">{end === 'from' ? 'At the start' : 'At the end'}</legend>
              {slider(end, 'zoom', 'Zoom', 1, MAX_ZOOM, 0.05, (v) => `${Math.round(v * 100)}%`)}
              {slider(end, 'x', 'Left – right', -1, 1, 0.05, (v) => side(v, 'left', 'right'))}
              {slider(end, 'y', 'Up – down', -1, 1, 0.05, (v) => side(v, 'up', 'down'))}
            </fieldset>
          ))}
          <label className={styles.switchRow}>
            <span className="type-body">
              Smooth start and stop
              <span className={`type-caption ${styles.muted}`}>Off for a steady move all the way through.</span>
            </span>
            <input type="checkbox" role="switch" className={styles.switch} checked={motion.ease} onChange={(e) => apply({ ...motion, ease: e.target.checked }, 'Zoom and pan easing')} />
          </label>
        </div>
      )}
    </div>
  );
}
