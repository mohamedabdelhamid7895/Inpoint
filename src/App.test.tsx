import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from './App';
import { emptyHistory } from './commands/history';
import { createDemoProject } from './store/demoProject';
import { useEditor } from './store/editorStore';
import { useKeymap } from './shortcuts/keymapStore';

const timeline = () => within(screen.getByRole('region', { name: 'Timeline' }));
const clipButton = (name: string) => timeline().getAllByRole('button', { name: new RegExp(`^${name}`) })[0];

beforeEach(() => {
  useEditor.setState({ project: { ...createDemoProject(), name: 'Test project' }, history: emptyHistory(), selection: [], playhead: 0, playing: false, pxPerSecond: 60 });
});

describe('App', () => {
  it('renders the editor regions and tracks', () => {
    render(<App />);
    expect(screen.getByRole('region', { name: 'Timeline' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Track V1' })).toBeInTheDocument();
    expect(clipButton('Interview.mp4')).toBeInTheDocument();
  });

  it('selects a clip on click and shows it in the inspector', () => {
    render(<App />);
    const clip = clipButton('City B-roll.mp4');
    fireEvent.pointerDown(clip, { button: 0, clientX: 10 });
    fireEvent.pointerUp(clip, { clientX: 10 });
    expect(clip).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Source in')).toBeInTheDocument();
  });

  it('deletes the selected clip with the keyboard and undoes it', async () => {
    const user = userEvent.setup();
    render(<App />);
    useEditor.getState().select(['c-broll']);
    await user.keyboard('{Delete}');
    expect(timeline().queryByRole('button', { name: /^City B-roll/ })).not.toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'Edit history' })).toHaveTextContent('Delete City B-roll.mp4');

    await user.keyboard('{Control>}z{/Control}');
    expect(clipButton('City B-roll.mp4')).toBeInTheDocument();
  });

  it('splits every clip under the playhead with S', async () => {
    const user = userEvent.setup();
    render(<App />);
    useEditor.getState().setPlayhead(60); // 2s: Intro, Title and Music are under it
    const before = Object.keys(useEditor.getState().project.clips).length;
    await user.keyboard('s');
    expect(Object.keys(useEditor.getState().project.clips).length).toBe(before + 3);
    expect(useEditor.getState().history.past).toHaveLength(1);
  });
});

describe('App: phase 2 editing', () => {
  it('filters the media library by search', async () => {
    const user = userEvent.setup();
    render(<App />);
    const library = within(screen.getByRole('list', { name: 'Media files' }));
    expect(library.getAllByRole('button')).toHaveLength(4);
    await user.type(screen.getByRole('searchbox', { name: 'Search media' }), 'music');
    expect(within(screen.getByRole('list', { name: 'Media files' })).getAllByRole('button')).toHaveLength(1);
  });

  it('adds a library item to the timeline with Enter', async () => {
    const user = userEvent.setup();
    render(<App />);
    const item = within(screen.getByRole('list', { name: 'Media files' })).getByRole('button', { name: /^Intro\.mp4/ });
    item.focus();
    await user.keyboard('{Enter}');
    expect(within(screen.getByRole('group', { name: 'Track V2' })).getByRole('button', { name: /^Intro\.mp4/ })).toBeInTheDocument();
  });

  it('nudges the selected clip with Alt+Arrow and ripple deletes with Shift+Delete', async () => {
    const user = userEvent.setup();
    render(<App />);
    useEditor.getState().select(['c-broll']);
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
    expect(useEditor.getState().project.clips['c-broll'].start).toBe(14 * 30 + 1);

    useEditor.getState().select(['c-intro']);
    await user.keyboard('{Shift>}{Delete}{/Shift}');
    expect(useEditor.getState().project.clips['c-interview'].start).toBe(0);
    expect(screen.getByRole('list', { name: 'Edit history' })).toHaveTextContent('Ripple delete Intro.mp4');
  });
});

