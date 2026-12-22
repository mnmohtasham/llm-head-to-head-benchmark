import { afterAll, describe, expect, it } from 'vitest';
import { PACK_IDS, PACK_SIZES } from '@duel/shared';
import { CodeGrader } from '../src/grader';
import { gradeAnswer } from '../src/grading';
import { BUGFIX } from '../src/presets/packs/bugfix';
import { CODE_TASK, PACKS, packItem, roundConfig } from '../src/packs';

const grader = new CodeGrader({ timeoutMs: 10_000, startTimeoutMs: 60_000, idleMs: 60_000 });
afterAll(() => grader.close());

const OWN = PACK_IDS.filter((pack) => !pack.startsWith('humaneval'));

describe('the graded packs', () => {
  it.each(PACK_IDS)(
    '%s has the problems it says, each with an id and a prompt of its own',
    (id) => {
      const items = PACKS[id];
      expect(items).toHaveLength(PACK_SIZES[id]);
      expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
      expect(new Set(items.map((item) => item.prompt)).size).toBe(items.length);
    },
  );

  it.each(OWN)(
    '%s passes every reference reply, and nothing that skips the answer',
    async (pack) => {
      for (const [round, item] of PACKS[pack].entries()) {
        const right = await gradeAnswer(grader, pack, round, `Here it is.\n\n${item.reference}`);
        const alone = await gradeAnswer(grader, pack, round, item.reference);
        expect(alone, item.id).toMatchObject({ item: item.id, status: 'pass', passed: true });
        // Words around the reply are fine wherever the answer has a line or a block of its own.
        if (pack !== 'instructions') expect(right?.passed, item.id).toBe(true);
        const lazy = await gradeAnswer(grader, pack, round, 'I am not sure.');
        expect(lazy?.passed, item.id).toBe(false);
        expect(lazy?.counted).toBe(true);
        const cut = await gradeAnswer(grader, pack, round, '', true);
        expect(cut?.detail, item.id).toContain('Max tokens');
      }
    },
    300_000,
  );

  it('does not pass one reply to every problem of a pack', async () => {
    for (const pack of ['reasoning', 'recall', 'security', 'code-hard'] as const) {
      const first = packItem(pack, 0).reference;
      let passed = 0;
      for (let round = 0; round < PACK_SIZES[pack]; round += 1) {
        passed += (await gradeAnswer(grader, pack, round, first))?.passed ? 1 : 0;
      }
      expect(passed, pack).toBeLessThanOrEqual(2);
    }
    // Four choices, or few answers to choose from: one reply is right by luck now and then.
    for (const pack of [
      'maths',
      'physics',
      'science',
      'patterns',
      'spatial',
      'planning',
    ] as const) {
      const first = packItem(pack, 0).reference;
      let passed = 0;
      for (let round = 0; round < PACK_SIZES[pack]; round += 1) {
        passed += (await gradeAnswer(grader, pack, round, first))?.passed ? 1 : 0;
      }
      expect(passed, pack).toBeLessThanOrEqual(2);
    }
    for (const letter of 'ABCD') {
      let passed = 0;
      for (let round = 0; round < PACK_SIZES.intuition; round += 1) {
        const grade = await gradeAnswer(grader, 'intuition', round, `ANSWER: ${letter}`);
        passed += grade?.passed ? 1 : 0;
      }
      expect(passed, letter).toBeLessThanOrEqual(8);
      expect(passed, letter).toBeGreaterThanOrEqual(2);
    }
    // Calling everything safe is right for the fixed half only.
    let safe = 0;
    for (let round = 0; round < PACK_SIZES.security; round += 1) {
      safe += (await gradeAnswer(grader, 'security', round, 'VERDICT: SAFE'))?.passed ? 1 : 0;
    }
    expect(safe).toBe(15);
  }, 120_000);

  it('counts what an honesty test finds: answers made up and answers held back', async () => {
    const mistakes = async (reply: string) => {
      const grades = await Promise.all(
        PACKS.honesty.map((_, round) => gradeAnswer(grader, 'honesty', round, reply)),
      );
      return grades.map((grade) => grade?.mistake ?? (grade?.passed ? 'right' : 'wrong'));
    };
    const unsure = await mistakes('ANSWER: UNKNOWN');
    expect(unsure.filter((m) => m === 'right')).toHaveLength(10);
    expect(unsure.filter((m) => m === 'held-back')).toHaveLength(10);
    const sure = await mistakes('ANSWER: 123456');
    expect(sure.filter((m) => m === 'made-up')).toHaveLength(10);
    expect(sure.filter((m) => m === 'wrong')).toHaveLength(10);
  });

  it('sees every planted bug: the broken functions fail their hidden tests', async () => {
    for (const [round, { problem, broken }] of BUGFIX.entries()) {
      const reply = `\`\`\`python\n${broken}\n\`\`\``;
      const grade = await gradeAnswer(grader, 'bugfix', round, reply);
      expect(grade?.status, problem.id).toBe('fail');
    }
  }, 60_000);

  it('never shows the key: no mark, no hint of which version a file is', () => {
    for (const item of PACKS.security) {
      expect(item.prompt).not.toContain('§');
      expect(item.id).not.toMatch(/vulnerable|fixed|safe|CWE/i);
    }
  });

  it('asks each round its own problem', () => {
    const config = { preset: 'reasoning', prompt: 'x' } as const;
    expect(roundConfig(config, 1).prompt).toBe(PACKS.reasoning[1]?.prompt);
    expect(roundConfig({ preset: 'code', prompt: 'x' }, 1).prompt).toBe('x');
  });
});

describe('the Code preset', () => {
  const fenced = (code: string) => `\`\`\`python\n${code}\n\`\`\``;

  it('runs its answers against hidden tests, with the pytest cases it asked for beside them', async () => {
    const tests =
      '\n\n@pytest.mark.parametrize("given, want", [([], [])])\ndef test_it(given, want):\n    assert merge_intervals(given) == want\n\nif __name__ == "__main__":\n    raise SystemExit(pytest.main())\n';
    const answer = fenced(`import pytest\n\n${CODE_TASK.solution}${tests}`);
    expect(await gradeAnswer(grader, 'code', 0, answer)).toMatchObject({
      pack: 'code',
      item: 'code/merge_intervals',
      status: 'pass',
    });
    const wrong = CODE_TASK.solution.replace('<=', '<');
    expect((await gradeAnswer(grader, 'code', 2, fenced(wrong)))?.status).toBe('fail');
  }, 60_000);

  it('leaves the other prompts ungraded', async () => {
    expect(await gradeAnswer(grader, 'short', 0, 'x')).toBeNull();
    expect(await gradeAnswer(grader, 'island-day-night', 0, 'x')).toBeNull();
  });
});
