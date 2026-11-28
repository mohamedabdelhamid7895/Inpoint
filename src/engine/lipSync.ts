import { mediaFile } from '../media/mediaRegistry';
import { clipEnd, type Clip, type Id, type Project } from '../model/types';

/**
 * Lip-sync from sound: each audio file is turned once into a loudness envelope, one value
 * per timeline frame (0 silent – 1 loud). A character's mouth opens with the envelope of
 * the voice it follows. Deterministic, so preview and export move the mouth the same way.
 */

/** Loudness per frame from raw samples (one array per channel). */
export function computeEnvelope(channels: Float32Array[], sampleRate: number, fps: number): Float32Array {
  const length = channels[0]?.length ?? 0;
  const window = sampleRate / fps;
  const frames = Math.ceil(length / window);
  const rms = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    const from = Math.floor(f * window);
    const to = Math.min(length, Math.floor((f + 1) * window));
    let sum = 0;
    for (let i = from; i < to; i++) {
      let mixed = 0;
      for (const channel of channels) mixed += channel[i];
      mixed /= channels.length;
      sum += mixed * mixed;
    }
    rms[f] = to > from ? Math.sqrt(sum / (to - from)) : 0;
  }
  // Normalise against the loud parts (90th percentile), so quiet and loud recordings both move the mouth.
  const sorted = [...rms].filter((v) => v > 1e-4).sort((a, b) => a - b);
  const reference = sorted.length ? sorted[Math.floor(sorted.length * 0.9)] : 1;
  const out = new Float32Array(frames);
  let previous = 0;
  for (let f = 0; f < frames; f++) {
    const level = Math.min(1, rms[f] / (reference || 1));
    // Open fast, close a little slower: reads as speech rather than flicker.
    previous = level > previous ? level : previous * 0.55 + level * 0.45;
    out[f] = previous;
  }
  return out;
}

const envelopes = new Map<string, Float32Array | null>();
const pending = new Map<string, Promise<Float32Array | null>>();
const listeners = new Set<() => void>();

/** Called whenever an envelope finishes loading (so the preview can redraw). */
export function onEnvelopeReady(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Loads (once) the envelope of an asset's sound. Resolves to null if it has none. */
export function loadEnvelope(assetId: Id, fps: number): Promise<Float32Array | null> {
  const key = `${assetId}@${fps}`;
  if (envelopes.has(key)) return Promise.resolve(envelopes.get(key)!);
  let job = pending.get(key);
  if (!job) {
    job = (async () => {
      const file = mediaFile(assetId);
      if (!file || typeof OfflineAudioContext === 'undefined') return null;
      try {
        const context = new OfflineAudioContext(1, 1, 48_000);
        const buffer = await context.decodeAudioData(await file.arrayBuffer());
        const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
        return computeEnvelope(channels, buffer.sampleRate, fps);
      } catch {
        return null;
      }
    })().then((envelope) => {
      envelopes.set(key, envelope);
      pending.delete(key);
      listeners.forEach((l) => l());
      return envelope;
    });
    pending.set(key, job);
  }
  return job;
}

/** The envelope if it's loaded; otherwise starts loading it and returns undefined. */
export function envelopeNow(assetId: Id, fps: number): Float32Array | null | undefined {
  const key = `${assetId}@${fps}`;
  if (envelopes.has(key)) return envelopes.get(key);
  void loadEnvelope(assetId, fps);
  return undefined;
}

/** For tests: put an envelope in the cache. */
export function setEnvelope(assetId: Id, fps: number, envelope: Float32Array | null) {
  envelopes.set(`${assetId}@${fps}`, envelope);
}

const hasSound = (project: Project, clip: Clip) => {
  const asset = clip.assetId ? project.assets[clip.assetId] : undefined;
  return Boolean(asset && asset.kind !== 'image' && (clip.kind === 'audio' || clip.kind === 'video'));
};

/** The clips whose sound moves a character's mouth at `frame`. */
export function voicesFor(project: Project, character: Clip, frame: number): Clip[] {
  const voice = character.character?.voice ?? 'none';
  if (voice === 'none') return [];
  const active = (c: Clip) => c.start <= frame && frame < clipEnd(c);
  if (voice === 'auto') return Object.values(project.clips).filter((c) => hasSound(project, c) && active(c));
  const clip = project.clips[voice];
  return clip && hasSound(project, clip) && active(clip) ? [clip] : [];
}

/** Every asset whose envelope a project's characters need (to load before export). */
export function voiceAssets(project: Project): Id[] {
  const ids = new Set<Id>();
  const characters = Object.values(project.clips).filter((c) => c.kind === 'character' && c.character);
  for (const character of characters) {
    const voice = character.character!.voice;
    const candidates = voice === 'auto' ? Object.values(project.clips) : voice === 'none' ? [] : [project.clips[voice]];
    for (const clip of candidates) if (clip && hasSound(project, clip)) ids.add(clip.assetId!);
  }
  return [...ids];
}

/** Every asset whose loudness captions need, to time words (to load before export). */
export function captionAssets(project: Project): Id[] {
  const ids = new Set<Id>();
  for (const clip of Object.values(project.clips)) {
    if (clip.transcript?.text.trim() && !clip.transcript.words?.length && clip.assetId && hasSound(project, clip)) ids.add(clip.assetId);
  }
  return [...ids];
}

/** How open a character's mouth is at a frame, 0–1. */
export function mouthOpenness(project: Project, character: Clip, frame: number): number {
  const sensitivity = character.character?.sensitivity ?? 1;
  let level = 0;
  for (const voice of voicesFor(project, character, frame)) {
    const envelope = envelopeNow(voice.assetId!, project.fps);
    if (!envelope) continue;
    const index = frame - voice.start + voice.inPoint;
    level = Math.max(level, envelope[index] ?? 0);
  }
  return Math.min(1, Math.max(0, (level * sensitivity - 0.12) / 0.65));
}
