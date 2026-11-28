import { describe, expect, it } from 'vitest';
import { applyCommand } from '../commands/commands';
import { setTransition } from '../commands/clipCommands';
import { createDemoProject } from '../store/demoProject';
import { clipFrameTimes, exportProject, ExportError } from './exportVideo';

describe('clipFrameTimes', () => {
  const project = createDemoProject();

  it('lists one source time per timeline frame, from the in-point', () => {
    const interview = project.clips['c-interview'];
    const times = clipFrameTimes(project, interview, 20);
    expect(times).toHaveLength(10 * 30);
    expect(times[0]).toBe(2);
    expect(times[30]).toBe(3);
  });

  it('runs through a transition tail and holds the last frame past the source end', () => {
    const withFade = applyCommand(project, setTransition(project, 'c-interview', { type: 'crossfade', duration: 60 })!);
    const intro = withFade.clips['c-intro'];
    const times = clipFrameTimes(withFade, intro, 4.5);
    expect(times).toHaveLength(4 * 30 + 60);
    expect(times.at(-1)).toBeCloseTo(4.5 - 1 / 30);
  });
});

describe('exportProject', () => {
  it('refuses an empty timeline', async () => {
    const empty = { ...createDemoProject(), clips: {}, tracks: [] };
    await expect(exportProject(empty, { width: 1280, height: 720, quality: 'standard' })).rejects.toBeInstanceOf(ExportError);
  });

  it('explains when the browser can’t encode video', async () => {
    await expect(exportProject(createDemoProject(), { width: 1280, height: 720, quality: 'standard' })).rejects.toMatchObject({
      kind: 'unsupported',
    });
  });
});
