import { afterEach, describe, expect, it, vi } from 'vitest';
import { falImageModel, generateVideo, videoFileName, videoFromInteraction } from './providers';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => vi.unstubAllGlobals());

describe('AI video', () => {
  it('names files after the prompt', () => {
    expect(videoFileName('A strawberry, on a counter! talking to camera loudly now')).toBe('AI video – A strawberry on a counter talking.mp4');
  });

  it('finds the video in a Gemini Interactions response', () => {
    const body = { steps: [{ type: 'thought', content: [] }, { type: 'model_output', content: [{ type: 'video', data: 'AAAA', mime_type: 'video/mp4' }] }] };
    expect(videoFromInteraction(body)?.data).toBe('AAAA');
    expect(videoFromInteraction({ steps: [] })).toBeUndefined();
  });

  it('asks Gemini Omni for a vertical video with the key in a header', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        if (url.startsWith('data:')) return new Response('video-bytes');
        return json({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'video', data: 'dmlkZW8=', mime_type: 'video/mp4' }] }] });
      }),
    );
    const file = await generateVideo('google', { prompt: ' A talking apple ', aspect: '9:16', duration: 5, apiKey: ' key ' });
    expect(file.type).toBe('video/mp4');
    expect(calls[0].url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect((calls[0].init!.headers as Record<string, string>)['x-goog-api-key']).toBe('key');
    const init = calls[0].init!;
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ model: 'gemini-omni-1.1-flash', input: 'A talking apple', response_format: { type: 'video', aspect_ratio: '9:16' } });
  });

  it('runs a fal job through the queue: submit, poll, fetch the result and the file', async () => {
    const urls: string[] = [];
    let polls = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        urls.push(url);
        if (init?.method === 'POST') {
          expect(JSON.parse(init.body as string)).toEqual({ prompt: 'Fruit drama', duration: 20, aspect_ratio: '1:1' });
          expect((init.headers as Record<string, string>).Authorization).toBe('Key abc');
          return json({ status_url: 'https://queue.fal.run/x/requests/1/status', response_url: 'https://queue.fal.run/x/requests/1' });
        }
        if (url.endsWith('/status')) return json({ status: ++polls < 2 ? 'IN_PROGRESS' : 'COMPLETED' });
        if (url.endsWith('/requests/1')) return json({ video: { url: 'https://v3.fal.media/out.mp4' } });
        return new Response('mp4');
      }),
    );
    vi.useFakeTimers();
    const job = generateVideo('fal', { prompt: 'Fruit drama', aspect: '1:1', duration: 99, apiKey: 'abc' });
    await vi.runAllTimersAsync();
    const file = await job;
    vi.useRealTimers();
    expect(file.name).toBe('AI video – Fruit drama.mp4');
    expect(urls[0]).toBe('https://queue.fal.run/kling/v4/flash/text-to-video');
    expect(urls.at(-1)).toBe('https://v3.fal.media/out.mp4');
  });

  it('uses the image-to-video model when starting from an image', () => {
    expect(falImageModel('kling/v4/flash/text-to-video')).toBe('kling/v4/flash/image-to-video');
  });

  it('explains a rejected key and an unreachable service', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json({ error: { message: 'API key not valid' } }, 400)));
    await expect(generateVideo('google', { prompt: 'x', aspect: '16:9', duration: 5, apiKey: 'k' })).rejects.toThrow('Google returned an error (400): API key not valid');
    vi.stubGlobal('fetch', vi.fn(async () => json({ detail: 'Invalid key' }, 401)));
    await expect(generateVideo('fal', { prompt: 'x', aspect: '16:9', duration: 5, apiKey: 'k' })).rejects.toThrow('fal.ai didn’t accept this API key: Invalid key');
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    await expect(generateVideo('fal', { prompt: 'x', aspect: '16:9', duration: 5, apiKey: 'k' })).rejects.toThrow('Couldn’t reach fal.ai');
    await expect(generateVideo('fal', { prompt: ' ', aspect: '16:9', duration: 5, apiKey: 'k' })).rejects.toThrow('Describe the video first.');
  });
});
