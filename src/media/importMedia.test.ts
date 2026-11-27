import { describe, expect, it } from 'vitest';
import { importFiles, mediaKindOf } from './importMedia';

describe('mediaKindOf', () => {
  it('reads the MIME type first', () => {
    expect(mediaKindOf({ type: 'video/mp4', name: 'a.bin' })).toBe('video');
    expect(mediaKindOf({ type: 'audio/mpeg', name: 'a' })).toBe('audio');
    expect(mediaKindOf({ type: 'image/png', name: 'a' })).toBe('image');
  });

  it('falls back to the extension when the type is missing', () => {
    expect(mediaKindOf({ type: '', name: 'Clip.MOV' })).toBe('video');
    expect(mediaKindOf({ type: '', name: 'voice.opus' })).toBe('audio');
    expect(mediaKindOf({ type: 'application/octet-stream', name: 'logo.webp' })).toBe('image');
  });

  it('rejects other files', () => {
    expect(mediaKindOf({ type: 'application/pdf', name: 'brief.pdf' })).toBeNull();
    expect(mediaKindOf({ type: '', name: 'README' })).toBeNull();
  });
});

describe('importFiles', () => {
  it('reports unsupported files instead of throwing', async () => {
    const result = await importFiles([new File(['x'], 'notes.txt', { type: 'text/plain' })], 30);
    expect(result.assets).toEqual([]);
    expect(result.errors).toEqual(['notes.txt: not a video, audio or image file']);
  });
});
