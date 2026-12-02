import { beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyHistory } from '../commands/history';
import { mediaFile, registerMedia, releaseAllMedia } from '../media/mediaRegistry';
import { createDemoProject } from '../store/demoProject';
import { useEditor } from '../store/editorStore';
import { loadMedia, loadProject, resetConnection, saveProject } from './db';
import { newProject, restoreSession, startAutosave, useSaveStatus } from './session';

beforeEach(async () => {
  await resetConnection();
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('inpoint');
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
  releaseAllMedia();
  useEditor.setState({ project: createDemoProject(), history: emptyHistory(), selection: [], playhead: 0, playing: false });
});

describe('session persistence', () => {
  it('returns false when nothing is saved', async () => {
    expect(await restoreSession()).toBe(false);
  });

  it('autosaves the project and new media, then restores both', async () => {
    const stop = startAutosave();
    const file = new File(['fake video bytes'], 'Clip.mp4', { type: 'video/mp4' });
    registerMedia('asset-1', file);
    useEditor.getState().addAssets([{ id: 'asset-1', name: 'Clip.mp4', kind: 'video', durationFrames: 90 }]);
    expect(useSaveStatus.getState().status).toBe('saving');
    await vi.waitFor(() => expect(useSaveStatus.getState().status).toBe('saved'), { timeout: 3000 });
    stop();

    expect((await loadProject())?.assets['asset-1'].name).toBe('Clip.mp4');
    expect((await loadMedia('asset-1'))?.name).toBe('Clip.mp4');

    releaseAllMedia();
    useEditor.setState({ project: createDemoProject() });
    expect(await restoreSession()).toBe(true);
    expect(useEditor.getState().project.assets['asset-1']).toBeDefined();
    expect(mediaFile('asset-1')?.name).toBe('Clip.mp4');
  });

  it('restores a project even when its media is missing', async () => {
    const project = { ...createDemoProject(), name: 'Saved edit' };
    await saveProject(project);
    expect(await restoreSession()).toBe(true);
    expect(useEditor.getState().project.name).toBe('Saved edit');
    expect(useEditor.getState().history.past).toHaveLength(0);
  });

  it('starts an empty project with the default tracks', async () => {
    await newProject('Test project');
    const { project } = useEditor.getState();
    expect(Object.keys(project.clips)).toHaveLength(0);
    expect(project.tracks.map((t) => t.id)).toEqual(['T1', 'V2', 'V1', 'A1', 'A2']);
  });
});
