/**
 * AI video generation with the user's own API key. Requests go straight from this browser
 * to the provider; the key never passes through anything else.
 *
 * - Google: Gemini Omni Flash through the Gemini API (Interactions endpoint). One request,
 *   the video comes back in the response.
 * - fal.ai: Kling 4.0 Flash (or another fal video model) through fal's queue: submit, poll
 *   the status, then download the result.
 */

export type VideoProvider = 'google' | 'fal';
export type AspectRatio = '16:9' | '9:16' | '1:1';

export interface VideoRequest {
  prompt: string;
  aspect: AspectRatio;
  /** Seconds (fal only; Gemini Omni picks the length from the prompt). */
  duration: number;
  /** Optional first frame. */
  image?: Blob;
  apiKey: string;
  signal?: AbortSignal;
  /** Progress text for the dialog. */
  onStatus?: (text: string) => void;
}

export const GOOGLE_MODEL = 'gemini-omni-1.1-flash';
export const FAL_DEFAULT_MODEL = 'kling/v4/flash/text-to-video';
/** fal's published price for Kling 4.0 Flash at 720p, in US dollars per second. */
export const FAL_PRICE_PER_SECOND = 0.094;
export const FAL_DURATION = { min: 3, max: 20 };

const GOOGLE = 'https://generativelanguage.googleapis.com/v1beta';
const FAL_QUEUE = 'https://queue.fal.run';

/** "A strawberry on a counter…" → "AI video – A strawberry on a counter.mp4" */
export function videoFileName(prompt: string): string {
  const words = prompt.replace(/[^\p{L}\p{N}\s-]/gu, ' ').trim().split(/\s+/).slice(0, 6).join(' ');
  return `AI video – ${words || 'clip'}.mp4`;
}

async function base64Of(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

async function dataUrlOf(blob: Blob): Promise<string> {
  return `data:${blob.type || 'image/png'};base64,${await base64Of(blob)}`;
}

/** Waits `ms`, or rejects at once if the signal aborts. */
function wait(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Aborted', 'AbortError'));
      },
      { once: true },
    );
  });
}

async function errorDetail(response: Response): Promise<string> {
  try {
    const text = await response.text();
    try {
      const body = JSON.parse(text) as { error?: { message?: string } | string; detail?: unknown; message?: string };
      if (typeof body.error === 'string') return body.error;
      if (body.error?.message) return body.error.message;
      if (typeof body.detail === 'string') return body.detail;
      if (Array.isArray(body.detail)) return body.detail.map((d: { msg?: string }) => d.msg ?? '').filter(Boolean).join('; ');
      if (body.message) return body.message;
    } catch {
      return text.slice(0, 200);
    }
  } catch {
    // No body.
  }
  return '';
}

async function providerError(name: string, response: Response): Promise<Error> {
  const detail = await errorDetail(response);
  if (response.status === 401 || response.status === 403) return new Error(`${name} didn’t accept this API key${detail ? `: ${detail}` : '.'}`);
  if (response.status === 402) return new Error(`${name} says the account needs credits or billing${detail ? `: ${detail}` : '.'}`);
  if (response.status === 429) return new Error(`${name} says there are too many requests or not enough quota right now.`);
  return new Error(`${name} returned an error (${response.status})${detail ? `: ${detail}` : '.'}`);
}

/** Turns a failed fetch (network, CORS) into a message people can act on. */
function unreachable(name: string, error: unknown): unknown {
  if (error instanceof TypeError) return new Error(`Couldn’t reach ${name} from this browser. Check your connection and try again.`);
  return error;
}

interface InteractionContent {
  type?: string;
  data?: string;
  uri?: string;
  mime_type?: string;
}
interface Interaction {
  status?: string;
  steps?: { type?: string; content?: InteractionContent[] }[];
  error?: { message?: string };
}

/** Finds the generated video in an Interactions API response. */
export function videoFromInteraction(body: Interaction): InteractionContent | undefined {
  for (const step of body.steps ?? []) {
    for (const part of step.content ?? []) if (part.type === 'video' && (part.data || part.uri)) return part;
  }
  return undefined;
}

async function generateWithGoogle(request: VideoRequest): Promise<File> {
  const { prompt, aspect, image, apiKey, signal, onStatus } = request;
  const input = image
    ? [
        { type: 'image', data: await base64Of(image), mime_type: image.type || 'image/png' },
        { type: 'text', text: prompt },
      ]
    : prompt;
  onStatus?.('Gemini Omni is making your video. This usually takes about a minute…');
  let response: Response;
  try {
    response = await fetch(`${GOOGLE}/interactions`, {
      method: 'POST',
      headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: GOOGLE_MODEL,
        input,
        // Gemini Omni makes landscape or vertical video; square projects get landscape.
        response_format: { type: 'video', aspect_ratio: aspect === '9:16' ? '9:16' : '16:9', resolution: '720p' },
        store: false,
      }),
      signal,
    });
  } catch (error) {
    throw unreachable('Google', error);
  }
  if (!response.ok) throw await providerError('Google', response);
  const body = (await response.json()) as Interaction;
  if (body.error?.message) throw new Error(`Google couldn’t make the video: ${body.error.message}`);
  const video = videoFromInteraction(body);
  if (!video) throw new Error('Google finished without a video. Try rewording the prompt.');
  let blob: Blob;
  if (video.data) {
    blob = await (await fetch(`data:${video.mime_type ?? 'video/mp4'};base64,${video.data}`)).blob();
  } else {
    onStatus?.('Downloading the video…');
    const file = await fetch(video.uri!, { headers: { 'x-goog-api-key': apiKey }, signal }).catch((error) => {
      throw unreachable('Google', error);
    });
    if (!file.ok) throw await providerError('Google', file);
    blob = await file.blob();
  }
  return new File([blob], videoFileName(prompt), { type: 'video/mp4' });
}

