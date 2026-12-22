import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { GradeStatus } from '@duel/shared';

/** What one program did in the sandbox. */
export interface SandboxOutcome {
  status: Exclude<GradeStatus, 'no-code'>;
  detail: string | null;
  ms: number | null;
}

export interface GraderOptions {
  /** How long one answer's code may run before the sandbox is killed and started again. */
  timeoutMs: number;
  /** How long the sandbox may take to start, Pyodide included. */
  startTimeoutMs: number;
  /** The sandbox stops after this long without a job, to give its memory back. */
  idleMs: number;
}

export const DEFAULT_GRADER: GraderOptions = {
  timeoutMs: 10_000,
  startTimeoutMs: 60_000,
  idleMs: 60_000,
};

/** The sandbox script, beside the source in development and beside the bundle when built. */
function sandboxScript(): string | null {
  const here = path.dirname(fileURLToPath(import.meta.url));
  for (const candidate of [
    path.join(here, '..', 'grader', 'sandbox.mjs'),
    path.join(here, '..', '..', 'server', 'grader', 'sandbox.mjs'),
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function pyodideDir(): string | null {
  try {
    return path.dirname(createRequire(import.meta.url).resolve('pyodide/package.json'));
  } catch {
    return null;
  }
}

interface Pending {
  id: number;
  resolve: (outcome: SandboxOutcome) => void;
  timer: NodeJS.Timeout;
}

interface Sandbox {
  child: ChildProcessWithoutNullStreams;
  ready: Promise<void>;
  pending: Pending | null;
  exited: boolean;
}

/**
 * Runs graded code one program at a time in a sandboxed child process (see
 * `server/grader/sandbox.mjs`). A program that runs too long kills the sandbox, which starts again
 * for the next one. When the sandbox cannot start at all, every outcome is `unavailable`, which a
 * pass rate does not count.
 */
export class CodeGrader {
  private sandbox: Sandbox | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private nextId = 1;
  private idleTimer: NodeJS.Timeout | null = null;
  private closed = false;
  /** Why the sandbox could not start, once it failed to. */
  unavailable: string | null = null;

  constructor(private readonly options: GraderOptions = DEFAULT_GRADER) {}

  /** Runs `setup` (the answer's code) and then `check` (the tests), in a fresh scope. */
  run(setup: string, check: string): Promise<SandboxOutcome> {
    const job = this.queue.then(() => this.runNow(setup, check));
    this.queue = job.catch(() => undefined);
    return job;
  }

  async close(): Promise<void> {
    this.closed = true;
    if (this.idleTimer) clearTimeout(this.idleTimer);
    this.stop();
    await this.queue;
  }

  private async runNow(setup: string, check: string): Promise<SandboxOutcome> {
    if (this.closed) return { status: 'unavailable', detail: 'The grader was stopped.', ms: null };
    if (this.idleTimer) clearTimeout(this.idleTimer);
    let sandbox: Sandbox;
    try {
      sandbox = this.sandbox && !this.sandbox.exited ? this.sandbox : this.start();
      await sandbox.ready;
    } catch (error) {
      this.unavailable = (error as Error).message;
      this.stop();
      return { status: 'unavailable', detail: this.unavailable, ms: null };
    }
    const outcome = await new Promise<SandboxOutcome>((resolve) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        sandbox.pending = null;
        this.stop();
        resolve({
          status: 'timeout',
          detail: `Still running after ${this.options.timeoutMs / 1000} s.`,
          ms: this.options.timeoutMs,
        });
      }, this.options.timeoutMs);
      sandbox.pending = { id, resolve, timer };
      sandbox.child.stdin.write(`${JSON.stringify({ id, setup, check })}\n`);
    });
    if (!this.closed) {
      this.idleTimer = setTimeout(() => this.stop(), this.options.idleMs);
      this.idleTimer.unref();
    }
    return outcome;
  }

  private start(): Sandbox {
    const script = sandboxScript();
    const pyodide = pyodideDir();
    if (!script) throw new Error('The grader sandbox script is missing from this install.');
    if (!pyodide) throw new Error('Pyodide is not installed, so code cannot be graded.');
    const child = spawn(
      process.execPath,
      [
        '--permission',
        `--allow-fs-read=${path.join(pyodide, '*')}`,
        `--allow-fs-read=${script}`,
        '--disallow-code-generation-from-strings',
        '--max-old-space-size=512',
        script,
        pathToFileURL(path.join(pyodide, 'pyodide.mjs')).href,
      ],
      // Nothing of the app's environment, its password and keys included, reaches the sandbox.
      { env: {}, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true },
    );
    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      stderr = `${stderr}${chunk.toString('utf8')}`.slice(-2000);
    });
    const sandbox: Sandbox = { child, ready: Promise.resolve(), pending: null, exited: false };
    sandbox.ready = new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('The grader sandbox took too long to start.')),
        this.options.startTimeoutMs,
      );
      const lines = createInterface({ input: child.stdout });
      lines.on('line', (line) => {
        let message: Record<string, unknown>;
        try {
          message = JSON.parse(line) as Record<string, unknown>;
        } catch {
          return;
        }
        if (message.ready === true) {
          clearTimeout(timer);
          resolve();
          return;
        }
        const pending = sandbox.pending;
        if (!pending || message.id !== pending.id) return;
        clearTimeout(pending.timer);
        sandbox.pending = null;
        const status = message.status;
        pending.resolve({
          status: status === 'pass' || status === 'fail' || status === 'error' ? status : 'error',
          detail: typeof message.detail === 'string' ? message.detail : null,
          ms: typeof message.ms === 'number' ? message.ms : null,
        });
      });
      child.on('error', (error) => {
        clearTimeout(timer);
        reject(new Error(`The grader sandbox did not start: ${error.message}`));
      });
      child.on('exit', (code, signal) => {
        sandbox.exited = true;
        clearTimeout(timer);
        const why = stderr.trim().split('\n').slice(-2).join(' ') || `exit ${code ?? signal}`;
        reject(new Error(`The grader sandbox stopped while starting: ${why}`));
        const pending = sandbox.pending;
        if (pending) {
          clearTimeout(pending.timer);
          sandbox.pending = null;
          // The answer's code took the sandbox down: a crash, or memory running out.
          pending.resolve({ status: 'error', detail: `The sandbox stopped: ${why}`, ms: null });
        }
        if (this.sandbox === sandbox) this.sandbox = null;
      });
    });
    // Rejections are read through `ready` by the job that waits on it.
    sandbox.ready.catch(() => undefined);
    this.sandbox = sandbox;
    return sandbox;
  }

  private stop() {
    const sandbox = this.sandbox;
    this.sandbox = null;
    if (sandbox && !sandbox.exited) sandbox.child.kill('SIGKILL');
  }
}
