import { describe, expect, it } from 'vitest';
import { applyCommand, revertCommand } from '../commands/commands';
import { setCaptions, setTranscript } from '../commands/clipCommands';
import { toSourceWords } from '../captions/transcribe';
import type { Project } from '../model/types';
import { createDemoProject } from '../store/demoProject';
import { alignWords, captionAt, pages, splitWords } from './captions';
import { setEnvelope } from './lipSync';

const FPS = 30;

describe('caption timing', () => {
  it('puts words on the voiced parts, in proportion to their length', () => {
    const envelope = new Float32Array(120);
    envelope.fill(1, 10, 40); // speech, a pause, then more speech
    envelope.fill(1, 70, 100);
    const words = alignWords('one two three four', 0, 120, envelope);
    expect(words.map((w) => w.text)).toEqual(['one', 'two', 'three', 'four']);
    expect(words[0].start).toBe(10);
    // No word starts inside the pause.
    for (const w of words) expect(w.start < 40 || w.start >= 70).toBe(true);
    expect(words[3].end).toBeLessThanOrEqual(100);
    // Without a voice, words spread over the whole stretch.
    expect(alignWords('a b', 0, 60)).toEqual([
      { text: 'a', start: 0, end: 30 },
      { text: 'b', start: 30, end: 60 },
    ]);
  });

  it('groups words into short pages, breaking at sentence ends and pauses', () => {
    const words = splitWords('Stop putting tomatoes in the fridge. They lose their taste').map((text, i) => ({ text, start: i * 10, end: i * 10 + 8 }));
    const result = pages(words, FPS).map((p) => p.map((w) => w.text).join(' '));
    expect(result[0]).toBe('Stop putting tomatoes in');
    expect(result[1]).toBe('the fridge.');
    expect(result.join(' ')).toBe('Stop putting tomatoes in the fridge. They lose their taste');
  });

  it('converts Whisper word times to source frames', () => {
    expect(toSourceWords([{ text: 'hi', start: 0.5, end: 0.9 }], FPS, 60)).toEqual([{ text: 'hi', start: 75, end: 87 }]);
  });
});

describe('captions on the video', () => {
  const withVoice = (): Project => {
    const project = createDemoProject();
    // The music clip stands in for a voice: 0–19 s on A1.
    setEnvelope('music', FPS, new Float32Array(60 * FPS).fill(1));
    return applyCommand(project, setTranscript(project, 'c-music', { text: 'Hello there friend. How are you', source: 'typed' })!);
  };

  it('shows the words being said, with the current word marked', () => {
    const project = withVoice();
    const first = captionAt(project, 0);
    expect(first?.words[0]).toBe('Hello');
    expect(first?.active).toBe(0);
    // Later words show later; the last page holds the last word.
    const shown = Array.from({ length: 60 * FPS }, (_, f) => captionAt(project, f)?.words.join(' ')).filter(Boolean);
    expect(shown.at(-1)).toMatch(/you$/);
    // Typed words fit the clip as it is on the timeline (0–19 s), not the whole 60 s file.
    expect(captionAt(project, 18 * FPS)?.words.join(' ')).toMatch(/you$/);
    expect(captionAt(project, 25 * FPS)).toBeNull();
  });

  it('can be switched off and on again, as an undoable step', () => {
    const project = withVoice();
    const hide = setCaptions(project, { show: false })!;
    expect(hide.label).toBe('Hide captions');
    const hidden = applyCommand(project, hide);
    expect(captionAt(hidden, 0)).toBeNull();
    expect(captionAt(revertCommand(hidden, hide), 0)).not.toBeNull();
    expect(setCaptions(project, { show: true })).toBeNull();
  });

  it('keep AI word timings across a trim, showing only the words in the clip', () => {
    let project = withVoice();
    const words = [
      { text: 'early', start: 0, end: 20 },
      { text: 'late', start: 400, end: 420 },
    ];
    project = applyCommand(project, setTranscript(project, 'c-music', { text: 'early late', source: 'ai', words })!);
    expect(captionAt(project, 405)?.words).toEqual(['late']);
    // Remove the captions: nothing shows.
    const cleared = applyCommand(project, setTranscript(project, 'c-music', null)!);
    expect(captionAt(cleared, 405)).toBeNull();
    expect(setTranscript(project, 'title', { text: 'x', source: 'typed' })).toBeNull();
  });
});
