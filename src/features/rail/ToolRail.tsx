import { Icon } from '../../ui/Icon';
import styles from './ToolRail.module.css';
import { TOOLS, type ToolId } from './tools';

/**
 * The labelled tool rail. On desktop it sits on the left and switches the library panel;
 * on phones it floats over the video as round buttons that open the panel as a sheet.
 */
/** `open`: a library sheet is showing. Phones only light the chosen tool while it is. */
export function ToolRail({ tool, open = true, onSelect }: { tool: ToolId; open?: boolean; onSelect: (tool: ToolId) => void }) {
  return (
    <nav className={styles.rail} aria-label="Tools" data-open={open || undefined}>
      {TOOLS.map((t) => (
        <button
          key={t.id}
          type="button"
          className={styles.tool}
          aria-pressed={tool === t.id}
          title={t.hint}
          onClick={() => onSelect(t.id)}
        >
          <span className={styles.icon}>
            <Icon name={t.icon} width={20} height={20} />
          </span>
          <span className={styles.label}>{t.label}</span>
        </button>
      ))}
    </nav>
  );
}
