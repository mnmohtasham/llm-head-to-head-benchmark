import { describe, expect, it } from 'vitest';
import {
  codePrompt,
  gradingProgram,
  HUMANEVAL_QUICK,
  isPack,
  mcnemarP,
  packProblems,
  passInterval,
  problemImports,
} from '../src/packs';
import { pairedGate } from '../src/stats';

const problem = {
  prompt:
    'from typing import List\n\n\ndef add(numbers: List[int]) -> int:\n    """ Sum them. """\n',
  entryPoint: 'add',
  test: '\n\ndef check(candidate):\n    assert candidate([1, 2]) == 3\n',
};

describe('the HumanEval packs', () => {
  it('ask every problem, or every fourth one, always the same', () => {
    expect(packProblems('humaneval')).toHaveLength(164);
    expect(HUMANEVAL_QUICK).toHaveLength(41);
    expect(HUMANEVAL_QUICK.slice(0, 3)).toEqual([0, 4, 8]);
    expect(HUMANEVAL_QUICK.at(-1)).toBe(160);
    expect(isPack('humaneval-quick')).toBe(true);
    expect(isPack('code')).toBe(false);
  });

  it('ask in EvalPlus’s words for chat models', () => {
    expect(codePrompt(problem)).toBe(
      'Please provide a self-contained Python script that solves the following problem in a markdown code block:\n```python\nfrom typing import List\n\n\ndef add(numbers: List[int]) -> int:\n    """ Sum them. """\n```',
    );
  });
});

describe('the program that grades an answer', () => {
  it('takes the last Python block that defines the function, with the problem’s imports', () => {
    const answer =
      'First a sketch:\n```python\ndef helper():\n    pass\n```\nThe answer:\n```python\ndef add(numbers):\n    return sum(numbers)\n```\nAnd an example:\n```\n>>> add([1])\n```';
    const program = gradingProgram(answer, problem);
    expect(program?.setup).toBe(
      'from typing import List\n\ndef add(numbers):\n    return sum(numbers)\n',
    );
    expect(program?.check).toBe(
      'def check(candidate):\n    assert candidate([1, 2]) == 3\n\ncheck(add)\n',
    );
  });

  it('takes a body alone after the signature, and a bare function without a fence', () => {
    expect(gradingProgram('```py\n    return sum(numbers)\n```', problem)?.setup).toContain(
      'def add(numbers: List[int]) -> int:\n    """ Sum them. """\n    return sum(numbers)',
    );
    expect(gradingProgram('def add(numbers):\n    return 3', problem)?.setup).toContain(
      'def add(numbers):\n    return 3',
    );
  });

  it('finds no code in prose, an empty answer or a block in another language', () => {
    expect(gradingProgram('Sum the numbers with a loop.', problem)).toBeNull();
    expect(gradingProgram('', problem)).toBeNull();
    expect(gradingProgram('```js\nfunction add(n) { return 3 }\n```', problem)).toBeNull();
  });

  it('keeps only the import lines at the top of a problem', () => {
    expect(
      problemImports('import math\nfrom typing import List, Tuple\n\ndef f():\n    import os\n'),
    ).toEqual(['import math', 'from typing import List, Tuple']);
  });
});

describe('the statistics of a pass rate', () => {
  it('gives the Wilson interval, which stays inside 0 to 100', () => {
    const half = passInterval(50, 100);
    expect(half?.low).toBeCloseTo(40.4, 1);
    expect(half?.high).toBeCloseTo(59.6, 1);
    const all = passInterval(41, 41);
    expect(all?.high).toBe(100);
    expect(all?.low).toBeCloseTo(91.4, 1);
    expect(passInterval(0, 0)).toBeNull();
  });

  it('tests paired answers with the exact McNemar test', () => {
    expect(mcnemarP(0, 0)).toBe(1);
    // 10 problems only one machine solved, all by the same machine: p = 2 × 0.5^10.
    expect(mcnemarP(10, 0)).toBeCloseTo(2 / 1024, 9);
    expect(mcnemarP(5, 5)).toBe(1);
    expect(mcnemarP(7, 2)).toBeCloseTo(0.1797, 3);
    // Large counts stay finite.
    expect(mcnemarP(600, 400)).toBeLessThan(1e-9);
  });

  it('names a winner only when the paired test says the gap is not chance', () => {
    const pass = (n: number, of: number) => Array.from({ length: of }, (_, i) => (i < n ? 100 : 0));
    // 41 against 0: a clear win for the second machine.
    expect(pairedGate([pass(0, 41), pass(41, 41)])).toMatchObject({
      kind: 'win',
      leader: 1,
      runnerUp: 0,
      reason: 'test',
    });
    // 30 against 27 of 41, the same problems mostly: a tie, whatever the rates.
    const tie = pairedGate([pass(30, 41), pass(27, 41)]);
    expect(tie).toMatchObject({ kind: 'tie', leader: 0 });
    expect(tie.p).toBeGreaterThan(0.05);
    // Rounds one machine was not graded on do not count.
    expect(
      pairedGate([
        [100, null, 0],
        [100, 100, 0],
      ]),
    ).toMatchObject({ kind: 'tie', p: 1 });
    expect(pairedGate([[100, 0]])).toMatchObject({ kind: 'none' });
  });
});
