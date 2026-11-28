import { useMemo, useState, type DragEvent } from 'react';
import { ACCEPTED_TYPES, importFiles } from '../../media/importMedia';
import { framesToTimecode } from '../../model/time';
import type { MediaAsset } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import { Icon } from '../../ui/Icon';
import { Panel } from '../../ui/Panel';
import { ASSET_DRAG_TYPE, IMPORT_INPUT_ID, placeAsset, requestImport } from './libraryActions';
import styles from './MediaLibrary.module.css';

const hasFiles = (event: DragEvent) => event.dataTransfer.types.includes('Files');

export function MediaLibrary({ importShortcut, onVoiceover, onAiVideo }: { importShortcut?: string; onVoiceover: () => void; onAiVideo: () => void }) {
  const assets = useEditor((s) => s.project.assets);
  const fps = useEditor((s) => s.project.fps);
  const addAssets = useEditor((s) => s.addAssets);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ message: string; errors: string[] } | null>(null);
  const [dropping, setDropping] = useState(false);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(assets).filter((a) => !q || a.name.toLowerCase().includes(q));
  }, [assets, query]);

  async function runImport(files: File[]) {
    if (files.length === 0) return;
    setBusy(true);
    setStatus({ message: `Importing ${files.length} ${files.length === 1 ? 'file' : 'files'}…`, errors: [] });
    const result = await importFiles(files, fps);
    addAssets(result.assets);
    setBusy(false);
    const imported = result.assets.length;
    setStatus({
      message: imported ? `Imported ${imported} ${imported === 1 ? 'file' : 'files'}.` : 'Nothing was imported.',
      errors: result.errors,
    });
  }

  const duration = (asset: MediaAsset) =>
    asset.durationFrames === null ? 'Image' : framesToTimecode(asset.durationFrames, fps);

  return (
    <Panel
      title="Media"
      className={styles.area}
      actions={
        <>
          <Button variant="ghost" icon="sparkle" aria-label="AI video" title="Make a clip with an AI video model" onClick={onAiVideo} />
          <Button variant="ghost" icon="mic" aria-label="AI voiceover" onClick={onVoiceover} />
          <Button
            variant="ghost"
            icon="import"
            aria-label="Import media"
            shortcut={importShortcut}
            disabled={busy}
            onClick={requestImport}
          />
        </>
      }
    >
      <div
        className={styles.dropzone}
        data-active={dropping || undefined}
        onDragOver={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setDropping(true);
        }}
        onDragLeave={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropping(false);
        }}
        onDrop={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          setDropping(false);
          void runImport([...e.dataTransfer.files]);
        }}
      >
        <input
          id={IMPORT_INPUT_ID}
          type="file"
          accept={ACCEPTED_TYPES}
          multiple
          hidden
          onChange={(e) => {
            void runImport([...(e.target.files ?? [])]);
            e.target.value = '';
          }}
        />

        <div className={styles.search}>
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search media"
            aria-label="Search media"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        <div role="status" aria-live="polite" className={styles.status}>
          {status && (
            <>
              <p className="type-caption">{status.message}</p>
              {status.errors.map((error) => (
                <p key={error} className={`type-caption ${styles.error}`}>
                  {error}
                </p>
              ))}
            </>
          )}
        </div>

        <span id="media-item-hint" className="visually-hidden">
          Press Enter to add to the timeline, or drag it there.
        </span>
        {visible.length === 0 ? (
          <p className={`type-body ${styles.empty}`}>
            {query ? 'No media matches your search.' : 'Drop video, audio or images here, or use Import.'}
          </p>
        ) : (
          <ul className={styles.list} aria-label="Media files">
            {visible.map((asset) => (
              <li key={asset.id}>
                <button
                  type="button"
                  className={styles.item}
                  draggable
                  aria-describedby="media-item-hint"
                  title="Drag to the timeline, or double-click to add at the end"
                  onDragStart={(e) => {
                    e.dataTransfer.setData(ASSET_DRAG_TYPE, asset.id);
                    e.dataTransfer.effectAllowed = 'copy';
                  }}
                  onDoubleClick={() => placeAsset(asset.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      placeAsset(asset.id);
                    }
                  }}
                >
                  <span className={styles.thumb} data-kind={asset.kind}>
                    {asset.thumbnail ? (
                      <img src={asset.thumbnail} alt="" />
                    ) : (
                      <Icon name={asset.kind === 'audio' ? 'audio' : 'video'} />
                    )}
                  </span>
                  <span className={styles.meta}>
                    <span className="type-body">{asset.name}</span>
                    <span className={`type-timecode ${styles.muted}`}>{duration(asset)}</span>
                    <span className="visually-hidden">, {asset.kind}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}
