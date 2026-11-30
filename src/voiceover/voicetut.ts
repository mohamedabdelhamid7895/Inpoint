import type { Client } from '@gradio/client';
import { voiceoverFileName } from './wav';

/**
 * VoiceTut-TTS: open-source Egyptian Arabic speech (Apache-2.0, fine-tuned from OmniVoice),
 * with Arabic and English mixed in one sentence. It needs a GPU, so Inpoint calls the free
 * Hugging Face Space through its Gradio API, or the user's own VoiceTut server.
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

interface FileOut {
  url?: string;
  path: string;
}

const clients = new Map<string, Promise<Client>>();

async function connect({ server, token }: VoiceTutOptions): Promise<Client> {
  const key = `${server}|${token ?? ''}`;
  let client = clients.get(key);
  if (!client) {
    client = import('@gradio/client')
      .then(({ Client }) =>
        Client.connect(server.trim() || VOICETUT_SPACE, {
          events: ['data', 'status'],
          ...(token?.trim() ? { hf_token: token.trim() as `hf_${string}` } : {}),
        }),
      )
      .catch((e: unknown) => {
        clients.delete(key);
        throw friendly(e);
      });
    clients.set(key, client);
  }
  return client;
}

/** An error already worded for the person. */
class VoiceTutError extends Error {}

/** Turns Gradio and network errors into something a person can act on. */
function friendly(e: unknown): Error {
  if (e instanceof VoiceTutError) return e;
  const message = typeof e === 'string' ? e : (((e as { message?: unknown })?.message as string | undefined) ?? '');
  if (/ZeroGPU quota|exceeded your GPU quota|GPU quota/i.test(message)) {
    return new VoiceTutError('The free GPU time on Hugging Face ran out for now. Try again later, or add your own Hugging Face token below.');
  }
  if (/sleeping|paused|building/i.test(message)) return new VoiceTutError('The VoiceTut Space is waking up or paused. Try again in a minute.');
  if (/fetch|network|connect|Could not resolve|could not be found/i.test(message))
    return new VoiceTutError('Couldn’t reach VoiceTut. Check your connection or the server address.');
  return new VoiceTutError(message || 'VoiceTut couldn’t make the voice. Try again.');
}

/** The server's own voices (falls back to the built-in list). */
export async function voiceTutSpeakers(options: VoiceTutOptions): Promise<VoiceTutSpeaker[]> {
  const client = await connect(options);
  try {
    const result = await client.predict('/info', []);
    const info = (
      result.data as {
        speakers?: {
          speaker_id: string;
          speaker_name: string;
          arabic_name?: string;
          gender?: string;
        }[];
      }[]
    )[0];
    const list = (info?.speakers ?? []).map((s) => ({
      id: s.speaker_id,
      name: s.speaker_name,
      arabicName: s.arabic_name ?? '',
      gender: s.gender ?? '',
    }));
    return list.length ? list : VOICETUT_SPEAKERS;
  } catch (e) {
    throw friendly(e);
  }
}

/**
 * Speaks Egyptian Arabic (with any English in it) in a built-in voice or a voice cloned from a
 * short recording. Returns a WAV file.
 */
export async function voiceTutSpeak(text: string, voice: VoiceTutVoice, options: VoiceTutOptions, signal?: AbortSignal): Promise<File> {
  if (!text.trim()) throw new Error('Write some text first.');
  if (text.length > VOICETUT_MAX_CHARS) throw new Error(`VoiceTut takes up to ${VOICETUT_MAX_CHARS} characters at a time. Split the script into parts.`);
  const client = await connect(options);
  const { handle_file } = await import('@gradio/client');
  const clone = 'reference' in voice;
  // Same order as the server's synthesize(text, language, voice_mode, speaker, ref_audio,
  // ref_text, num_step, guidance, speed, normalize).
  const payload = [
    text.trim(),
    'arz',
    clone ? 'clone' : 'speaker',
    clone ? '' : voice.speaker,
    clone ? handle_file(voice.reference) : null,
    clone ? voice.referenceText : '',
    32,
    2,
    options.speed ?? 1,
    true,
  ];
  const job = client.submit('/synthesize', payload);
  const onAbort = () => void job.cancel();
  signal?.addEventListener('abort', onAbort, { once: true });
  let out: [FileOut, unknown] | null = null;
  try {
    for await (const message of job) {
      if (signal?.aborted) break;
      if (message.type === 'data') {
        out = message.data as [FileOut, unknown];
        break;
      }
      if (message.type === 'status' && message.stage === 'error') throw friendly(message.message ?? message);
    }
  } catch (e) {
    throw friendly(e);
  } finally {
    signal?.removeEventListener('abort', onAbort);
  }
  if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
  if (!out?.[0]) throw new Error('VoiceTut didn’t send any sound back. Try again.');
  const file = out[0];
  const root = (client.config?.root ?? '').replace(/\/$/, '');
  const response = await fetch(file.url ?? `${root}/gradio_api/file=${encodeURI(file.path)}`, { signal });
  if (!response.ok) throw new Error('The voice couldn’t be downloaded. Try again.');
  return new File([await response.blob()], voiceoverFileName(text, 'wav'), {
    type: 'audio/wav',
  });
}
