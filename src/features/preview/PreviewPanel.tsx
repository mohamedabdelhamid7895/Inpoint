import { useEffect, useRef, useState } from 'react';
import { MediaPool } from '../../engine/mediaPool';
import { setCaptions } from '../../commands/clipCommands';
import { captionSettings } from '../../engine/captions';
import { onEnvelopeReady } from '../../engine/lipSync';
import { onPhotoReady } from '../../engine/photoCache';
import { setClockProvider } from '../../engine/playbackClock';
import { Renderer } from '../../engine/renderer';
import { containScale } from '../../engine/scene';
import { framesToTimecode } from '../../model/time';

/** Minutes and seconds, like phone video apps show it: 0:07, 12:30. */
const shortTime = (frames: number, fps: number) => {
  const seconds = Math.floor(frames / fps);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};
import { projectDuration } from '../../model/types';
import { useShortcutLabel } from '../../shortcuts/keymapStore';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import { useRepeatPress } from '../../ui/useRepeatPress';
import styles from './PreviewPanel.module.css';
import { usePlayback } from './usePlayback';

/**
 * The real-time preview: a WebGL2 canvas at the project's aspect ratio. While playing it
 * redraws every animation frame (video frames change); while paused it redraws when the
 * project or playhead changes, or when a seek finishes.
 */
