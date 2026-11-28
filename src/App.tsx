import { useEffect, useState } from 'react';
import { projectDuration } from './model/types';
import { Inspector } from './features/inspector/Inspector';
import { requestImport } from './features/library/libraryActions';
import { MediaLibrary } from './features/library/MediaLibrary';
import { PreviewPanel } from './features/preview/PreviewPanel';
import {
  addCharacterAtPlayhead,
  addSceneAtPlayhead,
  addTextAtPlayhead,
  addTransitionAtCut,
  deleteSelection,
  moveSelectionToTrack,
  nudgeSelection,
  rippleDeleteSelection,
  splitAtPlayhead,
  trimSelectionToPlayhead,
} from './features/timeline/editActions';
import { Timeline } from './features/timeline/Timeline';
import { ZOOM_STEP } from './features/timeline/zoom';
import { ExportDialog } from './features/export/ExportDialog';
import { VoiceoverDialog } from './features/voiceover/VoiceoverDialog';
import { AiVideoDialog } from './features/aivideo/AiVideoDialog';
import { ShortcutsDialog } from './features/shortcuts/ShortcutsDialog';
import { TopBar } from './features/topbar/TopBar';
import { useShortcutLabel } from './shortcuts/keymapStore';
import { useShortcuts } from './shortcuts/useShortcuts';
import { useEditor } from './store/editorStore';
import styles from './App.module.css';

type Theme = 'dark' | 'light';

const readTheme = (): Theme => {
  try {
    return localStorage.getItem('inpoint.theme') === 'light' ? 'light' : 'dark';
  } catch {
    return 'dark';
  }
};

const editor = () => useEditor.getState();
const nudgePlayhead = (frames: number) => editor().setPlayhead(editor().playhead + frames);
const zoomBy = (factor: number) => editor().setZoom(editor().pxPerSecond * factor);

export default function App() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [voiceoverOpen, setVoiceoverOpen] = useState(false);
  const [aiVideoOpen, setAiVideoOpen] = useState(false);
  // Phones show the media library or the inspector under the timeline, one at a time.
  const [mobilePanel, setMobilePanel] = useState<'media' | 'edit'>('media');
  const hasSelection = useEditor((s) => s.selection.length > 0);
  // Selecting a clip on a phone brings up its settings (adjusted while rendering, not in an effect).
  const [hadSelection, setHadSelection] = useState(hasSelection);
  if (hasSelection !== hadSelection) {
    setHadSelection(hasSelection);
    if (hasSelection) setMobilePanel('edit');
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('inpoint.theme', theme);
    } catch {
      // Storage can be unavailable (private mode); the theme just won't persist.
    }
  }, [theme]);

  const shortcutFor = useShortcutLabel();

  useShortcuts({
    'edit.undo': () => editor().undo(),
    'edit.redo': () => editor().redo(),
    'edit.delete': deleteSelection,
    'edit.rippleDelete': rippleDeleteSelection,
    'edit.selectAll': () => editor().select(Object.keys(editor().project.clips)),
    'edit.deselect': () => editor().select([]),
    'timeline.split': splitAtPlayhead,
    'timeline.zoomIn': () => zoomBy(ZOOM_STEP),
    'timeline.zoomOut': () => zoomBy(1 / ZOOM_STEP),
    'clip.nudgeLeft': () => nudgeSelection(-1),
    'clip.nudgeRight': () => nudgeSelection(1),
    'clip.nudgeLeft1s': () => nudgeSelection(-editor().project.fps),
    'clip.nudgeRight1s': () => nudgeSelection(editor().project.fps),
    'clip.moveUp': () => moveSelectionToTrack(-1),
    'clip.moveDown': () => moveSelectionToTrack(1),
    'clip.addText': addTextAtPlayhead,
    'clip.addTransition': addTransitionAtCut,
    'clip.addCharacter': () => addCharacterAtPlayhead(),
    'clip.addScene': () => addSceneAtPlayhead(),
    'clip.trimStart': () => trimSelectionToPlayhead('start'),
    'clip.trimEnd': () => trimSelectionToPlayhead('end'),
    'media.import': requestImport,
    'playback.toggle': () => editor().togglePlay(),
    'help.shortcuts': () => setShortcutsOpen(true),
    'playhead.prevFrame': () => nudgePlayhead(-1),
    'playhead.nextFrame': () => nudgePlayhead(1),
    'playhead.back1s': () => nudgePlayhead(-editor().project.fps),
    'playhead.forward1s': () => nudgePlayhead(editor().project.fps),
    'playhead.start': () => editor().setPlayhead(0),
    'playhead.end': () => editor().setPlayhead(projectDuration(editor().project)),
  });

  return (
    <div className={styles.app}>
      <TopBar
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onExport={() => setExportOpen(true)}
      />
      {/* The editing area; display: contents keeps the panels in the app's grid. */}
      <main className={styles.workspace}>
        <PreviewPanel />
        <Timeline onSplit={splitAtPlayhead} onDelete={deleteSelection} onAddText={addTextAtPlayhead} onAddTransition={addTransitionAtCut} onAddCharacter={() => addCharacterAtPlayhead()} onAddScene={() => addSceneAtPlayhead()} shortcutFor={shortcutFor} />
        <div className={styles.panelTabs} role="tablist" aria-label="Panels">
          {(
            [
              ['media', 'Media'],
              ['edit', 'Edit'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              id={`tab-${id}`}
              aria-selected={mobilePanel === id}
              aria-controls={`slot-${id}`}
              className="type-body"
              onClick={() => setMobilePanel(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className={styles.slot} id="slot-media" data-active={mobilePanel === 'media'}>
          <MediaLibrary importShortcut={shortcutFor('media.import')} onVoiceover={() => setVoiceoverOpen(true)} onAiVideo={() => setAiVideoOpen(true)} />
        </div>
        <div className={styles.slot} id="slot-edit" data-active={mobilePanel === 'edit'}>
          <Inspector />
        </div>
      </main>
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} />
      <VoiceoverDialog open={voiceoverOpen} onClose={() => setVoiceoverOpen(false)} />
      <AiVideoDialog open={aiVideoOpen} onClose={() => setAiVideoOpen(false)} />
    </div>
  );
}
