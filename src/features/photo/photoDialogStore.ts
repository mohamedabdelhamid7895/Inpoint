import { create } from 'zustand';
import type { Id } from '../../model/types';

/** Opens the photo character dialog from anywhere: to make a new one, or to change a clip's face. */
export const usePhotoDialog = create<{ open: boolean; clipId: Id | null; show: (clipId?: Id) => void; hide: () => void }>((set) => ({
  open: false,
  clipId: null,
  show: (clipId) => set({ open: true, clipId: clipId ?? null }),
  hide: () => set({ open: false, clipId: null }),
}));
