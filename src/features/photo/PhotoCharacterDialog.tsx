import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { saveCustomCharacter, setCharacter } from '../../commands/clipCommands';
import { canvasFile, pictureCanvas, processPicture } from '../../media/cutout';
import { importFiles } from '../../media/importMedia';
import { mediaFile } from '../../media/mediaRegistry';
import { photoCharacterStyle } from '../../model/characters';
import { createId } from '../../utils/id';
import type { PhotoFace } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { addCharacterAtPlayhead } from '../timeline/editActions';
import styles from './PhotoCharacterDialog.module.css';
import { usePhotoDialog } from './photoDialogStore';

type Point = { x: number; y: number };
const clamp = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Turns the user's picture of a person or a fruit into a talking character: remove a plain
 * background, mark the eyes and the mouth, choose cartoon eyes and arms and legs.
 */
export function PhotoCharacterDialog() {
  const { open, clipId, hide } = usePhotoDialog();
  const project = useEditor((s) => s.project);
  const editing = clipId ? project.clips[clipId]?.character?.photo : undefined;
  const images = Object.values(project.assets).filter((a) => a.kind === 'image' && mediaFile(a.id));

  const [assetId, setAssetId] = useState('');
  const [remove, setRemove] = useState(true);
  const [tolerance, setTolerance] = useState(30);
  const [eyes, setEyes] = useState<Point>({ x: 0.5, y: 0.38 });
  const [mouth, setMouth] = useState<Point>({ x: 0.5, y: 0.6 });
  const [feature, setFeature] = useState(0.07);
  const [cartoonEyes, setCartoonEyes] = useState(true);
  const [limbs, setLimbs] = useState(true);
  const [name, setName] = useState('');
  const [picture, setPicture] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const source = useRef<HTMLCanvasElement | null>(null);
  const shown = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const ids = useId();

  // Fill the form when the dialog opens: from the clip being edited, or fresh.
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  const openKey = open ? (clipId ?? 'new') : null;
  if (openKey !== openedFor) {
    setOpenedFor(openKey);
    if (openKey) {
      const character = clipId ? project.clips[clipId] : undefined;
      setAssetId(editing?.assetId ?? images[images.length - 1]?.id ?? '');
      setRemove(!editing);
      setEyes(editing?.eyes ?? { x: 0.5, y: 0.38 });
      setMouth(editing?.mouth ?? { x: 0.5, y: 0.6 });
      setFeature(editing?.feature ?? 0.07);
      setCartoonEyes(editing?.cartoonEyes ?? true);
      setLimbs(character?.character?.framing !== 'bust');
      setName(character?.name ?? '');
      setError('');
    }
  }

  // Load the chosen picture.
  useEffect(() => {
    if (!open || !assetId) return;
    const file = mediaFile(assetId);
    if (!file) return;
    let live = true;
    pictureCanvas(file)
      .then((canvas) => {
        if (!live) return;
        source.current = canvas;
        setPicture(processPicture(canvas, tolerance, remove));
      })
      .catch(() => live && setError('This picture couldn’t be opened.'));
    return () => {
      live = false;
    };
    // tolerance/remove are applied by the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, assetId]);

  // Re-cut when the background settings change.
  useEffect(() => {
    if (!source.current) return;
    const timer = setTimeout(() => setPicture(processPicture(source.current!, tolerance, remove)), 120);
    return () => clearTimeout(timer);
  }, [tolerance, remove]);

  // Show the cut-out.
  useEffect(() => {
    const canvas = shown.current;
    if (!canvas || !picture) return;
    canvas.width = picture.width;
    canvas.height = picture.height;
    const ctx = canvas.getContext('2d');
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    ctx?.drawImage(picture, 0, 0);
  }, [picture]);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    const result = await importFiles([files[0]], project.fps);
    useEditor.getState().addAssets(result.assets);
    if (result.assets[0]) {
      setAssetId(result.assets[0].id);
      setRemove(true);
      if (!name) setName(files[0].name.replace(/\.[^.]+$/, ''));
    } else setError(result.errors[0] ?? 'That file isn’t a picture Inpoint can open.');
  };

  /** Drag a marker inside the picture. */
  const drag = (set: (p: Point) => void) => (event: PointerEvent<HTMLButtonElement>) => {
    const box = area.current?.querySelector('canvas')?.getBoundingClientRect();
    if (!box) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const move = (e: { clientX: number; clientY: number }) => set({ x: clamp((e.clientX - box.left) / box.width), y: clamp((e.clientY - box.top) / box.height) });
    move(event);
    const target = event.currentTarget;
    const onMove = (e: globalThis.PointerEvent) => move(e);
    const onUp = () => {
      target.removeEventListener('pointermove', onMove);
      target.removeEventListener('pointerup', onUp);
    };
    target.addEventListener('pointermove', onMove);
    target.addEventListener('pointerup', onUp);
  };
  const nudge = (point: Point, set: (p: Point) => void) => (event: KeyboardEvent<HTMLButtonElement>) => {
    const step = event.shiftKey ? 0.05 : 0.01;
    const moves: Record<string, Point> = {
      ArrowLeft: { x: point.x - step, y: point.y },
      ArrowRight: { x: point.x + step, y: point.y },
      ArrowUp: { x: point.x, y: point.y - step },
      ArrowDown: { x: point.x, y: point.y + step },
    };
    const next = moves[event.key];
    if (!next) return;
    event.preventDefault();
    set({ x: clamp(next.x), y: clamp(next.y) });
  };

  const save = async () => {
    if (!picture) return;
    setBusy(true);
    setError('');
    try {
      const label = name.trim() || 'My character';
      // The picture as shown (cut out and trimmed) is what the character uses.
      let pictureId = assetId;
      const unchanged = editing && editing.assetId === assetId && !remove;
      if (!unchanged) {
        const file = await canvasFile(picture, `${label}.png`);
        const result = await importFiles([file], project.fps);
        if (!result.assets[0]) throw new Error(result.errors[0] ?? 'The picture couldn’t be saved.');
        useEditor.getState().addAssets(result.assets);
        pictureId = result.assets[0].id;
      }
      const photo: PhotoFace = { assetId: pictureId, eyes, mouth, feature, cartoonEyes };
      const framing = limbs ? 'full' : 'bust';
      const { dispatch } = useEditor.getState();
      if (clipId) {
        const command = setCharacter(useEditor.getState().project, clipId, { photo, framing });
        if (command) dispatch(command);
      } else {
        dispatch(saveCustomCharacter(useEditor.getState().project, { id: createId('custom'), name: label, photo, framing }));
        addCharacterAtPlayhead('photo', photoCharacterStyle(photo, framing), label);
      }
      hide();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const marker = (label: string, point: Point, set: (p: Point) => void) => (
    <button
      type="button"
      className={styles.marker}
      data-kind={label.toLowerCase()}
      style={{ left: pct(point.x), top: pct(point.y) }}
      aria-label={`${label}: ${pct(point.x)} across, ${pct(point.y)} down. Drag, or use the arrow keys.`}
      onPointerDown={drag(set)}
      onKeyDown={nudge(point, set)}
    >
      <span aria-hidden="true">{label}</span>
    </button>
  );

  return (
    <Dialog
      open={open}
      wide
      title={clipId ? 'Change the face' : 'Character from a photo'}
      onClose={hide}
      footer={
        <>
          <Button variant="ghost" onClick={hide}>
            Cancel
          </Button>
          <Button variant="primary" icon="character" disabled={!picture || busy} onClick={() => void save()}>
            {clipId ? 'Save' : 'Add to video'}
          </Button>
        </>
      }
    >
      <div className={styles.layout}>
        <div className={styles.stage} ref={area}>
          {picture ? (
            <div className={styles.pictureWrap}>
              <canvas ref={shown} className={styles.picture} role="img" aria-label="Your picture, with the background removed" />
              {cartoonEyes && (
                <span
                  className={styles.featureRing}
                  style={{ left: pct(eyes.x), top: pct(eyes.y), width: pct(feature * 4.6), aspectRatio: '2.3 / 1' }}
                  aria-hidden="true"
                />
              )}
              {marker('Eyes', eyes, setEyes)}
              {marker('Mouth', mouth, setMouth)}
            </div>
          ) : (
            <p className={`type-body ${styles.muted}`}>Pick or upload a picture of a person or a fruit.</p>
          )}
        </div>

        <div className={styles.form}>
          <div className={styles.row}>
            <label className={styles.field} style={{ flex: 1 }}>
              <span className="type-label">Picture</span>
              <select className={`${styles.input} type-body`} value={assetId} onChange={(e) => setAssetId(e.target.value)}>
                {!images.length && <option value="">No pictures yet</option>}
                {images.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <Button icon="import" onClick={() => fileInput.current?.click()}>
              Upload
            </Button>
            <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => void upload(e.target.files)} />
          </div>

          <label className={styles.switchRow}>
            <span className="type-body">Remove plain background</span>
            <input type="checkbox" role="switch" className={styles.switch} checked={remove} onChange={(e) => setRemove(e.target.checked)} />
          </label>
          {remove && (
            <label className={styles.field}>
              <span className="type-label" id={`${ids}-tol`}>
                How much to remove <span className={styles.value}>{tolerance}</span>
              </span>
              <input type="range" min={5} max={80} value={tolerance} className={styles.range} aria-labelledby={`${ids}-tol`} onChange={(e) => setTolerance(Number(e.target.value))} />
            </label>
          )}
          <p className={`type-caption ${styles.muted}`}>Works best on a plain wall, table or studio background. Drag the Eyes and Mouth markers onto the face.</p>

          <label className={styles.field}>
            <span className="type-label" id={`${ids}-size`}>
              Face size <span className={styles.value}>{Math.round(feature * 100)}</span>
            </span>
            <input type="range" min={0.03} max={0.16} step={0.005} value={feature} className={styles.range} aria-labelledby={`${ids}-size`} onChange={(e) => setFeature(Number(e.target.value))} />
          </label>
          <label className={styles.switchRow}>
            <span className="type-body">
              Cartoon eyes
              <span className={`type-caption ${styles.hint}`}>Off for a person’s photo: their own eyes stay.</span>
            </span>
            <input type="checkbox" role="switch" className={styles.switch} checked={cartoonEyes} onChange={(e) => setCartoonEyes(e.target.checked)} />
          </label>
          <label className={styles.switchRow}>
            <span className="type-body">
              Arms and legs
              <span className={`type-caption ${styles.hint}`}>So it can walk, wave and dance.</span>
            </span>
            <input type="checkbox" role="switch" className={styles.switch} checked={limbs} onChange={(e) => setLimbs(e.target.checked)} />
          </label>
          {!clipId && (
            <label className={styles.field}>
              <span className="type-label">Name</span>
              <input className={`${styles.input} type-body`} value={name} placeholder="Tomato Tom" onChange={(e) => setName(e.target.value)} />
            </label>
          )}
          {error && (
            <p className={`type-body ${styles.error}`} role="alert">
              {error}
            </p>
          )}
        </div>
      </div>
    </Dialog>
  );
}
