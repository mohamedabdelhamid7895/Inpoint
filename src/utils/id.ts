/** Short unique ids for clips and tracks, e.g. "clip-1a2b3c4d". */
export function createId(prefix: string): string {
  const random = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(16).slice(2) + Date.now().toString(16);
  return `${prefix}-${random.replace(/-/g, '').slice(0, 8)}`;
}
