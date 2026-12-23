import { GRADE_LABELS, roundTable, type SessionView } from '@duel/shared';
import { memo, type CSSProperties } from 'react';

interface Props {
  session: SessionView;
  /** Index of the round shown in the panes; -1 is the warm-up. */
  shown: number;
  onShow: (index: number) => void;
}

/**
 * Whether two views of a race give the same table. A live race sends text many times a second, and
 * its round has nothing to show here until a run in it ends.
 */
function sameTable(a: Props, b: Props): boolean {
  if (a.shown !== b.shown || a.onShow !== b.onShow) return false;
  if (a.session === b.session) return true;
  const [x, y] = [a.session, b.session];
  if ((x.finishedAt === null) !== (y.finishedAt === null)) return false;
  if (x.id !== y.id || x.machines !== y.machines || x.plan !== y.plan) return false;
  const rounds = (s: SessionView) => (s.warmup ? [s.warmup, ...s.rounds] : s.rounds);
  const [before, after] = [rounds(x), rounds(y)];
  return (
    before.length === after.length &&
    before.every((round, i) => {
      const next = after[i];
      if (round === next) return true;
      return (
        next !== undefined &&
        round.index === next.index &&
        round.flags === next.flags &&
        round.finishedAt === next.finishedAt &&
        round.runs.every((run, r) => {
          const other = next.runs[r];
          return run === other || (run.finishedAt === null && other?.finishedAt === null);
        })
      );
    })
  );
}

/**
 * One row per round from the shared table model: each machine's first answer word, speed and
 * round trip. Picking a row shows that round in the panes and charts.
 */
export const RoundTable = memo(function RoundTable({ session, shown, onShow }: Props) {
  const table = roundTable(session);
  const machines = session.machines;
  return (
    <section className="panel rounds" aria-labelledby="rounds-title" data-testid="rounds">
      <h2 id="rounds-title" className="section-title">
        Rounds
      </h2>
      <div className="table-scroll">
        <table className="metrics-table round-table">
          <thead>
            <tr>
              <th scope="col">Round</th>
              {machines.map((machine) => (
                <th
                  scope="col"
                  key={machine.id}
                  className="compare-machine"
                  style={{ '--machine': machine.color } as CSSProperties}
                >
                  {machine.name}
                </th>
              ))}
              <th scope="col">Flags</th>
            </tr>
          </thead>
          <tbody>
            {table.rows.map((row) => {
              const index = row.key === 'warmup' ? -1 : Number(row.key.slice('round-'.length));
              const selected = shown === index;
              return (
                <tr
                  key={row.key}
                  className={selected ? 'round-selected' : undefined}
                  data-testid="round-row"
                >
                  <th scope="row">
                    <button
                      type="button"
                      className="round-pick"
                      onClick={() => onShow(index)}
                      aria-pressed={selected}
                    >
                      {row.label}
                    </button>
                  </th>
                  {machines.map((machine, i) => {
                    const [first, speed, rtt] = row.cells.slice(i * 3, i * 3 + 3);
                    const grade =
                      index < 0
                        ? null
                        : (session.rounds[index]?.runs.find((run) => run.machineId === machine.id)
                            ?.grade ?? null);
                    return (
                      <td key={machine.id} data-machine={machine.name}>
                        {grade ? (
                          <span
                            className="grade-mark"
                            data-grade={grade.status}
                            title={`${grade.item}: ${GRADE_LABELS[grade.status]}`}
                          >
                            {grade.passed ? '✓' : '✗'}{' '}
                          </span>
                        ) : null}
                        {[first?.text, speed?.text].filter((part) => part).join(' · ')}
                        {rtt?.text ? <span className="cell-detail">{rtt.text}</span> : null}
                      </td>
                    );
                  })}
                  <td className="round-flags">{row.cells[row.cells.length - 1]?.text}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}, sameTable);
