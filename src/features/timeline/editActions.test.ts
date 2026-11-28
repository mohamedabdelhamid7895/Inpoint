import { beforeEach, describe, expect, it } from 'vitest';
import { emptyHistory } from '../../commands/history';
import { clipEnd } from '../../model/types';
import { createDemoProject } from '../../store/demoProject';
import { useEditor } from '../../store/editorStore';
import { newTrackCommand, placeAsset, placeAssetAtPlayhead } from '../library/libraryActions';
import { addTextAtPlayhead, addTransitionAtCut, moveSelectionToTrack, nudgeSelection, rippleDeleteSelection, splitAtPlayhead, trimSelectionToPlayhead } from './editActions';

const state = () => useEditor.getState();
const clip = (id: string) => state().project.clips[id];

beforeEach(() => {
  useEditor.setState({ project: createDemoProject(), history: emptyHistory(), selection: [], playhead: 0, playing: false });
});

describe('edit actions', () => {
  it('nudges several clips as one undo step', () => {
    state().select(['c-broll', 'title']);
    expect(nudgeSelection(30)).toBe(true);
    expect(clip('c-broll').start).toBe(15 * 30);
    expect(clip('title').start).toBe(2 * 30);
    expect(state().history.past).toHaveLength(1);
  });

  it('does nothing when a nudge would overlap', () => {
    state().select(['c-interview']);
    expect(nudgeSelection(-1)).toBe(false);
  });

  it('moves a clip to the video track above and back', () => {
    state().select(['c-interview']);
    expect(moveSelectionToTrack(-1)).toBe(true);
    expect(clip('c-interview').trackId).toBe('V2');
    expect(moveSelectionToTrack(-1)).toBe(false);
    expect(moveSelectionToTrack(1)).toBe(true);
    expect(clip('c-interview').trackId).toBe('V1');
  });

  it('trims the selection to the playhead', () => {
    state().select(['c-interview']);
    state().setPlayhead(10 * 30);
    expect(trimSelectionToPlayhead('end')).toBe(true);
    expect(clipEnd(clip('c-interview'))).toBe(10 * 30);
  });

  it('ripple deletes the selection', () => {
    state().select(['c-intro']);
    expect(rippleDeleteSelection()).toBe(true);
    expect(clip('c-interview').start).toBe(0);
  });

  it('splits only the selected clip when there is a selection', () => {
    state().select(['c-music']);
    state().setPlayhead(60);
    const before = Object.keys(state().project.clips).length;
    expect(splitAtPlayhead()).toBe(true);
    expect(Object.keys(state().project.clips).length).toBe(before + 1);
  });
});

describe('placeAsset', () => {
  it('appends to the end of the first matching track and selects the new clip', () => {
    expect(placeAsset('broll')).toBe(true);
    const [id] = state().selection;
    expect(clip(id).trackId).toBe('V2');
    expect(clip(id).start).toBe(0);
  });

  it('moves a drop on a busy spot to the next free gap', () => {
    expect(placeAsset('intro', { trackId: 'V1', start: 30 })).toBe(true);
    expect(clip(state().selection[0]).start).toBe(19 * 30);
  });

  it('refuses a track of the wrong kind', () => {
    expect(placeAsset('music', { trackId: 'V1', start: 0 })).toBe(false);
    expect(placeAsset('missing')).toBe(false);
  });
});

describe('addTextAtPlayhead', () => {
  it('adds a text clip at the playhead and selects it', () => {
    state().setPlayhead(5 * 30);
    expect(addTextAtPlayhead()).toBe(true);
    const [id] = state().selection;
    expect(clip(id)).toMatchObject({ trackId: 'T1', kind: 'text', start: 5 * 30 });
  });

  it('moves to the next free gap when the playhead is over another title', () => {
    state().setPlayhead(2 * 30);
    expect(addTextAtPlayhead()).toBe(true);
    expect(clip(state().selection[0]).start).toBe(4 * 30);
    expect(state().playhead).toBe(4 * 30);
  });
});

describe('addTransitionAtCut', () => {
  it('adds a crossfade at the cut nearest the playhead and selects that clip', () => {
    state().setPlayhead(4 * 30 + 10);
    expect(addTransitionAtCut()).toBe(true);
    expect(state().selection).toEqual(['c-interview']);
    expect(clip('c-interview').transitionIn).toEqual({ type: 'crossfade', duration: 15 });
  });

  it('does nothing when there is no cut nearby', () => {
    state().setPlayhead(10 * 30);
    expect(addTransitionAtCut()).toBe(false);
  });
});

describe('placeAssetAtPlayhead', () => {
  it('uses the first track of the kind that is free at the playhead', () => {
    state().setPlayhead(2 * 30);
    useEditor.setState({ project: { ...state().project, tracks: [...state().project.tracks, { id: 'A2', kind: 'audio', name: 'A2', clipIds: [] }] } });
    expect(placeAssetAtPlayhead('music')).toBe(true);
    expect(clip(state().selection[0])).toMatchObject({ trackId: 'A2', start: 2 * 30 });
  });
});

describe('placeAssetAtPlayhead with every track busy', () => {
  it('adds a new audio track for the clip, and one undo removes both', () => {
    state().setPlayhead(2 * 30);
    expect(placeAssetAtPlayhead('music')).toBe(true);
    const placed = clip(state().selection[0]);
    expect(placed).toMatchObject({ trackId: 'A2', start: 2 * 30 });
    expect(state().project.tracks.map((t) => t.id)).toEqual(['T1', 'V2', 'V1', 'A1', 'A2']);
    expect(state().history.past).toHaveLength(1);
    state().undo();
    expect(state().project.tracks.map((t) => t.id)).toEqual(['T1', 'V2', 'V1', 'A1']);
  });

  it('names new tracks without clashing', () => {
    const project = state().project;
    const withA3 = { ...project, tracks: [...project.tracks, { id: 'A2', kind: 'audio' as const, name: 'A2', clipIds: [] }] };
    expect(newTrackCommand(withA3, 'audio').track.id).toBe('A3');
    expect(newTrackCommand(project, 'video')).toMatchObject({ track: { id: 'V3' }, index: 3 });
  });
});
