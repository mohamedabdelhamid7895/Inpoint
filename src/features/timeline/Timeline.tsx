import { useCallback, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ASSET_DRAG_TYPE, placeAsset } from '../library/libraryActions';
import { framesToTimecode } from '../../model/time';
import { Icon } from '../../ui/Icon';
import { projectDuration } from '../../model/types';
import { MAX_ZOOM, MIN_ZOOM, useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import { ClipView } from './ClipView';
import { Ruler } from './Ruler';
import styles from './Timeline.module.css';

const TAIL_SECONDS = 10;

interface TimelineProps {
  onSplit: () => void;
  onDelete: () => void;
  shortcutFor: (action: 'timeline.split' | 'edit.delete' | 'timeline.zoomIn' | 'timeline.zoomOut') => string;
}

export function Timeline({ onSplit, onDelete, shortcutFor }: TimelineProps) {
  const project = useEditor((s) => s.project);
  const playhead = useEditor((s) => s.playhead);
  const pxPerSecond = useEditor((s) => s.pxPerSecond);
  const selection = useEditor((s) => s.selection);
  const setZoom = useEditor((s) => s.setZoom);
  const setPlayhead = useEditor((s) => s.setPlayhead);
  const select = useEditor((s) => s.select);
  const contentRef = useRef<HTMLDivElement>(null);
  const [dropTrack, setDropTrack] = useState<string | null>(null);

  const { fps } = project;
  const toPx = (frames: number) => (frames / fps) * pxPerSecond;
  const width = toPx(projectDuration(project) + TAIL_SECONDS * fps);

  const frameFromEvent = useCallback(
    (event: { clientX: number }) => {
      const rect = contentRef.current?.getBoundingClientRect();
      if (!rect) return 0;
      return ((event.clientX - rect.left) / pxPerSecond) * fps;
    },
    [fps, pxPerSecond],
  );

  const scrub = (event: ReactPointerEvent<HTMLElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setPlayhead(frameFromEvent(event));
  };

  return (
    <section className={styles.area} aria-label="Timeline">
      <div className={styles.toolbar} role="toolbar" aria-label="Timeline tools">
        <Button variant="ghost" icon="split" aria-label="Split at playhead" shortcut={shortcutFor('timeline.split')} onClick={onSplit} />
        <Button
          variant="ghost"
          icon="trash"
          aria-label="Delete selected clips"
          shortcut={shortcutFor('edit.delete')}
          disabled={selection.length === 0}
          onClick={onDelete}
        />
        <span className={styles.spacer} />
        <span className="type-timecode" aria-label="Playhead position">
          {framesToTimecode(playhead, fps)}
        </span>
        <span className={styles.spacer} />
        <Button variant="ghost" icon="zoomOut" aria-label="Zoom out" shortcut={shortcutFor('timeline.zoomOut')} onClick={() => setZoom(pxPerSecond / 1.25)} />
        <input
          className={styles.zoom}
          type="range"
          min={MIN_ZOOM}
          max={MAX_ZOOM}
          value={pxPerSecond}
          onChange={(e) => setZoom(Number(e.target.value))}
          aria-label="Timeline zoom"
        />
        <Button variant="ghost" icon="zoomIn" aria-label="Zoom in" shortcut={shortcutFor('timeline.zoomIn')} onClick={() => setZoom(pxPerSecond * 1.25)} />
      </div>

      <div className={styles.body}>
        <div className={styles.headers}>
          <div className={styles.rulerSpacer} />
          {project.tracks.map((track) => (
            <div key={track.id} className={`${styles.trackHeader} type-label`} data-kind={track.kind}>
              <Icon name={track.kind} />
              {track.name}
            </div>
          ))}
        </div>

        <div className={styles.scroller}>
          <div ref={contentRef} className={styles.content} style={{ width }}>
            <Ruler
              durationFrames={projectDuration(project) + TAIL_SECONDS * fps}
              fps={fps}
              pxPerSecond={pxPerSecond}
              onPointerDown={scrub}
              onPointerMove={(e) => e.buttons === 1 && setPlayhead(frameFromEvent(e))}
            />
            {project.tracks.map((track) => (
              <div
                key={track.id}
                role="group"
                aria-label={`Track ${track.name}`}
                className={styles.lane}
                data-track-id={track.id}
                data-drop={dropTrack === track.id || undefined}
                onPointerDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  select([]);
                  setPlayhead(frameFromEvent(e));
                }}
                onDragOver={(e) => {
                  if (!e.dataTransfer.types.includes(ASSET_DRAG_TYPE)) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'copy';
                  setDropTrack(track.id);
                }}
                onDragLeave={() => setDropTrack(null)}
                onDrop={(e) => {
                  const assetId = e.dataTransfer.getData(ASSET_DRAG_TYPE);
                  setDropTrack(null);
                  if (!assetId) return;
                  e.preventDefault();
                  placeAsset(assetId, { trackId: track.id, start: Math.round(frameFromEvent(e)) });
                }}
              >
                {track.clipIds.map((id) => {
                  const clip = project.clips[id];
                  return clip ? <ClipView key={id} clip={clip} selected={selection.includes(id)} /> : null;
                })}
              </div>
            ))}
            <div className={styles.playhead} style={{ transform: `translateX(${toPx(playhead)}px)` }} aria-hidden="true" />
          </div>
        </div>
      </div>
    </section>
  );
}
