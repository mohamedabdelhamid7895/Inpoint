import type { IconName } from '../../ui/Icon';

/** The tools in the rail; each opens its own library panel. */
export type ToolId = 'media' | 'people' | 'scenes' | 'text' | 'voice' | 'ai';

export const TOOLS: { id: ToolId; label: string; icon: IconName; hint: string }[] = [
  { id: 'media', label: 'Media', icon: 'import', hint: 'Your videos, music and pictures' },
  { id: 'people', label: 'People', icon: 'character', hint: 'Talking characters' },
  { id: 'scenes', label: 'Scenes', icon: 'scene', hint: 'Drawn backgrounds' },
  { id: 'text', label: 'Text', icon: 'text', hint: 'Titles and captions' },
  { id: 'voice', label: 'Voice', icon: 'mic', hint: 'AI voiceover' },
  { id: 'ai', label: 'AI video', icon: 'aiVideo', hint: 'Make a clip with AI' },
];
