import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { cleanTitle, TITLE_MAX, titleProblem, UNTITLED } from '../../model/projectTitle';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import styles from './ProjectTitleDialog.module.css';

export type TitleMode = 'required' | 'new' | 'rename';

const TEXT: Record<TitleMode, { title: string; intro: string; action: string }> = {
  required: {
    title: 'Name your project',
    intro: 'Every project needs a title. It names your saved work and the video you export.',
    action: 'Start editing',
  },
  new: {
    title: 'New project',
    intro: 'Give it a title to start. The project open now is replaced, and undo can’t bring it back.',
    action: 'Create project',
  },
  rename: { title: 'Rename project', intro: 'The title also names the video you export.', action: 'Rename' },
};

/**
 * Asks for the project's title. In "required" mode it can't be dismissed: the editor waits
 * until the project has a real title.
 */
export function ProjectTitleDialog({
  mode,
  current,
  onSubmit,
  onClose,
}: {
  mode: TitleMode | null;
  current: string;
  onSubmit: (title: string) => void;
  onClose: () => void;
}) {
  const text = TEXT[mode ?? 'required'];
  return (
    <Dialog open={mode !== null} title={text.title} onClose={onClose} dismissible={mode !== 'required'}>
      {/* A new form each time it opens, so it starts from the right value. */}
      {mode && <TitleForm key={mode} mode={mode} initial={mode === 'rename' && current !== UNTITLED ? current : ''} onSubmit={onSubmit} onClose={onClose} />}
    </Dialog>
  );
}

function TitleForm({ mode, initial, onSubmit, onClose }: { mode: TitleMode; initial: string; onSubmit: (title: string) => void; onClose: () => void }) {
  const [value, setValue] = useState(initial);
  const [touched, setTouched] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const ids = useId();
  const text = TEXT[mode];

  useEffect(() => {
    // After the native dialog has opened and taken focus.
    const timer = setTimeout(() => {
      input.current?.focus();
      input.current?.select();
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const problem = titleProblem(value);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (problem) {
      input.current?.focus();
      return;
    }
    onSubmit(cleanTitle(value));
  };

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <p className={`type-body ${styles.intro}`}>{text.intro}</p>
      <label className={styles.field} htmlFor={`${ids}-title`}>
        <span className="type-label">
          Project title <span className={styles.required}>(required)</span>
        </span>
        <input
          ref={input}
          id={`${ids}-title`}
          className={`${styles.input} type-body`}
          dir="auto"
          value={value}
          maxLength={TITLE_MAX}
          required
          aria-required="true"
          aria-invalid={touched && !!problem}
          aria-describedby={touched && problem ? `${ids}-error` : `${ids}-hint`}
          placeholder="Ramadan recipe Reel"
          autoComplete="off"
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      {touched && problem ? (
        <p id={`${ids}-error`} className={`type-caption ${styles.error}`} role="alert">
          {problem}
        </p>
      ) : (
        <p id={`${ids}-hint`} className={`type-caption ${styles.hint}`}>
          Up to {TITLE_MAX} characters, in any language.
        </p>
      )}
      <div className={styles.actions}>
        {mode !== 'required' && (
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
        )}
        <Button variant="primary" type="submit">
          {text.action}
        </Button>
      </div>
    </form>
  );
}
