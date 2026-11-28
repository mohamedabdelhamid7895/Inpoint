import { useState, type KeyboardEvent } from 'react';
import {
  ACTION_GROUPS,
  ACTIONS,
  actionForChord,
  eventToChord,
  formatChord,
  isMacPlatform,
  isReservedChord,
  KEYMAPS,
  type ActionId,
  type KeymapId,
} from '../../shortcuts/keymap';
import { useKeymap } from '../../shortcuts/keymapStore';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import styles from './ShortcutsDialog.module.css';

type Recording =
  | { action: ActionId; state: 'listening' }
  | { action: ActionId; state: 'conflict'; chord: string; owner: ActionId }
  | { action: ActionId; state: 'reserved'; chord: string };

/**
 * Lists every shortcut, switches between the Inpoint, Premiere Pro and Final Cut Pro
 * keymaps in one step, and rebinds any action by pressing the new keys.
 */
export function ShortcutsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { base, keymap, switchBase, rebind, resetAction, resetAll } = useKeymap();
  const [recording, setRecording] = useState<Recording | null>(null);
  const [query, setQuery] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const isMac = isMacPlatform();
  const fmt = (chord: string) => formatChord(chord, isMac);
  const original = KEYMAPS[base].bindings;

  const assign = (action: ActionId, chord: string) => {
    rebind(action, chord);
    setRecording(null);
    setAnnouncement(`${ACTIONS[action].label}: ${fmt(chord)}`);
  };

  const onRecordKey = (event: KeyboardEvent) => {
    if (!recording || recording.state !== 'listening') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'Escape') return setRecording(null);
    const chord = eventToChord(event.nativeEvent, isMac);
    if (!chord) return;
    if (isReservedChord(chord)) return setRecording({ action: recording.action, state: 'reserved', chord });
    const owner = actionForChord(keymap, chord, recording.action);
    if (owner) return setRecording({ action: recording.action, state: 'conflict', chord, owner });
    assign(recording.action, chord);
  };

  const q = query.trim().toLowerCase();
  const matches = (action: ActionId) =>
    !q || ACTIONS[action].label.toLowerCase().includes(q) || keymap.bindings[action].some((c) => fmt(c).toLowerCase().includes(q));

  return (
    <Dialog
      open={open}
      title="Keyboard shortcuts"
      wide
      closeOnEscape={recording?.state !== 'listening'}
      onClose={() => {
        setRecording(null);
        onClose();
      }}
      footer={
        <>
          <Button variant="ghost" onClick={resetAll}>
            Reset all to {KEYMAPS[base].name}
          </Button>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </>
      }
    >
      <div className={styles.toolbar}>
        <label className={styles.field}>
          <span className="type-label">Keymap</span>
          <select
            className={`${styles.select} type-body`}
            value={base}
            onChange={(e) => {
              switchBase(e.target.value as KeymapId);
              setAnnouncement(`Switched to the ${KEYMAPS[e.target.value as KeymapId].name} keymap`);
            }}
          >
            {(Object.keys(KEYMAPS) as KeymapId[]).map((id) => (
              <option key={id} value={id}>
                {KEYMAPS[id].name}
              </option>
            ))}
          </select>
        </label>
        <label className={styles.field}>
          <span className="type-label">Search</span>
          <input
            type="search"
            className={`${styles.select} type-body`}
            placeholder="Action or key"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      <p className={`type-caption ${styles.hint}`}>
        Switching keymap replaces your changes. Shortcuts that browsers keep for themselves (like {fmt('Mod+T')}) can't be
        used.
      </p>
      <p role="status" className={styles.srOnly}>
        {announcement}
      </p>

      {ACTION_GROUPS.map((group) => {
        const actions = group.actions.filter(matches);
        if (actions.length === 0) return null;
        return (
          <section key={group.title} className={styles.group} aria-label={group.title}>
            <h3 className="type-label">{group.title}</h3>
            <ul className={styles.list}>
              {actions.map((action) => {
                const chords = keymap.bindings[action];
                const changed = JSON.stringify(chords) !== JSON.stringify(original[action]);
                const active = recording?.action === action ? recording : null;
                return (
                  <li key={action} className={styles.row} data-active={active ? true : undefined}>
                    <span className="type-body">{ACTIONS[action].label}</span>
                    <span className={styles.keys}>
                      {active?.state === 'listening' ? (
                        <span className={`type-caption ${styles.listening}`}>Press the new keys… (Esc to cancel)</span>
                      ) : chords.length ? (
                        chords.map((c) => (
                          <kbd key={c} className={`${styles.kbd} type-timecode`}>
                            {fmt(c)}
                          </kbd>
                        ))
                      ) : (
                        <span className={`type-caption ${styles.muted}`}>Not set</span>
                      )}
                    </span>
                    <span className={styles.actions}>
                      {active?.state === 'listening' ? (
                        <button
                          type="button"
                          className={`${styles.chip} type-caption`}
                          autoFocus
                          onKeyDown={onRecordKey}
                          onBlur={() => setRecording(null)}
                          aria-label={`Recording a shortcut for ${ACTIONS[action].label}. Press the keys, or Escape to cancel.`}
                        >
                          Recording
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`${styles.chip} type-caption`}
                          onClick={() => setRecording({ action, state: 'listening' })}
                          aria-label={`Change shortcut for ${ACTIONS[action].label}`}
                        >
                          Change
                        </button>
                      )}
                      {changed && !active && (
                        <button
                          type="button"
                          className={`${styles.chip} type-caption`}
                          onClick={() => resetAction(action)}
                          aria-label={`Reset shortcut for ${ACTIONS[action].label}`}
                        >
                          Reset
                        </button>
                      )}
                    </span>
                    {active?.state === 'conflict' && (
                      <div className={`${styles.notice} type-caption`} role="alert">
                        {fmt(active.chord)} is used by “{ACTIONS[active.owner].label}”.
                        <button type="button" className={styles.chip} onClick={() => assign(action, active.chord)}>
                          Use it here
                        </button>
                        <button type="button" className={styles.chip} onClick={() => setRecording(null)}>
                          Cancel
                        </button>
                      </div>
                    )}
                    {active?.state === 'reserved' && (
                      <div className={`${styles.notice} type-caption`} role="alert">
                        The browser keeps {fmt(active.chord)} for itself. Try another combination.
                        <button type="button" className={styles.chip} onClick={() => setRecording({ action, state: 'listening' })}>
                          Try again
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </Dialog>
  );
}
