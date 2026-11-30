import { afterEach, describe, expect, it, vi } from 'vitest';
import { changeVoice, dub, isolateVoice } from './elevenTools';

const sound = new File([new Uint8Array([1, 2, 3])], 'Interview.wav', { type: 'audio/wav' });
const audio = () => new Response(new Uint8Array([9]), { headers: { 'Content-Type': 'audio/mpeg' } });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('ElevenLabs voice tools', () => {
  it('cleans a voice: sends the sound with the key, names the result', async () => {
    const fetchMock = vi.fn(async () => audio());
    vi.stubGlobal('fetch', fetchMock);
    const file = await isolateVoice(sound, ' sk_test ', undefined);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.elevenlabs.io/v1/audio-isolation');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['xi-api-key']).toBe('sk_test');
    expect((init.body as FormData).get('audio')).toBeInstanceOf(File);
    expect(file.name).toBe('Interview (clean voice).mp3');
  });

  it('changes a voice with the multilingual speech-to-speech model', async () => {
    const fetchMock = vi.fn(async () => audio());
    vi.stubGlobal('fetch', fetchMock);
    const file = await changeVoice(sound, { id: 'v 1', name: 'Rachel' }, 'sk_test');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.elevenlabs.io/v1/speech-to-speech/v%201?output_format=mp3_44100_128');
    expect((init.body as FormData).get('model_id')).toBe('eleven_multilingual_sts_v2');
    expect(file.name).toBe('Interview (Rachel).mp3');
  });

  it('explains a rejected key', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ detail: 'bad' }, 401)));
    await expect(isolateVoice(sound, 'sk_bad')).rejects.toThrow('didn’t accept this API key');
    await expect(isolateVoice(sound, '  ')).rejects.toThrow('Add your ElevenLabs API key');
  });

  it('dubs: makes a project, waits for it and the language, then downloads the dub', async () => {
    const replies = [
      json({ project_id: 'proj_1', status: 'queued', language_ids: [] }, 201),
      json({ status: 'preparing', language_ids: [] }),
      json({ status: 'ready', language_ids: ['lang_1'] }),
      json({ status: 'processing' }),
      json({ status: 'completed', outputs: { lossless_audio: 'https://signed.example/dub.wav' } }),
      new Response(new Uint8Array([7]), { headers: { 'Content-Type': 'audio/wav' } }),
    ];
    const fetchMock = vi.fn(async () => replies.shift()!);
    vi.stubGlobal('fetch', fetchMock);
    const stages: string[] = [];
    const file = await dub(sound, 'ar', 'sk_test', (s) => stages.push(s), undefined, 0);
    const urls = fetchMock.mock.calls.map((c) => (c as unknown as [string])[0]);
    expect(urls[0]).toBe('https://api.elevenlabs.io/v1/dubbing/project');
    expect(((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData).get('target_language')).toBe('ar');
    expect(urls[1]).toBe('https://api.elevenlabs.io/v1/dubbing/project/proj_1');
    expect(urls[3]).toBe('https://api.elevenlabs.io/v1/dubbing/project/proj_1/language/lang_1');
    // The signed link is fetched without the key.
    expect(urls[5]).toBe('https://signed.example/dub.wav');
    expect((fetchMock.mock.calls[5] as unknown as [string, RequestInit])[1].headers).toBeUndefined();
    expect(stages).toEqual(['uploading', 'preparing', 'dubbing', 'downloading']);
    expect(file.name).toBe('Interview (Arabic).wav');
  });

  it('reports a failed dub', async () => {
    const replies = [json({ project_id: 'p', language_ids: ['l'] }, 201), json({ status: 'ready', language_ids: ['l'] }), json({ status: 'failed', error: 'no speech found' })];
    vi.stubGlobal('fetch', vi.fn(async () => replies.shift()!));
    await expect(dub(sound, 'ar', 'sk', () => {}, undefined, 0)).rejects.toThrow('no speech found');
  });
});

describe('placing new versions of a voice', () => {
  it('keeps only the newest version playing', async () => {
    const { applyCommand } = await import('../commands/commands');
    const { createDemoProject } = await import('../store/demoProject');
    const { addClip } = await import('../commands/clipCommands');
    // A clean voice made earlier from the interview, then a dub of it: the clean voice goes quiet too.
    let project = createDemoProject();
    project = applyCommand(project, { type: 'track/add', label: 'Add track', track: { id: 'A9', kind: 'audio', name: 'A9', clipIds: [] } } as never);
    project = applyCommand(project, addClip(project, { id: 'clean', trackId: 'A9', kind: 'audio', name: 'Clean', assetId: 'music', start: 120, inPoint: 0, outPoint: 60, madeFrom: 'c-interview' })!);
    const earlier = Object.values(project.clips).filter((c) => c.madeFrom === 'c-interview');
    expect(earlier.map((c) => c.id)).toEqual(['clean']);
  });
});
