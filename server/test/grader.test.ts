import { afterAll, describe, expect, it } from 'vitest';
import { CodeGrader } from '../src/grader';
import { gradeAnswer as grade } from '../src/grading';
import { HUMANEVAL } from '../src/packs';

// Set before the sandbox starts: it must not see it.
process.env.GRADER_TEST_SECRET = 'not for the sandbox';
const grader = new CodeGrader({ timeoutMs: 4000, startTimeoutMs: 60_000, idleMs: 60_000 });
afterAll(() => grader.close());

/** Every answer here is to a graded prompt. */
async function gradeAnswer(...args: Parameters<typeof grade>) {
  const graded = await grade(...args);
  if (!graded) throw new Error('not a graded prompt');
  return graded;
}

const fenced = (code: string) => `Here it is:\n\n\`\`\`python\n${code}\n\`\`\`\n`;

describe('the code grader', () => {
  it('passes every HumanEval reference solution, so the sandbox runs the benchmark as written', async () => {
    const failures: string[] = [];
    for (const [index, problem] of HUMANEVAL.entries()) {
      // A model that writes the whole function, as the prompt asks.
      const answer = fenced(`${problem.prompt}${problem.solution}`);
      const grade = await gradeAnswer(grader, 'humaneval', index, answer);
      if (!grade.passed) failures.push(`${problem.id}: ${grade.status} ${grade.detail ?? ''}`);
    }
    expect(failures).toEqual([]);
  }, 300_000);

  it('fails a wrong answer, and tells a crash from a failed test', async () => {
    const problem = HUMANEVAL[0];
    if (!problem) throw new Error('no problem');
    const wrong = await gradeAnswer(
      grader,
      'humaneval',
      0,
      fenced(`def ${problem.entryPoint}(numbers, threshold):\n    return False`),
    );
    expect(wrong).toMatchObject({ status: 'fail', passed: false, counted: true });
    expect(wrong.detail).toContain('AssertionError');
    const broken = await gradeAnswer(
      grader,
      'humaneval',
      0,
      fenced(`def ${problem.entryPoint}(numbers, threshold)\n    return False`),
    );
    expect(broken).toMatchObject({ status: 'error', passed: false });
    expect(broken.detail).toContain('SyntaxError');
    const prose = await gradeAnswer(grader, 'humaneval', 0, 'I would compare every pair.');
    expect(prose).toMatchObject({ status: 'no-code', passed: false, counted: true });
  }, 60_000);

  it('takes a body without its signature, and adds the imports the model left out', async () => {
    const problem = HUMANEVAL[0];
    if (!problem) throw new Error('no problem');
    // Only the body, as a completion model writes it.
    const body = await gradeAnswer(grader, 'humaneval', 0, fenced(problem.solution));
    expect(body.status).toBe('pass');
    // The function with `List` in its signature but no `from typing import List`.
    const noImport = await gradeAnswer(
      grader,
      'humaneval',
      0,
      fenced(
        `def has_close_elements(numbers: List[float], threshold: float) -> bool:\n${problem.solution}`,
      ),
    );
    expect(noImport.status).toBe('pass');
  }, 60_000);

  it('stops code that runs too long, and goes on with the next answer', async () => {
    const problem = HUMANEVAL[0];
    if (!problem) throw new Error('no problem');
    const loop = await gradeAnswer(
      grader,
      'humaneval',
      0,
      fenced(`def ${problem.entryPoint}(numbers, threshold):\n    while True:\n        pass`),
    );
    expect(loop).toMatchObject({ status: 'timeout', passed: false, counted: true });
    const next = await gradeAnswer(
      grader,
      'humaneval',
      0,
      fenced(`${problem.prompt}${problem.solution}`),
    );
    expect(next.status).toBe('pass');
  }, 60_000);

  it('keeps one answer from changing the next one’s grade', async () => {
    const problem = HUMANEVAL[0];
    if (!problem) throw new Error('no problem');
    const tamper = await gradeAnswer(
      grader,
      'humaneval',
      0,
      fenced(
        `import builtins\nbuiltins.len = lambda x: 0\nbuiltins.abs = lambda x: 0\n${problem.prompt}${problem.solution}`,
      ),
    );
    expect(tamper.status).toBe('fail');
    const next = await gradeAnswer(
      grader,
      'humaneval',
      0,
      fenced(`${problem.prompt}${problem.solution}`),
    );
    expect(next.status).toBe('pass');
  }, 60_000);

  it('gives the code no way out: no files, processes, network or JavaScript', async () => {
    const attempts = [
      "print(open('/etc/hostname').read())",
      "import subprocess\nsubprocess.run(['ls'])",
      "import socket\nsocket.socket().connect(('1.1.1.1', 80))",
      "import sys\nsys.modules.pop('js', None)\nimport js\njs.fetch('http://127.0.0.1/')",
      "import sys\nsys.modules.pop('pyodide_js', None)\nimport pyodide_js",
      "import sys\nfor m in ('pyodide.code', '_pyodide._base'):\n    sys.modules.pop(m, None)\nfrom pyodide.code import run_js\nrun_js('1')",
      'import _pyodide_core\nF = _pyodide_core.create_proxy(lambda: 1).constructor.constructor\nF(\'return import("node:fs")\')()',
    ];
    for (const code of attempts) {
      const grade = await gradeAnswer(
        grader,
        'humaneval',
        0,
        fenced(`${code}\ndef has_close_elements(numbers, threshold):\n    return False`),
      );
      expect(grade.status, code).toBe('error');
    }
    // The app's environment, its password and keys included, never reaches the code.
    const env = await gradeAnswer(
      grader,
      'humaneval',
      0,
      fenced(
        "import os\nif os.environ.get('GRADER_TEST_SECRET'):\n    raise RuntimeError('leaked')\nraise ValueError('clean')",
      ),
    );
    expect(env.detail).toContain('ValueError: clean');
  }, 60_000);
});
