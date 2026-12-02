import { create } from 'zustand';
import { mediaFile, registerMedia, releaseAllMedia } from '../media/mediaRegistry';
import { emptyHistory } from '../commands/history';
import type { Project } from '../model/types';
import { createEmptyProject } from '../store/demoProject';
import { useEditor } from '../store/editorStore';
import { clearMedia, loadMedia, loadProject, mediaIds, saveMedia, saveProject } from './db';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

/** Save state for the top bar. */
export const useSaveStatus = create<{ status: SaveStatus; message?: string }>(() => ({ status: 'idle' }));

const SAVE_DELAY_MS = 400;

/** Loads the last project and its media from IndexedDB. Returns false when there's nothing saved. */
export async function restoreSession(): Promise<boolean> {
  const project = await loadProject();
  if (!project) return false;
  for (const asset of Object.values(project.assets)) {
    const stored = await loadMedia(asset.id).catch(() => undefined);
    if (stored) registerMedia(asset.id, new File([stored.blob], stored.name, { type: stored.type }));
  }
  useEditor.setState({ project, history: emptyHistory(), selection: [], playhead: 0, playing: false });
  useSaveStatus.setState({ status: 'saved' });
  return true;
}

/** Writes the project, plus any imported files not saved yet. */
async function persist(project: Project, savedMedia: Set<string>) {
  for (const asset of Object.values(project.assets)) {
    if (savedMedia.has(asset.id)) continue;
    const file = mediaFile(asset.id);
    if (!file) continue;
    await saveMedia(asset.id, file);
    savedMedia.add(asset.id);
  }
  await saveProject(project);
}

/** Saves the project shortly after each change. Returns a function that stops autosave. */
export function startAutosave(): () => void {
  const savedMedia = new Set<string>();
  void mediaIds()
    .then((ids) => ids.forEach((id) => savedMedia.add(String(id))))
    .catch(() => {});
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain = Promise.resolve();

  const unsubscribe = useEditor.subscribe((state, prev) => {
    if (state.project === prev.project) return;
    clearTimeout(timer);
    useSaveStatus.setState({ status: 'saving' });
    timer = setTimeout(() => {
      const { project } = useEditor.getState();
      chain = chain
        .then(() => persist(project, savedMedia))
        .then(() => useSaveStatus.setState({ status: 'saved', message: undefined }))
        .catch((error: unknown) => {
          const quota = error instanceof DOMException && error.name === 'QuotaExceededError';
          useSaveStatus.setState({
            status: 'error',
            message: quota ? 'Browser storage is full, so changes are not being saved.' : 'Changes could not be saved in this browser.',
          });
        });
    }, SAVE_DELAY_MS);
  });

  return () => {
    clearTimeout(timer);
    unsubscribe();
  };
}

/** Starts an empty project and removes the old one's saved media. */
/** Starts an empty project with the given title (the current one is replaced). */
export async function newProject(title: string): Promise<void> {
  useEditor.getState().setPlaying(false);
  releaseAllMedia();
  useEditor.setState({ project: createEmptyProject(title), history: emptyHistory(), selection: [], playhead: 0 });
  await clearMedia().catch(() => {});
}

