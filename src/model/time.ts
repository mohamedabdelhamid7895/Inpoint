/** Frame and timecode helpers. Timecodes are non-drop-frame HH:MM:SS:FF. */

const pad = (n: number) => String(n).padStart(2, '0');

export function framesToTimecode(frames: number, fps: number): string {
  const total = Math.max(0, Math.floor(frames));
  const ff = total % fps;
  const totalSeconds = Math.floor(total / fps);
  const ss = totalSeconds % 60;
  const mm = Math.floor(totalSeconds / 60) % 60;
  const hh = Math.floor(totalSeconds / 3600);
  return `${pad(hh)}:${pad(mm)}:${pad(ss)}:${pad(ff)}`;
}

export function timecodeToFrames(timecode: string, fps: number): number | null {
  const match = /^(\d{1,2}):(\d{2}):(\d{2}):(\d{2})$/.exec(timecode.trim());
  if (!match) return null;
  const [hh, mm, ss, ff] = match.slice(1).map(Number);
  if (mm > 59 || ss > 59 || ff >= fps) return null;
  return ((hh * 60 + mm) * 60 + ss) * fps + ff;
}

export const secondsToFrames = (seconds: number, fps: number): number => Math.round(seconds * fps);

export const framesToSeconds = (frames: number, fps: number): number => frames / fps;
