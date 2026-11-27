import { describe, expect, it } from 'vitest';
import { adjacentTrack, clipEdges, firstFreeStart, snapClipStart, snapFrame, tickStepSeconds, trackEnd } from './timeline';
import { createDemoProject } from '../store/demoProject';

describe('snapping', () => {
  it('snaps to the closest target within the threshold', () => {
    expect(snapFrame(103, [100, 110], 5)).toBe(100);
    expect(snapFrame(107, [100, 110], 5)).toBe(110);
    expect(snapFrame(120, [100, 110], 5)).toBe(120);
  });

  it('snaps a moving clip by its start or its end, whichever is closer', () => {
    expect(snapClipStart(98, 50, [100], 5)).toBe(100);
    expect(snapClipStart(52, 50, [100], 5)).toBe(50);
    expect(snapClipStart(200, 50, [100], 5)).toBe(200);
  });

  it('collects clip edges except the one being dragged', () => {
    const project = createDemoProject();
    const all = clipEdges(project);
    const edges = clipEdges(project, 'c-broll');
    expect(all).toHaveLength(Object.keys(project.clips).length * 2);
    expect(edges).toHaveLength(all.length - 2);
  });
});

describe('ruler', () => {
  it('keeps labels at least 80px apart', () => {
    expect(tickStepSeconds(100)).toBe(1);
    expect(tickStepSeconds(60)).toBe(2);
    expect(tickStepSeconds(10)).toBe(10);
  });
});

describe('placement helpers', () => {
  const project = createDemoProject();

  it('finds the first free start on a busy track', () => {
    expect(firstFreeStart(project, 'V1', 0, 30)).toBe(19 * 30);
    expect(firstFreeStart(project, 'T1', 0, 60)).toBe(4 * 30);
    expect(firstFreeStart(project, 'T1', 0, 30)).toBe(0);
    expect(firstFreeStart(project, 'V2', 50, 30)).toBe(50);
    expect(firstFreeStart(project, 'V1', -10, 30, 'c-intro')).toBe(0);
  });

  it('reports where a track ends', () => {
    expect(trackEnd(project, 'V1')).toBe(19 * 30);
    expect(trackEnd(project, 'V2')).toBe(0);
  });

  it('finds the nearest track of the same kind', () => {
    expect(adjacentTrack(project, 'V1', -1)).toBe('V2');
    expect(adjacentTrack(project, 'V2', -1)).toBeUndefined();
    expect(adjacentTrack(project, 'V2', 1)).toBe('V1');
    expect(adjacentTrack(project, 'A1', -1)).toBeUndefined();
  });
});
