import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Icon, type IconName } from './Icon';
import styles from './Button.module.css';

type Variant = 'primary' | 'secondary' | 'ghost' | 'pill';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  icon?: IconName;
  /** Shortcut shown in the tooltip, already formatted ("⌘Z"). */
  shortcut?: string;
  children?: ReactNode;
}

/**
 * Text button, or icon-only button when it has no children. Icon-only buttons must get
 * an aria-label; it doubles as the tooltip together with the shortcut.
 */
export function Button({ variant = 'secondary', icon, shortcut, children, className, title, ...rest }: ButtonProps) {
  const iconOnly = !children;
  const label = rest['aria-label'];
  const tooltip = title ?? (label && shortcut ? `${label} (${shortcut})` : label);
  return (
    <button
      type="button"
      className={[styles.button, styles[variant], iconOnly ? styles.iconOnly : '', className].filter(Boolean).join(' ')}
      title={tooltip}
      {...rest}
    >
      {icon && <Icon name={icon} />}
      {children && <span>{children}</span>}
    </button>
  );
}
