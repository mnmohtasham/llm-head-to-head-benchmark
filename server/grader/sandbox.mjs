// The code grader's sandbox: runs model-written Python against a problem's tests, in Pyodide
// (CPython compiled to WebAssembly). The server starts it as its own process with Node's
// permission model (no file writes, reads of Pyodide's files only, no child processes, workers
// or addons), code generation from strings turned off, and an empty environment, and kills it
// when a job runs past its time. Inside, the bridges from Python to JavaScript are removed.
//
// Protocol: one JSON object a line. In: {"id", "setup", "check"}; out: {"ready": true} once,
// then {"id", "status": "pass" | "fail" | "error", "detail", "ms"} per job. `setup` is the
// answer's code; an exception there is "error". `check` holds the tests; one there is "fail".
import { constants } from 'node:fs';
import { createInterface } from 'node:readline';

const [pyodideEntry] = process.argv.slice(2);
const stdout = process.stdout;
const stdin = process.stdin;

// Pyodide's file system reads fs flags through process.binding, which the permission model
// denies; it needs nothing else from it.
process.binding = (name) => {
  if (name === 'constants') return { fs: constants };
  throw new Error(`process.binding(${name}) is not available in the sandbox`);
};

const { loadPyodide } = await import(pyodideEntry);
const discard = { batched: () => {} };
const pyodide = await loadPyodide({ stdout: discard.batched, stderr: discard.batched });
pyodide.setStdin({ stdin: () => null });
pyodide.unregisterJsModule('js');
pyodide.unregisterJsModule('pyodide_js');

pyodide.runPython(`
import sys, builtins, types
for _name in ('js', 'pyodide_js', 'pyodide.code', 'pyodide.ffi', 'pyodide.http',
              'pyodide.webloop', '_pyodide._base', 'pyodide_http', 'micropip'):
    sys.modules[_name] = None

def _pytest():
    """A stand-in for pytest, which models import for the tests they add: nothing here runs them."""
    module = types.ModuleType('pytest')

    class _Mark:
        def __getattr__(self, name):
            return lambda *args, **kwargs: (args[0] if len(args) == 1 and callable(args[0]) else lambda f: f)

    class _Raises:
        def __init__(self, *args, **kwargs):
            pass
        def __enter__(self):
            return self
        def __exit__(self, kind, value, trace):
            return kind is not None

    module.mark = _Mark()
    module.raises = _Raises
    module.fixture = lambda *args, **kwargs: args[0] if args and callable(args[0]) else lambda f: f
    module.param = lambda *args, **kwargs: args
    module.approx = lambda value, *args, **kwargs: value
    module.main = lambda *args, **kwargs: 0
    return module

sys.modules['pytest'] = _pytest()
_KEPT_MODULES = dict(sys.modules)
_KEPT_BUILTINS = dict(builtins.__dict__)
_KEPT_LIMIT = sys.getrecursionlimit()

def _scope():
    """The names an answer runs in: a module of its own, so its "__main__" block does not run."""
    module = types.ModuleType('answer')
    sys.modules['answer'] = module
    return module.__dict__

def _restore():
    """Undo what one answer did to the interpreter, so it cannot touch the next answer's grade."""
    for name in list(sys.modules):
        if name not in _KEPT_MODULES:
            del sys.modules[name]
    sys.modules.update(_KEPT_MODULES)
    builtins.__dict__.clear()
    builtins.__dict__.update(_KEPT_BUILTINS)
    sys.setrecursionlimit(_KEPT_LIMIT)
`);
const restore = pyodide.globals.get('_restore');
const newScope = pyodide.globals.get('_scope');

// Nothing in JavaScript that reaches the network or the process stays within reach.
for (const name of [
  'fetch',
  'WebSocket',
  'XMLHttpRequest',
  'EventSource',
  'Request',
  'Response',
  'process',
  'require',
  'navigator',
]) {
  try {
    delete globalThis[name];
  } catch {
    // Not deletable: hidden below.
  }
  try {
    globalThis[name] = undefined;
  } catch {
    // Read-only: nothing to hide.
  }
}

/** The last lines of a Python traceback: the error and where it came from. */
function detailOf(error) {
  const text = String(error?.message ?? error);
  const lines = text.trim().split('\n');
  return lines.slice(-3).join('\n').slice(0, 600);
}

stdout.write(`${JSON.stringify({ ready: true })}\n`);
const lines = createInterface({ input: stdin });
for await (const line of lines) {
  if (!line.trim()) continue;
  const job = JSON.parse(line);
  const scope = newScope();
  const started = performance.now();
  let status = 'pass';
  let detail = null;
  try {
    pyodide.runPython(job.setup, { globals: scope });
  } catch (error) {
    status = 'error';
    detail = detailOf(error);
  }
  if (status === 'pass') {
    try {
      pyodide.runPython(job.check, { globals: scope });
    } catch (error) {
      status = 'fail';
      detail = detailOf(error);
    }
  }
  const ms = Math.round(performance.now() - started);
  scope.destroy();
  try {
    restore();
  } catch {
    // An answer that broke the interpreter beyond repair: the server's next job will tell.
  }
  stdout.write(`${JSON.stringify({ id: job.id, status, detail, ms })}\n`);
}
