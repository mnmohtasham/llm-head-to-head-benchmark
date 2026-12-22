import {
  GRADE_LABELS,
  PACK_MISTAKES,
  PRESETS,
  packSummary,
  type GradeStatus,
  type PackId,
  type ReviewMistake,
  type SessionView,
} from '@duel/shared';
import type { CSSProperties } from 'react';

/** What can go wrong with an answer: code can also crash, and any other answer be missing. */
const CODE_FAULTS: readonly GradeStatus[] = ['fail', 'error', 'timeout', 'no-code', 'unavailable'];
const ANSWER_FAULTS: readonly GradeStatus[] = ['fail', 'no-answer', 'unavailable'];
const CODE_PACKS: readonly PackId[] = ['code-hard', 'bugfix', 'humaneval-quick', 'humaneval'];

const MISTAKE_LABELS: Readonly<Record<ReviewMistake, string>> = {
  missed: 'Holes missed',
  'false-alarm': 'False alarms',
  misread: 'Wrong kind or line',
  'made-up': 'Made up',
  'held-back': 'Held back',
};

/** How a pack's answers were checked, in a sentence. */
const HOW: Readonly<Record<PackId, string>> = {
  reasoning: 'Each answer is compared with the one exact answer of its problem.',
  instructions:
    'A program checks every rule of a task, and an answer passes when it keeps them all.',
  'code-hard': 'Each answer’s code ran against the problem’s hidden tests in a sandbox.',
  security:
    'An answer passes when it names the kind and the line of the hole, or calls a safe file safe. Half of the files are safe.',
  recall: 'Each answer is compared with the one exact answer of its question.',
  maths: 'Each answer is compared with the one exact number.',
  physics: 'An answer passes within 2 percent of the right number, in the unit asked for.',
  intuition: 'Each question has four choices, so guessing gives about 5 of 20.',
  science: 'Each answer is compared with the one exact answer of its problem.',
  patterns: 'Every cell of the grid must be right.',
  tricks: 'Each answer is compared with the right one, not with the famous one.',
  spatial: 'Each answer is compared with the one exact answer of its problem.',
  planning: 'Each plan is carried out by a program; any plan that works within the limit passes.',
  honesty:
    'Ten of the questions have no answer in the text, and the model has to say so. Made up: it answered one of those. Held back: it said unknown where the text has the answer.',
  tools:
    'The call must be the right one with exactly the right arguments, or none where none is right.',
  bugfix: 'The corrected function ran against hidden tests in a sandbox.',
  languages:
    'Each answer is compared with the right one. Five questions each in Finnish, German, Spanish and Farsi.',
  'humaneval-quick':
    'Each answer’s code ran against the problem’s own tests in a sandbox. The share right is pass@1 on a quarter of the benchmark.',
  humaneval:
    'Each answer’s code ran against the problem’s own tests in a sandbox. The share right is pass@1, the number other tools and model cards report.',
};

/**
 * A graded pack's result: each machine's share of right answers with its 95% interval and what went
 * wrong with the rest, and the paired test between the two best.
 */
export function PackReport({ session }: { session: SessionView }) {
  const summary = packSummary(session);
  if (!summary) return null;
  const shown = CODE_PACKS.includes(summary.pack) ? CODE_FAULTS : ANSWER_FAULTS;
  const mistakes = PACK_MISTAKES[summary.pack] ?? [];
  const label = PRESETS.find((p) => p.id === summary.pack)?.label ?? summary.pack;
  return (
    <section className="panel pack-report" aria-labelledby="pack-title" data-testid="pack-report">
      <h2 id="pack-title" className="section-title">
        {label}: right answers
      </h2>
      <div className="table-scroll">
        <table className="metrics-table">
          <thead>
            <tr>
              <th scope="col">Machine</th>
              <th scope="col" className="num">
                Right
              </th>
              <th scope="col" className="num">
                Share
              </th>
              <th scope="col">95% interval</th>
              {shown.map((status) => (
                <th key={status} scope="col" className="num">
                  {GRADE_LABELS[status]}
                </th>
              ))}
              {mistakes.map((kind) => (
                <th key={kind} scope="col" className="num">
                  {MISTAKE_LABELS[kind]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {summary.machines.map((row) => (
              <tr
                key={row.machine.id}
                data-machine={row.machine.name}
                style={{ '--machine': row.machine.color } as CSSProperties}
              >
                <th scope="row" className="suite-machine">
                  {row.machine.name}
                </th>
                <td className="num" data-testid="pack-passed">
                  {row.passed} of {row.graded}
                </td>
                <td className="num" data-testid="pack-rate">
                  {row.passRate === null ? '—' : `${row.passRate.toFixed(1)}%`}
                </td>
                <td>
                  {row.interval
                    ? `${row.interval.low.toFixed(0)}% to ${row.interval.high.toFixed(0)}%`
                    : '—'}
                </td>
                {shown.map((status) => (
                  <td key={status} className="num" data-status={status}>
                    {row.counts[status]}
                  </td>
                ))}
                {mistakes.map((kind) => (
                  <td key={kind} className="num" data-mistake={kind}>
                    {row.mistakes?.[kind] ?? 0}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {summary.pair ? (
        <p className="field-hint" data-testid="pack-pair">
          {summary.pair.text}
        </p>
      ) : null}
      <p className="field-hint">
        {HOW[summary.pack]} One answer per problem, {summary.problems} in all; thinking is not
        graded, only the answer. The interval says how far the share could move with other problems
        of the same kind.
      </p>
    </section>
  );
}
