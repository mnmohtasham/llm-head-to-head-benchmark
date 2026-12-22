import { createHash } from 'node:crypto';
import { HUMANEVAL_QUICK, PRESET_IDS } from '@duel/shared';
import { describe, expect, it } from 'vitest';
import { HUMANEVAL } from '../src/packs';
import { resolvePrompt } from '../src/presets';

/**
 * The text of every standard prompt, frozen. A preset's text never changes under its id, since
 * every earlier run of it would stop comparing with every later one: a new text needs a new id.
 * If this test fails, give the changed prompt a new id instead of updating the hash.
 */
describe('the standard prompts', () => {
  const sha = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

  it('never change under their ids', () => {
    const hashes = Object.fromEntries(
      PRESET_IDS.filter((id) => id !== 'custom').map((id) => [
        id,
        sha(resolvePrompt({ preset: id, prompt: '' })),
      ]),
    );
    expect(hashes).toMatchInlineSnapshot(`
      {
        "code": "5dee31eea06e7406",
        "fixed-length": "0f97ee7f66226977",
        "humaneval": "0a4736de050e7604",
        "humaneval-quick": "0a4736de050e7604",
        "island-day-night": "4b4ad5f7724957fb",
        "island-large": "ce44d056f466aec6",
        "island-medium": "67bb61780a404d45",
        "long-32k": "40340ae5e258bf44",
        "long-8k": "34ef9d119a2058d2",
        "puzzle": "83e4b6b08fda96d7",
        "short": "6bdbdf7c4c6795f3",
      }
    `);
  });

  it('keep every HumanEval problem, its tests and the quick subset as the benchmark has them', () => {
    expect(HUMANEVAL).toHaveLength(164);
    expect(HUMANEVAL.map((p) => p.id)).toEqual(HUMANEVAL.map((_, i) => `HumanEval/${i}`));
    expect(
      sha(
        HUMANEVAL.map((p) => [p.id, p.prompt, p.entryPoint, p.test].join('\u0000')).join('\u0001'),
      ),
    ).toMatchInlineSnapshot(`"47b48141fa2aad77"`);
    expect(HUMANEVAL_QUICK).toHaveLength(41);
    expect(sha(HUMANEVAL_QUICK.join(','))).toMatchInlineSnapshot(`"8b83ce1c5f3afeeb"`);
  });
});
