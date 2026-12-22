import {
  DEFAULT_PLAN,
  MAX_ROUNDS,
  REASONING_EFFORTS,
  kvCacheSetting,
  machineLoadDeviations,
  raceStandardNote,
  runsOf,
  standardDeviations,
  statisticOf,
  type CloudModel,
  type MachineView,
  type ModelStatus,
  type PreflightIssue,
  type RunPlan,
  type RunView,
  type SessionProgress,
  type SessionView,
  type Statistic,
  type Workload,
} from '@duel/shared';
import { memo, useCallback, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { fieldNumber } from '../fields';
import { BlindVote } from './BlindVote';
import { PackReport } from './PackReport';
import { RaceCharts } from './RaceCharts';
import { RoundTable } from './RoundTable';
import { ExportLinks, Scoreboard } from './Scoreboard';
import { SetupTable } from './SetupTable';
import { StatsTable } from './StatsTable';

/** Effort levels every selected model accepts. */
export function commonEfforts(statuses: ModelStatus[]): string[] {
  if (statuses.length === 0) return [];
  const [first, ...rest] = statuses.map((s) =>
    s.reasoningEffortLevels.filter((level) =>
      (REASONING_EFFORTS as readonly string[]).includes(level),
    ),
  );
  return (first ?? []).filter((level) => rest.every((levels) => levels.includes(level)));
}

/** Effort levels any of these cloud models takes; each gets the nearest level it offers. */
export function cloudEfforts(models: CloudModel[]): string[] {
  return REASONING_EFFORTS.filter(
    (level) => level !== 'none' && models.some((m) => m.efforts.includes(level)),
  );
}

// The form's parts are memoized: during a race the page draws again with every update of the
// panes, and these change only when the user does something.

/** The machines to race, each with a line about what it has loaded. */
export const MachinePicker = memo(function MachinePicker({
  machines,
  selected,
  onToggle,
  running,
  describe,
}: {
  machines: MachineView[];
  selected: string[] | null;
  onToggle: (id: string) => void;
  running: boolean;
  describe: (machine: MachineView) => string;
}) {
  return (
    <fieldset className="chip-group">
      <legend className="hero-label">Machines</legend>
      {machines.map((m) => (
        <label key={m.id} className="chip-radio" style={{ '--machine': m.color } as CSSProperties}>
          <input
            type="checkbox"
            name="machines"
            value={m.id}
            checked={selected?.includes(m.id) ?? false}
            onChange={() => onToggle(m.id)}
            // Enabled once the default choice is made, so it cannot undo a click.
            disabled={running || selected === null}
          />
          <span className="chip-radio-body">
            <span className="chip-radio-name">{m.name}</span>
            <span className="chip-radio-model">{describe(m)}</span>
          </span>
        </label>
      ))}
    </fieldset>
  );
});

/** The plan's number fields by their path in a race request, for `formProblem`. */
export const PLAN_LABELS: Readonly<Record<string, string>> = {
  'plan.rounds': 'Rounds',
  'plan.settleMs': 'Pause between rounds',
};

/** The rounds, warm-up, pause and order fields, kept as text while the user types. */
/** The plan's fields as typed, for a page that starts from remembered ones. */
export interface PlanStart {
  rounds?: string;
  warmup?: boolean;
  settleSeconds?: string;
  sequencing?: RunPlan['sequencing'];
  statistic?: Statistic;
}

export function usePlan(start: PlanStart = {}) {
  const [rounds, setRounds] = useState(() => start.rounds ?? String(DEFAULT_PLAN.rounds));
  const [warmup, setWarmup] = useState(() => start.warmup ?? DEFAULT_PLAN.warmup);
  const [settleSeconds, setSettleSeconds] = useState(
    () => start.settleSeconds ?? String(DEFAULT_PLAN.settleMs / 1000),
  );
  const [sequencing, setSequencing] = useState(() => start.sequencing ?? DEFAULT_PLAN.sequencing);
  const [statistic, setStatistic] = useState<Statistic>(() => start.statistic ?? 'median');
  const fill = useCallback((plan: RunPlan) => {
    setRounds(String(plan.rounds));
    setWarmup(plan.warmup);
    setSettleSeconds(String(plan.settleMs / 1000));
    setSequencing(plan.sequencing);
    setStatistic(statisticOf(plan));
  }, []);
  // The same object until a field changes, so the plan's fields need not draw again.
  return useMemo(
    () => ({
      rounds,
      setRounds,
      warmup,
      setWarmup,
      settleSeconds,
      setSettleSeconds,
      sequencing,
      setSequencing,
      statistic,
      setStatistic,
      value: {
        rounds: fieldNumber(rounds),
        warmup,
        settleMs: Math.round(fieldNumber(settleSeconds) * 1000),
        sequencing,
        statistic,
      } satisfies RunPlan,
      fill,
    }),
    [rounds, warmup, settleSeconds, sequencing, statistic, fill],
  );
}

/** Names of chosen machines that share a computer, which should take turns. */
export function sharedHost(chosen: MachineView[], hosts: Record<string, string>): string[] | null {
  const byHost = new Map<string, string[]>();
  for (const m of chosen) {
    const key = hosts[m.id];
    if (key) byHost.set(key, [...(byHost.get(key) ?? []), m.name]);
  }
  return [...byHost.values()].find((names) => names.length > 1) ?? null;
}

function Toggle<T extends string | boolean>({
  labelId,
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  labelId: string;
  label: string;
  options: ReadonlyArray<readonly [T, string]>;
  value: T;
  onChange: (value: T) => void;
  disabled: boolean;
}) {
  return (
    <div className="field">
      <span className="field-label" id={labelId}>
        {label}
      </span>
      <div className="toggle-chips" role="radiogroup" aria-labelledby={labelId}>
        {options.map(([option, text]) => (
          <button
            key={String(option)}
            type="button"
            role="radio"
            aria-checked={value === option}
            className={`toggle-chip${value === option ? ' toggle-chip-on' : ''}`}
            onClick={() => onChange(option)}
            disabled={disabled}
          >
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

export const PlanFields = memo(function PlanFields({
  plan,
  running,
  sharing,
  fixedRounds = null,
}: {
  plan: ReturnType<typeof usePlan>;
  running: boolean;
  sharing: string[] | null;
  /** A graded test sets its own rounds, one per problem. */
  fixedRounds?: number | null;
}) {
  return (
    <>
      <div className="run-options">
        <div className="field">
          <label htmlFor="run-rounds">Rounds</label>
          <input
            id="run-rounds"
            inputMode="numeric"
            value={fixedRounds === null ? plan.rounds : String(fixedRounds)}
            onChange={(event) => plan.setRounds(event.target.value)}
            disabled={running || fixedRounds !== null}
            aria-describedby="rounds-hint"
          />
          <p className="field-hint" id="rounds-hint">
            {fixedRounds === null
              ? `1 to ${MAX_ROUNDS}.`
              : `One round per problem: ${fixedRounds}, the same problem for every machine.`}
          </p>
        </div>
        <div className="field">
          <Toggle
            labelId="statistic-label"
            label="Sum up rounds by"
            options={[
              ['median', 'Median'],
              ['mean', 'Average'],
            ]}
            value={plan.statistic}
            onChange={plan.setStatistic}
            disabled={running}
          />
          <p className="field-hint">
            {plan.statistic === 'median'
              ? 'The middle round: one slow or fast round does not move it.'
              : 'The mean of every round: each round counts, outliers too.'}
          </p>
        </div>
        <Toggle
          labelId="warmup-label"
          label="Warm-up"
          options={[
            [true, 'On'],
            [false, 'Off'],
          ]}
          value={plan.warmup}
          onChange={plan.setWarmup}
          disabled={running}
        />
        <div className="field">
          <label htmlFor="run-settle">Pause between rounds, seconds</label>
          <input
            id="run-settle"
            inputMode="decimal"
            value={plan.settleSeconds}
            onChange={(event) => plan.setSettleSeconds(event.target.value)}
            disabled={running}
          />
        </div>
        <Toggle
          labelId="order-label"
          label="Order"
          options={[
            ['concurrent', 'Together'],
            ['sequential', 'Take turns'],
          ]}
          value={plan.sequencing}
          onChange={plan.setSequencing}
          disabled={running}
        />
      </div>
      {sharing && plan.sequencing === 'concurrent' ? (
        <p className="note-warn" data-testid="same-host">
          {sharing.join(' and ')} run on the same computer, so racing them together makes them
          compete for it.{' '}
          <button
            type="button"
            className="btn btn-quiet btn-inline"
            onClick={() => plan.setSequencing('sequential')}
            disabled={running}
          >
            Take turns instead
          </button>
        </p>
      ) : null}
    </>
  );
});

export { Toggle };

/** What pre-flight found, and the Race anyway switch when it only warns. */
export const PreflightPanel = memo(function PreflightPanel({
  problem,
  checking,
  error,
  errors,
  warnings,
  notes = [],
  action,
  clear,
  details,
  raceAnyway,
  setRaceAnyway,
  onRecheck,
  running,
}: {
  /** Why pre-flight cannot run yet: a form error, or no machine picked. */
  problem: { text: string; error: boolean } | null;
  checking: boolean;
  error: string | null;
  errors: PreflightIssue[];
  warnings: PreflightIssue[];
  /** Things to know that never hold a race back. */
  notes?: PreflightIssue[];
  /** A button or note after an issue, such as a shortcut that fixes it. */
  action?: (issue: PreflightIssue) => ReactNode;
  /** What an all-clear means for this workload. */
  clear: string;
  details: string;
  raceAnyway: boolean;
  setRaceAnyway: (on: boolean) => void;
  /** Runs pre-flight again after it could not run. */
  onRecheck: () => void;
  running: boolean;
}) {
  // Two issues can say the same thing, so the text alone is no key.
  const key = (issue: PreflightIssue, index: number) =>
    `${index}-${issue.code}-${issue.machineId ?? ''}`;
  return (
    <section className="preflight" aria-labelledby="preflight-title" data-testid="preflight">
      <h3 id="preflight-title" className="hero-label">
        Pre-flight
      </h3>
      {problem ? (
        <p className={problem.error ? 'field-error' : 'field-hint'}>{problem.text}</p>
      ) : checking ? (
        <p className="field-hint" data-testid="preflight-status">
          {running ? 'Paused while the race runs.' : 'Checking the machines…'}
        </p>
      ) : error ? (
        <p className="field-error" data-testid="preflight-status">
          Pre-flight could not run: {error}{' '}
          <button
            type="button"
            className="btn btn-quiet btn-inline"
            onClick={onRecheck}
            disabled={running}
          >
            Check again
          </button>
        </p>
      ) : (
        <>
          <p className="field-hint" data-testid="preflight-status">
            {errors.length > 0
              ? 'This race cannot start.'
              : warnings.length > 0
                ? 'This race can start, but it compares more than the hardware.'
                : clear}{' '}
            {details}
          </p>
          {errors.length > 0 ? (
            <ul className="start-check" data-testid="start-blockers">
              {errors.map((issue, index) => (
                <li key={key(issue, index)} className="field-error">
                  {issue.text} {action?.(issue)}
                </li>
              ))}
            </ul>
          ) : null}
          {warnings.length > 0 ? (
            <ul className="start-check" data-testid="race-warnings">
              {warnings.map((issue, index) => (
                <li key={key(issue, index)} className="note-warn">
                  {issue.text}
                </li>
              ))}
            </ul>
          ) : null}
          {notes.length > 0 ? (
            <ul className="start-check" data-testid="race-notes">
              {notes.map((issue, index) => (
                <li key={key(issue, index)} className="field-hint">
                  {issue.text}
                </li>
              ))}
            </ul>
          ) : null}
          {warnings.length > 0 && errors.length === 0 ? (
            <label className="check-line">
              <input
                type="checkbox"
                checked={raceAnyway}
                onChange={(event) => setRaceAnyway(event.target.checked)}
                disabled={running}
              />
              Race anyway
            </label>
          ) : null}
        </>
      )}
    </section>
  );
});

/** A line about where a running session is. */
function progressText(workload: Workload, progress: SessionProgress, rounds: number): string {
  const round = progress.round === null ? '' : `round ${progress.round + 1} of ${rounds}`;
  switch (progress.phase) {
    case 'preparing':
      return workload === 'transcribe'
        ? 'Reading each machine’s speech-to-text…'
        : workload === 'image'
          ? 'Reading each machine’s image and chat models…'
          : 'Reading each machine’s model…';
    case 'baseline':
      return 'Reading idle power before the first request…';
    case 'loading':
      return `Loading the ${workload === 'image' ? 'image' : 'speech'} model where it is not in memory${round ? `, before ${round}` : ''}. Load time is kept apart.`;
    case 'restoring':
      return 'Loading each machine’s chat model again…';
    case 'warmup':
      return workload === 'transcribe'
        ? 'Warm-up: five seconds of audio per machine, not counted.'
        : workload === 'image'
          ? 'Warm-up: a two-step image per machine, not counted.'
          : 'Warm-up: one short request per machine, not counted.';
    case 'rtt':
      return `Measuring round trips before ${round}.`;
    case 'settling':
      return `Pausing before ${round}.`;
    case 'running':
      return rounds > 1 ? `Running ${round}.` : 'Running.';
    default:
      return '';
  }
}

export function ProgressLine({
  session,
  running,
  roundIndex,
  manyRounds,
  reconnecting = false,
}: {
  session: SessionView | null;
  running: boolean;
  roundIndex: number | null;
  manyRounds: boolean;
  /** The live stream dropped and is being opened again. */
  reconnecting?: boolean;
}) {
  if (session && running) {
    return (
      <p className="race-progress" role="status" data-testid="race-progress">
        {progressText(session.workload, session.progress, session.plan.rounds)}
        {reconnecting ? (
          <span className="race-reconnecting" data-testid="race-reconnecting">
            {' '}
            Connection lost, reconnecting…
          </span>
        ) : null}
      </p>
    );
  }
  if (session && roundIndex !== null && manyRounds) {
    return (
      <p className="race-progress" data-testid="race-progress">
        Showing{' '}
        {roundIndex === -1 ? 'the warm-up' : `round ${roundIndex + 1} of ${session.rounds.length}`}.
        Pick another in the round table.
      </p>
    );
  }
  return null;
}

/** Everything under the panes once a race has finished: scores, charts, rounds, setup, exports. */
export function RaceReport({
  race,
  details,
  votable,
}: {
  race: {
    session: SessionView | null;
    running: boolean;
    counted: boolean;
    manyRounds: boolean;
    round: SessionView['warmup'];
    roundIndex: number | null;
    setShownRound: (index: number | null) => void;
    setBlind: (on: boolean) => void;
    setSession: (session: SessionView) => void;
    refreshSummaries?: () => void;
  };
  /** The measurements of one finished run; null when it has none. */
  details: (run: RunView) => ReactNode | null;
  votable: boolean;
}) {
  const { session, running, counted, manyRounds, round, roundIndex } = race;
  if (!session) return null;
  const measured = (round?.runs ?? [])
    .filter((run) => run.finishedAt !== null)
    .map((run) => ({ run, node: details(run) }))
    .filter((entry) => entry.node !== null);
  const label = roundIndex === -1 ? 'warm-up' : `round ${(roundIndex ?? 0) + 1}`;
  return (
    <>
      {session.error && session.state !== 'running' ? (
        session.state === 'failed' ? (
          <div className="banner banner-error" role="alert" data-testid="race-error">
            The race failed. {session.error}
          </div>
        ) : (
          <div className="banner banner-warn" role="status" data-testid="race-error">
            {session.error}
          </div>
        )
      ) : null}
      {!running && counted ? <Scoreboard session={session} /> : null}
      {!running && counted && session.workload === 'text' ? (
        <StandardNote session={session} />
      ) : null}
      {!running && counted ? <PackReport session={session} /> : null}
      {!running && round && counted ? (
        <RaceCharts session={session} round={round} label={label} />
      ) : null}
      {!running && counted && (session.machines.length > 1 || session.rounds.length > 1) ? (
        <StatsTable
          session={session}
          onChange={(updated) => {
            race.setSession(updated);
            race.refreshSummaries?.();
          }}
        />
      ) : null}
      {manyRounds ? (
        <RoundTable
          session={session}
          shown={running ? -2 : (roundIndex ?? -2)}
          onShow={(index) => race.setShownRound(index)}
        />
      ) : null}
      {!running
        ? measured.map(({ run, node }) =>
            session.machines.length === 1 && !manyRounds ? (
              <div key={run.id}>{node}</div>
            ) : (
              <details key={run.id} className="panel run-details">
                <summary>
                  Measurements for {run.machineName}
                  {manyRounds ? (roundIndex === -1 ? ', warm-up' : `, ${label}`) : ''}
                </summary>
                {node}
              </details>
            ),
          )
        : null}
      {!running ? <SetupTable session={session} /> : null}
      {!running ? (
        <div className="report-actions">
          <ExportLinks session={session} />
          {votable ? (
            <button type="button" className="btn btn-outline" onClick={() => race.setBlind(true)}>
              Blind vote
            </button>
          ) : null}
          {session.votes.length > 0 ? (
            <span className="muted">
              {session.votes.length} blind {session.votes.length === 1 ? 'vote' : 'votes'} cast
            </span>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

export { BlindVote };

/**
 * Whether a finished text race was a standard test: what it was asked, and how each machine's
 * model was loaded, as its status read just before the race.
 */
function StandardNote({ session }: { session: SessionView }) {
  if (session.workload !== 'text') return null;
  const note = raceStandardNote(
    standardDeviations(session.config, session.plan),
    session.machines.map((machine) => {
      const p = session.provenance.find((x) => x.machineId === machine.id);
      return {
        name: machine.name,
        deviations: p?.cloud
          ? []
          : machineLoadDeviations(p?.statusBefore, runsOf(session, machine.id)),
        kvCache: p?.cloud ? null : kvCacheSetting(p?.statusBefore),
      };
    }),
  );
  return (
    <p className="standard-note" data-testid="standard-note" data-standard={note.standard}>
      {note.text}
    </p>
  );
}
