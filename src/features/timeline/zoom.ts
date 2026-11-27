import { MAX_ZOOM, MIN_ZOOM } from '../../store/editorStore';

/** Each zoom button press scales the timeline by this much. */
export const ZOOM_STEP = 1.5;

/** The zoom slider is logarithmic, so every part of it changes the view by the same ratio. */
export const zoomToSlider = (pxPerSecond: number): number =>
  Math.round((100 * Math.log(pxPerSecond / MIN_ZOOM)) / Math.log(MAX_ZOOM / MIN_ZOOM));

export const sliderToZoom = (value: number): number => MIN_ZOOM * (MAX_ZOOM / MIN_ZOOM) ** (value / 100);

/** The scroll position that keeps `frame` at the same place on screen after zooming. */
export const anchoredScroll = (frame: number, screenOffset: number, pxPerSecond: number, fps: number): number =>
  Math.max(0, (frame / fps) * pxPerSecond - screenOffset);

/** Zoom for a two-finger pinch: scales with the distance between the fingers. */
export const pinchZoom = (startZoom: number, startDistance: number, distance: number): number =>
  startDistance > 0 ? (startZoom * distance) / startDistance : startZoom;

/** Shared between the timeline and its clips: clips ignore drags while a pinch is going on. */
export const gesture = { pinching: false };
