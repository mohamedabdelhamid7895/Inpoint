import {
  ALL_FORMATS,
  AudioBufferSource,
  BlobSource,
  BufferTarget,
  CanvasSource,
  canEncodeAudio,
  canEncodeVideo,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_HIGH,
  QUALITY_MEDIUM,
  VideoSampleSink,
  type VideoSample,
} from 'mediabunny';
import { buildDrawItems, type MediaFrame } from '../engine/drawItems';
import { Renderer } from '../engine/renderer';
import { captionAssets, loadEnvelope, voiceAssets } from '../engine/lipSync';
import { clipAudio, duckAssets, gainCurve } from '../engine/audioMix';
import { loadPhoto, photoAssets } from '../engine/photoCache';
import { activeEnd, sourceTimeAt } from '../engine/scene';
import { mediaFile } from '../media/mediaRegistry';
import { clipDuration, projectDuration, type Clip, type Id, type Project } from '../model/types';

export type ExportQuality = 'standard' | 'high';

export interface ExportOptions {
  width: number;
  height: number;
  quality: ExportQuality;
  signal?: AbortSignal;
  /** Called after each frame with the share done (0 to 1). */
  onProgress?: (done: number) => void;
}

export interface ExportResult {
  blob: Blob;
  audioCodec: 'aac' | 'opus' | null;
}

export class ExportError extends Error {
  readonly kind: 'unsupported' | 'empty' | 'failed';
  constructor(kind: 'unsupported' | 'empty' | 'failed', message: string) {
    super(message);
    this.name = 'ExportError';
    this.kind = kind;
  }
}

/** Can this browser encode H.264 video at this size? */
export async function canExport(width: number, height: number): Promise<boolean> {
  if (typeof VideoEncoder === 'undefined') return false;
  return canEncodeVideo('avc', { width, height }).catch(() => false);
}

/**
 * The source times a clip needs, one per timeline frame from its start to the end of
 * any transition tail, kept inside the source (the last frame holds past its end).
 */
export function clipFrameTimes(project: Project, clip: Clip, sourceDuration: number): number[] {
  const last = Math.max(0, sourceDuration - 1 / project.fps);
  const times: number[] = [];
  for (let frame = clip.start; frame < activeEnd(project, clip); frame++) {
    times.push(Math.min(Math.max(sourceTimeAt(clip, frame, project.fps), 0), last));
  }
  return times;
}

/** Mixes every clip's sound into one stereo track, or returns null when there is none. */
export async function mixAudio(project: Project, signal?: AbortSignal): Promise<AudioBuffer | null> {
  // Ducking listens to the voices' loudness; load it first.
  await Promise.all(duckAssets(project).map((id) => loadEnvelope(id, project.fps)));
  const seconds = projectDuration(project) / project.fps;
  if (seconds <= 0 || typeof OfflineAudioContext === 'undefined') return null;
  const sampleRate = 48_000;
  const context = new OfflineAudioContext(2, Math.ceil(seconds * sampleRate), sampleRate);
  const decoded = new Map<Id, AudioBuffer | null>();
  let sources = 0;
  for (const clip of Object.values(project.clips)) {
    if (signal?.aborted) return null;
    const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
    if (!asset || asset.kind === 'image') continue;
    if (!decoded.has(asset.id)) {
      const file = mediaFile(asset.id);
      // A video without a sound track can't be decoded as audio; that's fine.
      decoded.set(asset.id, file ? await context.decodeAudioData(await file.arrayBuffer()).catch(() => null) : null);
    }
    const buffer = decoded.get(asset.id);
    if (!buffer) continue;
    if (clipAudio(clip).muted || clipAudio(clip).volume <= 0) continue;
    const node = context.createBufferSource();
    node.buffer = buffer;
    // Volume, fades and ducking, frame by frame (the same values the preview plays).
    const gain = context.createGain();
    const curve = gainCurve(project, clip);
    const at = clip.start / project.fps;
    if (curve.every((v) => v === curve[0])) gain.gain.setValueAtTime(curve[0], at);
    else gain.gain.setValueCurveAtTime(curve, at, clipDuration(clip) / project.fps);
    node.connect(gain).connect(context.destination);
    node.start(at, clip.inPoint / project.fps, clipDuration(clip) / project.fps);
    sources++;
  }
  return sources ? context.startRendering() : null;
}

/** Reads the decoded frames of one video clip, in timeline order. */
class ClipFrames {
  private readonly iterator: AsyncIterator<VideoSample | null>;
  private readonly input: Input;
  private current: VideoFrame | null = null;

  constructor(input: Input, iterator: AsyncIterator<VideoSample | null>) {
    this.input = input;
    this.iterator = iterator;
  }

  static async open(project: Project, clip: Clip, file: File): Promise<ClipFrames | null> {
    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    if (!track) {
      input.dispose();
      return null;
    }
    const duration = await track.computeDuration();
    const sink = new VideoSampleSink(track);
    const iterator = sink.samplesAtTimestamps(clipFrameTimes(project, clip, duration))[Symbol.asyncIterator]();
    return new ClipFrames(input, iterator);
  }

