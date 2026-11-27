import { describe, expect, it } from 'vitest';
import { MAX_ZOOM, MIN_ZOOM } from '../../store/editorStore';
import { anchoredScroll, pinchZoom, sliderToZoom, zoomToSlider } from './zoom';

describe('zoom helpers', () => {
  it('maps the slider ends to the zoom limits, logarithmically', () => {
    expect(zoomToSlider(MIN_ZOOM)).toBe(0);
    expect(zoomToSlider(MAX_ZOOM)).toBe(100);
    expect(sliderToZoom(50)).toBeCloseTo(Math.sqrt(MIN_ZOOM * MAX_ZOOM));
    expect(zoomToSlider(sliderToZoom(37))).toBe(37);
  });

  it('keeps an anchored frame at the same screen position', () => {
    // Frame 60 (2s at 30fps) at 100 px/s sits at 200px; on screen at 50px, so scrolled 150.
    expect(anchoredScroll(60, 50, 100, 30)).toBe(150);
    // After zooming to 200 px/s it sits at 400px; keeping it at 50px means scrolling 350.
    expect(anchoredScroll(60, 50, 200, 30)).toBe(350);
    expect(anchoredScroll(0, 100, 200, 30)).toBe(0);
  });

  it('scales zoom with the pinch distance', () => {
    expect(pinchZoom(60, 100, 200)).toBe(120);
    expect(pinchZoom(60, 100, 50)).toBe(30);
    expect(pinchZoom(60, 0, 50)).toBe(60);
  });
});
