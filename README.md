# Inpoint

An open-source video editor that runs entirely in the browser. The timeline, renderer, transitions and colour pipeline are written by hand, with no ready-made editor library.

**Live demo:** https://mohamedabdelhamid7895.github.io/Inpoint/

> Inpoint is being built in public in six phases. Phases 1 to 4 are done: foundations, timeline, preview engine, and transitions with colour. See the [project spec](docs/rfc-0001-inpoint.md) for the full plan.

## What works today

- Editor layout: media library, preview, inspector and a multi-track timeline (text, video, audio)
- Transitions between clips that touch on a track: crossfade, dip to black, wipe, slide and zoom, with adjustable length; the outgoing clip keeps playing through the blend, and the timeline marks each transition
- Colour grading per clip: exposure, contrast, saturation, temperature, tint, highlights, shadows and vignette, done in a WebGL shader; one-click presets (Cinematic, Punchy, Vintage, Faded, Warm, Cool, Black & white), your own saved presets, reset, and a Compare toggle to see the original
- Write text on the video: add a text clip at the playhead (button or T), then type it in the inspector and set its size, colour and position (top, middle, bottom); several lines are fine and every edit can be undone
- Real-time WebGL2 preview: video, images and titles composited in track order, fitted to the project frame
- Playback with play/pause, frame stepping (hold to keep stepping) and audio from your clips, kept in sync with the playhead
- Touch-friendly: bigger controls on touch screens, pinch to zoom the timeline, and the view follows the playhead
- Autosave: the project and imported files are saved in your browser (IndexedDB) and come back after a reload
- Import video, audio and images from the file picker or by dropping files on the library; Inpoint reads each file's length, size and a thumbnail, and reports files it can't use
- Search the library, then drag media onto a track or press Enter to add it at the end; a busy spot moves the clip to the next free gap
- Command bus with undo/redo: every edit is a serializable command, and a whole drag is merged into one undo step
- Drag clips along a track or onto another track of the same kind, with snapping to clip edges and the playhead
- Trim handles on both clip edges, with snapping, limited to the source media's length
- Split at playhead (selected clips, or every clip under the playhead), delete and ripple delete
- Keyboard editing: nudge clips by a frame or a second, move them between tracks, trim to the playhead
- Export to MP4: 1080p or 720p, H.264 video with the mixed sound of every clip (AAC, or Opus where the browser has no AAC encoder), with progress, time left and cancel. Frames are decoded exactly and drawn by the same renderer as the preview, so the file matches what you saw. Runs entirely in the browser
- AI voiceover (microphone button in Media): type a script and get a voiceover clip at the playhead, either free and private with the open-source Kokoro model running in your browser (English), or with ElevenLabs voices using your own API key (Arabic and many other languages). If every audio track is busy at the playhead, a new one is added
- Talking characters (smiley button in the timeline, or ⇧C): 12 original cartoon characters, 6 people (including Yara, a girl with pigtails and a dress, and one in a hijab) and 6 fruit, drawn in code. Full body or close-up. Full-body characters stand, walk, wave, point, jump, dance or cheer, and can move across the frame during a clip (one click to walk in from the left or right; splitting a walk keeps it continuous). Each one moves its mouth with a voice on the timeline, blinks and breathes, and has moods, colours, skin tones, size, position and a mirror option. It follows the voiceover under the playhead and lasts as long as it. Lip-sync reads the sound's loudness frame by frame, so it is free, private, works with any language, and the export matches the preview
- Drawn backgrounds (picture button, or ⇧B): kitchen, street, park, living room, beach, stage, night city and studio, drawn in code to fit any frame shape, with colour presets
- Vertical and square video: pick 16:9, 9:16 (TikTok, Reels, Shorts) or 1:1 in the inspector when nothing is selected; export sizes follow the shape
- AI video (sparkle button in Media): describe a clip, with dialogue in quotes, and get a realistic video from Google's Gemini Omni Flash or Kling 4.0 Flash on fal.ai, using your own API key. Optionally start from an image in your library to keep a character consistent. Prompt starters for talking-fruit and talking-object videos. The clip lands at the playhead
- Rebindable shortcuts (press ? or the keyboard button): switch to the Premiere Pro or Final Cut Pro keymap in one step, or change any action by pressing new keys, with conflict warnings; shortcuts work with any keyboard layout, Arabic included
- Timeline zoom, ruler scrubbing and frame-accurate playhead navigation
- Keyboard shortcuts through a keymap system that is ready for Premiere Pro and Final Cut Pro keymaps
- Edit history panel in the inspector
- Dark and light themes from the [Inpoint design system](design/tokens.json)

## Keyboard shortcuts

These are the Inpoint defaults. Press **?** in the editor to see them all, switch to Premiere Pro or Final Cut Pro shortcuts, or change any of them.

