import { clipEnd, DEFAULT_CAPTIONS, type CaptionSettings, type CaptionWord, type Clip, type Project } from '../model/types';
import { envelopeNow } from './lipSync';

/**
 * Captions, Reels style: the words of whoever is speaking, a few at a time, with the word
 * being said highlighted. Words come from a clip's transcript: timed by AI transcription
 * when it has timings, otherwise spread over the parts of the clip where the voice is loud.
 * Everything depends only on the frame, so preview and export show the same captions.
 */

export const captionSettings = (project: Project): CaptionSettings => project.captions ?? DEFAULT_CAPTIONS;

/** Splits text into words, keeping punctuation with its word. */
export const splitWords = (text: string): string[] => text.split(/\s+/).filter(Boolean);

/**
 * Times words across a stretch of source frames. With a loudness envelope, words land on the
 * voiced parts (pauses get none); each word gets time in proportion to its length.
 */
export function alignWords(text: string, from: number, to: number, envelope?: Float32Array | null): CaptionWord[] {
  const words = splitWords(text);
  if (!words.length || to <= from) return [];
  // Voiced stretches: loud frames, with short gaps (under 6 frames) bridged.
  let segments: [number, number][] = [];
  if (envelope) {
    let start = -1;
    let quiet = 0;
    for (let f = from; f < to; f++) {
      const loud = (envelope[f] ?? 0) > 0.12;
      if (loud) {
        if (start < 0) start = f;
        quiet = 0;
      } else if (start >= 0 && ++quiet > 6) {
        segments.push([start, f - quiet + 1]);
        start = -1;
        quiet = 0;
      }
    }
    if (start >= 0) segments.push([start, to - quiet]);
    segments = segments.filter(([a, b]) => b > a);
  }
  if (!segments.length) segments = [[from, to]];
  const voiced = segments.reduce((sum, [a, b]) => sum + (b - a), 0);
  const weights = words.map((w) => w.length + 2);
  const total = weights.reduce((a, b) => a + b, 0);
  // Map a position along the voiced time back to a source frame.
  const frameAt = (position: number) => {
    let left = position;
    for (const [a, b] of segments) {
      if (left <= b - a) return a + left;
      left -= b - a;
    }
    return segments[segments.length - 1][1];
  };
  const out: CaptionWord[] = [];
  let acc = 0;
  words.forEach((text, i) => {
    const start = frameAt((acc / total) * voiced);
    acc += weights[i];
    const end = frameAt((acc / total) * voiced);
    out.push({ text, start: Math.round(start), end: Math.max(Math.round(start) + 1, Math.round(end)) });
  });
  return out;
}

const aligned = new Map<string, CaptionWord[]>();

/** A clip's words, timed in source frames. */
export function wordsFor(project: Project, clip: Clip): CaptionWord[] {
  const transcript = clip.transcript;
  if (!transcript?.text.trim()) return [];
  if (transcript.words?.length) return transcript.words;
  const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
  // A voiceover's script covers its whole file (so split halves keep their words); typed
  // words describe what's in the clip as it is on the timeline.
  const [from, to] = transcript.source === 'script' ? [0, asset?.durationFrames ?? clip.outPoint] : [clip.inPoint, clip.outPoint];
  const envelope = asset ? envelopeNow(asset.id, project.fps) : undefined;
  const key = `${asset?.id ?? clip.id}|${from}-${to}|${envelope ? 'v' : '-'}|${transcript.text}`;
  let words = aligned.get(key);
  if (!words) {
    words = alignWords(transcript.text, from, to, envelope);
    aligned.set(key, words);
    if (aligned.size > 64) aligned.delete(aligned.keys().next().value!);
  }
  return words;
}

export interface CaptionPage {
  words: string[];
  /** Index of the word being said, or -1 between words. */
  active: number;
}

const MAX_CHARS = 24;
const MAX_WORDS = 5;

/** Groups words into short pages: a few words, breaking at sentence ends and pauses. */
export function pages(words: CaptionWord[], fps: number): CaptionWord[][] {
  const out: CaptionWord[][] = [];
  let page: CaptionWord[] = [];
  let chars = 0;
  for (const word of words) {
    const previous = page[page.length - 1];
    const pause = previous && word.start - previous.end > fps * 0.5;
    if (page.length && (chars + word.text.length > MAX_CHARS || page.length >= MAX_WORDS || pause)) {
      out.push(page);
      page = [];
      chars = 0;
    }
    page.push(word);
    chars += word.text.length + 1;
    if (/[.!?؟]$/.test(word.text)) {
      out.push(page);
      page = [];
      chars = 0;
    }
  }
  if (page.length) out.push(page);
  return out;
}

/** The caption on screen at a frame, if any. */
export function captionAt(project: Project, frame: number): CaptionPage | null {
  if (!captionSettings(project).show) return null;
  const order = new Map(project.tracks.map((t, i) => [t.id, i]));
  const speaking = Object.values(project.clips)
    .filter((c) => (c.kind === 'audio' || c.kind === 'video') && c.transcript?.text.trim() && c.start <= frame && frame < clipEnd(c))
    // Voices first (audio clips), then the lowest track: where voiceovers land.
    .sort((a, b) => (a.kind === b.kind ? (order.get(b.trackId) ?? 0) - (order.get(a.trackId) ?? 0) : a.kind === 'audio' ? -1 : 1));
  for (const clip of speaking) {
    const source = frame - clip.start + clip.inPoint;
    const words = wordsFor(project, clip).filter((w) => w.end > clip.inPoint && w.start < clip.outPoint);
    // The latest page that has started; it stays up a moment after its last word.
    const current = pages(words, project.fps)
      .filter((page) => page[0].start <= source)
      .pop();
    if (current && source < current[current.length - 1].end + project.fps * 0.4) {
      const active = current.findIndex((w) => source >= w.start && source < w.end);
      return { words: current.map((w) => w.text), active };
    }
  }
  return null;
}
