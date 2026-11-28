/// <reference lib="webworker" />
/**
 * Speech to text with Whisper, off the main thread. Transformers.js loads from jsDelivr,
 * pinned to a version; the model (~80 MB) downloads from Hugging Face on first use and the
 * browser caches it. Word-level timestamps come from the "_timestamped" export.
 */

const LIBRARY_URLS = [
  'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js',
  'https://esm.sh/@huggingface/transformers@4.3.2',
];
const MODEL_ID = 'onnx-community/whisper-base_timestamped';

interface Chunk {
  text: string;
  timestamp: [number, number | null];
}
type Transcriber = (
  audio: Float32Array,
  options: { return_timestamps: 'word'; chunk_length_s: number; stride_length_s: number; language?: string; task: 'transcribe' },
) => Promise<{ text: string; chunks?: Chunk[] }>;
interface TransformersModule {
  pipeline(
    task: 'automatic-speech-recognition',
    model: string,
    options: { dtype: string; device: string; progress_callback?: (p: { status: string; file?: string; loaded?: number; total?: number }) => void },
  ): Promise<Transcriber>;
}

export type TranscribeRequest = { id: number; samples: Float32Array; language: string };
export type TranscribeMessage =
  | { id: number; type: 'loading'; loaded: number; total: number }
  | { id: number; type: 'listening' }
  | { id: number; type: 'done'; text: string; words: { text: string; start: number; end: number }[] }
  | { id: number; type: 'error'; message: string };

const post = (message: TranscribeMessage) => (self as DedicatedWorkerGlobalScope).postMessage(message);
let model: Promise<Transcriber> | null = null;

function load(id: number): Promise<Transcriber> {
  model ??= (async () => {
    let library: TransformersModule | null = null;
    let lastError: unknown;
    for (const url of LIBRARY_URLS) {
      try {
        library = (await import(/* @vite-ignore */ url)) as TransformersModule;
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (!library) throw lastError;
    const files = new Map<string, { loaded: number; total: number }>();
    return library.pipeline('automatic-speech-recognition', MODEL_ID, {
      dtype: 'q8',
      device: 'wasm',
      progress_callback: (p) => {
        if (p.status !== 'progress' || !p.file) return;
        files.set(p.file, { loaded: p.loaded ?? 0, total: p.total ?? 0 });
        let loaded = 0;
        let total = 0;
        for (const f of files.values()) {
          loaded += f.loaded;
          total += f.total;
        }
        post({ id, type: 'loading', loaded, total });
      },
    });
  })();
  model.catch(() => (model = null));
  return model;
}

self.onmessage = async (event: MessageEvent<TranscribeRequest>) => {
  const { id, samples, language } = event.data;
  try {
    const transcribe = await load(id);
    post({ id, type: 'listening' });
    const result = await transcribe(samples, {
      return_timestamps: 'word',
      chunk_length_s: 30,
      stride_length_s: 5,
      task: 'transcribe',
      ...(language === 'auto' ? {} : { language }),
    });
    const words = (result.chunks ?? [])
      .map((c) => ({ text: c.text.trim(), start: c.timestamp[0], end: c.timestamp[1] ?? c.timestamp[0] + 0.3 }))
      .filter((w) => w.text);
    post({ id, type: 'done', text: result.text.trim(), words });
  } catch (error) {
    post({ id, type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
