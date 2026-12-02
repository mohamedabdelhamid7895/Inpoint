import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from './Button';
import styles from './Dialog.module.css';

interface DialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Buttons along the bottom edge. */
  footer?: ReactNode;
  /** Escape normally closes; turn that off while something inside uses Escape. */
  closeOnEscape?: boolean;
  wide?: boolean;
  /** False for a step that must be finished (no ×, Escape or backdrop click closes it). */
  dismissible?: boolean;
}

/**
 * A modal built on the native <dialog> element, which gives focus trapping, the
 * backdrop and an accessible name for free.
 */
export function Dialog({ open, title, onClose, children, footer, closeOnEscape = true, wide, dismissible = true }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = `dialog-${title.toLowerCase().replace(/\W+/g, '-')}`;

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      data-wide={wide || undefined}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        if (closeOnEscape && dismissible) onClose();
      }}
      onClick={(e) => {
        // A click on the backdrop lands on the dialog element itself.
        if (e.target === e.currentTarget && dismissible) onClose();
      }}
    >
      <div className={styles.frame}>
        <header className={styles.header}>
          <h2 id={titleId} className="type-title">
            {title}
          </h2>
          {dismissible && (
            <Button variant="ghost" aria-label="Close" onClick={onClose}>
              ×
            </Button>
          )}
        </header>
        <div className={styles.body}>{children}</div>
        {footer && <footer className={styles.footer}>{footer}</footer>}
      </div>
    </dialog>
  );
}
