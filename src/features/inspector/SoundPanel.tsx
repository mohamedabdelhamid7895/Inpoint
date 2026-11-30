import { useRef, useState } from 'react';
import { removePauses, setClipAudio } from '../../commands/clipCommands';
import { clipAudio } from '../../engine/audioMix';
import { loadEnvelope } from '../../engine/lipSync';
import { speechRanges } from '../../engine/pauses';
import { clipDuration, type Clip, type ClipAudio } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import { createId } from '../../utils/id';
import styles from './Inspector.module.css';

const PAUSES = [
  { seconds: 0.3, label: 'Short (0.3 s)' },
  { seconds: 0.5, label: 'Medium (0.5 s)' },
  { seconds: 1, label: 'Long (1 s)' },
];

const percent = (v: number) => `${Math.round(v * 100)}%`;
const seconds = (frames: number, fps: number) => `${(frames / fps).toFixed(1)} s`;

/** A clip's sound: volume, mute, fades, ducking under voices, and cutting out pauses. */
export function SoundPanel({ clip }: { clip: Clip }) {
  const fps = useEditor((s) => s.project.fps);
  const audio = clipAudio(clip);
  const session = useRef(0);
  const [pause, setPause] = useState(0.5);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const maxFade = Math.min(5 * fps, Math.floor(clipDuration(clip) / 2));

  const change = (patch: Partial<ClipAudio>, merge?: string) => {
    const { project, dispatch } = useEditor.getState();
    const command = setClipAudio(project, clip.id, patch, merge ? `${merge}-${clip.id}-${session.current}` : undefined);
    if (command) dispatch(command);
  };

  const cutPauses = async () => {
    setBusy(true);
    setNotice('');
    const envelope = await loadEnvelope(clip.assetId!, fps);
    setBusy(false);
    if (!envelope) {
      setNotice('This clip has no sound to listen to.');
      return;
    }
    const { project, dispatch } = useEditor.getState();
    const current = project.clips[clip.id];
    if (!current) return;
    const keep = speechRanges(envelope, current.inPoint, current.outPoint, { minPause: Math.round(pause * fps), pad: Math.round(0.12 * fps) });
    const cuts = Math.max(0, keep.length - 1) + (keep[0]?.from > current.inPoint ? 1 : 0) + (keep.at(-1)!.to < current.outPoint ? 1 : 0);
    const command = removePauses(project, clip.id, keep, () => createId('clip'));
    if (!command) {
      setNotice(keep.length ? 'No pauses that long. Try a shorter setting.' : 'This clip is all silence.');
      return;
    }
    const removed = clipDuration(current) - keep.reduce((sum, r) => sum + r.to - r.from, 0);
    dispatch(command);
    setNotice(`Removed ${cuts} ${cuts === 1 ? 'pause' : 'pauses'}, ${seconds(removed, fps)} shorter. Undo brings them back.`);
  };

  return (
    <div className={styles.panel}>
      <h3 className="type-label">Sound</h3>
      <div className={styles.controls}>
        <label className={styles.field}>
          <span className="type-label">
            Volume <span className={styles.value}>{audio.muted ? 'Muted' : percent(audio.volume)}</span>
          </span>
          <input
            type="range"
            className={styles.range}
            min={0}
            max={2}
            step={0.05}
            value={audio.volume}
            disabled={audio.muted}
            title="Double-click for 100%"
            onPointerDown={() => (session.current += 1)}
            onFocus={() => (session.current += 1)}
            onDoubleClick={() => change({ volume: 1 })}
            onChange={(e) => change({ volume: Number(e.target.value) }, 'volume')}
          />
        </label>
        <label className={styles.switchRow}>
          <span className="type-body">Mute</span>
          <input type="checkbox" role="switch" className={styles.switch} checked={audio.muted} onChange={(e) => change({ muted: e.target.checked })} />
        </label>
        {(['fadeIn', 'fadeOut'] as const).map((key) => (
          <label key={key} className={styles.field}>
            <span className="type-label">
              {key === 'fadeIn' ? 'Fade in' : 'Fade out'} <span className={styles.value}>{audio[key] ? seconds(audio[key], fps) : 'Off'}</span>
            </span>
            <input
              type="range"
              className={styles.range}
              min={0}
              max={maxFade}
              step={Math.max(1, Math.round(fps / 10))}
              value={Math.min(audio[key], maxFade)}
              onPointerDown={() => (session.current += 1)}
              onFocus={() => (session.current += 1)}
              onChange={(e) => change({ [key]: Number(e.target.value) }, key)}
            />
          </label>
        ))}
        <label className={styles.switchRow}>
          <span className="type-body">
            Lower under voices
            <span className={`type-caption ${styles.muted}`}>For background music: it gets quieter while someone talks.</span>
          </span>
          <input type="checkbox" role="switch" className={styles.switch} checked={audio.duck} onChange={(e) => change({ duck: e.target.checked })} />
        </label>
      </div>

      <h3 className="type-label">Remove pauses</h3>
      <p className={`type-caption ${styles.muted}`}>Cuts the silences out of someone talking, like a jump cut. Later clips on this track move up.</p>
      <div className={styles.row}>
        <label className={styles.field} style={{ flex: 1 }}>
          <span className="type-label">Cut pauses longer than</span>
          <select className={`${styles.input} type-body`} value={pause} onChange={(e) => setPause(Number(e.target.value))}>
            {PAUSES.map((p) => (
              <option key={p.seconds} value={p.seconds}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <Button icon="split" disabled={busy} onClick={() => void cutPauses()}>
          {busy ? 'Listening…' : 'Remove pauses'}
        </Button>
      </div>
      <p role="status" className={`type-caption ${styles.notice}`}>
        {notice}
      </p>
    </div>
  );
}
