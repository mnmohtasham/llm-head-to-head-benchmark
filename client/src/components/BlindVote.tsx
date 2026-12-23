import {
  blindRounds,
  extractHtml,
  modelLabel,
  PREVIEW_COMMAND,
  shuffleSides,
  sidesOf,
  type BlindRound,
  type PairTally,
  type SessionView,
  type Vote,
} from '@duel/shared';
import { useRef, useState } from 'react';
import { api, messageOf } from '../api';
import { previewUrl } from './preview';

const CHOICES: ReadonlyArray<[Vote['choice'], string]> = [
  ['left', 'Left is better'],
  ['tie', 'Tie'],
  ['right', 'Right is better'],
];

/** A round is judged by its running pages when either answer is one. */
const hasPages = (round: BlindRound) => !!extractHtml(round.left) || !!extractHtml(round.right);

/** The two pages of a round running side by side, with nothing that says who wrote them. */
function BlindPages({
  session,
  round,
  where,
}: {
  session: SessionView;
  round: BlindRound;
  where: { left: string; right: string } | null;
}) {
  const runs = session.rounds.find((r) => r.index === round.round)?.runs ?? [];
  const frames = useRef(new Map<string, HTMLIFrameElement>());
  const press = (mode: 'day' | 'night') => {
    for (const frame of frames.current.values()) {
      // The frame has an origin of its own, so there is no origin to name.
      frame.contentWindow?.postMessage({ source: PREVIEW_COMMAND, mode }, '*');
    }
  };
  return (
    <>
      <div className="toggle-chips" role="group" aria-label="Time of day on both pages">
        <button type="button" className="toggle-chip" onClick={() => press('day')}>
          Day
        </button>
        <button type="button" className="toggle-chip" onClick={() => press('night')}>
          Night
        </button>
      </div>
      <div className="blind-answers">
        {(['left', 'right'] as const).map((side) => {
          const runId = runs.find((run) => run.machineId === where?.[side])?.id;
          return runId && extractHtml(round[side]) ? (
            <iframe
              key={side}
              ref={(frame) => {
                if (frame) frames.current.set(side, frame);
                else frames.current.delete(side);
              }}
              className="preview-frame"
              data-testid={`blind-${side}`}
              title={side === 'left' ? 'The left page' : 'The right page'}
              src={previewUrl(session.id, runId)}
              sandbox="allow-scripts allow-pointer-lock"
              referrerPolicy="no-referrer"
            />
          ) : (
            <p key={side} className="muted" data-testid={`blind-${side}`}>
              This answer holds no whole page.
            </p>
          );
        })}
      </div>
    </>
  );
}

/**
 * Judge the answers without knowing whose they are: two per round, sides shuffled, and nothing on
 * the page that names a machine until every round has a vote and the reveal is asked for.
 */
