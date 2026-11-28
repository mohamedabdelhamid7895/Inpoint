import { afterEach, describe, expect, it, vi } from 'vitest';
import { elevenLabsSpeak, elevenLabsVoices } from './providers';
import { encodeWav, splitForSpeech, voiceoverFileName } from './wav';

afterEach(() => vi.unstubAllGlobals());

describe('encodeWav', () => {
  it('writes a 16-bit mono PCM header and clamps samples', () => {
    const wav = new DataView(encodeWav(new Float32Array([0, 1, -1, 2]), 24_000));
    const text = (o: number, n: number) => String.fromCharCode(...new Uint8Array(wav.buffer, o, n));
    expect(text(0, 4)).toBe('RIFF');
    expect(text(8, 4)).toBe('WAVE');
    expect(wav.getUint32(24, true)).toBe(24_000);
    expect(wav.getUint16(34, true)).toBe(16);
    expect(wav.getUint32(40, true)).toBe(8);
    expect(wav.getInt16(46, true)).toBe(0x7fff);
    expect(wav.getInt16(48, true)).toBe(-0x8000);
    expect(wav.getInt16(50, true)).toBe(0x7fff);
  });
});

describe('splitForSpeech', () => {
  it('keeps whole sentences together up to the limit', () => {
    expect(splitForSpeech('One. Two!  Three?', 10)).toEqual(['One. Two!', 'Three?']);
    expect(splitForSpeech('مرحبا بكم. كيف حالكم؟', 300)).toEqual(['مرحبا بكم. كيف حالكم؟']);
  });

  it('cuts a very long sentence at word boundaries', () => {
    const chunks = splitForSpeech('word '.repeat(100), 50);
    expect(chunks.every((c) => c.length <= 50)).toBe(true);
    expect(chunks.join(' ').split(' ')).toHaveLength(100);
  });

  it('returns nothing for empty text', () => {
    expect(splitForSpeech('   ')).toEqual([]);
  });
});

describe('voiceoverFileName', () => {
  it('names the file after the first words', () => {
    expect(voiceoverFileName('Welcome to Cairo at night, friends', 'wav')).toBe('Voiceover – Welcome to Cairo at night,.wav');
    expect(voiceoverFileName('a/b', 'mp3')).toBe('Voiceover – ab.mp3');
  });
});

describe('ElevenLabs', () => {
  it('sends the text, model and key, and returns an MP3 file', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('mp3', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const file = await elevenLabsSpeak('Hello there', 'voice-1', ' key-123 ');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.elevenlabs.io/v1/text-to-speech/voice-1?output_format=mp3_44100_128');
    expect(init.headers['xi-api-key']).toBe('key-123');
    expect(JSON.parse(init.body)).toEqual({ text: 'Hello there', model_id: 'eleven_multilingual_v2' });
    expect(file.type).toBe('audio/mpeg');
    expect(file.name).toBe('Voiceover – Hello there.mp3');
  });

  it('explains a rejected key', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 401 })));
    await expect(elevenLabsSpeak('Hi', 'v', 'bad')).rejects.toThrow('didn’t accept this API key');
  });

  it('lists the account’s voices', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ voices: [{ voice_id: 'a', name: 'Aria' }] })));
    expect(await elevenLabsVoices('k')).toEqual([{ id: 'a', name: 'Aria' }]);
  });

  it('asks for text and a key before calling', async () => {
    await expect(elevenLabsSpeak('  ', 'v', 'k')).rejects.toThrow('Write some text first.');
    await expect(elevenLabsSpeak('Hi', 'v', ' ')).rejects.toThrow('Add your ElevenLabs API key first.');
  });
});
