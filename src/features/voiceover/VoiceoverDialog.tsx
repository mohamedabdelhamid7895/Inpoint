import { useEffect, useRef, useState } from 'react';
import { importFiles } from '../../media/importMedia';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import {
  ELEVENLABS_DEFAULT_VOICE,
  elevenLabsSpeak,
  elevenLabsVoices,
  KOKORO_VOICES,
  kokoroSpeak,
  loadSavedKey,
  saveKey,
  type Progress,
} from '../../voiceover/providers';
import { setTranscript } from '../../commands/clipCommands';
import { placeAssetAtPlayhead } from '../library/libraryActions';
import styles from './VoiceoverDialog.module.css';

type Provider = 'kokoro' | 'elevenlabs';

type Status =
  | { state: 'idle' }
  | { state: 'working'; progress: Progress | null }
  | { state: 'ready'; file: File; url: string }
  | { state: 'error'; message: string };

const mb = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;

function progressText(progress: Progress | null, provider: Provider): string {
  if (!progress) return provider === 'kokoro' ? 'Starting the speech model…' : 'Asking ElevenLabs…';
  if (progress.stage === 'download') {
    return progress.total ? `Downloading the voice model (once): ${mb(progress.loaded)} of ${mb(progress.total)}` : 'Downloading the voice model…';
  }
  return progress.total > 1 ? `Speaking part ${progress.done + 1} of ${progress.total}…` : 'Speaking…';
}

/**
 * Turns typed text into a voiceover clip: free and private with Kokoro running in the
 * browser, or with ElevenLabs voices using your own API key. The result is previewed,
 * then added at the playhead on a free audio track.
 */
