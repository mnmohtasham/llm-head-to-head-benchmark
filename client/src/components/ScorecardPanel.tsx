import {
  SKILLS,
  SPEED_REFERENCE,
  type BoardRow,
  type PackId,
  type Scorecard,
  type ScorecardRow,
} from '@duel/shared';
import type { CSSProperties } from 'react';
import { when } from './when';

const machineStyle = (row: ScorecardRow) => ({ '--machine': row.machine.color }) as CSSProperties;

/** The model a row ran, with what else decides whether two rows compare. */
function modelText(row: ScorecardRow): string {
  return [
    row.model ?? 'more than one model',
    row.quant,
    row.kvCache ? `KV cache ${row.kvCache}` : 'default KV cache',
  ]
    .filter(Boolean)
    .join(' · ');
}

function QualityCell({ row }: { row: ScorecardRow }) {
  return (
    <td className="num" data-testid="scorecard-quality">
      {row.quality ? (
        <>
          <strong className="big-score">{row.quality.score.toFixed(1)}</strong>
          <span className="cell-detail">± {row.quality.margin.toFixed(1)}</span>
        </>
      ) : (
        '—'
      )}
    </td>
  );
}

function SpeedCell({ row }: { row: ScorecardRow }) {
  return (
    <td className="num" data-testid="scorecard-speed">
      {row.speed ? (
        <>
          <strong className="big-score">{row.speed.score.toFixed(0)}</strong>
          <span className="cell-detail">
            writes {row.speed.write.toFixed(1)}, reads {Math.round(row.speed.read)} tok/s
          </span>
        </>
      ) : (
        '—'
      )}
    </td>
  );
}

const PerMinuteCell = ({ row }: { row: ScorecardRow }) => (
  <td className="num" data-testid="scorecard-per-minute">
    {row.perMinute === null ? '—' : row.perMinute.toFixed(1)}
    {row.perWattHour === null ? null : (
      <span className="cell-detail">{row.perWattHour.toFixed(1)} a watt-hour</span>
    )}
  </td>
);

function SkillCell({
  pack,
  machine,
  score,
}: {
  pack: PackId;
  machine?: string;
  score: ScorecardRow['skills'][number];
}) {
  return (
    <td className="num" data-skill={pack} data-machine={machine}>
      {score ? `${score.rate.toFixed(0)}%` : '—'}
      {score ? (
        <span className="cell-detail">
          {score.passed} of {score.graded}
        </span>
      ) : null}
    </td>
  );
}

/** A suite summed up in two scores per machine, with what each is made of. */
export function ScorecardPanel({ card }: { card: Scorecard }) {
  const raced = SKILLS.map((skill, i) => ({ skill, i })).filter(({ i }) =>
    card.rows.some((row) => row.skills[i]),
  );
  // More skills than fit beside the scores get a table of their own, one line each.
  const wide = raced.length > 6;
  return (
    <div className="scorecard" data-testid="scorecard" data-thinking={card.thinkingLabel}>
      <h3 className="section-title">Scorecard · thinking {card.thinkingLabel.toLowerCase()}</h3>
      {card.qualityVerdict || card.speedVerdict ? (
        <ul className="scorecard-verdicts" data-testid="scorecard-verdicts">
          {[card.qualityVerdict, card.speedVerdict].map((verdict) =>
            verdict ? (
              <li key={verdict.text} data-win={verdict.win}>
                {verdict.text}
              </li>
            ) : null,
          )}
        </ul>
      ) : null}
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Scorecard">
        <table className="metrics-table">
          <thead>
            <tr>
              <th scope="col">Machine</th>
              <th scope="col" className="num">
                Quality
                <span className="cell-detail">0 to 100</span>
              </th>
              <th scope="col" className="num">
                Speed
                <span className="cell-detail">100 = reference</span>
              </th>
              <th scope="col" className="num">
                Right answers a minute
              </th>
              {wide
                ? null
                : raced.map(({ skill }) => (
                    <th key={skill.pack} scope="col" className="num">
                      {skill.label}
                    </th>
                  ))}
              <th scope="col">Compares over time</th>
            </tr>
          </thead>
          <tbody>
            {card.rows.map((row) => (
              <tr
                key={row.machine.id}
                data-machine={row.machine.name}
                data-comparable={row.comparable}
                style={machineStyle(row)}
              >
                <th scope="row" className="suite-machine">
                  {row.machine.name}
                  <span className="cell-detail">{modelText(row)}</span>
                </th>
                <QualityCell row={row} />
                <SpeedCell row={row} />
                <PerMinuteCell row={row} />
                {wide
                  ? null
                  : raced.map(({ skill, i }) => (
                      <SkillCell key={skill.pack} pack={skill.pack} score={row.skills[i] ?? null} />
                    ))}
                <td data-testid="scorecard-comparable">
                  {row.comparable ? 'Yes' : `No: ${row.why.join('; ')}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {wide ? (
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Skills">
          <table className="metrics-table skills-table" data-testid="scorecard-skills">
            <thead>
              <tr>
                <th scope="col">Skill</th>
                {card.rows.map((row) => (
                  <th key={row.machine.id} scope="col" className="num">
                    {row.machine.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {raced.map(({ skill, i }) => (
                <tr key={skill.pack}>
                  <th scope="row">{skill.label}</th>
                  {card.rows.map((row) => (
                    <SkillCell
                      key={row.machine.id}
                      pack={skill.pack}
                      machine={row.machine.name}
                      score={row.skills[i] ?? null}
                    />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      <p className="field-hint">
        Quality is the average share of problems right over the skills, each skill counting the
        same; ± is its 95% interval. Speed is set against a fixed reference that writes{' '}
        {SPEED_REFERENCE.write} and reads {SPEED_REFERENCE.read} tokens a second, so twice as fast
        is 200. Neither depends on the other machines in the suite. Compare scorecards of the same
        standard suite, version (v{card.version}) and KV cache.
      </p>
    </div>
  );
}

/** Every comparable scorecard of every suite so far: models and machines over time. */
export function ScoreBoard({ rows }: { rows: readonly BoardRow[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="panel" aria-labelledby="board-title" data-testid="score-board">
      <h2 id="board-title" className="section-title">
        All scorecards
      </h2>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="All scorecards">
        <table className="metrics-table">
          <thead>
            <tr>
              <th scope="col">Machine</th>
              <th scope="col">Suite</th>
              <th scope="col" className="num">
                Quality
              </th>
              <th scope="col" className="num">
                Speed
              </th>
              <th scope="col" className="num">
                Right answers a minute
              </th>
              <th scope="col">Run</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={`${row.suiteId}:${row.machine.id}:${row.thinkingLabel}`}
                data-testid="board-row"
                data-machine={row.machine.name}
                style={machineStyle(row)}
              >
                <th scope="row" className="suite-machine">
                  {row.machine.name}
                  <span className="cell-detail">{modelText(row)}</span>
                </th>
                <td>
                  {row.suite}
                  <span className="cell-detail">
                    thinking {row.thinkingLabel.toLowerCase()}, v{row.version}
                  </span>
                </td>
                <QualityCell row={row} />
                <SpeedCell row={row} />
                <PerMinuteCell row={row} />
                <td>
                  <a href={`#/suites/${row.suiteId}`}>{when(row.finishedAt)}</a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="field-hint">
        One line for every machine of a finished standard suite whose races were all standard tests,
        best quality first. Set side by side lines with the same suite, thinking, version and KV
        cache.
      </p>
    </section>
  );
}
