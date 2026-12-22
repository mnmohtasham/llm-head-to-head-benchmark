import {
  GRADE_STATUSES,
  isPack,
  PACK_MISTAKES,
  mcnemarP,
  passInterval,
  REVIEW_MISTAKES,
  type GradeStatus,
  type PackId,
  type ReviewMistake,
} from './packs';
import type { SessionView } from './session';
import { runsOf } from './stats';

/** One machine's answers to a graded pack. */
export interface PackMachineSummary {
  machine: { id: string; name: string; color: string };
  /** Answers graded: every status but `unavailable`. */
  graded: number;
  passed: number;
  /** pass@1 in percent; null with nothing graded. */
  passRate: number | null;
  /** Its 95% Wilson interval. */
  interval: { low: number; high: number } | null;
  /** Answers by outcome. */
  counts: Record<GradeStatus, number>;
  /** For a security review or an honesty test, its wrong answers by kind of mistake; null for another pack. */
  mistakes: Record<ReviewMistake, number> | null;
}

/** Two machines' answers set side by side, problem by problem. */
export interface PackPair {
  a: number;
  b: number;
  /** Problems the first solved and the second did not, and the reverse. */
  onlyA: number;
  onlyB: number;
  p: number;
  /** "lenovo solved 6 problems that test did not, and test 2 that lenovo did not: p = 0.29." */
  text: string;
}

export interface PackSummary {
  pack: PackId;
  /** Problems the race asked, its rounds. */
  problems: number;
  machines: PackMachineSummary[];
  /** The leader against the runner-up, when two or more machines were graded. */
  pair: PackPair | null;
}

const problems = (n: number) => `${n} ${n === 1 ? 'problem' : 'problems'}`;

/** How each machine did on a graded pack's race; null for any other race. */
export function packSummary(session: SessionView): PackSummary | null {
  if (!isPack(session.config.preset)) return null;
  const pack = session.config.preset;
  const passes = session.machines.map((machine) =>
    runsOf(session, machine.id).map((run) =>
      run.grade?.counted ? (run.grade.passed ? 1 : 0) : null,
    ),
  );
  const machines = session.machines.map((machine, m): PackMachineSummary => {
    const counts = Object.fromEntries(GRADE_STATUSES.map((s) => [s, 0])) as Record<
      GradeStatus,
      number
    >;
    for (const run of runsOf(session, machine.id)) if (run.grade) counts[run.grade.status] += 1;
    const mistakes = Object.fromEntries(REVIEW_MISTAKES.map((k) => [k, 0])) as Record<
      ReviewMistake,
      number
    >;
    for (const run of runsOf(session, machine.id)) {
      if (run.grade?.mistake) mistakes[run.grade.mistake] += 1;
    }
    const values = (passes[m] ?? []).filter((v): v is 0 | 1 => v !== null);
    const passed = values.filter((v) => v === 1).length;
    return {
      machine: { id: machine.id, name: machine.name, color: machine.color },
      graded: values.length,
      passed,
      passRate: values.length === 0 ? null : (passed / values.length) * 100,
      interval: passInterval(passed, values.length),
      counts,
      mistakes: PACK_MISTAKES[pack] ? mistakes : null,
    };
  });
  const ranked = machines
    .map((summary, index) => ({ summary, index }))
    .filter((entry) => entry.summary.passRate !== null)
    .sort((x, y) => (y.summary.passRate ?? 0) - (x.summary.passRate ?? 0));
  let pair: PackPair | null = null;
  const [first, second] = ranked;
  if (first && second) {
    const a = passes[first.index] ?? [];
    const b = passes[second.index] ?? [];
    let onlyA = 0;
    let onlyB = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
      if (a[i] === 1 && b[i] === 0) onlyA += 1;
      if (b[i] === 1 && a[i] === 0) onlyB += 1;
    }
    const p = mcnemarP(onlyA, onlyB);
    const nameA = first.summary.machine.name;
    const nameB = second.summary.machine.name;
    pair = {
      a: first.index,
      b: second.index,
      onlyA,
      onlyB,
      p,
      text: `${nameA} solved ${problems(onlyA)} that ${nameB} did not, and ${nameB} ${problems(onlyB)} that ${nameA} did not: p = ${p < 0.001 ? '< 0.001' : p.toFixed(3)}, ${p < 0.05 ? 'a difference that is unlikely to be chance' : 'within what chance gives'}.`,
    };
  }
  return { pack, problems: session.rounds.length, machines, pair };
}