describe('App: playback', () => {
  it('toggles play with Space and from the transport button', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.keyboard(' ');
    expect(useEditor.getState().playing).toBe(true);
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    expect(useEditor.getState().playing).toBe(false);
    expect(screen.getByRole('button', { name: 'Play' })).toBeInTheDocument();
  });

  it('restarts from the beginning when play is pressed at the end', () => {
    useEditor.getState().setPlayhead(10_000);
    useEditor.getState().togglePlay();
    expect(useEditor.getState().playhead).toBe(0);
    expect(useEditor.getState().playing).toBe(true);
    useEditor.getState().setPlaying(false);
  });
});

describe('App: touch-friendly controls', () => {
  it('steps one frame per tap and keeps stepping while held', () => {
    vi.useFakeTimers();
    render(<App />);
    const next = screen.getByRole('button', { name: /^Next frame/ });
    fireEvent.pointerDown(next, { button: 0 });
    fireEvent.pointerUp(next);
    expect(useEditor.getState().playhead).toBe(1);

    fireEvent.pointerDown(next, { button: 0 });
    vi.advanceTimersByTime(350 + 50 * 10);
    fireEvent.pointerUp(next);
    expect(useEditor.getState().playhead).toBe(12);
    vi.useRealTimers();
  });

  it('zooms by a clear step from the buttons', async () => {
    const user = userEvent.setup();
    render(<App />);
    const before = useEditor.getState().pxPerSecond;
    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(useEditor.getState().pxPerSecond).toBeCloseTo(before * 1.5);
    await user.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(useEditor.getState().pxPerSecond).toBeCloseTo(before);
  });
});

describe('App: writing text', () => {
  it('adds a text clip and edits it from the inspector as one undo step', async () => {
    const user = userEvent.setup();
    render(<App />);
    useEditor.getState().setPlayhead(5 * 30);
    await user.click(screen.getByRole('button', { name: 'Add text' }));
    const box = screen.getByRole('textbox', { name: 'Text' });
    await user.clear(box);
    await user.type(box, 'Welcome to Cairo');
    const [id] = useEditor.getState().selection;
    expect(useEditor.getState().project.clips[id].text?.content).toBe('Welcome to Cairo');
    expect(clipButton('Welcome to Cairo')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Top' }));
    expect(useEditor.getState().project.clips[id].text?.position).toBe('top');

    // Undo the position change, then the whole burst of typing in one step.
    useEditor.getState().undo();
    useEditor.getState().undo();
    expect(useEditor.getState().project.clips[id].text?.content).toBe('Title');
  });
});

describe('App: keyboard shortcuts dialog', () => {
  beforeEach(() => {
    localStorage.clear();
    useKeymap.getState().switchBase('inpoint');
  });

  it('opens with ?, rebinds split to K, and the new key works', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.keyboard('?');
    const dialog = screen.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await user.click(within(dialog).getByRole('button', { name: 'Change shortcut for Split at playhead' }));
    await user.keyboard('k');
    expect(useKeymap.getState().keymap.bindings['timeline.split']).toEqual(['K']);
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));

    useEditor.getState().setPlayhead(60);
    const before = Object.keys(useEditor.getState().project.clips).length;
    await user.keyboard('k');
    expect(Object.keys(useEditor.getState().project.clips).length).toBeGreaterThan(before);
  });

  it('asks before taking a key that another action uses', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }));
    const dialog = screen.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await user.click(within(dialog).getByRole('button', { name: 'Change shortcut for Split at playhead' }));
    await user.keyboard('q');
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Trim clip start to playhead');
    await user.click(within(dialog).getByRole('button', { name: 'Use it here' }));
    expect(useKeymap.getState().keymap.bindings['timeline.split']).toEqual(['Q']);
    expect(useKeymap.getState().keymap.bindings['clip.trimStart']).toEqual([]);
  });

  it('switches the whole keymap to Premiere Pro', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Keyboard shortcuts' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Keymap' }), 'premiere');
    expect(useKeymap.getState().base).toBe('premiere');
  });
});

