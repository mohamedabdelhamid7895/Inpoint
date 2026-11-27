import { applyCommand, mergeCommands, revertCommand, type Command } from './commands';
import type { Project } from '../model/types';

export const HISTORY_LIMIT = 200;

export interface History {
  past: Command[];
  future: Command[];
}

export const emptyHistory = (): History => ({ past: [], future: [] });

export interface Transition {
  project: Project;
  history: History;
}

/** Applies a command and records it. New edits clear the redo stack. */
export function execute(project: Project, history: History, command: Command): Transition {
  const nextProject = applyCommand(project, command);
  const last = history.past.at(-1);
  const merged = last ? mergeCommands(last, command) : null;
  const past = merged ? [...history.past.slice(0, -1), merged] : [...history.past, command];
  return {
    project: nextProject,
    history: { past: past.slice(-HISTORY_LIMIT), future: [] },
  };
}

export function undo(project: Project, history: History): Transition | null {
  const command = history.past.at(-1);
  if (!command) return null;
  return {
    project: revertCommand(project, command),
    history: { past: history.past.slice(0, -1), future: [command, ...history.future] },
  };
}

export function redo(project: Project, history: History): Transition | null {
  const [command, ...rest] = history.future;
  if (!command) return null;
  return {
    project: applyCommand(project, command),
    history: { past: [...history.past, command], future: rest },
  };
}
