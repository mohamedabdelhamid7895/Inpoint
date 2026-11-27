import { describe, expect, it } from 'vitest';
import { createDemoProject } from '../store/demoProject';
import { activeLayers, clockFrame, containScale, needsSeek, sourceTimeAt } from './scene';

const project = createDemoProject();

describe('activeLayers', () => {
  it('lists the clips under a frame, bottom track first', () => {
    const names = activeLayers(project, 2 * 30).map((l) => l.clip.name);
    expect(names).toEqual(['Music bed.mp3', 'Intro.mp4', 'Title']);
  });

  it('includes a clip on its first frame and excludes it on its end frame', () => {
    const interview = project.clips['c-interview'];
    expect(activeLayers(project, interview.start).map((l) => l.clip.id)).toContain('c-interview');
    expect(activeLayers(project, 14 * 30).map((l) => l.clip.id)).not.toContain('c-interview');
  });

  it('maps timeline frames into source time using the in-point', () => {
    const interview = project.clips['c-interview'];
    expect(sourceTimeAt(interview, interview.start, 30)).toBe(2);
    const layer = activeLayers(project, interview.start + 15).find((l) => l.clip.id === 'c-interview')!;
    expect(layer.sourceTime).toBe(2.5);
  });
});

describe('containScale', () => {
  it('letterboxes a 4:3 source in a 16:9 frame', () => {
    expect(containScale(1440, 1080, 1920, 1080)).toEqual([0.75, 1]);
  });

  it('pillarboxes a tall source and fills an exact match', () => {
    const [sx, sy] = containScale(1080, 1920, 1920, 1080);
    expect(sy).toBe(1);
    expect(sx).toBeCloseTo(0.316, 3);
    expect(containScale(1280, 720, 1920, 1080)).toEqual([1, 1]);
  });

  it('falls back to full frame for empty sizes', () => {
    expect(containScale(0, 0, 100, 100)).toEqual([1, 1]);
  });
});

describe('sync and clock', () => {
  it('only seeks a playing element when it drifts noticeably', () => {
    expect(needsSeek(1.0, 1.1, true, 30)).toBe(false);
    expect(needsSeek(1.0, 1.3, true, 30)).toBe(true);
  });

  it('seeks a paused element to within half a frame', () => {
    expect(needsSeek(1.0, 1.01, false, 30)).toBe(false);
    expect(needsSeek(1.0, 1.02, false, 30)).toBe(true);
  });

  it('advances frames with wall-clock time', () => {
    expect(clockFrame(100, 1000, 2000, 30)).toBe(130);
    expect(clockFrame(0, 0, 500, 25)).toBe(12.5);
  });
});
