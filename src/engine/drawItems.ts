import { framingAt, framingRect } from './motion';
import { clipDuration, gradeOf, isNeutralGrade, textStyleOf, type Clip, type MediaAsset, type Project } from '../model/types';
import { slateCard, textCard } from './cards';
import { captionLayer } from './captionFrames';
import { characterFrame } from './characterFrames';
import { sceneCanvas } from './sceneArt';
import type { DrawItem, TextureSource } from './renderer';
import { activeLayers, transitionLook } from './scene';

/** A picture for a media clip at a frame, from wherever the caller gets frames. */
export interface MediaFrame {
  key: string;
  source: TextureSource;
  width: number;
  height: number;
  dynamic: boolean;
}

/**
 * Finds the picture for a video or image clip. Returns `null` while it isn't ready
 * (skipped this frame), or `'missing'` when the clip has no media (a slate is drawn).
 */
export type FrameResolver = (clip: Clip, asset: MediaAsset | undefined, sourceTime: number) => MediaFrame | null | 'missing';

/**
 * What to draw at a frame, bottom layer first: titles, media frames and slates, each with
 * its colour grade and transition look. Preview and export both build their frames with
 * this, so an export matches what the preview showed.
 */
export function buildDrawItems(
  project: Project,
  frame: number,
  width: number,
  height: number,
  resolve: FrameResolver,
  original = false,
): DrawItem[] {
  const items: DrawItem[] = [];
  for (const { clip, transition, sourceTime } of activeLayers(project, frame)) {
    if (clip.kind === 'audio') continue;
    const look = transition ? transitionLook(transition) : undefined;
    if (clip.kind === 'character') {
      const layer = characterFrame(project, clip, frame, width, height);
      if (layer) {
        const { canvas, rect } = layer;
        // Skip characters entirely off screen (walking in or out).
        const visible = rect.x < width && rect.y < height && rect.x + rect.w > 0 && rect.y + rect.h > 0;
        if (visible) {
          items.push({
            key: `character:${clip.id}:${rect.w}x${rect.h}`,
            source: canvas,
            width: rect.w,
            height: rect.h,
            dynamic: true,
            look,
            rect: { ...rect, frameWidth: width, frameHeight: height },
          });
        }
      }
      continue;
    }
    if (clip.kind === 'scene') {
      const design = clip.scene?.design ?? 'studio';
      const canvas = sceneCanvas(design, width, height);
      const clipGrade = gradeOf(clip);
      const grade = original || isNeutralGrade(clipGrade) ? undefined : clipGrade;
      if (canvas) items.push({ key: `scene:${design}:${width}x${height}`, source: canvas, width, height, dynamic: false, grade, look });
      continue;
    }
    if (clip.kind === 'text') {
      const style = textStyleOf(clip);
      items.push({ key: `text:${JSON.stringify(style)}:${width}x${height}`, source: textCard(style, width, height), width, height, dynamic: false, look });
      continue;
    }
    const clipGrade = gradeOf(clip);
    const grade = original || isNeutralGrade(clipGrade) ? undefined : clipGrade;
    const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
    const media = resolve(clip, asset, sourceTime);
    if (media === null) continue;
    if (media === 'missing') {
      const note = asset?.thumbnail ? 'Media offline: import the file again' : 'Sample clip: import your own media';
      items.push({ key: `slate:${clip.name}:${note}`, source: slateCard(clip.name, clip.kind, note, 1280, 720), width: 1280, height: 720, dynamic: false, grade, look });
      continue;
    }
    if (clip.motion) {
      // Zoom and pan: the picture's rect in the frame, moving across the clip.
      const length = Math.max(1, clipDuration(clip) - 1);
      const framing = framingAt(clip.motion, (frame - clip.start) / length);
      items.push({ ...media, grade, look, rect: framingRect(framing, media.width, media.height, width, height) });
      continue;
    }
    items.push({ ...media, grade, look });
  }
  // Captions go on top of everything.
  const caption = captionLayer(project, frame, width, height);
  if (caption) {
    const { canvas, rect } = caption;
    items.push({
      key: `caption:${rect.w}x${rect.h}`,
      source: canvas,
      width: rect.w,
      height: rect.h,
      dynamic: true,
      rect: { ...rect, frameWidth: width, frameHeight: height },
    });
  }
  return items;
}
