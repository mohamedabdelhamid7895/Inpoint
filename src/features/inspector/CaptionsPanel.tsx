import { useRef, useState } from 'react';
import { setTranscript } from '../../commands/clipCommands';
import { TRANSCRIBE_LANGUAGES, transcribeClip, type TranscribeProgress } from '../../captions/transcribe';
import type { Clip, Transcript } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import styles from './Inspector.module.css';

const SOURCE_NOTE: Record<Transcript['source'], string> = {
  script: 'From the voiceover’s script, timed to the voice.',
  typed: 'Typed here, timed to the voice.',
  ai: 'Transcribed by AI, timed word by word.',
};

function progressText(p: TranscribeProgress | null): string {
  if (!p) return 'Starting…';
  if (p.stage === 'listening') return 'Listening…';
  const pct = p.total ? Math.round((p.loaded / p.total) * 100) : 0;
  return `Downloading the speech model (first time only)… ${pct}%`;
}

/** What is said in a clip: typed, from the voiceover's script, or transcribed by AI. */
export function CaptionsPanel({ clip }: { clip: Clip }) {
  const [language, setLanguage] = useState('auto');
  const [working, setWorking] = useState<TranscribeProgress | null | false>(false);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  const typing = useRef(0);
  const transcript = clip.transcript;

  const update = (next: Transcript | null, merge?: string) => {
    const { project, dispatch } = useEditor.getState();
    const command = setTranscript(project, clip.id, next, merge);
    if (command) dispatch(command);
  };

  const transcribe = async () => {
    const controller = new AbortController();
    abort.current = controller;
    setError('');
    setWorking(null);
    try {
      const { project } = useEditor.getState();
      const result = await transcribeClip(project, clip, language, (p) => setWorking(p), controller.signal);
      // Keep earlier words outside the transcribed part? The clip's part is all that's shown.
      update({ text: result.text, source: 'ai', words: result.words });
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(e instanceof Error ? e.message : 'Transcription failed.');
    } finally {
      setWorking(false);
      abort.current = null;
    }
  };

  return (
    <div className={styles.panel}>
      <h3 className="type-label">Captions</h3>
      <label className={styles.field}>
        <span className="type-label">What is said</span>
        <textarea
            dir="auto"
          className={`${styles.textarea} type-body`}
          rows={4}
          value={transcript?.text ?? ''}
          placeholder="Type the words, or transcribe them with AI"
          onFocus={() => (typing.current += 1)}
          onChange={(e) =>
            // Typing replaces AI timings: words are timed to the voice again.
            update(e.target.value ? { text: e.target.value, source: transcript?.source === 'script' ? 'script' : 'typed' } : null, `transcript-${clip.id}-${typing.current}`)
          }
        />
      </label>
      {transcript && <p className={`type-caption ${styles.muted}`}>{SOURCE_NOTE[transcript.source]}</p>}
      <div className={styles.row}>
        <label className={styles.field} style={{ flex: 1 }}>
          <span className="type-label">Language</span>
          <select className={`${styles.input} type-body`} value={language} disabled={working !== false} onChange={(e) => setLanguage(e.target.value)}>
            {TRANSCRIBE_LANGUAGES.map((l) => (
              <option key={l.value} value={l.value}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {working === false ? (
        <Button icon="mic" onClick={() => void transcribe()}>
          Transcribe with AI
        </Button>
      ) : (
        <div className={styles.row}>
          <p className={`type-caption ${styles.muted}`} role="status" style={{ flex: 1 }}>
            {progressText(working)}
          </p>
          <Button variant="ghost" onClick={() => abort.current?.abort()}>
            Cancel
          </Button>
        </div>
      )}
      <p className={`type-caption ${styles.muted}`}>Runs in your browser with Whisper: free and private. The model (about 80 MB) downloads once.</p>
      {error && (
        <p className={`type-body ${styles.notice}`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
