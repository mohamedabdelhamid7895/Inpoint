import { mediaFile } from '../media/mediaRegistry';
import type { CaptionWord, Clip, Project } from '../model/types';
import type { TranscribeMessage, TranscribeRequest } from './transcribe.worker';

/** Languages offered for transcription (Whisper understands many more with "auto"). */
export const TRANSCRIBE_LANGUAGES: { value: string; label: string }[] = [
  { value: 'auto', label: 'Detect the language' },
  { value: 'english', label: 'English' },
  { value: 'arabic', label: 'Arabic' },
  { value: 'french', label: 'French' },
  { value: 'spanish', label: 'Spanish' },
  { value: 'german', label: 'German' },
  { value: 'turkish', label: 'Turkish' },
];

export type TranscribeProgress = { stage: 'loading'; loaded: number; total: number } | { stage: 'listening' };

const RATE = 16_000;
let worker: Worker | null = null;
let nextId = 1;

/** Converts Whisper's word times (seconds into the slice) to source frames of the clip. */
export function toSourceWords(words: { text: string; start: number; end: number }[], fps: number, offsetFrames: number): CaptionWord[] {
  return words.map((w) => {
    const start = offsetFrames + Math.round(w.start * fps);
    return { text: w.text, start, end: Math.max(start + 1, offsetFrames + Math.round(w.end * fps)) };
  });
}

/**
 * Transcribes the part of a clip's sound that's on the timeline, in this browser.
 * Resolves to the text and its words timed in source frames.
 */
export async function transcribeClip(
  project: Project,
  clip: Clip,
  language: string,
  onProgress?: (p: TranscribeProgress) => void,
  signal?: AbortSignal,
): Promise<{ text: string; words: CaptionWord[] }> {
  const file = clip.assetId ? mediaFile(clip.assetId) : undefined;
  if (!file) throw new Error('This clip’s file isn’t loaded. Import it again, then try.');
  // Decode at 16 kHz (what Whisper expects); the browser resamples.
  const context = new OfflineAudioContext(1, 1, RATE);
  const decoded = await context.decodeAudioData(await file.arrayBuffer());
  const samples = decoded.getChannelData(0);
  const from = Math.floor((clip.inPoint / project.fps) * decoded.sampleRate);
  const to = Math.min(samples.length, Math.ceil((clip.outPoint / project.fps) * decoded.sampleRate));
  const slice = samples.slice(from, to);
  if (!slice.length) throw new Error('This clip has no sound to transcribe.');

  worker ??= new Worker(new URL('./transcribe.worker.ts', import.meta.url), { type: 'module' });
  const w = worker;
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      w.removeEventListener('message', onMessage);
      signal?.removeEventListener('abort', onAbort);
    };
    const onAbort = () => {
      cleanup();
      // Stop the work for real: a fresh worker is made next time (the model stays cached).
      w.terminate();
      worker = null;
      reject(new DOMException('Aborted', 'AbortError'));
    };
    const onMessage = (event: MessageEvent<TranscribeMessage>) => {
      const message = event.data;
      if (message.id !== id) return;
      if (message.type === 'loading') onProgress?.({ stage: 'loading', loaded: message.loaded, total: message.total });
      else if (message.type === 'listening') onProgress?.({ stage: 'listening' });
      else {
        cleanup();
        if (message.type === 'done') {
          if (!message.words.length) reject(new Error('No speech was found in this clip.'));
          else resolve({ text: message.text, words: toSourceWords(message.words, project.fps, clip.inPoint) });
        } else {
          reject(new Error(`Transcription failed: ${message.message}. The model downloads from Hugging Face the first time, so check your connection.`));
        }
      }
    };
    signal?.addEventListener('abort', onAbort, { once: true });
    w.addEventListener('message', onMessage);
    const request: TranscribeRequest = { id, samples: slice, language };
    w.postMessage(request, [slice.buffer]);
  });
}
