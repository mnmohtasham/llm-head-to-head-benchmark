import {
  codePrompt,
  isPack,
  LONG_INSTRUCTION,
  presetPrompt,
  PRESETS,
  type TextConfig,
} from '@duel/shared';
import { packProblem } from '../packs';
import { ON_LIBERTY } from './on-liberty';

/**
 * The prompt a text config sends, with the preset's text filled in. A pack sends one problem a
 * round; this is its first, which pre-flight counts and the race keeps as its prompt.
 */
export function resolvePrompt(config: Pick<TextConfig, 'preset' | 'prompt'>): string {
  if (isPack(config.preset)) return codePrompt(packProblem(config.preset, 0));
  return presetPrompt(config.preset, ON_LIBERTY, config.prompt);
}

export interface PresetView {
  id: string;
  label: string;
  description: string;
  words: number;
  /** The prompt itself, or for the On Liberty presets its start and end. */
  preview: string;
}

export function presetViews(): PresetView[] {
  return PRESETS.filter((preset) => preset.id !== 'custom').map((preset) => {
    const prompt = resolvePrompt({ preset: preset.id, prompt: '' });
    const long = preset.id === 'long-8k' || preset.id === 'long-32k';
    return {
      id: preset.id,
      label: preset.label,
      description: preset.description,
      words: prompt.split(/\s+/).filter(Boolean).length,
      preview: long ? `${prompt.slice(0, 600).trimEnd()} …\n\n${LONG_INSTRUCTION}` : prompt,
    };
  });
}
