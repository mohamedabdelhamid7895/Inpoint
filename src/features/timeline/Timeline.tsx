import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { ASSET_DRAG_TYPE, placeAsset } from '../library/libraryActions';
import { framesToTimecode } from '../../model/time';
import { Icon } from '../../ui/Icon';
import { projectDuration } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import { effectiveTransition } from '../../engine/scene';
import { ClipView } from './ClipView';
import { Ruler } from './Ruler';
import styles from './Timeline.module.css';
import { anchoredScroll, gesture, pinchZoom, sliderToZoom, ZOOM_STEP, zoomToSlider } from './zoom';

const TAIL_SECONDS = 10;

interface TimelineProps {
  onSplit: () => void;
  onDelete: () => void;
  onAddText: () => void;
  onAddTransition: () => void;
  onAddCharacter: () => void;
  onAddScene: () => void;
  /** Phones: open the selected clip's settings. */
  onEditSelection: () => void;
  shortcutFor: (
    action: 'timeline.split' | 'edit.delete' | 'timeline.zoomIn' | 'timeline.zoomOut' | 'clip.addText' | 'clip.addTransition' | 'clip.addCharacter' | 'clip.addScene',
  ) => string;
}

export function Timeline({ onSplit, onDelete, onAddText, onAddTransition, onEditSelection, shortcutFor }: TimelineProps) {
  const project = useEditor((s) => s.project);
  const playhead = useEditor((s) => s.playhead);
  const pxPerSecond = useEditor((s) => s.pxPerSecond);
  const selection = useEditor((s) => s.selection);
  const selected = useEditor((s) => (s.selection.length === 1 ? s.project.clips[s.selection[0]] : undefined));
  const setZoom = useEditor((s) => s.setZoom);
  const setPlayhead = useEditor((s) => s.setPlayhead);
  const select = useEditor((s) => s.select);
  const contentRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [dropTrack, setDropTrack] = useState<string | null>(null);
  /** A frame to keep at the same screen position across the next zoom change. */
  const anchor = useRef<{ frame: number; offset: number } | null>(null);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ startZoom: number; startDistance: number; frame: number; offset: number } | null>(null);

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

  /**
   * Zooms while keeping a frame where it is on screen: the given frame (pinch point,
   * mouse position), else the playhead if visible, else the playhead brought to the middle.
   */
  const zoomAround = useCallback(
    (next: number, at?: { frame: number; offset: number }) => {
      const scroller = scrollerRef.current;
      const { playhead: frame, pxPerSecond: px, project: p } = useEditor.getState();
      if (scroller && !at) {
        const offset = (frame / p.fps) * px - scroller.scrollLeft;
        at = { frame, offset: offset >= 0 && offset <= scroller.clientWidth ? offset : scroller.clientWidth / 2 };
      }
      anchor.current = at ?? null;
      setZoom(next);
    },
    [setZoom],
  );

  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || !anchor.current) return;
    scroller.scrollLeft = anchoredScroll(anchor.current.frame, anchor.current.offset, pxPerSecond, fps);
    anchor.current = null;
  }, [pxPerSecond, fps]);

  // Follow the playhead: when it moves out of the visible area (playback, arrow keys),
  // page the view. Zooming doesn't trigger this, so a zoom at the pointer stays put.
  useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller || pinch.current) return;
    const { pxPerSecond: px, project: p } = useEditor.getState();
    const x = (playhead / p.fps) * px;
    const view = scroller.clientWidth;
    if (x < scroller.scrollLeft || x > scroller.scrollLeft + view - 16) {
      scroller.scrollLeft = Math.max(0, x - view * 0.2);
    }
  }, [playhead]);

  const pointAt = useCallback(
    (clientX: number) => {
      const scroller = scrollerRef.current!;
      const offset = clientX - scroller.getBoundingClientRect().left;
      return { frame: ((scroller.scrollLeft + offset) / pxPerSecond) * fps, offset };
    },
    [fps, pxPerSecond],
  );

  // Ctrl/⌘ + wheel (and trackpad pinch, which browsers report the same way) zooms.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const px = useEditor.getState().pxPerSecond;
      zoomAround(px * Math.exp(-event.deltaY * 0.01), pointAt(event.clientX));
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, [zoomAround, pointAt]);

  // Two-finger pinch on the timeline zooms around the point between the fingers.
  const distance = () => {
    const [a, b] = [...touches.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const onTouchPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'touch') return;
    const points = touches.current;
    if (event.type === 'pointerdown') points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    else if (event.type === 'pointermove' && points.has(event.pointerId)) points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    else points.delete(event.pointerId);

    if (points.size === 2 && !pinch.current) {
      const [a, b] = [...points.values()];
      const at = pointAt((a.x + b.x) / 2);
      pinch.current = { startZoom: useEditor.getState().pxPerSecond, startDistance: distance(), ...at };
      gesture.pinching = true;
    } else if (points.size === 2 && pinch.current && event.type === 'pointermove') {
      const { startZoom, startDistance, frame, offset } = pinch.current;
      zoomAround(pinchZoom(startZoom, startDistance, distance()), { frame, offset });
    } else if (points.size < 2 && pinch.current) {
      pinch.current = null;
      gesture.pinching = false;
    }
  };

  const scrub = (event: ReactPointerEvent<HTMLElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    setPlayhead(frameFromEvent(event));
  };

  return (
    <section className={styles.area} aria-label="Timeline" data-area="timeline">
      <div className={styles.toolbar} role="toolbar" aria-label="Timeline tools">
        {selected && (
          <Button variant="primary" icon="character" className={styles.editPill} onClick={onEditSelection}>
            Edit <bdi>{selected.name}</bdi>
          </Button>
        )}
        <Button variant="pill" icon="split" aria-label="Split at playhead" shortcut={shortcutFor('timeline.split')} onClick={onSplit}>
          <span className={styles.pillLabel}>Split</span>
        </Button>
        <Button
          variant="pill"
          icon="trash"
          aria-label="Delete selected clips"
          shortcut={shortcutFor('edit.delete')}
          disabled={selection.length === 0}
          onClick={onDelete}
        >
          <span className={styles.pillLabel}>Delete</span>
        </Button>
        <Button
          variant="pill"
          icon="transition"
          aria-label="Add transition"
          shortcut={shortcutFor('clip.addTransition')}
          title={`Add a crossfade at the nearest cut (${shortcutFor('clip.addTransition')})`}
          onClick={onAddTransition}
        >
          <span className={styles.pillLabel}>Transition</span>
        </Button>
        <Button variant="pill" icon="text" aria-label="Add text" shortcut={shortcutFor('clip.addText')} onClick={onAddText}>
          <span className={styles.pillLabel}>Text</span>
        </Button>
        <span className={styles.spacer} />
        <span className={`type-timecode ${styles.toolbarTimecode}`} aria-label="Playhead position">
          {framesToTimecode(playhead, fps)}
        </span>
        <span className={styles.spacer} />
        <span className={styles.zoomGroup}>
        <Button variant="ghost" icon="zoomOut" aria-label="Zoom out" shortcut={shortcutFor('timeline.zoomOut')} onClick={() => zoomAround(pxPerSecond / ZOOM_STEP)} />
        <input
          className={styles.zoom}
          type="range"
          min={0}
          max={100}
          value={zoomToSlider(pxPerSecond)}
          onChange={(e) => zoomAround(sliderToZoom(Number(e.target.value)))}
          aria-label="Timeline zoom"
          aria-valuetext={`${Math.round(pxPerSecond)} pixels per second`}
        />
        <Button variant="ghost" icon="zoomIn" aria-label="Zoom in" shortcut={shortcutFor('timeline.zoomIn')} onClick={() => zoomAround(pxPerSecond * ZOOM_STEP)} />
        </span>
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

        <div
          ref={scrollerRef}
          className={styles.scroller}
          onPointerDownCapture={onTouchPointer}
          onPointerMoveCapture={onTouchPointer}
          onPointerUpCapture={onTouchPointer}
          onPointerCancelCapture={onTouchPointer}
        >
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
                  if (!clip) return null;
                  const effect = effectiveTransition(project, clip);
                  return (
                    <ClipView
                      key={id}
                      clip={clip}
                      selected={selection.includes(id)}
                      transitionWidth={effect ? toPx(effect.transition.duration) : 0}
                    />
                  );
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
