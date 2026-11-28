import { Icon } from '../../ui/Icon';
import styles from './ToolRail.module.css';
import { TOOLS, type ToolId } from './tools';

/**
 * The labelled tool rail. On desktop it sits on the left and switches the library panel;
 * on phones it floats over the video as round buttons that open the panel as a sheet.
 */
export function ToolRail({ tool, onSelect }: { tool: ToolId; onSelect: (tool: ToolId) => void }) {
  return (
    <nav className={styles.rail} aria-label="Tools">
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
