import { gradingProgram, type PackId, type RunGrade } from '@duel/shared';
import type { CodeGrader } from './grader';
import { packProblem } from './packs';

/** Grades one answer to one round of a pack: its code against the problem's hidden tests. */
export async function gradeAnswer(
  grader: CodeGrader,
  pack: PackId,
  round: number,
  answer: string,
): Promise<RunGrade> {
  const problem = packProblem(pack, round);
  const base = { pack, item: problem.id };
  const program = gradingProgram(answer, problem);
  if (!program) {
    return {
      ...base,
      status: 'no-code',
      counted: true,
      passed: false,
      detail: answer.trim() ? 'The answer holds no Python code.' : 'The answer is empty.',
      ms: null,
    };
  }
  const outcome = await grader.run(program.setup, program.check);
  return {
    ...base,
    status: outcome.status,
    counted: outcome.status !== 'unavailable',
    passed: outcome.status === 'pass',
    detail: outcome.detail,
    ms: outcome.ms,
  };
}
