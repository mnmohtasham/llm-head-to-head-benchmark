import {
  GRADE_LABELS,
  PRESETS,
  packSummary,
  type GradeStatus,
  type SessionView,
} from '@duel/shared';
import type { CSSProperties } from 'react';

const SHOWN: readonly GradeStatus[] = ['fail', 'error', 'timeout', 'no-code', 'unavailable'];

/**
 * A graded pack's result: each machine's pass@1 with its 95% interval and what went wrong with the
 * rest, and the paired test between the two best. Every answer ran against its problem's hidden
 * tests in the sandbox when its round ended.
 */
export function PackReport({ session }: { session: SessionView }) {
  const summary = packSummary(session);
  if (!summary) return null;
  const label = PRESETS.find((p) => p.id === summary.pack)?.label ?? summary.pack;
  return (
    <section className="panel pack-report" aria-labelledby="pack-title" data-testid="pack-report">
      <h2 id="pack-title" className="section-title">
        {label}: hidden tests
      </h2>
      <div className="table-scroll">
        <table className="metrics-table">
          <thead>
            <tr>
              <th scope="col">Machine</th>
              <th scope="col" className="num">
                Passed
              </th>
              <th scope="col" className="num">
                pass@1
              </th>
              <th scope="col">95% interval</th>
              {SHOWN.map((status) => (
                <th key={status} scope="col" className="num">
                  {GRADE_LABELS[status]}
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
                {SHOWN.map((status) => (
                  <td key={status} className="num" data-status={status}>
                    {row.counts[status]}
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
        One answer per problem ({summary.problems} problems), its code run against the problem’s own
        tests in a sandbox. pass@1 is the share solved, the number other tools and model cards
        report for HumanEval; the interval says how far it could move with other problems of the
        same kind. Thinking is never run, only the answer’s last Python block that defines the
        function.
      </p>
    </section>
  );
}
