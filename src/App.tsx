import { useEffect, useState, type CSSProperties } from 'react';
import { projectDuration } from './model/types';
import { Inspector } from './features/inspector/Inspector';
import { requestImport } from './features/library/libraryActions';
import { LibraryPanel } from './features/library/LibraryPanel';
import { ToolRail } from './features/rail/ToolRail';
import { PhotoCharacterDialog } from './features/photo/PhotoCharacterDialog';
import { TimelineSplitter } from './features/layout/TimelineSplitter';
import { ProjectTitleDialog } from './features/project/ProjectTitleDialog';
import { needsTitle } from './model/projectTitle';
import { newProject } from './persistence/session';
import type { ToolId } from './features/rail/tools';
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

type Panels = { library: boolean; inspector: boolean };

/** Which side panels were showing last time (both, at first). */
const readPanels = (): Panels => {
  try {
    const saved = JSON.parse(localStorage.getItem('inpoint.panels') ?? 'null') as Partial<Panels> | null;
    return { library: saved?.library !== false, inspector: saved?.inspector !== false };
  } catch {
    return { library: true, inspector: true };
  }
};

/** The theme the user picked, or else the device's light or dark setting. */
const readTheme = (): Theme => {
  let saved: string | null = null;
  try {
    saved = localStorage.getItem('inpoint.theme');
  } catch {
    // Storage can be unavailable (private mode).
  }
  if (saved === 'light' || saved === 'dark') return saved;
  return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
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
  // The tool rail picks what the library panel shows.
  const [tool, setTool] = useState<ToolId>('media');
  // Phones show the library or the inspector as a bottom sheet over the editor.
  const [sheet, setSheet] = useState<'none' | 'tool' | 'edit'>('none');
  const closeSheet = () => setSheet('none');
  // Desktop: the library and inspector can be closed so the preview gets their room.
  const [panels, setPanels] = useState(readPanels);
  const togglePanel = (key: keyof Panels) => setPanels((p) => ({ ...p, [key]: !p[key] }));
  const toggleFocus = () => setPanels((p) => (p.library || p.inspector ? { library: false, inspector: false } : { library: true, inspector: true }));
  // Desktop: the timeline's height, from the splitter (null: the default share of the screen).
  const [timelineHeight, setTimelineHeight] = useState<number | null>(() => {
    try {
      const saved = Number(localStorage.getItem('inpoint.timelineHeight'));
      return saved > 0 ? saved : null;
    } catch {
      return null;
    }
  });
  useEffect(() => {
    try {
      if (timelineHeight) localStorage.setItem('inpoint.timelineHeight', String(timelineHeight));
      else localStorage.removeItem('inpoint.timelineHeight');
    } catch {
      // Not remembered.
    }
  }, [timelineHeight]);
  // Every project needs a title: an untitled one is named before editing; New project asks first.
  const projectName = useEditor((s) => s.project.name);
  const [titleMode, setTitleMode] = useState<'new' | 'rename' | null>(null);
  const titleRequired = needsTitle({ name: projectName });
  const submitTitle = (title: string) => {
    const { project, dispatch } = useEditor.getState();
    if (titleMode === 'new') void newProject(title);
    else if (titleMode === 'rename' && !needsTitle(project)) {
      if (title !== project.name) dispatch({ type: 'project/rename', label: `Rename to ${title}`, before: project.name, after: title });
    } else {
      // Naming an untitled project isn't an edit to undo: there is nothing to go back to.
      useEditor.setState({ project: { ...project, name: title } });
    }
    setTitleMode(null);
  };
  const isPhone = () => typeof matchMedia === 'function' && matchMedia('(max-width: 700px)').matches;

  useEffect(() => {
    try {
      localStorage.setItem('inpoint.panels', JSON.stringify(panels));
    } catch {
      // Not remembered; it still works for this visit.
    }
  }, [panels]);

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
    'view.focus': toggleFocus,
    'view.toggleLibrary': () => togglePanel('library'),
    'view.toggleInspector': () => togglePanel('inspector'),
    'playhead.prevFrame': () => nudgePlayhead(-1),
    'playhead.nextFrame': () => nudgePlayhead(1),
    'playhead.back1s': () => nudgePlayhead(-editor().project.fps),
    'playhead.forward1s': () => nudgePlayhead(editor().project.fps),
    'playhead.start': () => editor().setPlayhead(0),
    'playhead.end': () => editor().setPlayhead(projectDuration(editor().project)),
  });

  return (
    <div
      className={styles.app}
      data-library={panels.library ? 'open' : 'closed'}
      data-inspector={panels.inspector ? 'open' : 'closed'}
      style={timelineHeight ? ({ '--timeline-height': `${timelineHeight}px` } as CSSProperties) : undefined}
    >
      <TopBar
        libraryOpen={panels.library}
        inspectorOpen={panels.inspector}
        onToggleLibrary={() => togglePanel('library')}
        onToggleInspector={() => togglePanel('inspector')}
        onNewProject={() => setTitleMode('new')}
        onRename={() => setTitleMode('rename')}
        theme={theme}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onExport={() => setExportOpen(true)}
      />
      {/* The editing area; display: contents keeps the panels in the app's grid. */}
      <main className={styles.workspace}>
        <ToolRail
          tool={tool}
          open={isPhone() ? sheet === 'tool' : panels.library}
          onSelect={(id) => {
            if (isPhone()) {
              setTool(id);
              setSheet('tool');
              return;
            }
            // Desktop: the chosen tool again closes the library; any tool opens it.
            if (id === tool && panels.library) setPanels((p) => ({ ...p, library: false }));
            else {
              setTool(id);
              setPanels((p) => ({ ...p, library: true }));
            }
          }}
        />
        <PreviewPanel />
        <TimelineSplitter height={timelineHeight} onChange={setTimelineHeight} />
        <Timeline
          onSplit={splitAtPlayhead}
          onDelete={deleteSelection}
          onAddText={addTextAtPlayhead}
          onAddTransition={addTransitionAtCut}
          onAddCharacter={() => addCharacterAtPlayhead()}
          onAddScene={() => addSceneAtPlayhead()}
          onEditSelection={() => setSheet('edit')}
          shortcutFor={shortcutFor}
        />
        {sheet !== 'none' && <div className={styles.backdrop} aria-hidden="true" onClick={closeSheet} />}
        <div className={styles.slot} data-panel="library" data-sheet={sheet === 'tool' ? 'open' : 'closed'}>
          <div className={styles.sheetBar}>
            <span className={styles.grabber} aria-hidden="true" />
            <button type="button" className={styles.done} onClick={closeSheet}>
              Done
            </button>
          </div>
          <LibraryPanel
            tool={tool}
            importShortcut={shortcutFor('media.import')}
            onVoiceover={() => setVoiceoverOpen(true)}
            onAiVideo={() => setAiVideoOpen(true)}
            onAdded={closeSheet}
          />
        </div>
        <div className={styles.slot} data-panel="inspector" data-sheet={sheet === 'edit' ? 'open' : 'closed'}>
          <div className={styles.sheetBar}>
            <span className={styles.grabber} aria-hidden="true" />
            <button type="button" className={styles.done} onClick={closeSheet}>
              Done
            </button>
          </div>
          <Inspector />
        </div>
      </main>
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />
      <ExportDialog open={exportOpen} onClose={() => setExportOpen(false)} />
      <VoiceoverDialog open={voiceoverOpen} onClose={() => setVoiceoverOpen(false)} />
      <AiVideoDialog open={aiVideoOpen} onClose={() => setAiVideoOpen(false)} />
      <PhotoCharacterDialog />
      <ProjectTitleDialog
        mode={titleMode ?? (titleRequired ? 'required' : null)}
        current={projectName}
        onSubmit={submitTitle}
        onClose={() => setTitleMode(null)}
      />
    </div>
  );
}
