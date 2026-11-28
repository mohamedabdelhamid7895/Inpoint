import { useEffect, useRef, useState } from 'react';
import {
  FAL_DEFAULT_MODEL,
  FAL_DURATION,
  FAL_PRICE_PER_SECOND,
  generateVideo,
  loadVideoKey,
  PROMPT_STARTERS,
  saveVideoKey,
  type AspectRatio,
  type VideoProvider,
} from '../../aivideo/providers';
import { importFiles } from '../../media/importMedia';
import { mediaFile } from '../../media/mediaRegistry';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { placeAssetAtPlayhead } from '../library/libraryActions';
import styles from '../voiceover/VoiceoverDialog.module.css';

type Status =
  | { state: 'idle' }
  | { state: 'working'; text: string }
  | { state: 'ready'; file: File; url: string }
  | { state: 'error'; message: string };

const PROVIDERS: Record<VideoProvider, { name: string; keyLabel: string; keyHelp: string }> = {
  google: {
    name: 'Google Gemini Omni',
    keyLabel: 'Gemini API key',
    keyHelp: 'Get a key in Google AI Studio. Video generation needs billing turned on for the key’s project.',
  },
  fal: {
    name: 'Kling 4.0 Flash (fal.ai)',
    keyLabel: 'fal.ai API key',
    keyHelp: 'Get a key in your fal.ai dashboard. fal charges per second of video.',
  },
};

/** The project's frame shape as an aspect ratio the models understand. */
function projectAspect(width: number, height: number): AspectRatio {
  if (width === height) return '1:1';
  return width > height ? '16:9' : '9:16';
}

/**
 * Makes a realistic clip from a description with an AI video model and the user's own key:
 * Google's Gemini Omni Flash or Kling 4.0 Flash on fal.ai. Optionally starts from an image in
 * the library, so a character looks the same across clips. The result is previewed, then
 * added at the playhead.
 */