describe('App: export', () => {
  it('opens the export dialog and reports when the browser can’t encode', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Export' }));
    const dialog = screen.getByRole('dialog', { name: 'Export video' });
    await user.selectOptions(within(dialog).getByRole('combobox', { name: 'Size' }), '720p');
    await user.click(within(dialog).getByRole('button', { name: 'Export MP4' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('can’t encode H.264');
  });
});

describe('App: AI voiceover', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('generates a voiceover with ElevenLabs and adds it at the playhead', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('mp3', { status: 200 })));
    const importMedia = await import('./media/importMedia');
    const spy = vi.spyOn(importMedia, 'importFiles').mockResolvedValue({
      assets: [{ id: 'vo', name: 'Voiceover – Welcome.mp3', kind: 'audio', durationFrames: 90 }],
      errors: [],
    });
    const user = userEvent.setup();
    render(<App />);
    useEditor.getState().setPlayhead(30);
    await user.click(screen.getByRole('button', { name: 'Voice' }));
    await user.click(screen.getByRole('button', { name: 'AI voiceover' }));
    const dialog = screen.getByRole('dialog', { name: 'AI voiceover' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Script' }), 'Welcome');
    await user.click(within(dialog).getByRole('button', { name: 'ElevenLabs (your key)' }));
    await user.type(within(dialog).getByLabelText('ElevenLabs API key'), 'my-key');
    await user.click(within(dialog).getByRole('button', { name: 'Generate voiceover' }));
    await user.click(await within(dialog).findByRole('button', { name: 'Add to timeline' }));

    const added = Object.values(useEditor.getState().project.clips).find((c) => c.assetId === 'vo');
    expect(added).toMatchObject({ kind: 'audio', start: 30, trackId: 'A2' });
    // The script becomes its captions.
    expect(added?.transcript).toEqual({ text: 'Welcome', source: 'script' });
    spy.mockRestore();
  });
});

describe('App: project titles', () => {
  it('asks for a title before an untitled project can be edited, and won’t take an empty one', async () => {
    useEditor.setState({ project: createDemoProject(), history: emptyHistory() });
    const user = userEvent.setup();
    render(<App />);
    const dialog = screen.getByRole('dialog', { name: 'Name your project' });
    expect(within(dialog).queryByRole('button', { name: 'Close' })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Cancel' })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Start editing' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Give your project a title.');
    await user.type(within(dialog).getByRole('textbox', { name: /Project title/ }), 'Untitled project');
    await user.click(within(dialog).getByRole('button', { name: 'Start editing' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Pick a title of your own.');
    await user.clear(within(dialog).getByRole('textbox', { name: /Project title/ }));
    await user.type(within(dialog).getByRole('textbox', { name: /Project title/ }), '  وصفة   رمضان ');
    await user.click(within(dialog).getByRole('button', { name: 'Start editing' }));
    expect(useEditor.getState().project.name).toBe('وصفة رمضان');
    // Naming isn't an undoable edit: undo can never bring "Untitled project" back.
    expect(useEditor.getState().history.past).toHaveLength(0);
  });

  it('renames from the title, as one undo step', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /Test project, rename/ }));
    const dialog = screen.getByRole('dialog', { name: 'Rename project' });
    const input = within(dialog).getByRole('textbox', { name: /Project title/ });
    expect(input).toHaveValue('Test project');
    await user.clear(input);
    await user.type(input, 'Launch video');
    await user.click(within(dialog).getByRole('button', { name: 'Rename' }));
    expect(useEditor.getState().project.name).toBe('Launch video');
    useEditor.getState().undo();
    expect(useEditor.getState().project.name).toBe('Test project');
  });

  it('asks for the title of a new project first, and Cancel keeps the current one', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'New project' }));
    const dialog = screen.getByRole('dialog', { name: 'New project' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(useEditor.getState().project.name).toBe('Test project');
    expect(Object.keys(useEditor.getState().project.clips).length).toBeGreaterThan(0);
  });
});
