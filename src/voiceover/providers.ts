import { encodeWav, splitForSpeech, voiceoverFileName } from './wav';
import type { WorkerMessage, WorkerRequest } from './kokoro.worker';

/** English voices that ship with Kokoro v1.0. */
export const KOKORO_VOICES = [
  { id: 'af_heart', name: 'Heart (American, female)' },
  { id: 'af_bella', name: 'Bella (American, female)' },
  { id: 'am_michael', name: 'Michael (American, male)' },
  { id: 'am_adam', name: 'Adam (American, male)' },
  { id: 'bf_emma', name: 'Emma (British, female)' },
  { id: 'bm_george', name: 'George (British, male)' },
] as const;

export type Progress = { stage: 'download'; loaded: number; total: number } | { stage: 'speaking'; done: number; total: number };

let worker: Worker | null = null;
let nextId = 1;

/**
 * Speech from text with Kokoro, entirely in the browser (in a Web Worker). The first run
 * downloads the model; later runs use the browser's cache.
 */
export function kokoroSpeak(text: string, voice: string, onProgress: (p: Progress) => void, signal?: AbortSignal): Promise<File> {
  const chunks = splitForSpeech(text);
  if (chunks.length === 0) return Promise.reject(new Error('Write some text first.'));
  worker ??= new Worker(new URL('./kokoro.worker.ts', import.meta.url), { type: 'module' });
  const w = worker;
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      w.removeEventListener('message', onMessage);
      signal?.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      cleanup();
      // Stop the work in progress; a fresh worker starts next time.
      w.terminate();
      if (worker === w) worker = null;
      reject(new DOMException('Cancelled', 'AbortError'));
    };
    const onMessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data;
      if (message.id !== id) return;
      if (message.type === 'loading') onProgress({ stage: 'download', loaded: message.loaded, total: message.total });
      else if (message.type === 'speaking') onProgress({ stage: 'speaking', done: message.done, total: message.total });
      else {
        cleanup();
        if (message.type === 'error') {
          const network = /fetch|network|import|load/i.test(message.message);
          reject(
            new Error(
              network
                ? 'Couldn’t download the speech model. Check your internet connection and try again.'
                : `The speech model couldn’t run in this browser: ${message.message}`,
            ),
          );
        }
        else resolve(new File([encodeWav(message.samples, message.sampleRate)], voiceoverFileName(text, 'wav'), { type: 'audio/wav' }));
      }
    };
    w.addEventListener('message', onMessage);
    signal?.addEventListener('abort', onAbort, { once: true });
    w.postMessage({ id, chunks, voice } satisfies WorkerRequest);
  });
}

export const ELEVENLABS = 'https://api.elevenlabs.io/v1';
/** "George", a default voice every ElevenLabs account can use. */
export const ELEVENLABS_DEFAULT_VOICE = { id: 'JBFqnCBsd6RMkjVDRZzb', name: 'George' };
/** Reads many languages, Arabic included. */
const ELEVENLABS_MODEL = 'eleven_multilingual_v2';

export async function elevenLabsError(response: Response): Promise<Error> {
  if (response.status === 401) return new Error('ElevenLabs didn’t accept this API key.');
  if (response.status === 429) return new Error('ElevenLabs says there are too many requests or not enough credits right now.');
  let detail = '';
  try {
    const body = (await response.json()) as { detail?: { message?: string } | string };
    detail = typeof body.detail === 'string' ? body.detail : (body.detail?.message ?? '');
  } catch {
    // No JSON body.
  }
  return new Error(`ElevenLabs returned an error (${response.status})${detail ? `: ${detail}` : '.'}`);
}

/** The voices on an ElevenLabs account. */
export async function elevenLabsVoices(apiKey: string, signal?: AbortSignal): Promise<{ id: string; name: string }[]> {
  const response = await fetch(`${ELEVENLABS}/voices`, { headers: { 'xi-api-key': apiKey }, signal });
  if (!response.ok) throw await elevenLabsError(response);
  const body = (await response.json()) as { voices?: { voice_id: string; name: string }[] };
  return (body.voices ?? []).map((v) => ({ id: v.voice_id, name: v.name }));
}

/**
 * Speech from ElevenLabs with the user's own API key. The request goes straight from
 * this browser to ElevenLabs; the key never passes through anything else.
 */
export async function elevenLabsSpeak(text: string, voiceId: string, apiKey: string, signal?: AbortSignal): Promise<File> {
  if (!text.trim()) throw new Error('Write some text first.');
  if (!apiKey.trim()) throw new Error('Add your ElevenLabs API key first.');
  const response = await fetch(`${ELEVENLABS}/text-to-speech/${encodeURIComponent(voiceId)}?output_format=mp3_44100_128`, {
    method: 'POST',
    headers: { 'xi-api-key': apiKey.trim(), 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
    body: JSON.stringify({ text: text.trim(), model_id: ELEVENLABS_MODEL }),
    signal,
  });
  if (!response.ok) throw await elevenLabsError(response);
  return new File([await response.blob()], voiceoverFileName(text, 'mp3'), { type: 'audio/mpeg' });
}

const KEY_STORAGE = 'inpoint.elevenlabsKey';

export function loadSavedKey(): string {
  try {
    return localStorage.getItem(KEY_STORAGE) ?? '';
  } catch {
    return '';
  }
}

export function saveKey(key: string | null): void {
  try {
    if (key) localStorage.setItem(KEY_STORAGE, key);
    else localStorage.removeItem(KEY_STORAGE);
  } catch {
    // Not saved; the key works for this visit.
  }
}
