import { PROJECT_FORMATS } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import styles from './Inspector.module.css';

/** The frame's shape: landscape for YouTube, vertical for TikTok and Reels, or square. */
export function ProjectPanel() {
  const width = useEditor((s) => s.project.width);
  const height = useEditor((s) => s.project.height);

  const choose = (format: (typeof PROJECT_FORMATS)[number]) => {
    const { project, dispatch } = useEditor.getState();
    if (project.width === format.width && project.height === format.height) return;
    dispatch({
      type: 'project/format',
      label: `Format ${format.label}`,
      before: { width: project.width, height: project.height },
      after: { width: format.width, height: format.height },
    });
  };

  return (
    <fieldset className={styles.field}>
      <legend className="type-label">Format</legend>
      <div className={styles.formats}>
        {PROJECT_FORMATS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={styles.formatButton}
            aria-pressed={f.width === width && f.height === height}
            onClick={() => choose(f)}
          >
            <span className={styles.formatShape} style={{ aspectRatio: `${f.width} / ${f.height}` }} aria-hidden="true" />
            <span className="type-body">{f.label}</span>
            <span className={`type-caption ${styles.muted}`}>{f.description}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
