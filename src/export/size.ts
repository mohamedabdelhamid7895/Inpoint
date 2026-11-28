/** Output size for a resolution, keeping the project's shape (landscape, vertical or square). */
export function exportSize(projectWidth: number, projectHeight: number, short: number) {
  const scale = short / Math.min(projectWidth, projectHeight);
  // Encoders want even dimensions.
  const even = (n: number) => Math.max(2, Math.round((n * scale) / 2) * 2);
  return { width: even(projectWidth), height: even(projectHeight) };
}
