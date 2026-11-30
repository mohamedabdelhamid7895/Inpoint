import { voiceoverFileName } from './wav';

/**
 * VoiceTut-TTS: open-source Egyptian Arabic speech (Apache-2.0, fine-tuned from OmniVoice),
 * with Arabic and English mixed in one sentence. It needs a GPU, so Inpoint calls the free
 * Hugging Face Space, or the user's own VoiceTut server, through Gradio's REST API: one POST
 * starts a job and returns its id, one GET streams the result. Plain fetch, no cookies and no
 * extra lookups on huggingface.co, so it works the same from any site and any browser.
 * https://huggingface.co/mohammedaly22/VoiceTut-TTS
 */

export const VOICETUT_SPACE = 'mohammedaly22/VoiceTut-TTS';

export interface VoiceTutSpeaker {
  id: string;
  name: string;
  arabicName: string;
  gender: string;
}

/** The built-in voices, as the server lists them; shown until it answers. */
export const VOICETUT_SPEAKERS: VoiceTutSpeaker[] = [
  { id: 'spk_01_male', name: 'Ahmed', arabicName: 'أحمد', gender: 'male' },
  { id: 'spk_02_male', name: 'Ali', arabicName: 'علي', gender: 'male' },
  { id: 'spk_03_male', name: 'Hassan', arabicName: 'حسن', gender: 'male' },
  { id: 'spk_04_male', name: 'Karim', arabicName: 'كريم', gender: 'male' },
  { id: 'spk_05_male', name: 'Mahmoud', arabicName: 'محمود', gender: 'male' },
  { id: 'spk_06_male', name: 'Mohammed', arabicName: 'محمد', gender: 'male' },
  { id: 'spk_07_male', name: 'Mostafa', arabicName: 'مصطفى', gender: 'male' },
  { id: 'spk_08_male', name: 'Ramy', arabicName: 'رامي', gender: 'male' },
  { id: 'spk_09_male', name: 'Shaker', arabicName: 'شاكر', gender: 'male' },
  { id: 'spk_10_male', name: 'Tareq', arabicName: 'طارق', gender: 'male' },
  { id: 'spk_11_male', name: 'Yehia', arabicName: 'يحيى', gender: 'male' },
  { id: 'spk_12_male', name: 'Youssef', arabicName: 'يوسف', gender: 'male' },
  { id: 'spk_13_female', name: 'Hadeer', arabicName: 'هدير', gender: 'female' },
  { id: 'spk_14_female', name: 'Hanan', arabicName: 'حنان', gender: 'female' },
  { id: 'spk_15_female', name: 'Mariam', arabicName: 'مريم', gender: 'female' },
  { id: 'spk_16_female', name: 'Rana', arabicName: 'رنا', gender: 'female' },
  { id: 'spk_17_female', name: 'Sarah', arabicName: 'سارة', gender: 'female' },
  {
    id: 'spk_18_female',
    name: 'Yasmin',
    arabicName: 'ياسمين',
    gender: 'female',
  },
  { id: 'spk_19_female', name: 'Yara', arabicName: 'يارا', gender: 'female' },
];

/** The longest text the server takes at once. */
export const VOICETUT_MAX_CHARS = 3000;

export interface VoiceTutOptions {
  /** A Space id ("owner/name") or a server URL. */
  server: string;
  /** A Hugging Face token: the free GPU time is then the user's own, not the shared one. */
  token?: string;
  speed?: number;
}

export type VoiceTutVoice = { speaker: string } | { reference: File; referenceText: string };

interface FileData {
  path: string;
  url?: string;
}

/** An error already worded for the person. */
export class VoiceTutError extends Error {}

/** The server's address: a Space id becomes its hf.space host (owner-name, lower case). */
export function voiceTutRoot(server: string): string {
  const value = (server.trim() || VOICETUT_SPACE).replace(/\/+$/, '');
  if (/^[\w.-]+\/[\w.-]+$/.test(value)) return `https://${value.replace('/', '-').replace(/[._]/g, '-').toLowerCase()}.hf.space`;
  return /^https?:\/\//.test(value) ? value : `https://${value}`;
}

const auth = (token?: string): Record<string, string> => (token?.trim() ? { Authorization: `Bearer ${token.trim()}` } : {});

/** Words a Gradio or network failure for the person, keeping the detail for the curious. */
function friendly(e: unknown, root: string): VoiceTutError {
  if (e instanceof VoiceTutError) return e;
  if (e instanceof DOMException && e.name === 'AbortError') throw e;
  const message = typeof e === 'string' ? e : ((e as { message?: unknown })?.message as string | undefined) ?? '';
  if (/quota/i.test(message)) return new VoiceTutError('The free GPU time on Hugging Face ran out for now. Try again later, or add your own Hugging Face token under “Faster or private”.');
  if (e instanceof TypeError) return new VoiceTutError(`Couldn’t reach VoiceTut at ${root.replace(/^https?:\/\//, '')}. The Space may be waking up (try again in a minute), or this network blocks it.`);
  return new VoiceTutError(message ? `VoiceTut: ${message}` : 'VoiceTut couldn’t make the voice. Try again.');
}

