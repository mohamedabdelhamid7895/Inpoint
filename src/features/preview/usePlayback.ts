import { useEffect } from 'react';
import { readClockSource, tickClock, type ClockState } from '../../engine/playbackClock';
import { projectDuration } from '../../model/types';
import { useEditor } from '../../store/editorStore';

/**
 * Drives the playhead while playing. The clock follows the media that's actually
 * playing, holds while it buffers, and otherwise runs on wall-clock time. If something
 * else moves the playhead (a scrub, a shortcut), it re-anchors there.
 */
export function usePlayback(): void {
  const playing = useEditor((s) => s.playing);

  useEffect(() => {
    if (!playing) return;
    let state: ClockState = { anchorFrame: useEditor.getState().playhead, anchorMs: performance.now(), waitingSinceMs: null };
    let lastSet = state.anchorFrame;
    let raf = 0;

    const tick = (now: number) => {
      const { playhead, project, setPlayhead, setPlaying } = useEditor.getState();
      if (playhead !== lastSet) state = { anchorFrame: playhead, anchorMs: now, waitingSinceMs: null };
      const next = tickClock(state, readClockSource(playhead), playhead, now, project.fps);
      state = next.state;
      const end = projectDuration(project);
      const frame = Math.floor(next.frame);
      if (frame >= end) {
        setPlayhead(end);
        setPlaying(false);
        return;
      }
      if (frame !== playhead) setPlayhead(frame);
      lastSet = useEditor.getState().playhead;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
}