| Action | Shortcut |
| --- | --- |
| Play / pause | Space |
| Undo / Redo | ⌘Z / ⌘⇧Z (Ctrl on Windows and Linux) |
| Add text at playhead | T |
| Add a crossfade at the nearest cut | ⇧T |
| Add a talking character at playhead | ⇧C |
| Add a drawn background at playhead | ⇧B |
| Split at playhead | S |
| Delete selected clips | Delete or Backspace |
| Ripple delete (close the gap) | ⇧Delete |
| Move clip 1 frame / 1 second | ⌥← ⌥→ / ⇧⌥← ⇧⌥→ (Alt on Windows) |
| Move clip to track above / below | ⌥↑ / ⌥↓ |
| Trim clip start / end to playhead | Q / W |
| Import media | ⌘I |
| Show and change shortcuts | ? |
| Select all / Clear selection | ⌘A / Esc |
| Previous / next frame | ← / → |
| Back / forward 1 second | ⇧← / ⇧→ |
| Go to start / end | Home / End |
| Zoom in / out | = / −, ⌘/Ctrl + scroll, or pinch on a trackpad or touch screen |

## Architecture

```
UI panels ──commands──▶ Command bus (undo/redo history) ──apply──▶ Project store
                                                                     │
                                       read state ◀──────────────────┘
                                            ▼
                    Render engine (WebGL2) ──────────▶ Preview canvas
                                            └────────▶ Export worker (WebCodecs, phase 5)
```

- **Project model** (`src/model`): plain data, all times in integer frames so split and trim maths stay exact.
- **Commands** (`src/commands`): `clip/add`, `clip/remove`, `clip/update` and `batch`. Each one can apply and revert itself. Factories such as `moveClip` and `splitClip` validate the edit (no overlaps, source limits) and return `null` when it isn't allowed.
- **History** (`src/commands/history.ts`): capped at 200 steps; updates that share a merge key collapse into one step.
- **Media** (`src/media`): reads metadata and thumbnails at import; the files themselves stay in a registry of object URLs, outside the serializable project.
- **Engine** (`src/engine`): `activeLayers` finds what's on screen at a frame; `MediaPool` keeps one media element per clip and seeks or drift-corrects it against the playhead; `Renderer` draws the layers as textured quads in WebGL2, with one fragment shader for the colour grade and the transition (opacity, brightness, wipe edge), and a vertex offset and scale for slides and zooms. Export calls the same code through the shared `buildDrawItems`.
- **Export** (`src/export`): decodes source frames exactly with WebCodecs (via [Mediabunny](https://mediabunny.dev)), renders each frame with the preview's renderer, mixes sound in an `OfflineAudioContext`, and writes an MP4. It loads only when you export, so the editor itself stays small (about 96 kB gzipped).
- **Characters** (`src/engine/characterArt.ts`, `characterFrames.ts`, `lipSync.ts`): characters are Canvas 2D paths in a unit box, drawn per frame into a canvas the renderer uploads like any other layer. Each audio file is decoded once into a per-frame loudness envelope (RMS, normalised to its loud parts, fast attack and slower release); the mouth opens with the envelope of the linked clip. Blinks come from a hash of the clip id, so every frame is deterministic and export needs no special path beyond loading the envelopes first.
- **Animation** (`characterFrames.ts`, `sceneArt.ts`): full-body characters are a rubber-hose rig: each arm and leg is a curved stroke from a joint, posed per frame by the action (walk cycles, waves, jumps with squash, dances), all from the frame number, so preview and export match. Moving characters interpolate from a start to an end point over the clip; a split hands the midpoint to both halves. Backgrounds are drawn once per frame size and cached.
- **AI video** (`src/aivideo`): Gemini Omni Flash through the Gemini Interactions API (one request, video returned inline) and fal.ai's queue (submit, poll, download) for Kling 4.0 Flash or any fal video model. Calls go from the browser with the user's key.
- **Voiceover** (`src/voiceover`): Kokoro runs in a Web Worker, loaded from a CDN on first use (pinned to kokoro-js 1.2.1; the ~90 MB model is cached by the browser); ElevenLabs is called straight from the browser with the user's key. Results become normal imported audio.
- **Persistence** (`src/persistence`): debounced autosave of the project JSON and the imported files to IndexedDB, restored on load.
- **Store** (`src/store`): a small Zustand store; the UI only changes the project through `dispatch`.
- **Shortcuts** (`src/shortcuts`): action ids mapped to key chords; Inpoint, Premiere Pro and Final Cut Pro keymaps; rebinding that never leaves conflicts; keys read by physical position so any keyboard layout works.
- **Design tokens** (`design/tokens.json` → `src/styles/tokens.css` via `npm run tokens`).

## Roadmap

1. ✅ Foundations: design system, project model, command bus, undo/redo
2. ✅ Timeline: import, trim handles, moving clips between tracks, ripple delete, keyboard editing
3. ✅ Preview engine: WebGL2 renderer, playback clock, audio sync, text layer, autosave
4. ✅ Transitions, colour grading and presets
5. ✅ Rebindable shortcuts with Premiere Pro and Final Cut Pro keymaps, WebCodecs export to MP4, AI voiceover (Kokoro in the browser, ElevenLabs with your own key), talking characters with lip-sync, full-body animation, drawn backgrounds, vertical video, AI video generation
6. ✅ Performance and accessibility pass: characters render into small layers (about 45% faster playback on a stress project); axe-core reports no WCAG 2.2 AA issues across the editor, every panel and dialog in both themes; full keyboard use
7. Demo video, launch

Browser support: Chrome and Edge first, Safari 26+ supported. Export needs WebCodecs with an H.264 encoder.

## Development

```bash
npm install
npm run dev            # start the editor
npm test               # unit and component tests
npm run test:coverage  # with coverage thresholds
npm run lint
npm run typecheck
npm run build
```

Requires Node 22+.

## License

MIT
