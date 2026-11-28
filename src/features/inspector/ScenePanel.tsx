import { useEffect, useRef } from 'react';
import { setScene } from '../../commands/clipCommands';
import { drawScene } from '../../engine/sceneArt';
import { SCENES } from '../../model/scenes';
import type { Clip, SceneDesign } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import styles from './Inspector.module.css';

/** A small drawing of a scene at the project's shape, for the picker. */
export function SceneThumb({ design, width, height }: { design: SceneDesign; width: number; height: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = width >= height ? 96 : Math.round((96 * width) / height);
  const h = width >= height ? Math.round((96 * height) / width) : 96;
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (ctx) drawScene(ctx, design, w, h);
  }, [design, w, h]);
  return <canvas ref={ref} width={w} height={h} className={styles.sceneThumb} aria-hidden="true" />;
}

/** Picks which drawn background a scene clip shows. */
export function ScenePanel({ clip }: { clip: Clip }) {
  const width = useEditor((s) => s.project.width);
  const height = useEditor((s) => s.project.height);
  const current = clip.scene?.design ?? 'studio';
  const choose = (design: SceneDesign) => {
    const { project, dispatch } = useEditor.getState();
    const command = setScene(project, clip.id, design);
    if (command) dispatch(command);
  };
  return (
    <fieldset className={styles.field}>
      <legend className="type-label">Background</legend>
      <div className={styles.thumbs}>
        {SCENES.map((scene) => (
          <button key={scene.id} type="button" className={styles.thumbButton} aria-pressed={current === scene.id} onClick={() => choose(scene.id)}>
            <SceneThumb design={scene.id} width={width} height={height} />
            <span className="type-caption">{scene.name}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
