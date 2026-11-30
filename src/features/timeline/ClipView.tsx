import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { moveClip, trimClip } from '../../commands/clipCommands';
import { clipEdges, snapClipStart, snapFrame } from '../../model/timeline';
import { framesToTimecode } from '../../model/time';
import { clipDuration, clipEnd, trackAccepts, type Clip, type Id } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import styles from './Timeline.module.css';
import { gesture } from './zoom';
import { Icon } from '../../ui/Icon';
import { Waveform } from './Waveform';

const DRAG_THRESHOLD_PX = 3;
const SNAP_PX = 8;

type Mode = 'move' | 'trim-start' | 'trim-end';

interface DragState {
  mode: Mode;
  pointerX: number;
  pointerY: number;
  /** Clip start (move) or the dragged edge (trim) when the drag began. */
  origin: number;
  mergeKey: string;
  moved: boolean;
}

/** The track lane under the pointer, found through the lanes' data attributes. */
function trackUnderPointer(x: number, y: number): Id | undefined {
  if (typeof document.elementsFromPoint !== 'function') return undefined;
  const lane = document.elementsFromPoint(x, y).find((el) => el instanceof HTMLElement && el.dataset.trackId);
  return (lane as HTMLElement | undefined)?.dataset.trackId;
}

export function ClipView({ clip, selected, transitionWidth = 0 }: { clip: Clip; selected: boolean; transitionWidth?: number }) {
  const fps = useEditor((s) => s.project.fps);
  const pxPerSecond = useEditor((s) => s.pxPerSecond);
  const thumbnail = useEditor((s) => (clip.assetId ? s.project.assets[clip.assetId]?.thumbnail : undefined));
  const assetKind = useEditor((s) => (clip.assetId ? s.project.assets[clip.assetId]?.kind : undefined));
  const drag = useRef<DragState | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);

  const toPx = (frames: number) => (frames / fps) * pxPerSecond;
  const toFrames = (px: number) => (px / pxPerSecond) * fps;
  const duration = clipDuration(clip);

  const begin = (event: ReactPointerEvent<HTMLElement>, nextMode: Mode) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      mode: nextMode,
      pointerX: event.clientX,
      pointerY: event.clientY,
      origin: nextMode === 'trim-end' ? clipEnd(clip) : clip.start,
      mergeKey: `${nextMode}-${clip.id}-${event.timeStamp}`,
      moved: false,
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const state = drag.current;
    if (!state || gesture.pinching) return;
    const dx = event.clientX - state.pointerX;
    const dy = event.clientY - state.pointerY;
    if (!state.moved) {
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
      state.moved = true;
      setMode(state.mode);
    }

    const { project, playhead, dispatch, select, selection } = useEditor.getState();
    const current = project.clips[clip.id];
    if (!current) return;
    if (!selection.includes(clip.id)) select([clip.id]);
    const threshold = toFrames(SNAP_PX);
    const targets = [...clipEdges(project, clip.id), playhead];
    const proposed = Math.round(state.origin + toFrames(dx));

    // Every update in one drag shares a merge key, so the drag is a single undo step.
    if (state.mode === 'move') {
      const hovered = project.tracks.find((t) => t.id === trackUnderPointer(event.clientX, event.clientY));
      const trackId = hovered && trackAccepts(hovered.kind, current.kind) ? hovered.id : current.trackId;
      const start = snapClipStart(proposed, clipDuration(current), targets, threshold);
      dispatch(moveClip(project, clip.id, { trackId, start }, state.mergeKey));
    } else {
      const edge = state.mode === 'trim-start' ? 'start' : 'end';
      const target = snapFrame(proposed, targets, threshold);
      const currentEdge = edge === 'start' ? current.start : clipEnd(current);
      dispatch(trimClip(project, clip.id, edge, target - currentEdge, state.mergeKey));
    }
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const state = drag.current;
    drag.current = null;
    setMode(null);
    if (!state || state.moved) return;
    const { selection, select } = useEditor.getState();
    if (event.shiftKey || event.metaKey || event.ctrlKey) {
      select(selected ? selection.filter((id) => id !== clip.id) : [...selection, clip.id]);
    } else {
      select([clip.id]);
    }
  };

  const cancel = () => {
    drag.current = null;
    setMode(null);
  };

  const handleProps = (edge: 'start' | 'end') => ({
    className: styles.handle,
    'data-edge': edge,
    'aria-hidden': true,
    onPointerDown: (e: ReactPointerEvent<HTMLElement>) => begin(e, edge === 'start' ? 'trim-start' : 'trim-end'),
    onPointerMove,
    onPointerUp,
    onPointerCancel: cancel,
  });

  return (
    <button
      type="button"
      className={styles.clip}
      data-kind={clip.kind}
      data-mode={mode ?? undefined}
      aria-pressed={selected}
      aria-label={`${clip.name}, ${clip.kind} clip, starts ${framesToTimecode(clip.start, fps)}, duration ${framesToTimecode(duration, fps)}${transitionWidth > 0 && clip.transitionIn ? `, ${clip.transitionIn.type} in` : ''}${clip.grade ? ', colour graded' : ''}${clip.audio?.muted ? ', muted' : ''}${clip.audio?.duck ? ', lowered under voices' : ''}`}
      style={{ transform: `translateX(${toPx(clip.start)}px)`, width: Math.max(toPx(duration), 4) }}
      onPointerDown={(e) => begin(e, 'move')}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={cancel}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          useEditor.getState().select([clip.id]);
        }
      }}
    >
      {transitionWidth > 0 && <span className={styles.transition} style={{ width: transitionWidth }} aria-hidden="true" />}
      {thumbnail && <img className={styles.clipThumb} src={thumbnail} alt="" draggable={false} />}
      {clip.assetId && (assetKind === 'audio' || assetKind === 'video') && (
        <Waveform
          assetId={clip.assetId}
          fps={fps}
          inPoint={clip.inPoint}
          outPoint={clip.outPoint}
          width={toPx(duration)}
          gain={clip.audio?.muted ? 0 : (clip.audio?.volume ?? 1)}
        />
      )}
      {!!clip.audio?.fadeIn && <span className={styles.fade} data-edge="start" style={{ width: toPx(clip.audio.fadeIn) }} aria-hidden="true" />}
      {!!clip.audio?.fadeOut && <span className={styles.fade} data-edge="end" style={{ width: toPx(clip.audio.fadeOut) }} aria-hidden="true" />}
      <span className={`${styles.clipName} type-caption`}>
        {clip.audio?.muted && <Icon name="mute" width={12} height={12} aria-hidden="true" className={styles.clipIcon} />}
        <bdi>{clip.name}</bdi>
      </span>
      <span {...handleProps('start')} />
      <span {...handleProps('end')} />
    </button>
  );
}
