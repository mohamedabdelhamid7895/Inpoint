import { newProject, useSaveStatus } from '../../persistence/session';
import { useShortcutLabel } from '../../shortcuts/keymapStore';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import styles from './TopBar.module.css';

interface TopBarProps {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onOpenShortcuts: () => void;
  onExport: () => void;
}

export function TopBar({ theme, onToggleTheme, onOpenShortcuts, onExport }: TopBarProps) {
  const name = useEditor((s) => s.project.name);
  const canUndo = useEditor((s) => s.history.past.length > 0);
  const canRedo = useEditor((s) => s.history.future.length > 0);
  const undo = useEditor((s) => s.undo);
  const redo = useEditor((s) => s.redo);
  const save = useSaveStatus();
  const saveLabel = { idle: '', saving: 'Saving…', saved: 'Saved in this browser', error: 'Not saved' }[save.status];
  const chord = useShortcutLabel();

  return (
    <header className={styles.bar}>
      <div className={styles.brand}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <rect width="20" height="20" rx="4" fill="var(--brand)" />
          <path d="M8 5H6v10h2M12 5v10" stroke="var(--on-brand)" strokeWidth="2" fill="none" />
        </svg>
        <h1 className={`type-heading ${styles.title}`}>Inpoint</h1>
        <span className={`${styles.divider} type-body`} aria-hidden="true">
          /
        </span>
        <span className={`type-body ${styles.name}`}>{name}</span>
        {saveLabel && (
          <span
            className={`type-caption ${styles.save}`}
            data-status={save.status}
            role="status"
            title={save.message}
          >
            {saveLabel}
          </span>
        )}
      </div>

      <div className={styles.actions}>
        <Button
          variant="ghost"
          icon="newFile"
          aria-label="New project"
          title="New project (the current one is replaced; undo can't bring it back)"
          onClick={() => void newProject()}
        />
        <Button variant="ghost" icon="undo" aria-label="Undo" shortcut={chord('edit.undo')} disabled={!canUndo} onClick={undo} />
        <Button variant="ghost" icon="redo" aria-label="Redo" shortcut={chord('edit.redo')} disabled={!canRedo} onClick={redo} />
        <Button
          variant="ghost"
          icon="keyboard"
          className={styles.keyboard}
          aria-label="Keyboard shortcuts"
          shortcut={chord('help.shortcuts')}
          onClick={onOpenShortcuts}
        />
        <Button
          variant="ghost"
          icon={theme === 'dark' ? 'sun' : 'moon'}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={onToggleTheme}
        />
        <Button variant="primary" icon="export" onClick={onExport}>
          Export
        </Button>
      </div>
    </header>
  );
}
