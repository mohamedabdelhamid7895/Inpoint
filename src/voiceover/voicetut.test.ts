import { afterEach, describe, expect, it, vi } from 'vitest';
import { VOICETUT_SPACE, voiceTutRoot, voiceTutSpeak, voiceTutSpeakers } from './voicetut';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const sse = (...events: [string, unknown][]) =>
  new Response(events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join(''), { headers: { 'Content-Type': 'text/event-stream' } });
const wav = () => new Response(new Uint8Array([1, 2]), { headers: { 'Content-Type': 'audio/wav' } });
const space = 'https://mohammedaly22-voicetut-tts.hf.space';

afterEach(() => vi.unstubAllGlobals());

describe('VoiceTut (Egyptian Arabic)', () => {
  it('finds the Space’s own address, or uses a server address as given', () => {
    expect(voiceTutRoot(VOICETUT_SPACE)).toBe(space);
    expect(voiceTutRoot('')).toBe(space);
    expect(voiceTutRoot('http://127.0.0.1:7860/')).toBe('http://127.0.0.1:7860');
    expect(voiceTutRoot('abc.ngrok.app')).toBe('https://abc.ngrok.app');
  });

  it('speaks with a built-in voice: starts the job, reads its stream, downloads the WAV', async () => {
    const replies = [
      json({ event_id: 'e1' }),
      sse(['heartbeat', null], ['complete', [{ path: '/tmp/out.wav', url: `${space}/gradio_api/file=/tmp/out.wav` }, { rtf: 1 }]]),
      wav(),
    ];
    const fetchMock = vi.fn(async () => replies.shift()!);
    vi.stubGlobal('fetch', fetchMock);
    const file = await voiceTutSpeak('ازيك عامل ايه؟', { speaker: 'spk_19_female' }, { server: VOICETUT_SPACE, speed: 1.1 });
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0][0]).toBe(`${space}/gradio_api/call/synthesize`);
    expect(JSON.parse(calls[0][1].body as string)).toEqual({ data: ['ازيك عامل ايه؟', 'arz', 'speaker', 'spk_19_female', null, '', 32, 2, 1.1, true] });
    expect(calls[1][0]).toBe(`${space}/gradio_api/call/synthesize/e1`);
    expect(calls[2][0]).toBe(`${space}/gradio_api/file=/tmp/out.wav`);
    // No cookies, no token unless given.
    expect(calls[0][1].credentials).toBeUndefined();
    expect((calls[0][1].headers as Record<string, string>).Authorization).toBeUndefined();
    expect(file.type).toBe('audio/wav');
  });

  it('clones a voice: uploads the recording first, and sends the token when there is one', async () => {
    const replies = [json(['/tmp/gradio/me.wav']), json({ event_id: 'e2' }), sse(['complete', [{ path: '/tmp/clone.wav' }, {}]]), wav()];
    const fetchMock = vi.fn(async () => replies.shift()!);
    vi.stubGlobal('fetch', fetchMock);
    const reference = new File([new Uint8Array([0])], 'me.wav');
    await voiceTutSpeak('ده صوتي', { reference, referenceText: 'كلام' }, { server: 'http://127.0.0.1:7860', token: ' hf_abc ' });
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(calls[0][0]).toBe('http://127.0.0.1:7860/gradio_api/upload');
    expect((calls[0][1].body as FormData).get('files')).toBeInstanceOf(File);
    expect(JSON.parse(calls[1][1].body as string).data.slice(2, 6)).toEqual(['clone', '', { path: '/tmp/gradio/me.wav', meta: { _type: 'gradio.FileData' } }, 'كلام']);
    expect((calls[1][1].headers as Record<string, string>).Authorization).toBe('Bearer hf_abc');
    // Without a url, the file comes from the server's file route.
    expect(calls[3][0]).toBe('http://127.0.0.1:7860/gradio_api/file=/tmp/clone.wav');
  });

  it('explains when the free GPU time runs out, and when the server refuses', async () => {
    let replies: Response[] = [json({ event_id: 'e3' }), sse(['error', 'You have exceeded your GPU quota (60s requested vs. 0s left).'])];
    vi.stubGlobal('fetch', vi.fn(async () => replies.shift()!));
    await expect(voiceTutSpeak('مرحبا', { speaker: 'spk_01_male' }, { server: VOICETUT_SPACE })).rejects.toThrow('free GPU time on Hugging Face ran out');
    replies = [json({ event_id: 'e4' }), sse(['error', null])];
    await expect(voiceTutSpeak('مرحبا', { speaker: 'nope' }, { server: VOICETUT_SPACE })).rejects.toThrow('couldn’t make the voice. Check the text and the voice');
    replies = [new Response('', { status: 404 })];
    await expect(voiceTutSpeak('مرحبا', { speaker: 'x' }, { server: 'https://wrong.example' })).rejects.toThrow('isn’t at that address');
  });

  it('says plainly when the Space can’t be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(voiceTutSpeak('مرحبا', { speaker: 'x' }, { server: VOICETUT_SPACE })).rejects.toThrow('Couldn’t reach VoiceTut at mohammedaly22-voicetut-tts.hf.space');
  });

  it('refuses text longer than the server takes', async () => {
    await expect(voiceTutSpeak('ا'.repeat(3001), { speaker: 'spk_01_male' }, { server: VOICETUT_SPACE })).rejects.toThrow('up to 3000 characters');
  });

  it('lists the server’s voices with their Arabic names', async () => {
    const replies = [json({ event_id: 'e5' }), sse(['complete', [{ speakers: [{ speaker_id: 'spk_19_female', speaker_name: 'Yara', arabic_name: 'يارا', gender: 'female' }] }]])];
    vi.stubGlobal('fetch', vi.fn(async () => replies.shift()!));
    expect(await voiceTutSpeakers({ server: VOICETUT_SPACE })).toEqual([{ id: 'spk_19_female', name: 'Yara', arabicName: 'يارا', gender: 'female' }]);
  });
});
