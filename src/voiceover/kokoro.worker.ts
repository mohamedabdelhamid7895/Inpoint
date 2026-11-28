/// <reference lib="webworker" />
/**
 * Runs the Kokoro speech model off the main thread. The library (with Transformers.js)
 * loads from jsDelivr, pinned to a version; the model (~90 MB) downloads from Hugging
 * Face on first use and is cached by the browser after that.
 */

/** Where the library loads from, in order; the second CDN is a fallback. */
const KOKORO_URLS = ['https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js', 'https://esm.sh/kokoro-js@1.2.1'];
const MODEL_ID = 'onnx-community/Kokoro-82M-v1.0-ONNX';

interface RawAudio {
  audio: Float32Array;
  sampling_rate: number;
}

interface KokoroTTS {
  generate(text: string, options: { voice: string; speed?: number }): Promise<RawAudio>;
}

interface KokoroModule {
  KokoroTTS: {
    from_pretrained(
      id: string,
      options: { dtype: string; device: string; progress_callback?: (p: { status: string; file?: string; loaded?: number; total?: number }) => void },
    ): Promise<KokoroTTS>;
  };
}

export type WorkerRequest = { id: number; chunks: string[]; voice: string };
export type WorkerMessage =
  | { id: number; type: 'loading'; loaded: number; total: number }
  | { id: number; type: 'speaking'; done: number; total: number }
  | { id: number; type: 'done'; samples: Float32Array; sampleRate: number }
  | { id: number; type: 'error'; message: string };

let model: Promise<KokoroTTS> | null = null;
const post = (message: WorkerMessage, transfer: Transferable[] = []) => (self as DedicatedWorkerGlobalScope).postMessage(message, transfer);

function load(id: number): Promise<KokoroTTS> {
  model ??= (async () => {
    let module: KokoroModule | null = null;
    let lastError: unknown;
    for (const url of KOKORO_URLS) {
      try {
        module = (await import(/* @vite-ignore */ url)) as KokoroModule;
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (!module) throw lastError;
    const { KokoroTTS } = module;
    const files = new Map<string, { loaded: number; total: number }>();
    return KokoroTTS.from_pretrained(MODEL_ID, {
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

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, chunks, voice } = event.data;
  try {
    const tts = await load(id);
    const parts: Float32Array[] = [];
    let sampleRate = 24_000;
    for (const [i, chunk] of chunks.entries()) {
      post({ id, type: 'speaking', done: i, total: chunks.length });
      const audio = await tts.generate(chunk, { voice });
      parts.push(audio.audio);
      sampleRate = audio.sampling_rate;
    }
    // A short pause between chunks keeps sentences from running together.
    const gap = Math.round(sampleRate * 0.15);
    const length = parts.reduce((n, p) => n + p.length, 0) + gap * Math.max(0, parts.length - 1);
    const samples = new Float32Array(length);
    let offset = 0;
    for (const part of parts) {
      samples.set(part, offset);
      offset += part.length + gap;
    }
    post({ id, type: 'done', samples, sampleRate }, [samples.buffer]);
  } catch (error) {
    post({ id, type: 'error', message: error instanceof Error ? error.message : String(error) });
  }
};
