import {
  extractHtml,
  hasPageCheck,
  PAGE_CHECK_LABELS,
  PAGE_CHECK_LIMIT_MS,
  PAGE_CHECK_SIZE,
  PAGE_CHECKS,
  parsePageReport,
  PREVIEW_SOURCE,
  type RunView,
  type SessionView,
} from '@duel/shared';
import { useEffect, useRef, useState } from 'react';
import { api, messageOf } from '../api';
import { LEVEL_LABEL, previewUrl } from './preview';

/** The finished answers of a race that hold a page the check knows what to expect of. */
const pagesOf = (session: SessionView): RunView[] =>
  hasPageCheck(session.config.preset)
    ? session.rounds
        .flatMap((round) => round.runs)
        .filter((run) => run.state === 'done' && extractHtml(run.answer))
    : [];

/** Why this browser cannot check pages now, or null when it can. */
async function blocked(): Promise<string | null> {
  const [{ sessions }, { suites }] = await Promise.all([api.listSessions(), api.listSuites()]);
  if ([...sessions, ...suites].some((one) => one.state === 'running')) {
    return 'A race or suite is running. Drawing pages now could slow a machine it measures, so check them when it ends.';
  }
  if (!document.createElement('canvas').getContext('webgl2')) {
    return 'This browser cannot draw 3D (WebGL is off), so it cannot tell whether a page works.';
  }
  return null;
}

/**
 * Runs every page of a race by itself, one after the other, and keeps what the browser saw: does
 * it run without errors, draw, move and change from day to night. The table shows the round in view.
 */