async function statusError(response: Response): Promise<VoiceTutError> {
  if (response.status === 401 || response.status === 403) return new VoiceTutError('Hugging Face didn’t accept the token. Check it, or leave it empty.');
  if (response.status === 404) return new VoiceTutError('VoiceTut isn’t at that address. Check the server under “Faster or private”, or leave it empty.');
  if (response.status === 429) return new VoiceTutError('VoiceTut is busy right now. Try again in a minute.');
  if (response.status >= 500) return new VoiceTutError('The VoiceTut Space is starting up or busy. Try again in a minute.');
  let detail = '';
  try {
    detail = (await response.text()).slice(0, 200);
  } catch {
    // No body.
  }
  return new VoiceTutError(`VoiceTut answered ${response.status}${detail ? `: ${detail}` : '.'}`);
}

/**
 * Runs one endpoint: POST starts the job, the GET stream ends with `complete` (the outputs)
 * or `error`. Heartbeats and progress events in between are skipped.
 */
async function call(options: VoiceTutOptions, endpoint: string, data: unknown[], signal?: AbortSignal): Promise<unknown[]> {
  const root = voiceTutRoot(options.server);
  try {
    const started = await fetch(`${root}/gradio_api/call/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...auth(options.token) },
      body: JSON.stringify({ data }),
      signal,
    });
    if (!started.ok) throw await statusError(started);
    const { event_id: id } = (await started.json()) as { event_id: string };
    const stream = await fetch(`${root}/gradio_api/call/${endpoint}/${id}`, { headers: auth(options.token), signal });
    if (!stream.ok || !stream.body) throw await statusError(stream);
    const reader = stream.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (value) buffer += value;
      // Events are separated by a blank line: "event: name\ndata: json".
      let end: number;
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const event = /^event: *(.*)$/m.exec(block)?.[1]?.trim();
        const payload = /^data: *(.*)$/m.exec(block)?.[1] ?? 'null';
        if (event === 'complete') {
          void reader.cancel();
          return JSON.parse(payload) as unknown[];
        }
        if (event === 'error') {
          void reader.cancel();
          let detail: unknown = null;
          try {
            detail = JSON.parse(payload);
          } catch {
            detail = payload;
          }
          const message = typeof detail === 'string' ? detail : (detail as { message?: string } | null)?.message;
          throw message ? friendly(message, root) : new VoiceTutError('VoiceTut couldn’t make the voice. Check the text and the voice, then try again.');
        }
      }
      if (done) throw new VoiceTutError('VoiceTut stopped before finishing. Try again.');
    }
  } catch (e) {
    throw friendly(e, root);
  }
}

/** Sends a recording to the server, for cloning a voice. */
async function upload(options: VoiceTutOptions, file: File, signal?: AbortSignal): Promise<FileData & { meta: { _type: string } }> {
  const root = voiceTutRoot(options.server);
  try {
    const form = new FormData();
    form.append('files', file);
    const response = await fetch(`${root}/gradio_api/upload`, { method: 'POST', headers: auth(options.token), body: form, signal });
    if (!response.ok) throw await statusError(response);
    const [path] = (await response.json()) as string[];
    return { path, meta: { _type: 'gradio.FileData' } };
  } catch (e) {
    throw friendly(e, root);
  }
}

/** The server's own voices (falls back to the built-in list). */
export async function voiceTutSpeakers(options: VoiceTutOptions, signal?: AbortSignal): Promise<VoiceTutSpeaker[]> {
  const [info] = (await call(options, 'info', [], signal)) as [{ speakers?: { speaker_id: string; speaker_name: string; arabic_name?: string; gender?: string }[] }];
  const list = (info?.speakers ?? []).map((s) => ({ id: s.speaker_id, name: s.speaker_name, arabicName: s.arabic_name ?? '', gender: s.gender ?? '' }));
  return list.length ? list : VOICETUT_SPEAKERS;
}

/**
 * Speaks Egyptian Arabic (with any English in it) in a built-in voice or a voice cloned from a
 * short recording. Returns a WAV file.
 */
export async function voiceTutSpeak(text: string, voice: VoiceTutVoice, options: VoiceTutOptions, signal?: AbortSignal): Promise<File> {
  if (!text.trim()) throw new Error('Write some text first.');
  if (text.length > VOICETUT_MAX_CHARS) throw new Error(`VoiceTut takes up to ${VOICETUT_MAX_CHARS} characters at a time. Split the script into parts.`);
  const clone = 'reference' in voice;
  // The server's synthesize(text, language, voice_mode, speaker, ref_audio, ref_text,
  // num_step, guidance, speed, normalize).
  const payload = [
    text.trim(),
    'arz',
    clone ? 'clone' : 'speaker',
    clone ? '' : voice.speaker,
    clone ? await upload(options, voice.reference, signal) : null,
    clone ? voice.referenceText : '',
    32,
    2,
    options.speed ?? 1,
    true,
  ];
  const [file] = (await call(options, 'synthesize', payload, signal)) as [FileData | null];
  if (!file?.path) throw new VoiceTutError('VoiceTut didn’t send any sound back. Try again.');
  const root = voiceTutRoot(options.server);
  try {
    const response = await fetch(file.url ?? `${root}/gradio_api/file=${encodeURI(file.path)}`, { headers: auth(options.token), signal });
    if (!response.ok) throw await statusError(response);
    return new File([await response.blob()], voiceoverFileName(text, 'wav'), { type: 'audio/wav' });
  } catch (e) {
    throw friendly(e, root);
  }
}
