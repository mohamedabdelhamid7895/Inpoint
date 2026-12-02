import type { Project } from './types';

/** The name a project has before the user gives it one. */
export const UNTITLED = 'Untitled project';
export const TITLE_MAX = 80;

/** A project must be named before it is edited: empty or the placeholder name doesn't count. */
export const needsTitle = (project: Pick<Project, 'name'>) => !cleanTitle(project.name) || cleanTitle(project.name) === UNTITLED;

/** Trims, collapses spaces and caps the length. */
export const cleanTitle = (title: string) => title.replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX);

/** Why a title can't be used, or null when it's fine. */
export function titleProblem(title: string): string | null {
  const clean = cleanTitle(title);
  if (!clean) return 'Give your project a title.';
  if (clean === UNTITLED) return 'Pick a title of your own.';
  return null;
}
