import { setCaptions } from '../../commands/clipCommands';
import { captionSettings } from '../../engine/captions';
import type { CaptionPosition, CaptionStyleId } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import styles from '../inspector/Inspector.module.css';

const STYLES: { value: CaptionStyleId; label: string }[] = [
  { value: 'bold', label: 'Bold' },
  { value: 'box', label: 'Box' },
  { value: 'clean', label: 'Clean' },
];
const POSITIONS: { value: CaptionPosition; label: string }[] = [
  { value: 'bottom', label: 'Bottom' },
  { value: 'middle', label: 'Middle' },
  { value: 'top', label: 'Top' },
];

/** Turns captions on or off for the whole video and sets how they look. */
export function CaptionSettingsPanel() {
  const project = useEditor((s) => s.project);
  const settings = captionSettings(project);
  const withWords = Object.values(project.clips).filter((c) => c.transcript?.text.trim()).length;
  const change = (patch: Parameters<typeof setCaptions>[1]) => {
    const command = setCaptions(useEditor.getState().project, patch);
    if (command) useEditor.getState().dispatch(command);
  };

  return (
    <div className={styles.panel}>
      <label className={styles.switchRow}>
        <span className="type-body">Show captions</span>
        <input type="checkbox" role="switch" className={styles.switch} checked={settings.show} onChange={(e) => change({ show: e.target.checked })} />
      </label>
      <p className={`type-caption ${styles.muted}`}>
        {withWords === 0
          ? 'No captions yet. Voiceovers get them from their script; for other clips, select the clip and type or transcribe what is said.'
          : `${withWords} clip${withWords === 1 ? ' has' : 's have'} words. They show over the video, in the export too.`}
      </p>
      <fieldset className={styles.field} disabled={!settings.show}>
        <legend className="type-label">Style</legend>
        <ul className={styles.presets}>
          {STYLES.map((s) => (
            <li key={s.value} className={styles.presetItem}>
              <button type="button" className={`${styles.chip} type-caption`} aria-pressed={settings.style === s.value} onClick={() => change({ style: s.value })}>
                {s.label}
              </button>
            </li>
          ))}
        </ul>
      </fieldset>
      <fieldset className={styles.field} disabled={!settings.show}>
        <legend className="type-label">Position</legend>
        <ul className={styles.presets}>
          {POSITIONS.map((p) => (
            <li key={p.value} className={styles.presetItem}>
              <button type="button" className={`${styles.chip} type-caption`} aria-pressed={settings.position === p.value} onClick={() => change({ position: p.value })}>
                {p.label}
              </button>
            </li>
          ))}
        </ul>
      </fieldset>
    </div>
  );
}
