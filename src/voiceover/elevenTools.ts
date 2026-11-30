import { mediaFile } from '../media/mediaRegistry';
import type { Clip, Project } from '../model/types';
import { ELEVENLABS, elevenLabsError } from './providers';
import { encodeWav } from './wav';

/**
 * ElevenLabs tools for a clip's sound, with the user's own API key: clean the voice (Voice
 * Isolator), change it to another voice (speech to speech) and dub it into another language.
 * Only the part of the file the clip uses is sent, so a trimmed clip costs only its length.
 */

/** Languages offered for dubbing (BCP-47), Arabic first. */
export const DUB_LANGUAGES = [
  { code: 'ar', label: 'Arabic' },
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'it', label: 'Italian' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'tr', label: 'Turkish' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'zh', label: 'Chinese' },
];

/** The sound of the part of the file a clip uses, as a WAV file. */
export async function clipSoundFile(project: Project, clip: Clip, maxSeconds = Infinity): Promise<File> {
  const file = clip.assetId ? mediaFile(clip.assetId) : undefined;
  if (!file) throw new Error('The clip’s file isn’t loaded. Import it again.');
  const context = new OfflineAudioContext(1, 1, 44_100);
  let decoded: AudioBuffer;
  try {
    decoded = await context.decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('This clip has no sound.');
  }
  const from = Math.floor((clip.inPoint / project.fps) * decoded.sampleRate);
  const to = Math.min(decoded.length, Math.ceil((clip.outPoint / project.fps) * decoded.sampleRate), from + Math.floor(maxSeconds * decoded.sampleRate));
  // Mix to mono: ElevenLabs works on the voice, and it halves the upload.
  const mono = new Float32Array(Math.max(0, to - from));
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const channel = decoded.getChannelData(c);
    for (let i = 0; i < mono.length; i++) mono[i] += channel[from + i] / decoded.numberOfChannels;
  }
  if (!mono.length) throw new Error('This clip has no sound.');
  const base = clip.name.replace(/\.[^.]+$/, '');
  return new File([encodeWav(mono, decoded.sampleRate)], `${base}.wav`, { type: 'audio/wav' });
}

const named = (blob: Blob, name: string) => {
  const ext = blob.type.includes('wav') ? 'wav' : blob.type.includes('mpeg') || blob.type.includes('mp3') ? 'mp3' : 'mp3';
  return new File([blob], `${name}.${ext}`, { type: blob.type || 'audio/mpeg' });
};

function key(apiKey: string) {
  if (!apiKey.trim()) throw new Error('Add your ElevenLabs API key first.');
  return { 'xi-api-key': apiKey.trim() };
}

/** Removes background noise, music and room sound, keeping the voice. */
export async function isolateVoice(sound: File, apiKey: string, signal?: AbortSignal): Promise<File> {
  const form = new FormData();
  form.append('audio', sound);
  const response = await fetch(`${ELEVENLABS}/audio-isolation`, { method: 'POST', headers: key(apiKey), body: form, signal });
  if (!response.ok) throw await elevenLabsError(response);
  return named(await response.blob(), `${sound.name.replace(/\.[^.]+$/, '')} (clean voice)`);
}

/** Says the same words, with the same timing and feeling, in another voice. */
export async function changeVoice(sound: File, voice: { id: string; name: string }, apiKey: string, signal?: AbortSignal): Promise<File> {
  const form = new FormData();
  form.append('audio', sound);
  form.append('model_id', 'eleven_multilingual_sts_v2');
  form.append('remove_background_noise', 'true');
  const url = `${ELEVENLABS}/speech-to-speech/${encodeURIComponent(voice.id)}?output_format=mp3_44100_128`;
  const response = await fetch(url, { method: 'POST', headers: key(apiKey), body: form, signal });
  if (!response.ok) throw await elevenLabsError(response);
  return named(await response.blob(), `${sound.name.replace(/\.[^.]+$/, '')} (${voice.name})`);
}

export type DubStage = 'uploading' | 'preparing' | 'dubbing' | 'downloading';

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(new DOMException('Cancelled', 'AbortError'));
      },
      { once: true },
    );
  });

/**
 * Dubs the voice into another language with ElevenLabs Dubbing: makes a project with the
 * target language, waits for it to be prepared and dubbed, then downloads the dubbed audio.
 */
export async function dub(
  sound: File,
  language: string,
  apiKey: string,
  onStage: (stage: DubStage) => void,
  signal?: AbortSignal,
  pollMs = 4000,
  timeoutMs = 20 * 60_000,
): Promise<File> {
  const headers = key(apiKey);
  onStage('uploading');
  const form = new FormData();
  form.append('file', sound);
  form.append('target_language', language);
  form.append('reference', `Inpoint: ${sound.name}`.slice(0, 500));
  const created = await fetch(`${ELEVENLABS}/dubbing/project`, { method: 'POST', headers, body: form, signal });
  if (!created.ok) throw await elevenLabsError(created);
  const project = (await created.json()) as { project_id: string; language_ids?: string[] };
  const base = `${ELEVENLABS}/dubbing/project/${encodeURIComponent(project.project_id)}`;
  const deadline = Date.now() + timeoutMs;
  const get = async <T,>(url: string): Promise<T> => {
    const response = await fetch(url, { headers, signal });
    if (!response.ok) throw await elevenLabsError(response);
    return (await response.json()) as T;
  };

  // The project is prepared (transcribed) first; the language target made with it waits for that.
  onStage('preparing');
  let languageId = project.language_ids?.[0];
  for (;;) {
    const state = await get<{ status: string; language_ids?: string[]; error?: string }>(base);
    if (state.status === 'failed') throw new Error(`ElevenLabs couldn’t prepare this clip${state.error ? `: ${state.error}` : '.'}`);
    languageId = languageId ?? state.language_ids?.[0];
    if (state.status === 'ready' && languageId) break;
    if (Date.now() > deadline) throw new Error('Dubbing is taking too long. Try a shorter clip.');
    await wait(pollMs, signal);
  }

  onStage('dubbing');
  let download = '';
  for (;;) {
    const target = await get<{ status: string; error?: string; outputs?: { lossless_audio?: string } }>(`${base}/language/${encodeURIComponent(languageId)}`);
    if (target.status === 'failed') throw new Error(`ElevenLabs couldn’t dub this clip${target.error ? `: ${target.error}` : '.'}`);
    if (target.status === 'completed' && target.outputs?.lossless_audio) {
      download = target.outputs.lossless_audio;
      break;
    }
    if (Date.now() > deadline) throw new Error('Dubbing is taking too long. Try a shorter clip.');
    await wait(pollMs, signal);
  }

  onStage('downloading');
  // A signed link: no key needed (or wanted) on it.
  const audio = await fetch(download, { signal });
  if (!audio.ok) throw new Error('The dubbed audio couldn’t be downloaded. Try again.');
  const label = DUB_LANGUAGES.find((l) => l.code === language)?.label ?? language;
  const blob = await audio.blob();
  return new File([blob], `${sound.name.replace(/\.[^.]+$/, '')} (${label}).wav`, { type: blob.type || 'audio/wav' });
}
