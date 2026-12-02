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
import { clipSoundFile } from '../../voiceover/elevenTools';
import { VOICETUT_SPACE, VOICETUT_SPEAKERS, voiceTutSpeak, voiceTutSpeakers } from '../../voiceover/voicetut';
import styles from './VoiceoverDialog.module.css';

type Provider = 'kokoro' | 'voicetut' | 'elevenlabs';

const MY_VOICE = '__clip__';
const stored = (key: string) => {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
};
const store = (key: string, value: string) => {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    // Not saved; it works for this visit.
  }
};

type Status =
  { state: 'idle' } | { state: 'working'; progress: Progress | null } | { state: 'ready'; file: File; url: string } | { state: 'error'; message: string };

const mb = (bytes: number) => `${Math.round(bytes / 1e6)} MB`;

function progressText(progress: Progress | null, provider: Provider): string {
  if (!progress)
    return provider === 'kokoro'
      ? 'Starting the speech model…'
      : provider === 'voicetut'
        ? 'VoiceTut is speaking on a free Hugging Face GPU… this can take up to a minute.'
        : 'Asking ElevenLabs…';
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
  const [tutSpeakers, setTutSpeakers] = useState(VOICETUT_SPEAKERS);
  const [tutVoice, setTutVoice] = useState(VOICETUT_SPEAKERS[0].id);
  const [tutClip, setTutClip] = useState('');
  const [tutSpeed, setTutSpeed] = useState(1);
  const [hfToken, setHfToken] = useState(() => stored('inpoint.hfToken'));
  const [tutServer, setTutServer] = useState(() => stored('inpoint.voicetutServer'));
  const project = useEditor((s) => s.project);
  const soundClips = Object.values(project.clips).filter(
    (c) => c.assetId && (c.kind === 'audio' || c.kind === 'video') && project.assets[c.assetId]?.kind !== 'image',
  );
  const tutOptions = {
    server: tutServer.trim() || VOICETUT_SPACE,
    token: hfToken,
    speed: tutSpeed,
  };

  // The server's own voice list, when the Space is reachable.
  useEffect(() => {
    if (!open || provider !== 'voicetut') return;
    let live = true;
    voiceTutSpeakers({
      server: tutServer.trim() || VOICETUT_SPACE,
      token: hfToken,
    })
      .then((list) => {
        if (!live) return;
        setTutSpeakers(list);
        setTutVoice((v) => (v === MY_VOICE || list.some((s) => s.id === v) ? v : list[0].id));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [open, provider, tutServer, hfToken]);

  /** The voice to clone: up to 12 s of the chosen clip, with its words when they match. */
  const myVoice = async () => {
    const clip = project.clips[tutClip] ?? soundClips[0];
    if (!clip) throw new Error('Add a clip of your voice to the timeline first.');
    const reference = await clipSoundFile(useEditor.getState().project, clip, 12);
    const short = (clip.outPoint - clip.inPoint) / project.fps <= 12;
    return {
      reference,
      referenceText: short ? (clip.transcript?.text ?? '') : '',
    };
  };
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
      if (provider === 'voicetut') {
        store('inpoint.hfToken', hfToken.trim());
        store('inpoint.voicetutServer', tutServer.trim());
      }
      const file =
        provider === 'kokoro'
          ? await kokoroSpeak(text, kokoroVoice, (progress) => setStatus({ state: 'working', progress }), controller.signal)
          : provider === 'voicetut'
            ? await voiceTutSpeak(text, tutVoice === MY_VOICE ? await myVoice() : { speaker: tutVoice }, tutOptions, controller.signal)
            : await elevenLabsSpeak(text, voiceId, apiKey, controller.signal);
      setStatus({ state: 'ready', file, url: URL.createObjectURL(file) });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') setStatus({ state: 'idle' });
      else if (error instanceof TypeError && provider === 'elevenlabs')
        setStatus({
          state: 'error',
          message: 'Couldn’t reach ElevenLabs. Check your connection and try again.',
        });
      else
        setStatus({
          state: 'error',
          message: error instanceof Error ? error.message : 'Something went wrong.',
        });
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
      setStatus({
        state: 'error',
        message: result.errors[0] ?? 'The voiceover couldn’t be added to the timeline.',
      });
      return;
    }
    // The script becomes the captions, timed to the voice.
    const placed = Object.values(useEditor.getState().project.clips).find((c) => c.assetId === asset.id);
    const captions =
      placed &&
      setTranscript(useEditor.getState().project, placed.id, {
        text: text.trim(),
        source: 'script',
      });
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
  const canGenerate =
    text.trim().length > 0 &&
    (provider !== 'elevenlabs' || apiKey.trim().length > 0) &&
    !(provider === 'voicetut' && tutVoice === MY_VOICE && !soundClips.length);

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
            dir="auto"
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
            <button type="button" aria-pressed={provider === 'voicetut'} onClick={() => chooseProvider('voicetut')}>
              Egyptian Arabic (free)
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
              Runs the open-source Kokoro model on your device, so the text never leaves it. English only; for Arabic pick Egyptian Arabic. The first time, the
              model (about 90 MB) downloads once and is cached.
            </p>
          </>
        ) : provider === 'voicetut' ? (
          <>
            <div className={styles.voiceRow}>
              <label className={styles.field}>
                <span className="type-label">Voice</span>
                <select className={`${styles.input} type-body`} value={tutVoice} disabled={working} onChange={(e) => setTutVoice(e.target.value)}>
                  {(['male', 'female', 'other'] as const)
                    .filter((gender) => tutSpeakers.some((v) => (gender === 'other' ? v.gender !== 'male' && v.gender !== 'female' : v.gender === gender)))
                    .map((gender) => (
                      <optgroup key={gender} label={gender === 'male' ? 'Men' : gender === 'female' ? 'Women' : 'Other voices'}>
                        {tutSpeakers
                          .filter((v) => (gender === 'other' ? v.gender !== 'male' && v.gender !== 'female' : v.gender === gender))
                          .map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.arabicName ? `${v.name} · ${v.arabicName}` : v.name}
                            </option>
                          ))}
                      </optgroup>
                    ))}
                  <option value={MY_VOICE}>My own voice, from a clip</option>
                </select>
              </label>
              <label className={styles.field}>
                <span className="type-label">Speed</span>
                <select className={`${styles.input} type-body`} value={tutSpeed} disabled={working} onChange={(e) => setTutSpeed(Number(e.target.value))}>
                  <option value={0.9}>Slower</option>
                  <option value={1}>Normal</option>
                  <option value={1.1}>Faster</option>
                </select>
              </label>
            </div>
            {tutVoice === MY_VOICE && (
              <>
                <label className={styles.field}>
                  <span className="type-label">Clip with the voice</span>
                  <select
                    className={`${styles.input} type-body`}
                    value={tutClip || soundClips[0]?.id || ''}
                    disabled={working || !soundClips.length}
                    onChange={(e) => setTutClip(e.target.value)}
                  >
                    {!soundClips.length && <option value="">No clips with sound yet</option>}
                    {soundClips.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <p className={`type-caption ${styles.muted}`}>
                  The first 12 seconds are used, so pick a clip where only that person talks. Use your own voice, or someone’s who said yes.
                </p>
              </>
            )}
            <p className={`type-caption ${styles.muted}`}>
              VoiceTut is an open-source model for Egyptian Arabic, English words mixed in too (“<bdi dir="rtl">عندي meeting بكرة</bdi>”). It runs on Hugging Face’s free shared
              GPUs, so it can be slow or busy; your text goes to the VoiceTut Space there.
            </p>
            <details className={styles.advanced}>
              <summary className="type-caption">Faster or private</summary>
              <label className={styles.field}>
                <span className="type-label">Hugging Face token (optional)</span>
                <input
                  className={`${styles.input} type-body`}
                  type="password"
                  autoComplete="off"
                  value={hfToken}
                  disabled={working}
                  placeholder="hf_…"
                  onChange={(e) => setHfToken(e.target.value)}
                />
              </label>
              <p className={`type-caption ${styles.muted}`}>Uses your own free GPU time instead of the shared one. Remembered in this browser.</p>
              <label className={styles.field}>
                <span className="type-label">VoiceTut server (optional)</span>
                <input
                  className={`${styles.input} type-body`}
                  value={tutServer}
                  disabled={working}
                  placeholder={VOICETUT_SPACE}
                  onChange={(e) => setTutServer(e.target.value)}
                />
              </label>
              <p className={`type-caption ${styles.muted}`}>
                Your own copy, for example on Colab or a computer with a GPU (python app.py from the VoiceTut repo).
              </p>
            </details>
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
              Uses your ElevenLabs credits. The text and key go straight from this browser to ElevenLabs. Reads Arabic and many other languages.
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
