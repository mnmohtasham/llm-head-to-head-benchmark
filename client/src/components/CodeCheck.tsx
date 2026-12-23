import {
  checkCode,
  parsePreviewStatus,
  PREVIEW_COMMAND,
  PREVIEW_SOURCE,
  type CheckGroup,
  type CodeReport,
  type PreviewStatus,
  type RunView,
  type SessionView,
} from '@duel/shared';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { PageCheck } from './PageCheck';
import { LEVEL_LABEL, previewUrl } from './preview';

type Mode = 'day' | 'night';

interface Lane {
  run: RunView;
  color: string;
  report: CodeReport;
}

const GROUPS: ReadonlyArray<[CheckGroup, string, string]> = [
  ['delivery', 'Delivery', 'Did a whole file arrive that can run as it is.'],
  ['craft', 'Craft', 'How the code is written.'],
];

const percent = (share: number) => `${Math.round(share * 100)}%`;

function sizeText(report: CodeReport): string {
  const m = report.metrics;
  if (!m) return 'n/a';
  const size = m.bytes < 1024 ? `${m.bytes} bytes` : `${(m.bytes / 1024).toFixed(1)} KB`;
  return `${size} · ${m.lines.toLocaleString('en-US')} lines · ${m.functions.toLocaleString('en-US')} functions`;
}

function statusText(status: PreviewStatus | undefined): string {
  if (!status) return 'Loading…';
  const errors =
    status.errorCount === 0
      ? 'No errors'
      : `${status.errorCount.toLocaleString('en-US')} ${status.errorCount === 1 ? 'error' : 'errors'}`;
  const warnings =
    status.warnCount === 0
      ? ''
      : ` · ${status.warnCount.toLocaleString('en-US')} ${status.warnCount === 1 ? 'warning' : 'warnings'}`;
  return `${errors}${warnings} · ${status.fps} frames/sec · ${status.canvas ? 'drawing on a canvas' : 'no canvas on the page'}`;
}

/**
 * Under a finished round whose answers hold code: what a static read of each answer finds, lane
 * beside lane, and, for HTML pages, the pages themselves running side by side in sandboxed frames.
 */
