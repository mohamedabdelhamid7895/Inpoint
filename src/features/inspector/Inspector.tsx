import { framesToTimecode } from '../../model/time';
import { clipDuration } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { Panel } from '../../ui/Panel';
import styles from './Inspector.module.css';
import { CharacterPanel } from './CharacterPanel';
import { ColorPanel } from './ColorPanel';
import { ScenePanel } from './ScenePanel';
import { TextEditor } from './TextEditor';
import { TransitionPanel } from './TransitionPanel';
import { CaptionsPanel } from './CaptionsPanel';
import { SoundPanel } from './SoundPanel';
import { ElevenLabsTools } from './ElevenLabsTools';
import { MotionPanel } from './MotionPanel';
import { ReelSection } from '../reel/ReelSection';

const KIND_LABELS: Record<string, string> = {
  video: 'Video',
  audio: 'Audio',
  text: 'Title',
  character: 'Character',
  scene: 'Background',
};

export function Inspector() {
  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const history = useEditor((s) => s.history);
  const clip = selection.length === 1 ? project.clips[selection[0]] : undefined;
  const tc = (frames: number) => framesToTimecode(frames, project.fps);

  return (
    <Panel
      title={clip ? clip.name : 'Inspector'}
      meta={clip ? `${KIND_LABELS[clip.kind]} · ${tc(clip.start)}` : undefined}
      className={styles.area}
    >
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

      {(clip?.kind === 'audio' || clip?.kind === 'video') && clip.assetId && project.assets[clip.assetId]?.kind !== 'image' && (
        <>
          {clip.kind === 'video' && (
            <div className={styles.section}>
              <ReelSection key={clip.id} clip={clip} />
            </div>
          )}
          <div className={styles.section}>
            <SoundPanel key={clip.id} clip={clip} />
          </div>
          <div className={styles.section}>
            <ElevenLabsTools key={clip.id} clip={clip} />
          </div>
          <div className={styles.section}>
            <CaptionsPanel key={clip.id} clip={clip} />
          </div>
        </>
      )}

      {clip?.kind === 'video' && clip.assetId && (
        <>
          <div className={styles.section}>
            <MotionPanel clip={clip} />
          </div>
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
          <p className={`type-body ${styles.muted}`}>Select a clip on the timeline to change it here.</p>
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
