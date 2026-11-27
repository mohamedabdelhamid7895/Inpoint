import { describe, expect, it } from 'vitest';
import { framesToSeconds, framesToTimecode, secondsToFrames, timecodeToFrames } from './time';

describe('timecode', () => {
  it('formats frames as HH:MM:SS:FF', () => {
    expect(framesToTimecode(0, 30)).toBe('00:00:00:00');
    expect(framesToTimecode(29, 30)).toBe('00:00:00:29');
    expect(framesToTimecode(30, 30)).toBe('00:00:01:00');
    expect(framesToTimecode(30 * 3661 + 5, 30)).toBe('01:01:01:05');
  });

  it('clamps negative frames to zero', () => {
    expect(framesToTimecode(-10, 30)).toBe('00:00:00:00');
  });

  it('parses timecodes back to frames', () => {
    expect(timecodeToFrames('00:01:24:12', 30)).toBe(84 * 30 + 12);
    expect(timecodeToFrames(framesToTimecode(12345, 25), 25)).toBe(12345);
  });

  it('rejects invalid timecodes', () => {
    expect(timecodeToFrames('1:2:3', 30)).toBeNull();
    expect(timecodeToFrames('00:00:00:30', 30)).toBeNull();
    expect(timecodeToFrames('00:61:00:00', 30)).toBeNull();
  });

  it('converts between seconds and frames', () => {
    expect(secondsToFrames(1.5, 30)).toBe(45);
    expect(framesToSeconds(45, 30)).toBe(1.5);
  });
});
