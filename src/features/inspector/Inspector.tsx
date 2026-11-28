import { framesToTimecode } from '../../model/time';
import { clipDuration } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { Panel } from '../../ui/Panel';
import styles from './Inspector.module.css';
import { CharacterPanel } from './CharacterPanel';
import { ColorPanel } from './ColorPanel';
import { ProjectPanel } from './ProjectPanel';
import { ScenePanel } from './ScenePanel';
import { TextEditor } from './TextEditor';
import { TransitionPanel } from './TransitionPanel';

export function Inspector() {
  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const history = useEditor((s) => s.history);
  const clip = selection.length === 1 ? project.clips[selection[0]] : undefined;
  const tc = (frames: number) => framesToTimecode(frames, project.fps);

  return (
    <Panel title="Inspector" className={styles.area}>
      {clip?.kind === 'text' && (
        <div className={styles.section}>
          <TextEditor clip={clip} />
        </div>
      )}

      {clip?.kind === 'character' && (
        <div className={styles.section}>
          <CharacterPanel clip={clip} />
        </div>
      )}

      {clip?.kind === 'scene' && (
        <>
          <div className={styles.section}>
            <ScenePanel clip={clip} />
          </div>
          <div className={styles.section}>
            <ColorPanel clip={clip} />
          </div>
        </>
      )}

      {clip?.kind === 'video' && clip.assetId && (
        <>
          <div className={styles.section}>
            <TransitionPanel clip={clip} />
          </div>
          <div className={styles.section}>
            <ColorPanel clip={clip} />
          </div>
        </>
      )}

      <div className={styles.section}>
        {clip ? (
          <dl className={styles.props}>
            <dt>Name</dt>
            <dd className="type-body">{clip.name}</dd>
            <dt>Track</dt>
            <dd className="type-body">{clip.trackId}</dd>
            <dt>Start</dt>
            <dd className="type-timecode">{tc(clip.start)}</dd>
            <dt>Duration</dt>
            <dd className="type-timecode">{tc(clipDuration(clip))}</dd>
            <dt>Source in</dt>
            <dd className="type-timecode">{tc(clip.inPoint)}</dd>
            <dt>Source out</dt>
            <dd className="type-timecode">{tc(clip.outPoint)}</dd>
          </dl>
        ) : selection.length > 1 ? (
          <p className={`type-body ${styles.muted}`}>{selection.length} clips selected</p>
        ) : (
          <div className={styles.panel}>
            <ProjectPanel />
            <p className={`type-body ${styles.muted}`}>Select a clip to see its properties.</p>
          </div>
        )}
      </div>

      <div className={styles.section}>
        <h3 className="type-label">History</h3>
        {history.past.length === 0 && history.future.length === 0 ? (
          <p className={`type-body ${styles.muted}`}>Edits you make will show up here.</p>
        ) : (
          <ol className={styles.history} aria-label="Edit history">
            {history.past.map((command, i) => (
              <li key={`p${i}`} className="type-body" aria-current={i === history.past.length - 1 ? 'step' : undefined}>
                {command.label}
              </li>
            ))}
            {history.future.map((command, i) => (
              <li key={`f${i}`} className={`type-body ${styles.undone}`}>
                {command.label}
              </li>
            ))}
          </ol>
        )}
      </div>
    </Panel>
  );
}