export function PageCheck({
  session,
  runs,
  onSession,
}: {
  session: SessionView;
  runs: RunView[];
  onSession: (session: SessionView) => void;
}) {
  const [queue, setQueue] = useState<RunView[] | null>(null);
  const [notes, setNotes] = useState<string[]>([]);
  const [starting, setStarting] = useState(false);
  const pages = pagesOf(session);
  if (pages.length === 0) return null;
  const shown = runs.filter((run) => pages.some((page) => page.id === run.id));
  const checked = shown.some((run) => run.pageCheck);

  const start = async () => {
    setStarting(true);
    setNotes([]);
    try {
      const why = await blocked();
      if (why) setNotes([why]);
      else setQueue(pages);
    } catch (failure) {
      setNotes([messageOf(failure)]);
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="code-preview" data-testid="page-check">
      <div className="code-preview-bar">
        <h3 className="hero-label">Page check</h3>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => void start()}
          disabled={starting || queue !== null}
        >
          {checked ? 'Check again' : `Check the ${pages.length === 1 ? 'page' : 'pages'}`}
        </button>
      </div>
      <p className="field-hint">
        Runs {pages.length === 1 ? 'the page' : `all ${pages.length} pages of this race`} in this
        browser, one at a time, and measures the picture: about half a minute each. It says whether
        a page works, not whether it looks good; for that there is the blind vote.
      </p>
      {notes.map((note) => (
        <p key={note} className="field-error" data-testid="page-check-note">
          {note}
        </p>
      ))}
      {checked ? (
        <div className="table-scroll">
          <table className="metrics-table code-table">
            <thead>
              <tr>
                <th scope="col">Check</th>
                {shown.map((run) => (
                  <th key={run.id} scope="col">
                    {run.machineName}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">
                  Score
                  <span className="code-note">out of 100, a quarter for each check</span>
                </th>
                {shown.map((run) => (
                  <td key={run.id} data-testid="page-score" data-machine={run.machineName}>
                    {run.pageCheck ? (
                      <span className="code-score">{run.pageCheck.score}</span>
                    ) : (
                      <span className="muted-inline">Not checked</span>
                    )}
                  </td>
                ))}
              </tr>
              {PAGE_CHECKS.map((id) => (
                <tr key={id}>
                  <th scope="row">{PAGE_CHECK_LABELS[id]}</th>
                  {shown.map((run) => {
                    const check = run.pageCheck?.checks.find((c) => c.id === id);
                    return (
                      <td
                        key={run.id}
                        data-page-check={id}
                        data-machine={run.machineName}
                        data-level={check?.level ?? 'none'}
                      >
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
              ))}
              <tr>
                <th scope="row">
                  Frames per second
                  <span className="code-note">on this computer; not scored</span>
                </th>
                {shown.map((run) => (
                  <td key={run.id}>{run.pageCheck?.measure.fps ?? 'n/a'}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ) : null}
      {queue ? (
        <CheckRunner
          sessionId={session.id}
          pages={queue}
          onSession={onSession}
          onDone={(problems) => {
            setNotes(problems);
            setQueue(null);
          }}
        />
      ) : null}
    </div>
  );
}

/** The window the pages run in, one at a time: always in view, since a browser stops hidden pages. */
function CheckRunner({
  sessionId,
  pages,
  onSession,
  onDone,
}: {
  sessionId: string;
  pages: RunView[];
  onSession: (session: SessionView) => void;
  onDone: (notes: string[]) => void;
}) {
  const [at, setAt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const notes = useRef<string[]>([]);
  const latest = useRef({ onSession, onDone });
  latest.current = { onSession, onDone };
  const run = pages[at];
  const runId = run?.id;
  const name = run?.machineName;

  useEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  useEffect(() => {
    if (!runId) return;
    let over = false;
    const next = (note: string | null) => {
      if (over) return;
      over = true;
      if (note) notes.current.push(note);
      if (at + 1 < pages.length) setAt(at + 1);
      else latest.current.onDone(notes.current);
    };
    const save = async (measure: Parameters<typeof api.savePageCheck>[2]) => {
      try {
        const updated = await api.savePageCheck(sessionId, runId, measure);
        if (over) return;
        latest.current.onSession(updated);
        next(null);
      } catch (failure) {
        next(`${name}: ${messageOf(failure)}`);
      }
    };
    let reported = false;
    const onMessage = (event: MessageEvent) => {
      if (reported || event.source !== frame.current?.contentWindow) return;
      const report = parsePageReport(event.data, PREVIEW_SOURCE);
      if (!report) return;
      reported = true;
      if (report.ok) void save(report.measure);
      else {
        next(
          `${name}: no verdict. ${report.reason === 'network' ? 'A network problem, not counted against the model: ' : ''}${report.detail}`,
        );
      }
    };
    const onHidden = () => {
      if (!document.hidden || over) return;
      over = true;
      latest.current.onDone([
        ...notes.current,
        'Stopped, because this tab went out of view and a browser pauses hidden pages. Keep it in front and check again.',
      ]);
    };
    const timer = setTimeout(
      () =>
        next(`${name}: no verdict. The page gave no answer in time; it may be stuck in a loop.`),
      PAGE_CHECK_LIMIT_MS,
    );
    window.addEventListener('message', onMessage);
    document.addEventListener('visibilitychange', onHidden);
    onHidden();
    return () => {
      over = true;
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [sessionId, runId, name, at, pages.length]);

  if (!run) return null;
  return (
    <dialog
      ref={dialog}
      className="dialog page-runner"
      aria-labelledby="page-runner-title"
      data-testid="page-runner"
      onCancel={(event) => {
        event.preventDefault();
        onDone(notes.current);
      }}
    >
      <div className="code-preview-bar">
        <h2 id="page-runner-title" className="hero-label" role="status">
          Checking page {at + 1} of {pages.length}: {run.machineName}. Keep this tab in view.
        </h2>
        <button type="button" className="btn btn-quiet" onClick={() => onDone(notes.current)}>
          Stop
        </button>
      </div>
      <div className="page-runner-stage">
        <iframe
          key={run.id}
          ref={frame}
          title={`The page ${run.machineName} wrote, being checked`}
          src={`${previewUrl(sessionId, run.id)}?check`}
          width={PAGE_CHECK_SIZE.width}
          height={PAGE_CHECK_SIZE.height}
          sandbox="allow-scripts allow-pointer-lock"
          referrerPolicy="no-referrer"
        />
      </div>
    </dialog>
  );
}
