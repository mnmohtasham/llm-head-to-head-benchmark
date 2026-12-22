# Third-party notices

Model Duel is MIT licensed (see LICENSE). It ships these works by others, unmodified:

- **HumanEval** (OpenAI), the 164 Python problems of the code-correctness test, in
  `server/src/presets/humaneval.json`, converted from `data/HumanEval.jsonl.gz` of
  <https://github.com/openai/human-eval>. MIT licence; its text is in
  `server/src/presets/HUMANEVAL-LICENSE`.
- **Pyodide** 314.0.8, CPython compiled to WebAssembly, which runs graded code in the sandbox. It is an
  npm dependency of the server, installed from <https://www.npmjs.com/package/pyodide>. Mozilla
  Public License 2.0; source at <https://github.com/pyodide/pyodide>. It includes the Python
  standard library, under the Python Software Foundation License
  (<https://docs.python.org/3/license.html>).
