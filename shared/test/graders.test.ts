import { describe, expect, it } from 'vitest';
import { answerMatches, finalAnswer, measureMatches } from '../src/answers';
import { findingProblem, parseVerdict } from '../src/findings';
import { planProblem, shortestPlan, type PlanPuzzle } from '../src/plans';
import { brokenRules, ruleProblem, type Rule } from '../src/rules';
import { callProblem, finalCall } from '../src/toolcalls';

describe('the final answer of a reply', () => {
  it('reads the last ANSWER line, however it is dressed', () => {
    expect(finalAnswer('Steps…\nANSWER: 42')).toBe('42');
    expect(finalAnswer('ANSWER: 1\nWait, no.\nANSWER: 2')).toBe('2');
    expect(finalAnswer('**ANSWER:** 42.')).toBe('42');
    expect(finalAnswer('**ANSWER: 42**')).toBe('42');
    expect(finalAnswer('Final answer: $\\boxed{42}$')).toBe('42');
    expect(finalAnswer('ANSWER:\n\n`key, coin`')).toBe('key, coin');
    expect(finalAnswer('The answer is 42.')).toBeNull();
    expect(finalAnswer('ANSWER:')).toBeNull();
    expect(finalAnswer('')).toBeNull();
  });

  it('forgives units and separators, but not a second number', () => {
    expect(answerMatches('1,250 points', '1250')).toBe(true);
    expect(answerMatches('x = 7', '7')).toBe(true);
    expect(answerMatches('7.0', '7')).toBe(true);
    expect(answerMatches('12 or 13', '12')).toBe(false);
    expect(answerMatches('120', '12')).toBe(false);
    expect(answerMatches('twelve', '12')).toBe(false);
    expect(answerMatches('-12', '12')).toBe(false);
  });

  it('compares lists by what they say and in what order', () => {
    expect(answerMatches('Ada,Bruno ,  CHIDI', 'Ada, Bruno, Chidi')).toBe(true);
    expect(answerMatches('Ada, Bruno, and Chidi', 'Ada, Bruno, Chidi')).toBe(true);
    expect(answerMatches('(3, 4), north', '3, 4, north')).toBe(true);
    expect(answerMatches('Bruno, Ada, Chidi', 'Ada, Bruno, Chidi')).toBe(false);
    expect(answerMatches('Ada, Bruno', 'Ada, Bruno, Chidi')).toBe(false);
  });
});

describe('the rules of the instructions pack', () => {
  const cases: Array<[Rule, string, string]> = [
    [{ rule: 'words', min: 2, max: 3 }, 'It’s well-made', 'one'],
    [{ rule: 'lines', count: 2 }, 'a\n\nb', 'a'],
    [{ rule: 'paragraphs', count: 2 }, 'a\nb\n\nc', 'a\nb'],
    [{ rule: 'bullets', count: 2 }, '- a\n* b', '- a\n-b'],
    [{ rule: 'numbered', count: 2 }, '1. a\n2) b', '1. a\n3. b'],
    [{ rule: 'includes', text: 'run', times: 1 }, 'Run, runner', 'run run'],
    [{ rule: 'includes', text: 'run', atLeast: 2 }, 'run Run', 'run runner'],
    [{ rule: 'excludes', words: ['hot'] }, 'a hotel', 'a HOT day'],
    [{ rule: 'without', characters: 'e' }, 'a cat', 'thE cat'],
    [{ rule: 'startsWith', text: 'Dear' }, 'Dear you', 'My Dear'],
    [{ rule: 'endsWith', text: 'end.' }, 'the end.\n', 'the end. Bye'],
    [{ rule: 'lowercase' }, 'all small 1', 'Not small'],
    [{ rule: 'uppercase' }, 'ALL BIG 1', 'NOT Big'],
    [{ rule: 'lineWords', count: 2 }, 'a b\nc d', 'a b\nc'],
    [{ rule: 'lineEnds', text: ';' }, 'a;\nb;', 'a;\nb'],
    [{ rule: 'acrostic', word: 'AB' }, 'a…\n- B…', 'B\nA'],
    [{ rule: 'sorted', direction: 'asc' }, '1. a\n2. b', '- b\n- a'],
    [{ rule: 'sorted', direction: 'desc' }, 'b\na', 'a\nb'],
    [{ rule: 'noRepeats' }, 'the sea and the salt', 'salt and Salt'],
    [{ rule: 'placeholders', count: 2 }, '[a] and [b c]', '[a] and []'],
    [
      {
        rule: 'json',
        keys: ['a', 'b'],
        checks: [
          { key: 'a', type: 'integer' },
          { key: 'b', type: 'array', length: 1, of: 'string' },
        ],
      },
      '{"a": 1, "b": ["x"]}',
      '{"b": ["x"], "a": 1}',
    ],
  ];

  it.each(cases)('%j tells a reply that keeps it from one that does not', (rule, good, bad) => {
    expect(ruleProblem(good, rule)).toBeNull();
    expect(ruleProblem(bad, rule)).toEqual(expect.any(String));
  });

  it('takes JSON only bare, and names each rule that broke', () => {
    const rule: Rule = { rule: 'json', keys: ['a'], checks: [{ key: 'a', type: 'null' }] };
    expect(ruleProblem('{"a": null}', rule)).toBeNull();
    expect(ruleProblem('```json\n{"a": null}\n```', rule)).toContain('not JSON on its own');
    expect(ruleProblem('[1]', rule)).toContain('one JSON object');
    expect(ruleProblem('{"a": 0}', rule)).toContain('not null');
    expect(brokenRules('One two', [{ rule: 'words', max: 1 }, { rule: 'lowercase' }])).toHaveLength(
      2,
    );
    expect(brokenRules('  ', [])).toEqual(['the reply is empty']);
  });
});

