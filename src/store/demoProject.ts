import { UNTITLED } from '../model/projectTitle';
import type { Project } from '../model/types';

const FPS = 30;
const s = (seconds: number) => Math.round(seconds * FPS);

/** A small sample project so the editor has something to show before import lands (phase 2). */
export function createDemoProject(): Project {
  return {
    id: 'demo',
    name: UNTITLED,
    fps: FPS,
    width: 1920,
    height: 1080,
    assets: {
      intro: { id: 'intro', name: 'Intro.mp4', kind: 'video', durationFrames: s(6) },
      interview: { id: 'interview', name: 'Interview.mp4', kind: 'video', durationFrames: s(20) },
      broll: { id: 'broll', name: 'City B-roll.mp4', kind: 'video', durationFrames: s(8) },
      music: { id: 'music', name: 'Music bed.mp3', kind: 'audio', durationFrames: s(60) },
    },
    tracks: [
      { id: 'T1', kind: 'text', name: 'T1', clipIds: ['title'] },
      { id: 'V2', kind: 'video', name: 'V2', clipIds: [] },
      { id: 'V1', kind: 'video', name: 'V1', clipIds: ['c-intro', 'c-interview', 'c-broll'] },
      { id: 'A1', kind: 'audio', name: 'A1', clipIds: ['c-music'] },
    ],
    clips: {
      title: {
        id: 'title',
        trackId: 'T1',
        kind: 'text',
        name: 'Title',
        assetId: null,
        start: s(1),
        inPoint: 0,
        outPoint: s(3),
        text: { content: 'Title', size: 9, color: '#ffffff', position: 'bottom' },
      },
      'c-intro': { id: 'c-intro', trackId: 'V1', kind: 'video', name: 'Intro.mp4', assetId: 'intro', start: 0, inPoint: 0, outPoint: s(4) },
      'c-interview': { id: 'c-interview', trackId: 'V1', kind: 'video', name: 'Interview.mp4', assetId: 'interview', start: s(4), inPoint: s(2), outPoint: s(12) },
      'c-broll': { id: 'c-broll', trackId: 'V1', kind: 'video', name: 'City B-roll.mp4', assetId: 'broll', start: s(14), inPoint: 0, outPoint: s(5) },
      'c-music': { id: 'c-music', trackId: 'A1', kind: 'audio', name: 'Music bed.mp3', assetId: 'music', start: 0, inPoint: 0, outPoint: s(19) },
    },
  };
}

/** An empty project with the default tracks. */
export function createEmptyProject(name = UNTITLED): Project {
  return {
    id: `project-${Date.now().toString(36)}`,
    name,
    fps: FPS,
    width: 1920,
    height: 1080,
    assets: {},
    clips: {},
    tracks: [
      { id: 'T1', kind: 'text', name: 'T1', clipIds: [] },
      { id: 'V2', kind: 'video', name: 'V2', clipIds: [] },
      { id: 'V1', kind: 'video', name: 'V1', clipIds: [] },
      { id: 'A1', kind: 'audio', name: 'A1', clipIds: [] },
      { id: 'A2', kind: 'audio', name: 'A2', clipIds: [] },
    ],
  };
}
