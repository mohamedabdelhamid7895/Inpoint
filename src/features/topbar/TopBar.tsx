import { PROJECT_FORMATS } from '../../model/types';
import { useSaveStatus } from '../../persistence/session';
import { useShortcutLabel } from '../../shortcuts/keymapStore';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import styles from './TopBar.module.css';

interface TopBarProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenShortcuts: () => void;
  onExport: () => void;
  /** Desktop: whether the library and inspector are showing, and how to switch them. */
  libraryOpen: boolean;
  inspectorOpen: boolean;
  onToggleLibrary: () => void;
  onToggleInspector: () => void;
  onNewProject: () => void;
  onRename: () => void;
}

type Format = (typeof PROJECT_FORMATS)[number];

/** Changes the frame's shape (16:9, 9:16, 1:1) as one undoable step. */
function chooseFormat(format: Format) {
  const { project, dispatch } = useEditor.getState();
  if (project.width === format.width && project.height === format.height) return;
  dispatch({
    type: 'project/format',
    label: `Format ${format.label}`,
    before: { width: project.width, height: project.height },
    after: { width: format.width, height: format.height },
  });
}

export function TopBar({ theme, onToggleTheme, onOpenShortcuts, onExport, libraryOpen, inspectorOpen, onToggleLibrary, onToggleInspector, onNewProject, onRename }: TopBarProps) {
  const name = useEditor((s) => s.project.name);
  const width = useEditor((s) => s.project.width);
  const height = useEditor((s) => s.project.height);
  const canUndo = useEditor((s) => s.history.past.length > 0);
  const canRedo = useEditor((s) => s.history.future.length > 0);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const save = useSaveStatus();
  const saveLabel = { idle: '', saving: 'Saving…', saved: 'Saved', error: 'Not saved' }[save.status];
  const chord = useShortcutLabel();
  const current = PROJECT_FORMATS.findIndex((f) => f.width === width && f.height === height);
  const next = PROJECT_FORMATS[(current + 1) % PROJECT_FORMATS.length];

  return (
    <header className={styles.bar}>
      <div className={styles.brand}>
        <svg className={styles.logo} width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
          <rect width="24" height="24" rx="8" fill="var(--brand)" />
          <path d="M9.5 7v10M14.5 7v10" stroke="var(--on-brand)" strokeWidth="2.4" strokeLinecap="round" fill="none" />
        </svg>
        <h1 className={`type-serif-heading ${styles.title}`}>
          <span className="visually-hidden">Inpoint: </span>
          <button type="button" className={styles.titleButton} title="Rename project" onClick={onRename}>
            <bdi>{name}</bdi>
            <span className="visually-hidden">, rename</span>
          </button>
        </h1>
        {saveLabel && (
          <span className={`type-caption ${styles.save}`} data-status={save.status} role="status" title={save.message}>
            <span className={styles.dot} aria-hidden="true" />
            {saveLabel}
          </span>
        )}
      </div>

      <div className={styles.formats} role="group" aria-label="Frame shape">
        {PROJECT_FORMATS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={f.width === width && f.height === height}
            title={f.description}
            onClick={() => chooseFormat(f)}
          >
            {f.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={styles.formatCycle}
        aria-label={`Frame shape ${current >= 0 ? PROJECT_FORMATS[current].label : ''}. Switch to ${next.label}`}
        onClick={() => chooseFormat(next)}
      >
        {current >= 0 ? PROJECT_FORMATS[current].label : 'Shape'}
      </button>

      <div className={styles.actions}>
        <div className={styles.panels} role="group" aria-label="Side panels">
          <Button
            variant="ghost"
            icon="panelLeft"
            className={styles.panelToggle}
            aria-label="Library"
            aria-pressed={libraryOpen}
            shortcut={chord('view.toggleLibrary')}
            title={libraryOpen ? 'Hide the library' : 'Show the library'}
            onClick={onToggleLibrary}
          />
          <Button
            variant="ghost"
            icon="panelRight"
            className={styles.panelToggle}
            aria-label="Inspector"
            aria-pressed={inspectorOpen}
            shortcut={chord('view.toggleInspector')}
            title={inspectorOpen ? 'Hide the inspector' : 'Show the inspector'}
            onClick={onToggleInspector}
          />
        </div>
        <Button
          variant="ghost"
          icon="newFile"
          className={styles.optional}
          aria-label="New project"
          title="New project (the current one is replaced; undo can't bring it back)"
          onClick={onNewProject}
        />
        <Button variant="ghost" icon="undo" className={styles.optional} aria-label="Undo" shortcut={chord('edit.undo')} disabled={!canUndo} onClick={undo} />
        <Button variant="ghost" icon="redo" className={styles.optional} aria-label="Redo" shortcut={chord('edit.redo')} disabled={!canRedo} onClick={redo} />
        <Button
          variant="ghost"
          icon="keyboard"
          className={`${styles.optional} ${styles.keyboard}`}
          aria-label="Keyboard shortcuts"
          shortcut={chord('help.shortcuts')}
          onClick={onOpenShortcuts}
        />
        <Button
          variant="ghost"
          icon={theme === 'dark' ? 'sun' : 'moon'}
          className={styles.optional}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={onToggleTheme}
        />
        <Button variant="primary" icon="export" className={styles.export} onClick={onExport}>
          Export
        </Button>
      </div>
    </header>
  );
}
