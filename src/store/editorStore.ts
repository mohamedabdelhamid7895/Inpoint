import { create } from 'zustand';
import type { Command } from '../commands/commands';
import { emptyHistory, execute, redo, undo, type History } from '../commands/history';
import { projectDuration, type Id, type MediaAsset, type Project } from '../model/types';
import { createDemoProject } from './demoProject';

export interface EditorState {
  project: Project;
  history: History;
  /** Selected clip ids. */
  selection: Id[];
  /** Playhead position in frames. */
  playhead: number;
  /** True while the preview is playing. */
  playing: boolean;
  /** Before/after compare: draw clips without their colour grades. */
  showOriginal: boolean;
  /** Timeline zoom in pixels per second. */
  pxPerSecond: number;

  /** Runs a command through the history. A null command (invalid edit) is ignored. */
  dispatch: (command: Command | null) => boolean;
  undo: () => void;
  redo: () => void;
  select: (ids: Id[]) => void;
  setPlayhead: (frame: number) => void;
  setPlaying: (playing: boolean) => void;
  setShowOriginal: (showOriginal: boolean) => void;
  togglePlay: () => void;
  setZoom: (pxPerSecond: number) => void;
  /** Adds imported media to the project. Imports aren't part of the undo history. */
  addAssets: (assets: MediaAsset[]) => void;
}

export const MIN_ZOOM = 10;
export const MAX_ZOOM = 400;

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

export const createEditorStore = (project: Project = createDemoProject()) =>
  create<EditorState>()((set, get) => ({
    project,
    history: emptyHistory(),
    selection: [],
    playhead: 0,
    playing: false,
    showOriginal: false,
    pxPerSecond: 60,

    dispatch: (command) => {
      if (!command) return false;
      const { project: p, history } = get();
      const next = execute(p, history, command);
      // Drop selected ids that no longer exist (e.g. after a delete).
      const selection = get().selection.filter((id) => id in next.project.clips);
      set({ ...next, selection });
      return true;
    },
    undo: () => {
      const { project: p, history } = get();
      const next = undo(p, history);
      if (next) set({ ...next, selection: get().selection.filter((id) => id in next.project.clips) });
    },
    redo: () => {
      const { project: p, history } = get();
      const next = redo(p, history);
      if (next) set({ ...next, selection: get().selection.filter((id) => id in next.project.clips) });
    },
    select: (ids) => set({ selection: ids }),
    setPlayhead: (frame) => {
      const max = Math.max(projectDuration(get().project), 0);
      set({ playhead: clamp(Math.round(frame), 0, max) });
    },
    setPlaying: (playing) => set({ playing: playing && projectDuration(get().project) > 0 }),
    setShowOriginal: (showOriginal) => set({ showOriginal }),
    togglePlay: () => {
      const { playing, playhead, project } = get();
      const end = projectDuration(project);
      if (playing) return set({ playing: false });
      // Playing from the end starts again from the beginning.
      set({ playing: end > 0, playhead: playhead >= end ? 0 : playhead });
    },
    setZoom: (pxPerSecond) => set({ pxPerSecond: clamp(pxPerSecond, MIN_ZOOM, MAX_ZOOM) }),
    addAssets: (assets) => {
      if (assets.length === 0) return;
      const { project: p } = get();
      const added = Object.fromEntries(assets.map((a) => [a.id, a]));
      set({ project: { ...p, assets: { ...p.assets, ...added } } });
    },
  }));

export const useEditor = createEditorStore();
