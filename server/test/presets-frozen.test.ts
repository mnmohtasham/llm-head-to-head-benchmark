import { createHash } from 'node:crypto';
import { HUMANEVAL_QUICK, PACK_IDS, PRESET_IDS } from '@duel/shared';
import { describe, expect, it } from 'vitest';
import { CODE_TASK, HUMANEVAL, PACKS } from '../src/packs';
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
        "bugfix": "d6f18c3c52042529",
        "code": "5dee31eea06e7406",
        "code-hard": "9e0ba9589c3c3a9f",
        "fixed-length": "0f97ee7f66226977",
        "honesty": "01db47fecbe28e52",
        "humaneval": "0a4736de050e7604",
        "humaneval-quick": "0a4736de050e7604",
        "instructions": "3a80d9f1925d224a",
        "intuition": "f50b112c637526b7",
        "island-day-night": "4b4ad5f7724957fb",
        "island-large": "ce44d056f466aec6",
        "island-medium": "67bb61780a404d45",
        "languages": "e9eb700aeef7169e",
        "long-32k": "40340ae5e258bf44",
        "long-8k": "34ef9d119a2058d2",
        "maths": "e2372ea4e49149c7",
        "patterns": "857389c564024e2c",
        "physics": "65e828fe623e99b3",
        "planning": "54a1203b548b19c5",
        "puzzle": "83e4b6b08fda96d7",
        "reasoning": "137d1df8120b7dcc",
        "recall": "09b57cf7ccc5270c",
        "science": "f4e946668a5f068c",
        "security": "437b6c375940683a",
        "short": "6bdbdf7c4c6795f3",
        "spatial": "5779c7b275b1fac8",
        "speed-16k": "3405c83cf1cf1050",
        "speed-4k": "664f1b0c2ea0bc72",
        "tools": "563123878c47c1c7",
        "tricks": "b55c6d09c42d19c1",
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

  it('keep every problem of every pack, in its order, with the key its answers are checked by', () => {
    const own = PACK_IDS.filter((id) => !id.startsWith('humaneval'));
    const hashes = Object.fromEntries(
      own.map((id) => [id, sha(JSON.stringify(PACKS[id].map((p) => [p.id, p.prompt, p.key])))]),
    );
    expect(hashes).toMatchInlineSnapshot(`
      {
        "bugfix": "bbf9a1fcfc861dda",
        "code-hard": "c5e7a29f847dfe66",
        "honesty": "ecc29b46e7e65f59",
        "instructions": "df1300d000ef429c",
        "intuition": "b7c4e47d20221a45",
        "languages": "6b9478c66c97ab3a",
        "maths": "98ae69ed9d306163",
        "patterns": "9e156689043c8bfc",
        "physics": "26c4da8409acbd51",
        "planning": "9b0d07246cc4eaac",
        "reasoning": "2c3e2ab43efaa8e5",
        "recall": "e1d8fe176c0d88b2",
        "science": "7bffad3816911ccb",
        "security": "bd6b6aadb3e7b153",
        "spatial": "d3f361f280e96894",
        "tools": "038a9284b7b2a168",
        "tricks": "82310bb58d4b2549",
      }
    `);
    expect(sha(JSON.stringify(CODE_TASK))).toMatchInlineSnapshot(`"bce610a5bc5adcd6"`);
  });
});