export function VoiceoverDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [text, setText] = useState('');
  const [provider, setProvider] = useState<Provider>('kokoro');
  const [kokoroVoice, setKokoroVoice] = useState<string>(KOKORO_VOICES[0].id);
  const [apiKey, setApiKey] = useState(loadSavedKey);
  const [rememberKey, setRememberKey] = useState(() => loadSavedKey() !== '');
  const [voices, setVoices] = useState([ELEVENLABS_DEFAULT_VOICE]);
  const [voiceId, setVoiceId] = useState(ELEVENLABS_DEFAULT_VOICE.id);
  const [status, setStatus] = useState<Status>({ state: 'idle' });
  const [voicesNote, setVoicesNote] = useState('');
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    if (status.state !== 'ready') return;
    const { url } = status;
    return () => URL.revokeObjectURL(url);
  }, [status]);

  const generate = async () => {
    const controller = new AbortController();
    abort.current = controller;
    setStatus({ state: 'working', progress: null });
    try {
      if (provider === 'elevenlabs') saveKey(rememberKey ? apiKey.trim() : null);
      const file =
        provider === 'kokoro'
          ? await kokoroSpeak(text, kokoroVoice, (progress) => setStatus({ state: 'working', progress }), controller.signal)
          : await elevenLabsSpeak(text, voiceId, apiKey, controller.signal);
      setStatus({ state: 'ready', file, url: URL.createObjectURL(file) });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') setStatus({ state: 'idle' });
      else if (error instanceof TypeError && provider === 'elevenlabs') setStatus({ state: 'error', message: 'Couldn’t reach ElevenLabs. Check your connection and try again.' });
      else setStatus({ state: 'error', message: error instanceof Error ? error.message : 'Something went wrong.' });
    } finally {
      abort.current = null;
    }
  };

  const chooseProvider = (next: Provider) => {
    setProvider(next);
    if (status.state === 'error') setStatus({ state: 'idle' });
  };

  const loadVoices = async () => {
    setVoicesNote('Loading voices…');
    try {
      const list = await elevenLabsVoices(apiKey.trim());
      if (list.length) {
        setVoices(list);
        if (!list.some((v) => v.id === voiceId)) setVoiceId(list[0].id);
      }
      setVoicesNote(`${list.length} voices on your account.`);
    } catch (error) {
      setVoicesNote(error instanceof Error ? error.message : 'Couldn’t load voices.');
    }
  };

  const addToTimeline = async () => {
    if (status.state !== 'ready') return;
    const { project, addAssets } = useEditor.getState();
    setStatus({ state: 'working', progress: null });
    const result = await importFiles([status.file], project.fps);
    addAssets(result.assets);
    const asset = result.assets[0];
    if (!asset || !placeAssetAtPlayhead(asset.id)) {
      setStatus({ state: 'error', message: result.errors[0] ?? 'The voiceover couldn’t be added to the timeline.' });
      return;
    }
    // The script becomes the captions, timed to the voice.
    const placed = Object.values(useEditor.getState().project.clips).find((c) => c.assetId === asset.id);
    const captions = placed && setTranscript(useEditor.getState().project, placed.id, { text: text.trim(), source: 'script' });
    if (captions) useEditor.getState().dispatch(captions);
    setText('');
    setStatus({ state: 'idle' });
    onClose();
  };

  const close = () => {
    abort.current?.abort();
    onClose();
  };

  const working = status.state === 'working';
  const canGenerate = text.trim().length > 0 && (provider === 'kokoro' || apiKey.trim().length > 0);

  return (
    <Dialog
      open={open}
      title="AI voiceover"
      onClose={close}
      footer={
        working ? (
          <Button onClick={() => abort.current?.abort()}>Cancel</Button>
        ) : status.state === 'ready' ? (
          <>
            <Button variant="ghost" onClick={() => setStatus({ state: 'idle' })}>
              Try again
            </Button>
            <Button variant="primary" onClick={() => void addToTimeline()}>
              Add to timeline
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button variant="primary" icon="mic" disabled={!canGenerate} onClick={() => void generate()}>
              Generate voiceover
            </Button>
          </>
        )
      }
    >
      <div className={styles.form}>
        <label className={styles.field}>
          <span className="type-label">Script</span>
          <textarea
            className={`${styles.textarea} type-body`}
            rows={5}
            value={text}
            disabled={working}
            placeholder="Type what the voice should say"
            onChange={(e) => setText(e.target.value)}
          />
        </label>

        <fieldset className={styles.field} disabled={working}>
          <legend className="type-label">Voice engine</legend>
          <div className={styles.segmented}>
            <button type="button" aria-pressed={provider === 'kokoro'} onClick={() => chooseProvider('kokoro')}>
              In your browser (free)
            </button>
            <button type="button" aria-pressed={provider === 'elevenlabs'} onClick={() => chooseProvider('elevenlabs')}>
              ElevenLabs (your key)
            </button>
          </div>
        </fieldset>

        {provider === 'kokoro' ? (
          <>
            <label className={styles.field}>
              <span className="type-label">Voice</span>
              <select className={`${styles.input} type-body`} value={kokoroVoice} disabled={working} onChange={(e) => setKokoroVoice(e.target.value)}>
                {KOKORO_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </label>
            <p className={`type-caption ${styles.muted}`}>
              Runs the open-source Kokoro model on your device, so the text never leaves it. English only. The first time, the
              model (about 90 MB) downloads once and is cached.
            </p>
          </>
        ) : (
          <>
            <label className={styles.field}>
              <span className="type-label">ElevenLabs API key</span>
              <input
                className={`${styles.input} type-body`}
                type="password"
                autoComplete="off"
                value={apiKey}
                disabled={working}
                placeholder="Paste your key"
                onChange={(e) => setApiKey(e.target.value)}
              />
            </label>
            <label className={styles.check}>
              <input type="checkbox" checked={rememberKey} onChange={(e) => setRememberKey(e.target.checked)} />
              <span className="type-body">Remember the key in this browser</span>
            </label>
            <div className={styles.voiceRow}>
              <label className={styles.field}>
                <span className="type-label">Voice</span>
                <select className={`${styles.input} type-body`} value={voiceId} disabled={working} onChange={(e) => setVoiceId(e.target.value)}>
                  {voices.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button disabled={!apiKey.trim() || working} onClick={() => void loadVoices()}>
                Load my voices
              </Button>
            </div>
            {voicesNote && <p className={`type-caption ${styles.muted}`}>{voicesNote}</p>}
            <p className={`type-caption ${styles.muted}`}>
              Uses your ElevenLabs credits. The text and key go straight from this browser to ElevenLabs. Reads Arabic and
              many other languages.
            </p>
          </>
        )}

        <div role="status" aria-live="polite" className={styles.status}>
          {working && <p className="type-body">{progressText(status.progress, provider)}</p>}
          {status.state === 'ready' && (
            <>
              <p className="type-body">Here’s your voiceover. Listen, then add it at the playhead.</p>
              <audio className={styles.player} controls src={status.url} />
            </>
          )}
        </div>
        {status.state === 'error' && (
          <p className={`type-body ${styles.error}`} role="alert">
            {status.message}
          </p>
        )}
      </div>
    </Dialog>
  );
}
