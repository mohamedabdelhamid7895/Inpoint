import { useRef } from 'react';
import { maxTransitionFrames, setTransition } from '../../commands/clipCommands';
import { previousAdjacent } from '../../engine/scene';
import { TRANSITION_TYPES, type Clip, type TransitionType } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import styles from './Inspector.module.css';

/** Default transition length, in seconds. */
const DEFAULT_SECONDS = 0.5;

/** The transition into a clip from the clip right before it on the same track. */
export function TransitionPanel({ clip }: { clip: Clip }) {
  const project = useEditor((s) => s.project);
  const session = useRef(0);
  const previous = previousAdjacent(project, clip);
  const { fps } = project;
  const max = maxTransitionFrames(project, clip);
  const current = clip.transitionIn;

  const change = (type: TransitionType | 'none', duration = current?.duration ?? Math.round(DEFAULT_SECONDS * fps), merge?: string) => {
    const { project: p, dispatch } = useEditor.getState();
    dispatch(setTransition(p, clip.id, type === 'none' ? null : { type, duration }, merge));
  };

  return (
    <div className={styles.panel}>
      <h3 className="type-label">Transition in</h3>
      {!previous ? (
        <p className={`type-body ${styles.muted}`}>
          {current
            ? 'This clip has a transition, but no clip ends right where it starts, so it is not shown.'
            : 'Put this clip right after another clip on the same track to blend between them.'}
        </p>
      ) : (
        <>
          <label className={styles.field}>
            <span className="type-label">From {previous.name}</span>
            <select
              className={`${styles.input} type-body`}
              value={current?.type ?? 'none'}
              onChange={(e) => change(e.target.value as TransitionType | 'none')}
            >
              <option value="none">None (hard cut)</option>
              {TRANSITION_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          {current && (
            <label className={styles.field}>
              <span className="type-label">
                Length <span className={styles.value}>{(current.duration / fps).toFixed(2)} s</span>
              </span>
              <input
                type="range"
                className={styles.range}
                min={1}
                max={max}
                step={1}
                value={Math.min(current.duration, max)}
                aria-valuetext={`${(current.duration / fps).toFixed(2)} seconds`}
                onPointerDown={() => (session.current += 1)}
                onFocus={() => (session.current += 1)}
                onChange={(e) => change(current.type, Number(e.target.value), `transition-${clip.id}-${session.current}`)}
              />
            </label>
          )}
        </>
      )}
    </div>
  );
}