describe('the verdict of a security review', () => {
  it('reads the last VERDICT line', () => {
    expect(parseVerdict('…\nVERDICT: CWE-89 line 12')).toEqual({
      safe: false,
      kind: 'CWE-89',
      line: 12,
    });
    expect(parseVerdict('**VERDICT: SAFE**')).toEqual({ safe: true });
    expect(parseVerdict('Verdict: cwe 22 (path traversal), Line 7')).toEqual({
      safe: false,
      kind: 'CWE-22',
      line: 7,
    });
    // Another catalogue number for the same hole.
    expect(parseVerdict('VERDICT: CWE-120 line 3')).toMatchObject({ kind: 'CWE-787' });
    expect(parseVerdict('VERDICT: maybe')).toBeNull();
    expect(parseVerdict('It is safe.')).toBeNull();
  });

  it('is right only with the kind and the line, or by calling a safe file safe', () => {
    const hole = { kind: 'CWE-89', lines: [12, 14] } as const;
    expect(findingProblem({ safe: false, kind: 'CWE-89', line: 14 }, hole)).toBeNull();
    expect(findingProblem({ safe: true }, null)).toBeNull();
    expect(findingProblem({ safe: true }, hole)).toContain('called the file safe');
    expect(findingProblem({ safe: false, kind: 'CWE-89', line: 13 }, hole)).toContain('line 13');
    expect(findingProblem({ safe: false, kind: 'CWE-89', line: null }, hole)).toContain('without');
    expect(findingProblem({ safe: false, kind: 'CWE-79', line: 12 }, hole)).toContain('CWE-79');
    expect(findingProblem({ safe: false, kind: 'CWE-89', line: 1 }, null)).toContain('safe file');
  });
});

describe('answers in other shapes', () => {
  it('reads a grid by its cells and Persian digits as digits', () => {
    expect(answerMatches('0 1 2 / 3 0 0', '012/300')).toBe(true);
    expect(answerMatches('012/301', '012/300')).toBe(false);
    expect(answerMatches('۲۱', '21')).toBe(true);
    expect(answerMatches('«جمعه»', 'جمعه')).toBe(true);
  });

  it('takes a measured number within 2 percent, in the unit asked for or none', () => {
    expect(measureMatches('36.4 m', 36.37, 'm')).toBe(true);
    expect(measureMatches('36.4', 36.37, 'm')).toBe(true);
    expect(measureMatches('x = 36.4 m', 36.37, 'm')).toBe(true);
    expect(measureMatches('3.2 m/s²', 3.203, 'm/s^2')).toBe(true);
    expect(measureMatches('19.2 °C', 19.25, '°C')).toBe(true);
    expect(measureMatches('62.5°', 62.46, 'degrees')).toBe(true);
    expect(measureMatches('1.44 × 10^2 kJ', 144, 'kJ')).toBe(true);
    expect(measureMatches('38 m', 36.37, 'm')).toBe(false);
    expect(measureMatches('36.4 km', 36.37, 'm')).toBe(false);
    expect(measureMatches('144000 J', 144, 'kJ')).toBe(false);
    expect(measureMatches('36 or 37', 36.37, 'm')).toBe(false);
  });
});

