import { exportSize } from '../../export/size';
import { useEffect, useRef, useState } from 'react';
import type { ExportQuality } from '../../export/exportVideo';
import { framesToTimecode } from '../../model/time';
import { projectDuration } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import styles from './ExportDialog.module.css';

const RESOLUTIONS = [
  { id: '1080p', name: '1080p', short: 1080 },
  { id: '720p', name: '720p', short: 720 },
] as const;

type ResolutionId = (typeof RESOLUTIONS)[number]['id'];


type Status =
  | { state: 'idle' }
  | { state: 'exporting'; progress: number; remaining: number | null }
  | { state: 'done'; url: string; size: number; seconds: number; audioCodec: 'aac' | 'opus' | null }
  | { state: 'error'; message: string };

const fileName = (name: string) => `${name.trim().replace(/[\\/:*?"<>|]+/g, '-') || 'Inpoint export'}.mp4`;

const formatSize = (bytes: number) => (bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.ceil(bytes / 1e3)} KB`);

const formatTime = (seconds: number) => {
  const s = Math.max(0, Math.round(seconds));
  return s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`;
};

/** Export the project to an MP4: pick a size and quality, watch progress, download. */
export function ExportDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const project = useEditor((s) => s.project);
  const [resolution, setResolution] = useState<ResolutionId>('1080p');
  const [quality, setQuality] = useState<ExportQuality>('high');
  const [status, setStatus] = useState<Status>({ state: 'idle' });
  const abort = useRef<AbortController | null>(null);
  const duration = projectDuration(project);

  // Free the downloadable file when the dialog lets go of it.
  useEffect(() => {
    if (status.state !== 'done') return;
    const { url } = status;
    return () => URL.revokeObjectURL(url);
  }, [status]);

  const start = async () => {
    const { width, height } = exportSize(project.width, project.height, RESOLUTIONS.find((r) => r.id === resolution)!.short);
    useEditor.getState().setPlaying(false);
    const controller = new AbortController();
    abort.current = controller;
    const startedMs = performance.now();
    setStatus({ state: 'exporting', progress: 0, remaining: null });
    let lastUpdate = 0;
    try {
      // The encoder library is large, so it loads only when someone exports.
      const { exportProject } = await import('../../export/exportVideo');
      const result = await exportProject(useEditor.getState().project, {
        width,
        height,
        quality,
        signal: controller.signal,
        onProgress: (progress) => {
          const now = performance.now();
          if (now - lastUpdate > 100 || progress === 1) {
            lastUpdate = now;
            const elapsed = (now - startedMs) / 1000;
            const remaining = progress > 0.02 ? (elapsed / progress) * (1 - progress) : null;
            setStatus({ state: 'exporting', progress, remaining });
          }
        },
      });
      setStatus({
        state: 'done',
        url: URL.createObjectURL(result.blob),
        size: result.blob.size,
        seconds: (performance.now() - startedMs) / 1000,
        audioCodec: result.audioCodec,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') setStatus({ state: 'idle' });
      else {
        const known = error instanceof Error && error.name === 'ExportError';
        setStatus({ state: 'error', message: known ? error.message : 'Export failed. Try again, or try 720p.' });
      }
    } finally {
      abort.current = null;
    }
  };

  const exporting = status.state === 'exporting';
  const close = () => {
    abort.current?.abort();
    if (status.state !== 'exporting') setStatus({ state: 'idle' });
    onClose();
  };


  return (
    <Dialog
      open={open}
      title="Export video"
      onClose={close}
      footer={
        exporting ? (
          <Button onClick={() => abort.current?.abort()}>Cancel export</Button>
        ) : status.state === 'done' ? (
          <>
            <Button variant="ghost" onClick={() => setStatus({ state: 'idle' })}>
              Export again
            </Button>
            <a className={styles.download} href={status.url} download={fileName(project.name)}>
              Download {fileName(project.name)}
            </a>
          </>
        ) : (
          <>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button variant="primary" icon="export" disabled={duration === 0} onClick={() => void start()}>
              Export MP4
            </Button>
          </>
        )
      }
    >
      {status.state === 'done' ? (
        <div className={styles.result}>
          <p className="type-body">
            Your video is ready: {formatSize(status.size)}, made in {formatTime(status.seconds)}.
          </p>
          {status.audioCodec === 'opus' && (
            <p className={`type-caption ${styles.muted}`}>
              This browser has no AAC encoder, so the sound is Opus. It plays in browsers, VLC and most apps; some older
              players (like QuickTime) can't play it.
            </p>
          )}
        </div>
      ) : exporting ? (
        <div className={styles.progress}>
          <progress className={styles.bar} max={1} value={status.progress} aria-label="Export progress" />
          <p className="type-body" aria-live="polite">
            {Math.floor(status.progress * 100)}% · frame {Math.round(status.progress * duration)} of {duration}
            {status.remaining !== null && ` · about ${formatTime(status.remaining)} left`}
          </p>
          <p className={`type-caption ${styles.muted}`}>Keep this tab open until it finishes. Changes you make now aren't included.</p>
        </div>
      ) : (
        <div className={styles.form}>
          <p className="type-body">
            {framesToTimecode(duration, project.fps)} at {project.fps} fps, as an MP4 (H.264) file.
          </p>
          <label className={styles.field}>
            <span className="type-label">Size</span>
            <select className={`${styles.select} type-body`} value={resolution} onChange={(e) => setResolution(e.target.value as ResolutionId)}>
              {RESOLUTIONS.map((r) => (
                <option key={r.id} value={r.id}>
                  {`${r.name} (${exportSize(project.width, project.height, r.short).width} × ${exportSize(project.width, project.height, r.short).height})`}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span className="type-label">Quality</span>
            <select className={`${styles.select} type-body`} value={quality} onChange={(e) => setQuality(e.target.value as ExportQuality)}>
              <option value="high">High (bigger file)</option>
              <option value="standard">Standard (smaller file)</option>
            </select>
          </label>
          {duration === 0 && <p className={`type-body ${styles.muted}`}>Add something to the timeline first.</p>}
          {status.state === 'error' && (
            <p className={`type-body ${styles.error}`} role="alert">
              {status.message}
            </p>
          )}
        </div>
      )}
    </Dialog>
  );
}