  /** The next frame of this clip as a VideoFrame (kept until the next call). */
  async next(): Promise<VideoFrame | null> {
    const { value, done } = await this.iterator.next();
    if (done || !value) return this.current;
    this.current?.close();
    this.current = value.toVideoFrame();
    value.close();
    return this.current;
  }

  close() {
    this.current?.close();
    this.current = null;
    void this.iterator.return?.();
    this.input.dispose();
  }
}

/**
 * Renders the whole project, frame by frame, with the same renderer and draw items as
 * the preview, and encodes it to an MP4 (H.264 video; AAC audio, or Opus where the
 * browser has no AAC encoder). Frames are decoded exactly, so the result doesn't depend
 * on playback speed.
 */
export async function exportProject(project: Project, options: ExportOptions): Promise<ExportResult> {
  const { width, height, quality, signal, onProgress } = options;
  const total = projectDuration(project);
  if (total <= 0) throw new ExportError('empty', 'The timeline is empty, so there is nothing to export.');
  if (!(await canExport(width, height))) {
    throw new ExportError('unsupported', 'This browser can’t encode H.264 video. Use a recent Chrome, Edge or Safari (26 or later).');
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const renderer = Renderer.create(canvas);
  if (!renderer) throw new ExportError('unsupported', 'WebGL2 is not available, so frames can’t be drawn.');

  const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const videoSource = new CanvasSource(canvas, {
    codec: 'avc',
    bitrate: quality === 'high' ? QUALITY_HIGH : QUALITY_MEDIUM,
    keyFrameInterval: 2,
  });
  output.addVideoTrack(videoSource, { frameRate: project.fps });

  const mix = await mixAudio(project, signal);
  let audioCodec: ExportResult['audioCodec'] = null;
  let audioSource: AudioBufferSource | null = null;
  if (mix) {
    audioCodec = (await canEncodeAudio('aac').catch(() => false)) ? 'aac' : (await canEncodeAudio('opus').catch(() => false)) ? 'opus' : null;
    if (audioCodec) {
      audioSource = new AudioBufferSource({ codec: audioCodec, bitrate: 192_000 });
      output.addAudioTrack(audioSource);
    }
  }

  // Characters follow their voices: load every voice's loudness before drawing frames.
  // Captions without AI timings are timed to the voice's loudness: load those too.
  const loudness = new Set([...voiceAssets(project), ...captionAssets(project)]);
  await Promise.all([...loudness].map((id) => loadEnvelope(id, project.fps)));
  // Photo characters' pictures.
  await Promise.all(photoAssets(project).map((id) => loadPhoto(id)));

  const frames = new Map<Id, ClipFrames | null>();
  const images = new Map<Id, ImageBitmap | null>();
  try {
    await output.start();
    if (audioSource && mix) await audioSource.add(mix);

    for (let frame = 0; frame < total; frame++) {
      if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');

      // Fetch this frame's picture for every media clip on screen.
      const pictures = new Map<Id, MediaFrame>();
      for (const clip of Object.values(project.clips)) {
        if (clip.kind !== 'video' || frame < clip.start || frame >= activeEnd(project, clip)) continue;
        const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
        const file = asset ? mediaFile(asset.id) : undefined;
        if (!asset || !file) continue;
        if (asset.kind === 'image') {
          if (!images.has(asset.id)) images.set(asset.id, await createImageBitmap(file).catch(() => null));
          const bitmap = images.get(asset.id);
          if (bitmap) pictures.set(clip.id, { key: `img:${asset.id}`, source: bitmap, width: bitmap.width, height: bitmap.height, dynamic: false });
          continue;
        }
        if (!frames.has(clip.id)) frames.set(clip.id, await ClipFrames.open(project, clip, file).catch(() => null));
        const videoFrame = await frames.get(clip.id)?.next();
        if (videoFrame) {
          pictures.set(clip.id, {
            key: `video:${clip.id}`,
            source: videoFrame,
            width: videoFrame.displayWidth,
            height: videoFrame.displayHeight,
            dynamic: true,
          });
        }
      }

      const items = buildDrawItems(project, frame, width, height, (clip, asset) => {
        if (!asset || !mediaFile(asset.id)) return 'missing';
        return pictures.get(clip.id) ?? null;
      });
      renderer.retain(new Set(items.map((i) => i.key)));
      renderer.render(items);
      await videoSource.add(frame / project.fps, 1 / project.fps);

      // Close decoders of clips that have finished.
      for (const [id, reader] of frames) {
        const clip = project.clips[id];
        if (reader && clip && frame + 1 >= activeEnd(project, clip)) {
          reader.close();
          frames.set(id, null);
        }
      }
      onProgress?.((frame + 1) / total);
    }

    await output.finalize();
    const buffer = (output.target as BufferTarget).buffer;
    if (!buffer) throw new ExportError('failed', 'The video file came out empty.');
    return { blob: new Blob([buffer], { type: 'video/mp4' }), audioCodec };
  } catch (error) {
    if (output.state === 'started' || output.state === 'pending') await output.cancel().catch(() => {});
    throw error;
  } finally {
    for (const reader of frames.values()) reader?.close();
    for (const bitmap of images.values()) bitmap?.close();
    renderer.dispose();
  }
}
