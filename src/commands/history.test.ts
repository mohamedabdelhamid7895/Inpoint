import { describe, expect, it } from 'vitest';
import { createDemoProject } from '../store/demoProject';
import { moveClip, removeClips } from './clipCommands';
import { emptyHistory, execute, HISTORY_LIMIT, redo, undo } from './history';

describe('history', () => {
  it('undoes and redoes a command back to the exact same project', () => {
    const original = createDemoProject();
    const command = removeClips(original, ['c-broll'])!;
    const done = execute(original, emptyHistory(), command);
    expect(done.project.clips['c-broll']).toBeUndefined();

    const undone = undo(done.project, done.history)!;
    expect(undone.project).toEqual(original);
    expect(undone.history.future).toHaveLength(1);

    const redone = redo(undone.project, undone.history)!;
    expect(redone.project).toEqual(done.project);
  });

  it('returns null when there is nothing to undo or redo', () => {
    const project = createDemoProject();
    expect(undo(project, emptyHistory())).toBeNull();
    expect(redo(project, emptyHistory())).toBeNull();
  });

  it('clears the redo stack on a new edit', () => {
    const p = createDemoProject();
    const a = execute(p, emptyHistory(), removeClips(p, ['c-broll'])!);
    const u = undo(a.project, a.history)!;
    const b = execute(u.project, u.history, removeClips(u.project, ['title'])!);
    expect(b.history.future).toHaveLength(0);
  });

  it('merges moves with the same merge key into one undo step', () => {
    const original = createDemoProject();
    let state = { project: original, history: emptyHistory() };
    for (const start of [500, 510, 520]) {
      state = execute(state.project, state.history, moveClip(state.project, 'c-broll', { trackId: 'V1', start }, 'drag-1')!);
    }
    expect(state.history.past).toHaveLength(1);
    expect(state.project.clips['c-broll'].start).toBe(520);

    const undone = undo(state.project, state.history)!;
    expect(undone.project.clips['c-broll'].start).toBe(original.clips['c-broll'].start);
  });

  it('keeps moves with different keys as separate steps', () => {
    const p = createDemoProject();
    const a = execute(p, emptyHistory(), moveClip(p, 'c-broll', { trackId: 'V1', start: 500 }, 'drag-1')!);
    const b = execute(a.project, a.history, moveClip(a.project, 'c-broll', { trackId: 'V1', start: 520 }, 'drag-2')!);
    expect(b.history.past).toHaveLength(2);
  });

  it(`caps history at ${HISTORY_LIMIT} steps`, () => {
    let state = { project: createDemoProject(), history: emptyHistory() };
    for (let i = 1; i <= HISTORY_LIMIT + 10; i++) {
      state = execute(state.project, state.history, moveClip(state.project, 'c-broll', { trackId: 'V1', start: 600 + i })!);
    }
    expect(state.history.past).toHaveLength(HISTORY_LIMIT);
  });
});
