import { useRef, useState } from 'react';
import { setTranscript } from '../../commands/clipCommands';
import { transcribeClip } from '../../captions/transcribe';
import { loadEnvelope } from '../../engine/lipSync';
import type { Clip } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { createId } from '../../utils/id';
import styles from '../inspector/Inspector.module.css';
import { DEFAULT_REEL, makeReel, type ReelOptions } from './makeReel';

/** "Make it a Reel": one button that turns a talking clip into a vertical, captioned short. */
export function ReelSection({ clip }: { clip: Clip }) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<ReelOptions>(DEFAULT_REEL);
  const [transcribe, setTranscribe] = useState(true);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string[] | null>(null);
  const abort = useRef<AbortController | null>(null);
  const hasWords = Boolean(clip.transcript?.text.trim());

  const close = () => {
    abort.current?.abort();
    setOpen(false);
    setDone(null);
    setStatus('');
  };

  const run = async () => {
    setBusy(true);
    setStatus('Listening to the clip…');
    const controller = new AbortController();
    abort.current = controller;
    try {
      const fps = useEditor.getState().project.fps;
      const envelope = clip.assetId ? await loadEnvelope(clip.assetId, fps) : null;
      if (options.captions && !hasWords && transcribe) {
        // Captions need words: write them down first, with Whisper in the browser.
        const result = await transcribeClip(useEditor.getState().project, clip, 'auto', (p) => setStatus(p.stage === 'listening' ? 'Writing down what is said…' : `Downloading the speech model (first time only)… ${p.total ? Math.round((p.loaded / p.total) * 100) : 0}%`), controller.signal);
        const { project, dispatch } = useEditor.getState();
        const command = setTranscript(project, clip.id, { text: result.text, source: 'ai', words: result.words });
        if (command) dispatch(command);
      }
      const { project, dispatch } = useEditor.getState();
      const { command, steps } = makeReel(project, clip.id, envelope, options, () => createId('clip'));
      if (command) dispatch(command);
      setDone(steps.length ? steps : ['nothing needed changing']);
      setStatus('');
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setStatus(e instanceof Error ? e.message : 'Something went wrong.');
      else setStatus('');
    } finally {
      setBusy(false);
      abort.current = null;
    }
  };

  const toggle = (key: keyof ReelOptions, label: string, hint: string) => (
    <label className={styles.switchRow}>
      <span className="type-body">
        {label}
        <span className={`type-caption ${styles.muted}`}>{hint}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        className={styles.switch}
        checked={Boolean(options[key])}
        onChange={(e) => setOptions({ ...options, [key]: key === 'pauses' ? (e.target.checked ? 0.5 : 0) : e.target.checked })}
      />
    </label>
  );

  return (
    <div className={styles.panel}>
      <h3 className="type-label">Make it a Reel</h3>
      <p className={`type-caption ${styles.muted}`}>Turns someone talking into a vertical short: pauses cut, the frame filled, captions on, music under the voice.</p>
      <Button variant="primary" icon="video" onClick={() => setOpen(true)}>
        Make it a Reel
      </Button>

      <Dialog
        open={open}
        title="Make it a Reel"
        onClose={close}
        footer={
          done ? (
            <Button variant="primary" onClick={close}>
              Done
            </Button>
          ) : (
            <>
              <Button variant="ghost" onClick={close}>
                Cancel
              </Button>
              <Button variant="primary" icon="video" disabled={busy} onClick={() => void run()}>
                {busy ? 'Working…' : 'Make it a Reel'}
              </Button>
            </>
          )
        }
      >
        {done ? (
          <div className={styles.controls} role="status">
            <p className="type-body">Your Reel is ready. Inpoint {done.join(', ')}.</p>
            <p className={`type-caption ${styles.muted}`}>Press Undo once to put everything back.</p>
          </div>
        ) : (
          <div className={styles.controls}>
            {toggle('vertical', 'Vertical, filling the frame', '9:16 for TikTok, Reels and Shorts, zoomed so there are no black bars.')}
            {toggle('pauses', 'Cut the pauses', 'Silences longer than half a second go, like jump cuts.')}
            {toggle('punchIn', 'Punch in on every other cut', 'A closer shot after each cut, so the cuts look on purpose.')}
            {toggle('captions', 'Captions', 'Bold words at the bottom, the spoken word highlighted.')}
            {options.captions && !hasWords && (
              <label className={styles.switchRow}>
                <span className="type-body">
                  Write down what is said with AI
                  <span className={`type-caption ${styles.muted}`}>Whisper runs in your browser; the model (about 80 MB) downloads once. Off: type the words in Captions later.</span>
                </span>
                <input type="checkbox" role="switch" className={styles.switch} checked={transcribe} onChange={(e) => setTranscribe(e.target.checked)} />
              </label>
            )}
            {toggle('duckMusic', 'Music under the voice', 'Other sound clips get quieter while this person talks, and end when they stop.')}
            <p className={`type-caption ${styles.notice}`} role="status">
              {status}
            </p>
          </div>
        )}
      </Dialog>
    </div>
  );
}