export function PreviewPanel() {
  const project = useEditor((s) => s.project);
  const playhead = useEditor((s) => s.playhead);
  const playing = useEditor((s) => s.playing);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const glowRef = useRef<HTMLCanvasElement>(null);
  const mediaRef = useRef<HTMLDivElement>(null);
  const engine = useRef<{ renderer: Renderer; pool: MediaPool; draw: () => void } | null>(null);
  const [supported, setSupported] = useState(true);
  const [size, setSize] = useState({ width: 0, height: 0 });

  usePlayback();

  // Create the renderer and media pool once.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let renderer: Renderer | null = null;
    try {
      renderer = Renderer.create(canvas);
    } catch {
      renderer = null;
    }
    if (!renderer) {
      setSupported(false);
      return;
    }
    let scheduled = 0;
    let glowTick = 0;
    const r = renderer;
    const glow = glowRef.current?.getContext('2d') ?? null;
    const pool = new MediaPool(() => draw(), mediaRef.current);
    setClockProvider((frame) => pool.clockSource(useEditor.getState().project, frame));
    function paint() {
      scheduled = 0;
      const { project: p, playhead: frame, playing: isPlaying, showOriginal } = useEditor.getState();
      const items = pool.update(p, frame, isPlaying, canvas!.width, canvas!.height, showOriginal);
      r.retain(new Set(items.map((i) => i.key)));
      r.render(items);
      // The soft glow behind the frame: a tiny copy of the picture, blurred by CSS.
      // Updated every few frames while playing; it changes slowly anyway.
      if (glow && (!isPlaying || glowTick++ % 6 === 0)) {
        try {
          glow.drawImage(canvas!, 0, 0, glow.canvas.width, glow.canvas.height);
        } catch {
          // The canvas can't be read yet; the glow just stays as it was.
        }
      }
    }
    function draw() {
      if (!scheduled) scheduled = requestAnimationFrame(paint);
    }
    engine.current = { renderer: r, pool, draw };
    const unsubscribe = useEditor.subscribe((state, prev) => {
      // Start media right away when play is pressed: this runs inside the tap or key
      // handler, which mobile browsers require before they let media play with sound.
      if (state.playing && !prev.playing) {
        cancelAnimationFrame(scheduled);
        paint();
        return;
      }
      if (
        state.project !== prev.project ||
        state.playhead !== prev.playhead ||
        state.playing !== prev.playing ||
        state.showOriginal !== prev.showOriginal
      ) {
        draw();
      }
    });
    // Redraw when a voice's loudness finishes loading, so characters start talking.
    const stopEnvelopes = onEnvelopeReady(draw);
    const stopPhotos = onPhotoReady(draw);
    draw();
    return () => {
      stopEnvelopes();
      stopPhotos();
      unsubscribe();
      setClockProvider(null);
      cancelAnimationFrame(scheduled);
      pool.dispose();
      r.dispose();
      engine.current = null;
    };
  }, []);

  // Keep redrawing while playing so new video frames reach the canvas.
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      engine.current?.draw();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // Fit the canvas into the stage at the project's aspect ratio; render at device pixels.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      const [sx, sy] = containScale(project.width, project.height, width, height);
      setSize({ width: Math.floor(width * sx), height: Math.floor(height * sy) });
    });
    observer.observe(stage);
    return () => observer.disconnect();
  }, [project.width, project.height]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !size.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.min(Math.round(size.width * dpr), project.width);
    canvas.height = Math.min(Math.round(size.height * dpr), project.height);
    engine.current?.draw();
  }, [size, project.width, project.height]);

  const stepBack = useRepeatPress(() => useEditor.getState().setPlayhead(useEditor.getState().playhead - 1));
  const stepForward = useRepeatPress(() => useEditor.getState().setPlayhead(useEditor.getState().playhead + 1));
  const duration = projectDuration(project);
  const { setPlayhead, togglePlay } = useEditor.getState();
  const key = useShortcutLabel();

  return (
    <section className={styles.area} aria-label="Preview">
      <canvas
        ref={glowRef}
        className={styles.glow}
        width={36}
        height={Math.max(1, Math.round((36 * project.height) / project.width))}
        style={size.width ? { width: size.width * 2.2, height: size.height * 2.2 } : undefined}
        aria-hidden="true"
      />
      <div ref={stageRef} className={styles.stage}>
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          style={size.width ? { width: size.width, height: size.height } : undefined}
          role="img"
          aria-label={`Preview at ${framesToTimecode(playhead, project.fps)}`}
        />
        {/* Media elements live here: in the page, but tiny and invisible. */}
        <div ref={mediaRef} className={styles.media} aria-hidden="true" />
        {!supported && (
          <p className={`type-body ${styles.unsupported}`}>
            This browser doesn't support WebGL2, so the preview can't be shown. Try a recent Chrome, Edge or Safari.
          </p>
        )}
      </div>
      <footer className={styles.footer}>
        <span className="type-timecode">
          <span className={styles.long}>{framesToTimecode(playhead, project.fps)}</span>
          <span className={styles.short}>{shortTime(playhead, project.fps)}</span>
        </span>
        <div className={styles.transport}>
          <Button variant="ghost" icon="skipStart" aria-label="Go to start" shortcut={key('playhead.start')} onClick={() => setPlayhead(0)} />
          <Button variant="ghost" icon="stepBack" aria-label="Previous frame (hold to keep going)" shortcut={key('playhead.prevFrame')} {...stepBack} />
          <Button
            variant="secondary"
            className={styles.play}
            icon={playing ? 'pause' : 'play'}
            aria-label={playing ? 'Pause' : 'Play'}
            shortcut={key('playback.toggle')}
            disabled={duration === 0}
            onClick={togglePlay}
          />
          <Button variant="ghost" icon="stepForward" aria-label="Next frame (hold to keep going)" shortcut={key('playhead.nextFrame')} {...stepForward} />
        </div>
        <span className={`type-timecode ${styles.muted}`}>
          <span className={styles.long}>{framesToTimecode(duration, project.fps)}</span>
          <span className={styles.short}>{shortTime(duration, project.fps)}</span>
        </span>
        <Button
          variant="ghost"
          icon="captions"
          className={styles.cc}
          aria-label="Captions"
          aria-pressed={captionSettings(project).show}
          title={captionSettings(project).show ? 'Hide captions' : 'Show captions'}
          onClick={() => {
            const command = setCaptions(useEditor.getState().project, { show: !captionSettings(useEditor.getState().project).show });
            if (command) useEditor.getState().dispatch(command);
          }}
        />
      </footer>
    </section>
  );
}
