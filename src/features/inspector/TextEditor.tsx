import { useRef } from 'react';
import { updateText } from '../../commands/clipCommands';
import { TEXT_SIZE_MAX, TEXT_SIZE_MIN, textStyleOf, type Clip, type TextPosition, type TextStyle } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { TEXT_INPUT_ID } from '../timeline/editActions';
import styles from './Inspector.module.css';

const POSITIONS: { value: TextPosition; label: string }[] = [
  { value: 'top', label: 'Top' },
  { value: 'center', label: 'Middle' },
  { value: 'bottom', label: 'Bottom' },
];

/**
 * Edits a text clip: what it says, its size, colour and position. Every change is an
 * undoable command; a burst of typing (or one slider drag) merges into one undo step.
 */
export function TextEditor({ clip }: { clip: Clip }) {
  const style = textStyleOf(clip);
  const session = useRef(0);

  const change = (patch: Partial<TextStyle>, field: string) => {
    const { project, dispatch } = useEditor.getState();
    dispatch(updateText(project, clip.id, patch, `${field}-${clip.id}-${session.current}`));
  };
  // A new focus (or a new press on a slider) starts a new undo step.
  const newSession = () => {
    session.current += 1;
  };

  return (
    <div className={styles.textEditor}>
      <label className={styles.field}>
        <span className="type-label">Text</span>
        <textarea
          id={TEXT_INPUT_ID}
          className={`${styles.textarea} type-body`}
          rows={3}
          value={style.content}
          placeholder="Type your text"
          onFocus={newSession}
          onChange={(e) => change({ content: e.target.value }, 'content')}
        />
      </label>

      <label className={styles.field}>
        <span className="type-label">
          Size <span className={styles.value}>{style.size}%</span>
        </span>
        <input
          type="range"
          className={styles.range}
          min={TEXT_SIZE_MIN}
          max={TEXT_SIZE_MAX}
          step={1}
          value={style.size}
          aria-valuetext={`${style.size} percent of the frame height`}
          onPointerDown={newSession}
          onFocus={newSession}
          onChange={(e) => change({ size: Number(e.target.value) }, 'size')}
        />
      </label>

      <div className={styles.row}>
        <label className={styles.field}>
          <span className="type-label">Colour</span>
          <input
            type="color"
            className={styles.color}
            value={style.color}
            onFocus={newSession}
            onChange={(e) => change({ color: e.target.value }, 'color')}
          />
        </label>

        <fieldset className={styles.field}>
          <legend className="type-label">Position</legend>
          <div className={styles.segmented}>
            {POSITIONS.map((p) => (
              <button
                key={p.value}
                type="button"
                className="type-label"
                aria-pressed={style.position === p.value}
                onClick={() => {
                  newSession();
                  change({ position: p.value }, 'position');
                }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </fieldset>
      </div>
    </div>
  );
}
