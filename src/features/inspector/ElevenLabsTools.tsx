import { useRef, useState } from 'react';
import type { Clip } from '../../model/types';
import { useEditor } from '../../store/editorStore';
import { Button } from '../../ui/Button';
import { changeVoice, clipSoundFile, dub, DUB_LANGUAGES, isolateVoice, type DubStage } from '../../voiceover/elevenTools';
import { ELEVENLABS_DEFAULT_VOICE, elevenLabsVoices, loadSavedKey, saveKey } from '../../voiceover/providers';
import { placeUnder } from './elevenPlace';
import styles from './Inspector.module.css';

type Tool = 'clean' | 'voice' | 'dub';

const DUB_STAGES: Record<DubStage, string> = {
  uploading: 'Sending the clip to ElevenLabs…',
  preparing: 'ElevenLabs is listening to the clip…',
  dubbing: 'Dubbing… this takes about as long as the clip.',
  downloading: 'Bringing the dub back…',
};

/**
 * ElevenLabs on a clip's sound, with the user's own key: clean the voice, change it to another
 * voice, or dub it into another language. The result lands under the clip and the original is muted.
 */
export function ElevenLabsTools({ clip }: { clip: Clip }) {
  const [apiKey, setApiKey] = useState(loadSavedKey);
  const [remember, setRemember] = useState(() => loadSavedKey() !== '');
  const [voices, setVoices] = useState([ELEVENLABS_DEFAULT_VOICE]);
  const [voiceId, setVoiceId] = useState(ELEVENLABS_DEFAULT_VOICE.id);
  const [language, setLanguage] = useState('ar');
  const [working, setWorking] = useState<Tool | null>(null);
  const [status, setStatus] = useState('');
  const abort = useRef<AbortController | null>(null);

  const loadVoices = async () => {
    setStatus('Loading your voices…');
    try {
      const list = await elevenLabsVoices(apiKey.trim());
      if (list.length) {
        setVoices(list);
        setVoiceId(list[0].id);
      }
      setStatus(`${list.length} voices loaded.`);
    } catch (e) {
      setStatus(e instanceof Error ? e.message : 'Couldn’t load the voices.');
    }
  };

  const run = async (tool: Tool) => {
    const controller = new AbortController();
    abort.current = controller;
    setWorking(tool);
    saveKey(remember ? apiKey.trim() : null);
    try {
      setStatus('Preparing the sound…');
      const sound = await clipSoundFile(useEditor.getState().project, clip);
      if (tool === 'clean') {
        setStatus('Cleaning the voice with ElevenLabs…');
        const file = await isolateVoice(sound, apiKey, controller.signal);
        await placeUnder(clip, file, `Clean voice for ${clip.name}`, true);
        setStatus('Done: the clean voice is under the clip, and the original sound is muted.');
      } else if (tool === 'voice') {
        const voice = voices.find((v) => v.id === voiceId) ?? ELEVENLABS_DEFAULT_VOICE;
        setStatus(`Changing the voice to ${voice.name}…`);
        const file = await changeVoice(sound, voice, apiKey, controller.signal);
        await placeUnder(clip, file, `${voice.name}’s voice for ${clip.name}`, true);
        setStatus(`Done: ${voice.name}’s version is under the clip, and the original sound is muted.`);
      } else {
        const file = await dub(sound, language, apiKey, (stage) => setStatus(DUB_STAGES[stage]), controller.signal);
        await placeUnder(clip, file, `Dub ${clip.name}`, false);
        const label = DUB_LANGUAGES.find((l) => l.code === language)?.label ?? language;
        setStatus(`Done: the ${label} dub is under the clip, and the original sound is muted. Captions still show the original words.`);
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') setStatus('Cancelled.');
      else setStatus(e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setWorking(null);
      abort.current = null;
    }
  };

  const noKey = !apiKey.trim();
  return (
    <div className={styles.panel}>
      <h3 className="type-label">ElevenLabs</h3>
      <p className={`type-caption ${styles.muted}`}>
        Clean, change or dub this clip’s voice with your ElevenLabs account. Only the part on the timeline is sent; the new sound goes under the clip.
      </p>
      <label className={styles.field}>
        <span className="type-label">API key</span>
        <input className={`${styles.input} type-body`} type="password" autoComplete="off" value={apiKey} placeholder="sk_…" onChange={(e) => setApiKey(e.target.value)} />
      </label>
      <label className={styles.checkbox}>
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
        <span className="type-caption">Remember the key in this browser</span>
      </label>

      <Button icon="sound" disabled={noKey || working !== null} onClick={() => void run('clean')}>
        {working === 'clean' ? 'Cleaning…' : 'Clean up the voice'}
      </Button>

      <div className={styles.row}>
        <label className={styles.field} style={{ flex: 1 }}>
          <span className="type-label">Change the voice to</span>
          <select className={`${styles.input} type-body`} value={voiceId} onChange={(e) => setVoiceId(e.target.value)}>
            {voices.map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </select>
        </label>
        <Button variant="ghost" disabled={noKey || working !== null} onClick={() => void loadVoices()}>
          My voices
        </Button>
      </div>
      <Button icon="mic" disabled={noKey || working !== null} onClick={() => void run('voice')}>
        {working === 'voice' ? 'Changing…' : 'Change the voice'}
      </Button>

      <label className={styles.field}>
        <span className="type-label">Dub into</span>
        <select className={`${styles.input} type-body`} value={language} onChange={(e) => setLanguage(e.target.value)}>
          {DUB_LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
      <div className={styles.row}>
        <Button icon="captions" disabled={noKey || working !== null} onClick={() => void run('dub')}>
          {working === 'dub' ? 'Dubbing…' : 'Dub'}
        </Button>
        {working && (
          <Button variant="ghost" onClick={() => abort.current?.abort()}>
            Cancel
          </Button>
        )}
      </div>
      <p role="status" className={`type-caption ${styles.notice}`}>
        {status}
      </p>
    </div>
  );
}
