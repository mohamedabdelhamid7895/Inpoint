import { afterEach, describe, expect, it, vi } from 'vitest';

const submit = vi.fn();
const predict = vi.fn();
const connect = vi.fn(async () => ({ submit, predict, config: { root: 'https://space.example' } }));
vi.mock('@gradio/client', () => ({ Client: { connect }, handle_file: (f: File) => ({ handled: f.name }) }));

const { voiceTutSpeak, voiceTutSpeakers, VOICETUT_SPACE } = await import('./voicetut');

/** A queued Gradio job that yields the given messages. */
const job = (...messages: unknown[]) => ({
  cancel: vi.fn(),
  async *[Symbol.asyncIterator]() {
    for (const m of messages) yield m;
  },
});

afterEach(() => {
  vi.unstubAllGlobals();
  submit.mockReset();
  predict.mockReset();
});

describe('VoiceTut (Egyptian Arabic)', () => {
  it('speaks with a built-in voice through the Space, and downloads the WAV', async () => {
    submit.mockReturnValue(job({ type: 'status', stage: 'pending' }, { type: 'data', data: [{ path: '/tmp/out.wav', url: 'https://space.example/file/out.wav' }, {}] }));
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1, 2]), { headers: { 'Content-Type': 'audio/wav' } }));
    vi.stubGlobal('fetch', fetchMock);
    const file = await voiceTutSpeak('ازيك عامل ايه؟', { speaker: 'spk_19_female' }, { server: VOICETUT_SPACE, speed: 1.1 });
    expect(connect).toHaveBeenCalledWith('mohammedaly22/VoiceTut-TTS', { events: ['data', 'status'] });
    expect(submit).toHaveBeenCalledWith('/synthesize', ['ازيك عامل ايه؟', 'arz', 'speaker', 'spk_19_female', null, '', 32, 2, 1.1, true]);
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe('https://space.example/file/out.wav');
    expect(file.type).toBe('audio/wav');
  });

  it('clones a voice from a short recording, with a token for the user’s own GPU time', async () => {
    submit.mockReturnValue(job({ type: 'data', data: [{ path: '/tmp/clone.wav' }, {}] }));
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([1]), { headers: { 'Content-Type': 'audio/wav' } }));
    vi.stubGlobal('fetch', fetchMock);
    const reference = new File([new Uint8Array([0])], 'me.wav');
    await voiceTutSpeak('ده صوتي', { reference, referenceText: 'كلام' }, { server: 'https://my.server/', token: ' hf_abc ' });
    expect(connect).toHaveBeenLastCalledWith('https://my.server/', { events: ['data', 'status'], hf_token: 'hf_abc' });
    expect(submit.mock.calls[0][1].slice(2, 6)).toEqual(['clone', '', { handled: 'me.wav' }, 'كلام']);
    // Without a url, the file comes from the server's file route.
    expect((fetchMock.mock.calls[0] as unknown as [string])[0]).toBe('https://space.example/gradio_api/file=/tmp/clone.wav');
  });

  it('explains when the free GPU time runs out', async () => {
    submit.mockReturnValue(job({ type: 'status', stage: 'error', message: 'You have exceeded your GPU quota (60s requested vs. 0s left).' }));
    await expect(voiceTutSpeak('مرحبا', { speaker: 'spk_01_male' }, { server: VOICETUT_SPACE })).rejects.toThrow('free GPU time on Hugging Face ran out');
  });

  it('refuses text longer than the server takes', async () => {
    await expect(voiceTutSpeak('ا'.repeat(3001), { speaker: 'spk_01_male' }, { server: VOICETUT_SPACE })).rejects.toThrow('up to 3000 characters');
  });

  it('lists the server’s voices with their Arabic names', async () => {
    predict.mockResolvedValue({ data: [{ speakers: [{ speaker_id: 'spk_19_female', speaker_name: 'Yara', arabic_name: 'يارا', gender: 'female' }] }] });
    expect(await voiceTutSpeakers({ server: VOICETUT_SPACE })).toEqual([{ id: 'spk_19_female', name: 'Yara', arabicName: 'يارا', gender: 'female' }]);
  });
});