/** The image-to-video model that goes with a fal text-to-video model id. */
export const falImageModel = (model: string) => model.replace(/text-to-video$/, 'image-to-video');

interface FalQueued {
  status_url?: string;
  response_url?: string;
  detail?: unknown;
}
interface FalStatus {
  status?: 'IN_QUEUE' | 'IN_PROGRESS' | 'COMPLETED';
  queue_position?: number;
  error?: string;
}

async function generateWithFal(request: VideoRequest, model: string): Promise<File> {
  const { prompt, aspect, duration, image, apiKey, signal, onStatus } = request;
  const headers = { Authorization: `Key ${apiKey}`, 'Content-Type': 'application/json' };
  const endpoint = image ? falImageModel(model) : model;
  const input: Record<string, unknown> = {
    prompt,
    duration: Math.round(Math.min(FAL_DURATION.max, Math.max(FAL_DURATION.min, duration))),
    aspect_ratio: aspect,
  };
  if (image) input.start_image_url = await dataUrlOf(image);
  const call = async (url: string, init?: RequestInit) => {
    try {
      const response = await fetch(url, { ...init, headers, signal });
      if (!response.ok) throw await providerError('fal.ai', response);
      return response;
    } catch (error) {
      throw unreachable('fal.ai', error);
    }
  };

  onStatus?.('Sending to fal.ai…');
  const queued = (await (await call(`${FAL_QUEUE}/${endpoint}`, { method: 'POST', body: JSON.stringify(input) })).json()) as FalQueued;
  if (!queued.status_url || !queued.response_url) throw new Error('fal.ai didn’t start the job. Check the model name.');

  const started = Date.now();
  for (;;) {
    const status = (await (await call(queued.status_url)).json()) as FalStatus;
    if (status.status === 'COMPLETED') break;
    const seconds = Math.round((Date.now() - started) / 1000);
    onStatus?.(
      status.status === 'IN_QUEUE'
        ? `Waiting in fal.ai’s queue${status.queue_position ? ` (position ${status.queue_position + 1})` : ''}… ${seconds}s`
        : `Kling is making your video… ${seconds}s`,
    );
    await wait(3000, signal);
  }

  const result = (await (await call(queued.response_url)).json()) as { video?: { url?: string }; detail?: unknown };
  const url = result.video?.url;
  if (!url) throw new Error(`fal.ai finished without a video${typeof result.detail === 'string' ? `: ${result.detail}` : '.'}`);
  onStatus?.('Downloading the video…');
  let file: Response;
  try {
    file = await fetch(url, { signal });
  } catch (error) {
    throw unreachable('fal.ai', error);
  }
  if (!file.ok) throw await providerError('fal.ai', file);
  return new File([await file.blob()], videoFileName(prompt), { type: 'video/mp4' });
}

/** Generates a video clip; resolves to an MP4 file ready to import. */
export async function generateVideo(provider: VideoProvider, request: VideoRequest, falModel = FAL_DEFAULT_MODEL): Promise<File> {
  if (!request.prompt.trim()) throw new Error('Describe the video first.');
  if (!request.apiKey.trim()) throw new Error('Add your API key first.');
  const trimmed = { ...request, prompt: request.prompt.trim(), apiKey: request.apiKey.trim() };
  return provider === 'google' ? generateWithGoogle(trimmed) : generateWithFal(trimmed, falModel.trim() || FAL_DEFAULT_MODEL);
}

const keyStorage = (provider: VideoProvider) => `inpoint.videoKey.${provider}`;

export function loadVideoKey(provider: VideoProvider): string {
  try {
    return localStorage.getItem(keyStorage(provider)) ?? '';
  } catch {
    return '';
  }
}

export function saveVideoKey(provider: VideoProvider, key: string | null): void {
  try {
    if (key) localStorage.setItem(keyStorage(provider), key);
    else localStorage.removeItem(keyStorage(provider));
  } catch {
    // Not saved; the key works for this visit.
  }
}

/** Prompt starters for the formats people see on TikTok and Reels. */
export const PROMPT_STARTERS: { label: string; prompt: string }[] = [
  {
    label: 'Talking fruit',
    prompt:
      'A glossy 3D-animated strawberry with big expressive eyes and a small mouth stands on a sunny kitchen counter and talks straight to the camera in a cheerful voice: "Stop putting me in the fridge the second you buy me!" Pixar-style lighting, shallow depth of field.',
  },
  {
    label: 'Object rant',
    prompt:
      'A tired toothbrush with a cartoon face, standing in a bathroom cup, sighs and complains to the camera: "Two minutes. That is all I ask. Twice a day." Realistic bathroom, soft morning light, close-up.',
  },
  {
    label: 'Fruit drama',
    prompt:
      'Reality-show style: a banana and an apple with cartoon faces sit on a sofa in a fruit bowl villa. The banana turns to the apple and gasps: "You told everyone I was going brown?!" Dramatic zoom, cinematic lighting.',
  },
  {
    label: 'Explainer',
    prompt:
      'A friendly 3D-animated avocado with glasses stands next to a small chalkboard and explains to the camera: "Here is the secret to picking a ripe avocado: press gently near the stem." Bright, clean studio background.',
  },
];
