import type { CustomCharacter } from '../../model/types';
import { useState } from 'react';
import { CharacterThumb } from '../inspector/CharacterPanel';
import { SceneThumb } from '../inspector/ScenePanel';
import { CHARACTER_DESIGNS, defaultCharacterStyle, photoCharacterStyle } from '../../model/characters';
import { usePhotoDialog } from '../photo/photoDialogStore';
import { SCENES } from '../../model/scenes';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import { Panel } from '../../ui/Panel';
import type { ToolId } from '../rail/tools';
import { addCharacterAtPlayhead, addSceneAtPlayhead, addTextAtPlayhead } from '../timeline/editActions';
import { MediaLibrary } from './MediaLibrary';
import { CaptionSettingsPanel } from '../captions/CaptionSettingsPanel';
import styles from './LibraryPanel.module.css';

interface LibraryProps {
  tool: ToolId;
  importShortcut?: string;
  onVoiceover: () => void;
  onAiVideo: () => void;
  /** Called after something is added, so a phone sheet can close. */
  onAdded?: () => void;
}

/** The panel next to the tool rail: what the chosen tool can add to the video. */
export function LibraryPanel({ tool, importShortcut, onVoiceover, onAiVideo, onAdded }: LibraryProps) {
  switch (tool) {
    case 'people':
      return <PeopleLibrary onAdded={onAdded} />;
    case 'scenes':
      return <SceneLibrary onAdded={onAdded} />;
    case 'text':
      return (
        <Panel title="Text" className={styles.area}>
          <div className={styles.stack}>
            <button
              type="button"
              className={styles.bigAction}
              onClick={() => {
                onAdded?.();
                addTextAtPlayhead();
              }}
            >
              <span className={styles.titleSample}>Add a title</span>
              <span className="type-caption">At the playhead, on the overlay track</span>
            </button>
            <h3 className={`type-serif-heading ${styles.subhead}`}>Captions</h3>
            <CaptionSettingsPanel />
          </div>
        </Panel>
      );
    case 'voice':
      return (
        <Panel title="Voice" className={styles.area}>
          <div className={styles.stack}>
            <p className={`type-body ${styles.muted}`}>
              Type what to say and get a voiceover, made in your browser for free or with your ElevenLabs key. Characters
              talk with it.
            </p>
            <Button variant="primary" icon="mic" onClick={onVoiceover}>
              AI voiceover
            </Button>
            <h3 className={`type-serif-heading ${styles.subhead}`}>Captions</h3>
            <CaptionSettingsPanel />
          </div>
        </Panel>
      );
    case 'ai':
      return (
        <Panel title="AI video" className={styles.area}>
          <div className={styles.stack}>
            <p className={`type-body ${styles.muted}`}>
              Describe a clip, with what people say in quotes, and get a realistic video from Gemini Omni or Kling, using your
              own API key. It lands at the playhead.
            </p>
            <Button variant="primary" icon="aiVideo" onClick={onAiVideo}>
              AI video
            </Button>
          </div>
        </Panel>
      );
    case 'media':
    default:
      return <MediaLibrary importShortcut={importShortcut} />;
  }
}

const NO_CUSTOM: CustomCharacter[] = [];

function PeopleLibrary({ onAdded }: { onAdded?: () => void }) {
  const [group, setGroup] = useState<'people' | 'fruit'>('people');
  const designs = CHARACTER_DESIGNS.filter((d) => d.group === group);
  const custom = useEditor((s) => s.project.customCharacters) ?? NO_CUSTOM;
  const showPhotoDialog = usePhotoDialog((s) => s.show);
  return (
    <Panel title="People" meta={`${CHARACTER_DESIGNS.length} characters`} className={styles.area}>
      <div className={styles.stack}>
        <div className={styles.segmented} role="group" aria-label="Kind of character">
          <button type="button" aria-pressed={group === 'people'} onClick={() => setGroup('people')}>
            People
          </button>
          <button type="button" aria-pressed={group === 'fruit'} onClick={() => setGroup('fruit')}>
            Fruit
          </button>
        </div>
        <ul className={styles.grid} aria-label={group === 'people' ? 'People' : 'Fruit'}>
          {designs.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                className={styles.card}
                aria-label={`Add ${d.name} at the playhead`}
                onClick={() => {
                  onAdded?.();
                  addCharacterAtPlayhead(d.id);
                }}
              >
                <CharacterThumb style={defaultCharacterStyle(d.id)} />
                <span className="type-caption">{d.name}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className={`type-caption ${styles.muted}`}>A character talks with the voice under the playhead.</p>

        <h3 className={`type-serif-heading ${styles.subhead}`}>Your characters</h3>
        <ul className={styles.grid} aria-label="Your characters">
          {custom.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={styles.card}
                aria-label={`Add ${c.name} at the playhead`}
                onClick={() => {
                  onAdded?.();
                  addCharacterAtPlayhead('photo', photoCharacterStyle(c.photo, c.framing), c.name);
                }}
              >
                <CharacterThumb style={photoCharacterStyle(c.photo, 'bust')} />
                <span className="type-caption">{c.name}</span>
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              className={`${styles.card} ${styles.newCard}`}
              onClick={() => {
                onAdded?.();
                showPhotoDialog();
              }}
            >
              <span className={styles.plus} aria-hidden="true">
                +
              </span>
              <span className="type-caption">From a photo</span>
            </button>
          </li>
        </ul>
        <p className={`type-caption ${styles.muted}`}>Turn a picture of a person or a fruit into a character that talks, blinks and moves.</p>
      </div>
    </Panel>
  );
}

function SceneLibrary({ onAdded }: { onAdded?: () => void }) {
  const width = useEditor((s) => s.project.width);
  const height = useEditor((s) => s.project.height);
  return (
    <Panel title="Scenes" meta={`${SCENES.length} backgrounds`} className={styles.area}>
      <div className={styles.stack}>
        <ul className={styles.grid2} aria-label="Backgrounds">
          {SCENES.map((scene) => (
            <li key={scene.id}>
              <button
                type="button"
                className={styles.sceneCard}
                aria-label={`Add the ${scene.name} background at the playhead`}
                onClick={() => {
                  onAdded?.();
                  addSceneAtPlayhead(scene.id);
                }}
              >
                <SceneThumb design={scene.id} width={width} height={height} />
                <span className="type-caption">{scene.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}