export function BlindVote({
  session,
  onClose,
}: {
  session: SessionView;
  onClose: (updated: SessionView | null) => void;
}) {
  const [sides] = useState(() => shuffleSides(session.rounds.length));
  const rounds = blindRounds(session, sides);
  const [choices, setChoices] = useState<Record<number, Vote['choice']>>({});
  const [revealed, setRevealed] = useState(false);
  const [tally, setTally] = useState<PairTally[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** One vote at a time: each answer is the race with every vote so far. */
  const [voting, setVoting] = useState(false);
  /** The round whose pages run now: one at a time, and none until asked. */
  const [running, setRunning] = useState<number | null>(null);
  /** Rounds whose pages have been seen, which a vote on them needs. */
  const [seen, setSeen] = useState<ReadonlySet<number>>(new Set());
  const latest = useRef<SessionView | null>(null);
  const complete = rounds.length > 0 && rounds.every((r) => choices[r.round]);

  const vote = async (round: number, choice: Vote['choice'], pages: boolean) => {
    const where = sidesOf(session, sides, round);
    if (!where) return;
    setError(null);
    setVoting(true);
    try {
      latest.current = await api.vote(session.id, {
        round,
        ...where,
        choice,
        ...(pages ? { pages } : {}),
      });
      setChoices((current) => ({ ...current, [round]: choice }));
    } catch (failure) {
      setError(messageOf(failure));
    } finally {
      setVoting(false);
    }
  };

  const reveal = async () => {
    setRevealed(true);
    try {
      setTally((await api.voteTally()).tally);
    } catch (failure) {
      setError(messageOf(failure));
    }
  };

  if (!revealed) {
    return (
      <section className="panel blind" aria-labelledby="blind-title" data-testid="blind">
        <h2 id="blind-title" className="section-title">
          Blind vote
        </h2>
        <p className="muted">
          Each round shows the two answers side by side, in a random order. Which machine wrote
          which stays hidden until you have voted on every round.
          {rounds.some(hasPages)
            ? ' Pages run in a sandbox; look at both before you vote, by day and by night.'
            : ''}
        </p>
        {rounds.length === 0 ? (
          <p className="field-error">No round has an answer from both machines to compare.</p>
        ) : null}
        {rounds.map((r) => (
          <article key={r.round} className="blind-round" data-testid="blind-round">
            <h3 className="hero-label">Round {r.round + 1}</h3>
            {!hasPages(r) ? (
              <div className="blind-answers">
                <div className="run-text" data-testid="blind-left">
                  {r.left}
                </div>
                <div className="run-text" data-testid="blind-right">
                  {r.right}
                </div>
              </div>
            ) : running === r.round ? (
              <BlindPages session={session} round={r} where={sidesOf(session, sides, r.round)} />
            ) : (
              <button
                type="button"
                className="btn btn-outline blind-show"
                onClick={() => {
                  setRunning(r.round);
                  setSeen((current) => new Set(current).add(r.round));
                }}
              >
                Run the two pages
              </button>
            )}
            <div className="toggle-chips" role="radiogroup" aria-label={`Round ${r.round + 1}`}>
              {CHOICES.map(([choice, label]) => (
                <button
                  key={choice}
                  type="button"
                  role="radio"
                  aria-checked={choices[r.round] === choice}
                  className={`toggle-chip${choices[r.round] === choice ? ' toggle-chip-on' : ''}`}
                  onClick={() => void vote(r.round, choice, hasPages(r))}
                  disabled={voting || (hasPages(r) && !seen.has(r.round))}
                >
                  {label}
                </button>
              ))}
            </div>
          </article>
        ))}
        {error ? <p className="field-error">{error}</p> : null}
        <div className="blind-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void reveal()}
            disabled={!complete || voting}
          >
            Reveal
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => onClose(latest.current)}>
            Leave without revealing
          </button>
        </div>
      </section>
    );
  }

  const name = (id: string) => session.machines.find((m) => m.id === id)?.name ?? 'unknown';
  return (
    <section className="panel blind" aria-labelledby="blind-title" data-testid="blind-reveal">
      <h2 id="blind-title" className="section-title">
        Blind vote, revealed
      </h2>
      <ul className="blind-results">
        {rounds.map((r) => {
          const where = sidesOf(session, sides, r.round);
          const choice = choices[r.round];
          if (!where) return null;
          const picked =
            choice === 'tie'
              ? 'You called it a tie.'
              : `You picked ${name(choice === 'left' ? where.left : where.right)}.`;
          return (
            <li key={r.round}>
              Round {r.round + 1}: left was {name(where.left)} ({modelLabel(session, where.left)}),
              right was {name(where.right)} ({modelLabel(session, where.right)}). {picked}
            </li>
          );
        })}
      </ul>
      {tally && tally.length > 0 ? (
        <>
          <h3 className="hero-label">All your blind votes, by model pair</h3>
          <table className="metrics-table" data-testid="tally">
            <thead>
              <tr>
                <th scope="col">Models</th>
                <th scope="col">Judged by</th>
                <th scope="col">Wins</th>
                <th scope="col">Ties</th>
              </tr>
            </thead>
            <tbody>
              {tally.map((pair) => (
                <tr key={`${pair.a}|${pair.b}|${pair.pages}`}>
                  <th scope="row">
                    {pair.a} against {pair.b}
                  </th>
                  <td>{pair.pages ? 'running pages' : 'text'}</td>
                  <td>
                    {pair.winsA} to {pair.winsB}
                  </td>
                  <td>{pair.ties}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
      {error ? <p className="field-error">{error}</p> : null}
      <button type="button" className="btn btn-primary" onClick={() => onClose(latest.current)}>
        Done
      </button>
    </section>
  );
}