export function CodeCheck({
  session,
  runs,
  colorOf,
  onSession,
}: {
  session: SessionView;
  runs: RunView[];
  colorOf: (machineId: string) => string;
  onSession: (session: SessionView) => void;
}) {
  const sessionId = session.id;
  // The whole prompt of the race; a run keeps only the start of its own.
  const { prompt } = session.config;
  const lanes = useMemo<Lane[]>(
    () =>
      runs
        .filter((run) => run.finishedAt !== null)
        .map((run) => ({
          run,
          color: colorOf(run.machineId),
          report: checkCode(run.answer, {
            prompt: prompt ?? run.prompt,
            cutOff: run.client?.finishReason === 'length',
          }),
        })),
    [runs, colorOf, prompt],
  );
  const pages = lanes.filter((lane) => lane.report.kind === 'html');
  const pageKey = pages.map((lane) => lane.run.id).join(' ');

  const [showing, setShowing] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [mode, setMode] = useState<Mode | null>(null);
  const [statuses, setStatuses] = useState<Record<string, PreviewStatus>>({});
  /** Per run: whether the page had a control for the mode last asked for. */
  const [switched, setSwitched] = useState<Record<string, boolean>>({});
  const frames = useRef(new Map<string, HTMLIFrameElement>());

  // Another round or race: its pages are not the ones that were running.
  useEffect(() => {
    setShowing(false);
    setStatuses({});
    setSwitched({});
    setMode(null);
  }, [pageKey]);

  useEffect(() => {
    if (!showing) return;
    const onMessage = (event: MessageEvent) => {
      // A preview is a stranger: take a message only from one of our frames, and trust none of it.
      const runId = [...frames.current].find(([, frame]) => frame.contentWindow === event.source);
      if (!runId) return;
      const status = parsePreviewStatus(event.data);
      if (status) {
        setStatuses((current) => ({ ...current, [runId[0]]: status }));
        return;
      }
      const data = event.data as { source?: unknown; type?: unknown; ok?: unknown } | null;
      if (data && data.source === PREVIEW_SOURCE && data.type === 'mode') {
        setSwitched((current) => ({ ...current, [runId[0]]: data.ok === true }));
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [showing]);

  if (lanes.every((lane) => lane.report.kind === 'none')) return null;

  const choose = (next: Mode) => {
    setMode(next);
    setSwitched({});
    for (const frame of frames.current.values()) {
      // The frame has an origin of its own, so there is no origin to name.
      frame.contentWindow?.postMessage({ source: PREVIEW_COMMAND, mode: next }, '*');
    }
  };
  const restart = () => {
    setStatuses({});
    setSwitched({});
    setMode(null);
    setGeneration((value) => value + 1);
  };

  const best = Math.max(...lanes.map((lane) => lane.report.score ?? -1));
  const several = lanes.filter((lane) => lane.report.score !== null).length > 1;
  const withBrief = lanes.filter((lane) => lane.report.brief !== null);
  const briefItems = withBrief[0]?.report.brief ?? [];
  const columns = Math.min(Math.max(pages.length, 1), 4);

  return (
    <section
      className="panel code-check"
      aria-labelledby="code-check-title"
      data-testid="code-check"
    >
      <h2 id="code-check-title" className="section-title">
        Code check
      </h2>
      <p className="muted">
        A static read of the code in each answer: it never runs the code, so it cannot say whether
        the program works.{' '}
        {pages.length > 0 ? 'The page check and the pages below show that.' : null}
      </p>
      <div className="table-scroll">
        <table className="metrics-table code-table">
          <thead>
            <tr>
              <th scope="col">Check</th>
              {lanes.map((lane) => (
                <th key={lane.run.id} scope="col">
                  {lane.run.machineName}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">
                Score
                <span className="code-note">out of 100</span>
              </th>
              {lanes.map((lane) => (
                <td key={lane.run.id} data-testid="code-score" data-machine={lane.run.machineName}>
                  {lane.report.score === null ? (
                    <span className="muted-inline">No code in the answer</span>
                  ) : (
                    <span
                      className={`code-score${several && lane.report.score === best ? ' code-score-best' : ''}`}
                    >
                      {lane.report.score}
                    </span>
                  )}
                </td>
              ))}
            </tr>
            <tr>
              <th scope="row">Size</th>
              {lanes.map((lane) => (
                <td key={lane.run.id}>{sizeText(lane.report)}</td>
              ))}
            </tr>
            {GROUPS.map(([group, title, about]) => {
              const ids = [
                ...new Set(
                  lanes.flatMap((lane) =>
                    lane.report.checks.filter((c) => c.group === group).map((c) => c.id),
                  ),
                ),
              ];
              if (ids.length === 0) return null;
              return [
                <tr key={group} className="code-group">
                  <th scope="row">
                    {title}
                    <span className="code-note">{about}</span>
                  </th>
                  {lanes.map((lane) => (
                    <td key={lane.run.id}>
                      {lane.report.scores ? percent(lane.report.scores[group]) : 'n/a'}
                    </td>
                  ))}
                </tr>,
                ...ids.map((id) => (
                  <tr key={`${group}-${id}`}>
                    <th scope="row">
                      {lanes.flatMap((lane) => lane.report.checks).find((check) => check.id === id)
                        ?.label ?? id}
                    </th>
                    {lanes.map((lane) => {
                      const check = lane.report.checks.find((c) => c.id === id);
                      return (
                        <td key={lane.run.id} data-check={id} data-level={check?.level ?? 'none'}>
                          {check ? (
                            <>
                              <span className={`check check-${check.level}`}>
                                {LEVEL_LABEL[check.level]}
                              </span>{' '}
                              {check.detail}
                            </>
                          ) : (
                            <span className="muted-inline">n/a</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                )),
              ];
            })}
            {withBrief.length > 0 ? (
              <tr className="code-group">
                <th scope="row">
                  Brief
                  <span className="code-note">
                    Parts of the task the code mentions; a mention is not proof that the part works.
                  </span>
                </th>
                {lanes.map((lane) => {
                  const brief = lane.report.brief;
                  return (
                    <td key={lane.run.id} data-testid="code-brief">
                      {brief
                        ? `${brief.filter((item) => item.met).length} of ${brief.length} parts`
                        : 'n/a'}
                    </td>
                  );
                })}
              </tr>
            ) : null}
            {briefItems.map((item) => (
              <tr key={`brief-${item.id}`}>
                <th scope="row">{item.label}</th>
                {lanes.map((lane) => {
                  const met = lane.report.brief?.find((entry) => entry.id === item.id)?.met;
                  return (
                    <td key={lane.run.id}>
                      {met === undefined ? (
                        <span className="muted-inline">n/a</span>
                      ) : (
                        <span className={`check check-${met ? 'pass' : 'fail'}`}>
                          {met ? 'Found' : 'Missing'}
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="field-hint">
        The score weighs delivery{' '}
        {withBrief.length > 0 ? '40%, craft 25% and the brief 35%' : '60% and craft 40%'}; a Pass
        counts in full, a Check for half and a Fail for nothing.
      </p>

      <PageCheck session={session} runs={runs} onSession={onSession} />
      {pages.length > 0 ? (
        <div className="code-preview" data-testid="code-preview">
          <div className="code-preview-bar">
            <h3 className="hero-label">The pages, side by side</h3>
            {showing ? (
              <>
                <div className="toggle-chips" role="group" aria-label="Mode of every page">
                  {(['day', 'night'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      aria-pressed={mode === option}
                      className={`toggle-chip${mode === option ? ' toggle-chip-on' : ''}`}
                      onClick={() => choose(option)}
                    >
                      {option === 'day' ? 'Day' : 'Night'}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn btn-outline" onClick={restart}>
                  Restart
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => setShowing(false)}>
                  Stop
                </button>
              </>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => setShowing(true)}>
                Run the {pages.length === 1 ? 'page' : 'pages'}
              </button>
            )}
          </div>
          <p className="field-hint">
            Each page runs in a sandbox of its own: it cannot read this app or reach this server,
            and may load scripts only from the public module CDNs, so a page that uses Three.js
            needs the internet. Day and Night press the page’s own button (the id{' '}
            <code>mode-day</code> or <code>mode-night</code>, or a button that says so). The pages
            share one graphics card here, so each draws fewer frames than it would alone. An error’s
            line is its line in the file the model wrote, as Save .html saves it; what a browser
            extension, MetaMask say, reports from inside a frame is not counted. A file the page
            cannot load counts against the model when its address is wrong, and not when this
            browser cannot reach the CDN at all.
          </p>
          {showing ? (
            <div
              className={`race-panes cols-${columns}`}
              style={{ '--cols': columns } as CSSProperties}
            >
              {pages.map((lane) => {
                const status = statuses[lane.run.id];
                const found = switched[lane.run.id];
                return (
                  <article
                    key={lane.run.id}
                    className="card preview-card"
                    style={{ '--machine': lane.color } as CSSProperties}
                    data-testid="preview-pane"
                    data-machine={lane.run.machineName}
                  >
                    <header className="card-head">
                      <div className="card-title">
                        <h3 className="machine-name">{lane.run.machineName}</h3>
                        <p className="machine-notes">{lane.run.modelBefore ?? 'Model unknown'}</p>
                      </div>
                      <span className="preview-links">
                        <a
                          className="btn btn-quiet"
                          href={previewUrl(sessionId, lane.run.id)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Open alone
                        </a>
                        <a
                          className="btn btn-quiet"
                          href={`${previewUrl(sessionId, lane.run.id)}?download`}
                          download
                        >
                          Save .html
                        </a>
                      </span>
                    </header>
                    <iframe
                      key={generation}
                      ref={(frame) => {
                        if (frame) frames.current.set(lane.run.id, frame);
                        else frames.current.delete(lane.run.id);
                      }}
                      className="preview-frame"
                      title={`The page ${lane.run.machineName} wrote`}
                      src={previewUrl(sessionId, lane.run.id)}
                      sandbox="allow-scripts allow-pointer-lock"
                      referrerPolicy="no-referrer"
                    />
                    <p
                      className={`preview-status${status && status.errorCount > 0 ? ' preview-status-bad' : ''}`}
                      data-testid="preview-status"
                      role="status"
                    >
                      {statusText(status)}
                      {mode && found === false
                        ? ` · no ${mode === 'day' ? 'Day' : 'Night'} button on this page`
                        : ''}
                    </p>
                    {status && status.errors.length > 0 ? (
                      <ul className="preview-errors" data-testid="preview-errors">
                        {status.errors.map((message, index) => (
                          <li key={index}>{message}</li>
                        ))}
                      </ul>
                    ) : null}
                    {status && status.network.length > 0 ? (
                      <div className="preview-network" data-testid="preview-network" role="note">
                        <p>
                          A network problem, not counted against the model: this browser could not
                          reach the CDN, so the page could not load its library.
                        </p>
                        <ul>
                          {status.network.map((message, index) => (
                            <li key={index}>{message}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