export function AiVideoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const project = useEditor((s) => s.project);
  const [provider, setProvider] = useState<VideoProvider>('google');
  const [prompt, setPrompt] = useState('');
  const [keys, setKeys] = useState<Record<VideoProvider, string>>(() => ({ google: loadVideoKey('google'), fal: loadVideoKey('fal') }));
  const [remember, setRemember] = useState(() => loadVideoKey('google') !== '' || loadVideoKey('fal') !== '');
  const [duration, setDuration] = useState(5);
  const [falModel, setFalModel] = useState(FAL_DEFAULT_MODEL);
  const [imageId, setImageId] = useState('');
  const [status, setStatus] = useState<Status>({ state: 'idle' });
  const abort = useRef<AbortController | null>(null);
  const aspect = projectAspect(project.width, project.height);
  const images = Object.values(project.assets).filter((a) => a.kind === 'image' && mediaFile(a.id));
  const apiKey = keys[provider];

  useEffect(() => {
    if (status.state !== 'ready') return;
    const { url } = status;
    return () => URL.revokeObjectURL(url);
  }, [status]);

  const generate = async () => {
    const controller = new AbortController();
    abort.current = controller;
    setStatus({ state: 'working', text: 'Starting…' });
    saveVideoKey(provider, remember ? apiKey.trim() : null);
    try {
      const file = await generateVideo(
        provider,
        {
          prompt,
          aspect,
          duration,
          image: imageId ? mediaFile(imageId) : undefined,
          apiKey,
          signal: controller.signal,
          onStatus: (text) => setStatus({ state: 'working', text }),
        },
        falModel,
      );
      setStatus({ state: 'ready', file, url: URL.createObjectURL(file) });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') setStatus({ state: 'idle' });
      else setStatus({ state: 'error', message: error instanceof Error ? error.message : 'Something went wrong.' });
    } finally {
      abort.current = null;
    }
  };

  const addToTimeline = async () => {
    if (status.state !== 'ready') return;
    const { project: p, addAssets } = useEditor.getState();
    setStatus({ state: 'working', text: 'Adding to the timeline…' });
    const result = await importFiles([status.file], p.fps);
    addAssets(result.assets);
    const asset = result.assets[0];
    if (!asset || !placeAssetAtPlayhead(asset.id)) {
      setStatus({ state: 'error', message: result.errors[0] ?? 'The video couldn’t be added to the timeline.' });
      return;
    }
    setStatus({ state: 'idle' });
    onClose();
  };

  const close = () => {
    abort.current?.abort();
    onClose();
  };

  const working = status.state === 'working';
  const canGenerate = prompt.trim().length > 0 && apiKey.trim().length > 0;
  const info = PROVIDERS[provider];

  return (
    <Dialog
      open={open}
      title="AI video"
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
            <Button variant="primary" icon="aiVideo" disabled={!canGenerate} onClick={() => void generate()}>
              Generate video
            </Button>
          </>
        )
      }
    >
      <div className={styles.form}>
        <label className={styles.field}>
          <span className="type-label">Describe the clip</span>
          <textarea
            className={`${styles.textarea} type-body`}
            rows={5}
            value={prompt}
            disabled={working}
            placeholder="Who is in it, where, what they do, and what they say in quotes"
            onChange={(e) => setPrompt(e.target.value)}
          />
        </label>
        <div className={styles.starters} role="group" aria-label="Prompt starters">
          {PROMPT_STARTERS.map((s) => (
            <button key={s.label} type="button" className={`${styles.starter} type-caption`} disabled={working} onClick={() => setPrompt(s.prompt)}>
              {s.label}
            </button>
          ))}
        </div>
        <p className={`type-caption ${styles.muted}`}>
          Put dialogue in quotes and the model speaks it with a matching voice. To keep a character the same across clips,
          describe it the same way each time, or start from an image of it.
        </p>

        <fieldset className={styles.field} disabled={working}>
          <legend className="type-label">Model</legend>
          <div className={styles.segmented}>
            <button type="button" aria-pressed={provider === 'google'} onClick={() => setProvider('google')}>
              Google Gemini Omni
            </button>
            <button type="button" aria-pressed={provider === 'fal'} onClick={() => setProvider('fal')}>
              Kling on fal.ai
            </button>
          </div>
        </fieldset>

        <label className={styles.field}>
          <span className="type-label">{info.keyLabel}</span>
          <input
            className={`${styles.input} type-body`}
            type="password"
            autoComplete="off"
            value={apiKey}
            disabled={working}
            placeholder="Paste your key"
            onChange={(e) => setKeys({ ...keys, [provider]: e.target.value })}
          />
        </label>
        <label className={styles.check}>
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
          <span className="type-body">Remember keys in this browser</span>
        </label>
        <p className={`type-caption ${styles.muted}`}>{info.keyHelp} The key and prompt go straight from this browser to the provider.</p>

        {images.length > 0 && (
          <label className={styles.field}>
            <span className="type-label">Start from an image (optional)</span>
            <select className={`${styles.input} type-body`} value={imageId} disabled={working} onChange={(e) => setImageId(e.target.value)}>
              <option value="">No image, just the description</option>
              {images.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {provider === 'fal' && (
          <>
            <label className={styles.field}>
              <span className="type-label">
                Length: {duration} s, about ${(duration * FAL_PRICE_PER_SECOND).toFixed(2)}
              </span>
              <input
                type="range"
                className={styles.range}
                min={FAL_DURATION.min}
                max={FAL_DURATION.max}
                step={1}
                value={duration}
                disabled={working}
                onChange={(e) => setDuration(Number(e.target.value))}
              />
            </label>
            <details className={styles.advanced}>
              <summary className="type-caption">Use another fal video model</summary>
              <label className={styles.field}>
                <span className="type-label">Model id (text-to-video)</span>
                <input className={`${styles.input} type-body`} value={falModel} disabled={working} onChange={(e) => setFalModel(e.target.value)} />
              </label>
            </details>
          </>
        )}

        <p className={`type-caption ${styles.muted}`}>
          Shape: {aspect === '1:1' && provider === 'google' ? '16:9 (Gemini Omni has no square option)' : aspect}, from your project.
          {provider === 'google' && ' Gemini Omni decides the length (up to about 10 seconds) from the description.'}
        </p>

        <div role="status" aria-live="polite" className={styles.status}>
          {working && <p className="type-body">{status.text}</p>}
          {status.state === 'ready' && (
            <>
              <p className="type-body">Here’s your clip. Watch it, then add it at the playhead.</p>
              <video className={styles.player} controls playsInline src={status.url} />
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