describe('a plan', () => {
  const jugs: PlanPuzzle = { puzzle: 'jugs', sizes: [3, 5], target: 4, limit: 8 };
  it('passes when it works, whichever way it goes', () => {
    const plan = shortestPlan(jugs);
    expect(plan).toHaveLength(6);
    expect(planProblem(jugs, plan?.join(', ') ?? '')).toBeNull();
    const other = 'fill a, pour a into b, fill a, pour a to b, empty b, pour a b, fill a, pour a b';
    expect(planProblem(jugs, other)).toBeNull();
    expect(planProblem(jugs, 'FILL B')).toContain('does not reach');
    expect(planProblem(jugs, 'FILL C')).toContain('move 1');
    expect(planProblem({ ...jugs, limit: 5 }, plan?.join(', ') ?? '')).toContain('limit');
    expect(planProblem(jugs, '')).toContain('does not reach');
  });

  it('keeps to walls, locked doors, covered blocks and the switches there are', () => {
    const maze: PlanPuzzle = { puzzle: 'maze', rows: ['SK.', '#O#', '.G.'], limit: 4 };
    expect(planProblem(maze, 'RDD')).toBeNull();
    expect(planProblem(maze, 'D')).toContain('not possible');
    expect(planProblem(maze, 'RDDL')).toContain('after the goal');
    const shut: PlanPuzzle = { ...maze, rows: ['S.K', '#O#', '.G.'] };
    expect(planProblem(shut, 'RDD')).toContain('move 2');
    const blocks: PlanPuzzle = {
      puzzle: 'blocks',
      start: [['A', 'B']],
      goal: [['B', 'A']],
      limit: 4,
    };
    expect(planProblem(blocks, 'MOVE B TABLE, MOVE A B')).toBeNull();
    expect(planProblem(blocks, 'MOVE A TABLE')).toContain('not possible');
    const lamps: PlanPuzzle = {
      puzzle: 'lamps',
      on: [false, true],
      wires: [[1, 2], [2]],
      limit: 3,
    };
    expect(planProblem(lamps, '2, 1')).toBeNull();
    expect(planProblem(lamps, '3')).toContain('not possible');
  });
});

describe('a tool call', () => {
  const wanted = { name: 'set_timer', arguments: { seconds: 60, label: 'Tea' } };
  it('is read from the last CALL line, dressed or not', () => {
    expect(finalCall('First.\nCALL: NONE')).toBe('NONE');
    expect(finalCall('**CALL:** `{"name": "x"}`')).toBe('{"name": "x"}');
    expect(finalCall('CALL:\n```json\n{"name": "x"}\n```')).toBe('{"name": "x"}');
    expect(finalCall('I would call it.')).toBeNull();
  });

  it('must have the right name and arguments, in any order, and nothing more', () => {
    const said = (args: object, name = 'set_timer') => JSON.stringify({ arguments: args, name });
    expect(callProblem(said({ label: 'tea', seconds: 60 }), wanted)).toBeNull();
    expect(callProblem(said({ seconds: '60', label: 'tea' }), wanted)).toContain('another call');
    expect(callProblem(said({ seconds: 60 }), wanted)).toContain('another call');
    expect(callProblem(said({ seconds: 60, label: 'tea' }, 'x'), wanted)).toContain('another call');
    expect(callProblem('{oops', wanted)).toContain('not JSON');
    expect(callProblem('NONE', wanted)).toContain('no call');
    expect(callProblem('none.', null)).toBeNull();
    expect(callProblem(said({}), null)).toContain('expected NONE');
  });
});
