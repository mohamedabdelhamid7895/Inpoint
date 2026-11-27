# RFC 0001: Inpoint, a browser video editor

Status: accepted · Author: Mohamed Abdel Hamid · November 2026

## Summary

Inpoint is an open-source video editor that runs entirely in the browser. The timeline, WebGL renderer, transitions and colour pipeline are written by hand. The goal is to ship a real creative tool end to end and run it like a product: spec first, public launch at the end.

**Non-goals:** competing with pro editors on depth (multicam, keyframe curves, proxy workflows), and a backend or accounts. Projects are saved in the browser.

## Features (MVP)

| Area | MVP |
| --- | --- |
| Media library | Import video, audio and images; thumbnails, duration, search |
| Timeline | Video, audio and text tracks; drag, trim, split, ripple delete, snapping, zoom, scrub; undo/redo for every action |
| Preview | Real-time WebGL preview; play/pause, frame step, loop range, safe areas |
| Transitions | Crossfade, dip to black, wipe, slide, zoom |
| Colour | Exposure, contrast, saturation, temperature, tint, highlights, shadows, vignette; before/after |
| Elements and text | Text layers, shapes, image overlays, simple in/out animations |
| Presets | One-click looks that set many grading values at once; save your own |
| Shortcuts | Default, Premiere Pro and Final Cut Pro keymaps; rebind any action with conflict detection |
| Export | MP4 (H.264) at 720p/1080p with progress and cancel |
| AI voiceover | Text to speech in the browser with Kokoro; optional ElevenLabs with your own API key |
| Projects | Autosave to IndexedDB, recent projects |

## Key designs

1. **Project model and undo/redo.** The project is serializable data. Every edit is a command that can apply and revert itself; drags merge into one undo step; history is capped at 200 steps.
2. **Timeline interaction.** One zoom function maps frames to pixels, so drag, trim, snap and the ruler share the same maths. Snap targets are clip edges and the playhead, within 8px. Every clip is focusable.
3. **Render graph.** For each frame the engine finds active clips, draws each to a texture, applies its colour shader, blends overlaps with the transition shader and composites text on top. Preview and export call the same function.
4. **Colour pipeline and presets.** One colour shader with a uniform block; a preset is a named set of those values, so applying one is a single undoable command.
5. **Shortcuts.** Actions have ids; a keymap maps chords to ids; switching keymaps swaps the whole map.

## Decisions

- **Browsers:** Chrome and Edge first; Safari 26+ supported (full WebCodecs support from Safari 26.0). The app feature-detects `VideoEncoder.isConfigSupported()` and explains when export isn't available.
- **Voiceover:** Kokoro (82M parameters, Apache-licensed weights) runs fully in the browser, so the public demo needs no key or server. ElevenLabs is an optional provider using the user's own key, stored only in their browser.
- **Name:** Inpoint, the editing term for where a clip starts.

## Quality targets

| Target | Goal |
| --- | --- |
| Preview | 60 fps with 3 video tracks + 1 transition at 1080p |
| Timeline drag | Under 16 ms per pointer move |
| Export | Faster than real time at 1080p |
| Load | Under 2 s on fast 4G; JS under 300 KB gzipped |
| Accessibility | Every timeline action works by keyboard; WCAG 2.2 AA contrast in both themes |
| Tests | 85%+ coverage on commands, timeline maths and keymaps |
