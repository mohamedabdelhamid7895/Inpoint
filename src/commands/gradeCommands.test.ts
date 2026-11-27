import { describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS, loadUserPresets, presetGrade, saveUserPresets } from '../model/presets';
import { gradeOf, NEUTRAL_GRADE } from '../model/types';
import { createDemoProject } from '../store/demoProject';
import { applyCommand, revertCommand } from './commands';
import { maxTransitionFrames, setGrade, setTransition } from './clipCommands';
import { emptyHistory, execute, undo } from './history';

const project = createDemoProject();

describe('setGrade', () => {
  it('changes one control and reverts to no grade at all', () => {
    const command = setGrade(project, 'c-intro', { contrast: 0.3 })!;
    const next = applyCommand(project, command);
    expect(gradeOf(next.clips['c-intro'])).toEqual({ ...NEUTRAL_GRADE, contrast: 0.3 });
    expect(revertCommand(next, command)).toEqual(project);
  });

  it('keeps values in range and stores nothing for a neutral grade', () => {
    const next = applyCommand(project, setGrade(project, 'c-intro', { exposure: 9, vignette: -1 })!);
    expect(next.clips['c-intro'].grade).toMatchObject({ exposure: 2, vignette: 0 });
    const reset = applyCommand(next, setGrade(next, 'c-intro', null)!);
    expect(reset.clips['c-intro'].grade).toBeUndefined();
    expect(setGrade(project, 'c-intro', { contrast: 0 })).toBeNull();
  });

  it('only grades video and image clips', () => {
    expect(setGrade(project, 'title', { contrast: 0.2 })).toBeNull();
    expect(setGrade(project, 'c-music', { contrast: 0.2 })).toBeNull();
  });

  it('merges one slider drag into a single undo step', () => {
    let state = { project, history: emptyHistory() };
    for (const value of [0.1, 0.2, 0.3]) {
      state = execute(state.project, state.history, setGrade(state.project, 'c-intro', { saturation: value }, { mergeKey: 'drag-1' })!);
    }
    expect(state.history.past).toHaveLength(1);
    expect(undo(state.project, state.history)!.project).toEqual(project);
  });

  it('applies a preset as one command that sets many controls', () => {
    const cinematic = BUILT_IN_PRESETS.find((p) => p.id === 'cinematic')!;
    const next = applyCommand(project, setGrade(project, 'c-intro', presetGrade(cinematic), { label: 'Apply Cinematic' })!);
    expect(gradeOf(next.clips['c-intro'])).toEqual(presetGrade(cinematic));
  });
});

describe('setTransition', () => {
  it('adds, changes and removes a transition, each undoable', () => {
    const add = setTransition(project, 'c-interview', { type: 'wipe', duration: 20 })!;
    expect(add.label).toBe('Add transition');
    const withWipe = applyCommand(project, add);
    expect(withWipe.clips['c-interview'].transitionIn).toEqual({ type: 'wipe', duration: 20 });
    const remove = setTransition(withWipe, 'c-interview', null)!;
    expect(remove.label).toBe('Remove transition');
    expect(applyCommand(withWipe, remove)).toEqual(project);
  });

  it('caps the length to the clip and to 3 seconds', () => {
    const next = applyCommand(project, setTransition(project, 'c-interview', { type: 'crossfade', duration: 10_000 })!);
    expect(next.clips['c-interview'].transitionIn?.duration).toBe(maxTransitionFrames(project, project.clips['c-interview']));
    expect(maxTransitionFrames(project, project.clips['c-interview'])).toBe(90);
  });

  it('only applies to video clips', () => {
    expect(setTransition(project, 'title', { type: 'crossfade', duration: 10 })).toBeNull();
  });
});

describe('user presets', () => {
  it('saves and loads presets, ignoring broken entries', () => {
    saveUserPresets([{ id: 'p1', name: 'My look', grade: { ...NEUTRAL_GRADE, contrast: 0.4 } }]);
    expect(loadUserPresets()).toEqual([{ id: 'p1', name: 'My look', grade: { ...NEUTRAL_GRADE, contrast: 0.4 } }]);
    localStorage.setItem('inpoint.presets', '[{"id":3},"x"]');
    expect(loadUserPresets()).toEqual([]);
    localStorage.setItem('inpoint.presets', 'not json');
    expect(loadUserPresets()).toEqual([]);
  });
});
