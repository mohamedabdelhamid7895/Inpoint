import { useEffect } from 'react';
import { clockFrame } from '../../engine/scene';
import { projectDuration } from '../../model/types';
import { useEditor } from '../../store/editorStore';

/**
 * Drives the playhead while playing. The clock is anchored to a frame and a time;
 * if something else moves the playhead (a scrub, a shortcut), it re-anchors there.
 */
export function usePlayback(): void {
  const playing = useEditor((s) => s.playing);

  useEffect(() => {
    if (!playing) return;
    let anchorFrame = useEditor.getState().playhead;
    let anchorMs = performance.now();
    let lastSet = anchorFrame;
    let raf = 0;

    const tick = (now: number) => {
      const { playhead, project, setPlayhead, setPlaying } = useEditor.getState();
      if (playhead !== lastSet) {
        anchorFrame = playhead;
        anchorMs = now;
      }
      const end = projectDuration(project);
      const frame = Math.floor(clockFrame(anchorFrame, anchorMs, now, project.fps));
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
