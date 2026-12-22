import { describe, expect, it } from 'vitest';
import {
  checkCode,
  codeBlocks,
  externalUrls,
  extractHtml,
  parsePreviewStatus,
  PREVIEW_SHIM,
  PREVIEW_SOURCE,
  previewDocument,
  scanJs,
  syntaxFaults,
} from '../src/codeQuality';
import { ISLAND_DAY_NIGHT_PROMPT, ISLAND_MEDIUM_PROMPT } from '../src/islandPrompts';
import { presetPrompt } from '../src/presets';

const PAGE = `<!DOCTYPE html>
<html>
<head><title>t</title></head>
<body>
<button id="mode-day">Day</button><button id="mode-night">Night</button>
<script>
// Draws one frame.
function draw(time) {
  const label = \`at \${time} {ms}\`;
  const pattern = /[{(]+/g;
  return label.replace(pattern, '') + "}";
}
draw(0);
</script>
</body>
</html>`;

const fenced = (code: string, lang = 'html') => `Here it is.\n\n\`\`\`${lang}\n${code}\n\`\`\`\n`;
const level = (report: ReturnType<typeof checkCode>, id: string) =>
  report.checks.find((check) => check.id === id)?.level;

describe('finding the code in an answer', () => {
  it('reads fenced blocks, their language, and whether each was closed', () => {
    const blocks = codeBlocks('a\n```python\nx = 1\n```\nb\n~~~\ny\n~~~\n```js\nlet z');
    expect(blocks).toEqual([
      { lang: 'python', code: 'x = 1', closed: true },
      { lang: '', code: 'y', closed: true },
      { lang: 'js', code: 'let z', closed: false },
    ]);
  });

  it('takes the longest HTML document, fenced or not', () => {
    expect(extractHtml(fenced(PAGE))).toEqual({ html: PAGE, complete: true, documents: 1 });
    const two = `${fenced('<html><body>draft</body></html>')}\nBetter:\n${fenced(PAGE)}`;
    expect(extractHtml(two)).toMatchObject({ html: PAGE, documents: 2 });
    expect(extractHtml(`Sure!\n${PAGE}\nEnjoy.`)).toEqual({
      html: PAGE,
      complete: true,
      documents: 1,
    });
    expect(extractHtml('No code here, only words.')).toBeNull();
    expect(extractHtml(fenced('print("<html>")', 'python'))).toBeNull();
  });

  it('knows a page that was cut off', () => {
    const cut = `\`\`\`html\n${PAGE.slice(0, 200)}`;
    expect(extractHtml(cut)).toMatchObject({ complete: false });
    const report = checkCode(cut, { cutOff: true });
    expect(level(report, 'complete')).toBe('fail');
    expect(report.checks.find((check) => check.id === 'complete')?.detail).toContain('Max tokens');
  });
});

describe('reading JavaScript', () => {
  it('tells code from strings, templates, regular expressions and comments', () => {
    const code = [
      'const a = "}{"; // } not code',
      "const b = '(';",
      '/* { */',
      'const c = `x ${ { y: [1] }.y } ) `;',
      'const d = a / 2 / 1;',
      'const e = /[/{]\\//.test(a);',
    ].join('\n');
    const scan = scanJs(code);
    expect(scan.unbalanced).toBeNull();
    expect(scan.commentLines).toBe(2);
    expect(scan.masked).toHaveLength(code.length);
    expect(scan.masked.split('\n')).toHaveLength(6);
    expect(scan.masked).not.toContain('not code');
  });

  it('says what does not close', () => {
    expect(scanJs('function f() { if (x) { return 1; }').unbalanced).toContain('1 unclosed');
    expect(scanJs('f(]').unbalanced).toContain('closed by "]"');
    expect(scanJs('}').unbalanced).toContain('closes nothing');
    expect(scanJs('const s = "abc\nlet t;').unbalanced).toContain('never closes');
    expect(scanJs('const t = `abc').unbalanced).toContain('template');
    expect(scanJs('/* abc').unbalanced).toContain('comment');
  });
});

describe('the code check', () => {
  it('has nothing to say about an answer with no code', () => {
    expect(checkCode('The answer is 42.')).toMatchObject({ kind: 'none', score: null, checks: [] });
  });

  it('passes a whole, tidy page', () => {
    const report = checkCode(fenced(PAGE));
    expect(report.kind).toBe('html');
    expect(report.html).toBe(PAGE);
    expect(report.brief).toBeNull();
    expect(report.checks.filter((check) => check.level !== 'pass')).toEqual([]);
    expect(report.score).toBe(100);
    expect(report.metrics).toMatchObject({ functions: 1, longestFunction: 5, commentLines: 1 });
  });

  it('finds what is wrong with a rough one', () => {
    const rough = PAGE.replace('<!DOCTYPE html>\n', '')
      .replace('// Draws one frame.', '')
      .replace('const label', 'var label')
      .replace('draw(0);', 'console.log(draw(0));\n// TODO: the rest of the code\nif (a) {')
      .replace('<head>', '<head><script src="https://example.com/lib.js"></script>');
    const report = checkCode(fenced(rough));
    expect(level(report, 'one-file')).toBe('warn');
    expect(level(report, 'balanced')).toBe('fail');
    expect(level(report, 'placeholders')).toBe('fail');
    expect(level(report, 'self-contained')).toBe('warn');
    expect(level(report, 'declarations')).toBe('warn');
    expect(level(report, 'leftovers')).toBe('warn');
    expect(report.checks.find((check) => check.id === 'self-contained')?.detail).toContain(
      'example.com',
    );
    expect(report.score).toBeLessThan(70);
  });

  it('checks code that is not a page, in any language', () => {
    const python = fenced('# Merges intervals.\ndef merge(xs):\n    return xs\n', 'python');
    const report = checkCode(python);
    expect(report).toMatchObject({ kind: 'code', language: 'python', html: null });
    expect(report.metrics).toMatchObject({ functions: 1, commentLines: 1 });
    expect(report.checks.map((check) => check.id)).not.toContain('balanced');
    expect(report.score).toBe(100);
    expect(level(checkCode('```js\nfunction f() {\n'), 'complete')).toBe('fail');
  });

  it('fails a page whose script the browser cannot read, and names the line', () => {
    // Every bracket closes, so only reading the script as the browser does finds this.
    const twice = [
      '<!DOCTYPE html>',
      '<html><head><script type="importmap">{ "imports": {} }</script></head><body>',
      '<script type="module">',
      "import { a } from './a.js';",
      '// Builds the lamp, then the lighthouse.',
      'const geo = a(1);',
      'const geo = a(2);',
      '</script>',
      '</body></html>',
    ].join('\n');
    expect(syntaxFaults(twice)).toEqual([
      { line: 7, message: "Identifier 'geo' has already been declared" },
    ]);
    const report = checkCode(fenced(twice));
    expect(level(report, 'balanced')).toBe('pass');
    expect(level(report, 'syntax')).toBe('fail');
    expect(report.checks.find((check) => check.id === 'syntax')?.detail).toContain('Line 7');
    // A script that cannot start has delivered nothing.
    expect(report.scores?.delivery).toBe(0);
    expect(report.score).toBeLessThanOrEqual(40);

    // A classic script may not import; a module may. JSON and other data are not read as code.
    expect(syntaxFaults('<script>import x from "./x.js";</script>')).toHaveLength(1);
    expect(syntaxFaults('<script type="module">import x from "./x.js";</script>')).toEqual([]);
    expect(syntaxFaults('<script type="application/json">{ "a": 1 }</script>')).toEqual([]);

    // Plain JavaScript blocks are read too; other languages are left alone.
    expect(level(checkCode(fenced('// Adds.\nlet a = 1;\nlet a = 2;\n', 'js')), 'syntax')).toBe(
      'fail',
    );
    expect(level(checkCode(fenced('// Adds.\nexport const a = 1;\n', 'js')), 'syntax')).toBe(
      'pass',
    );
    const typed = checkCode(fenced('// Adds.\nconst a: number = 1;\n', 'ts'));
    expect(typed.checks.map((check) => check.id)).not.toContain('syntax');
  });

  it('shows the errors on a page opened alone, where nothing around it can', () => {
    expect(PREVIEW_SHIM).toContain('model-duel-errors');
    // The shim itself must read as a classic script.
    expect(syntaxFaults(`<script>${PREVIEW_SHIM}</script>`)).toEqual([]);
  });

  it('lists every address a page loads, and no namespace', () => {
    expect(
      externalUrls(
        '<svg xmlns="http://www.w3.org/2000/svg"><script src="//cdn.example/x.js"></script>' +
          "<style>a{background:url(https://img.example/a.png)}</style><script>import('https://esm.sh/x')</script>",
      ).sort(),
    ).toEqual(['//cdn.example/x.js', 'https://esm.sh/x', 'https://img.example/a.png']);
    // A link to click and an address in a comment load nothing.
    expect(
      externalUrls(
        '<a href="https://threejs.org">Three.js</a><!-- see "https://x.example/a" -->' +
          '<script>// from (https://y.example/z)\nconst docs = "https://docs.example";</script>' +
          '<link rel="stylesheet" href="https://fonts.example/a.css">',
      ),
    ).toEqual(['https://fonts.example/a.css']);
  });

  it('does not fail valid code for what only looks wrong', () => {
    // Rest parameters and spreads are not "... rest of the code".
    const spread = fenced(
      '// Sums.\nfunction f(a, ...rest) {\n  const { x, ...other } = a;\n  return [x, ...rest, other];\n}\n',
      'js',
    );
    expect(level(checkCode(spread), 'placeholders')).toBe('pass');
    // The word TODO in the page's own text is not a note to self.
    expect(
      level(checkCode(fenced(PAGE.replace('<body>', '<body><h1>TODO list</h1>'))), 'placeholders'),
    ).toBe('pass');
    expect(level(checkCode(fenced('// TODO: the rest\nlet a = 1;\n', 'js')), 'placeholders')).toBe(
      'fail',
    );
    expect(
      level(checkCode(fenced('let a = 1;\n// ... existing code\n', 'js')), 'placeholders'),
    ).toBe('fail');
    // A division after ++, and a regular expression the scanner cannot place: the parser read
    // the script to its end, so its brackets match.
    const tricky = fenced(
      '// Halves.\nlet i = 0;\nconst h = i++ / 2;\nif (h) {\n  i = 1;\n}\nif (i) /[\'"({]/.test("x");\n',
      'js',
    );
    expect(level(checkCode(tricky), 'syntax')).toBe('pass');
    expect(level(checkCode(tricky), 'balanced')).toBe('pass');
    // JSX is not JavaScript the scanner knows, so its brackets are not judged.
    const jsx = checkCode(
      fenced('// A greeting.\nfunction Hi() {\n  return (<div>hi</div>);\n}\n', 'jsx'),
    );
    expect(jsx.checks.map((check) => check.id)).not.toContain('balanced');
  });

  it('reads a fence that says more than a language', () => {
    const titled = '```js title="a.js"\nlet a = 1;\n```\nSome text after.\n';
    expect(codeBlocks(titled)).toEqual([{ lang: 'js', code: 'let a = 1;', closed: true }]);
    const named = `Here it is:\n\`\`\`html:index.html\n${PAGE}\n\`\`\`\nDone.`;
    expect(extractHtml(named)).toMatchObject({ html: PAGE, complete: true });
  });

  it('stays quick on a page of blank lines, a long comment or a long run of spaces', () => {
    const started = performance.now();
    checkCode(fenced(`// Empty.\n${'\n'.repeat(100_000)}let a = 1;\n`, 'js'));
    checkCode(fenced(`/*\n${'a line of words\n'.repeat(7000)}*/\nlet a = 1;\n`, 'js'));
    checkCode(fenced(`function${' '.repeat(20_000)}!\n`, 'js'));
    checkCode(fenced(PAGE.replace('<script>', `${'\n'.repeat(100_000)}<script>`)));
    // Seconds each before; a wide margin for a slow test machine.
    expect(performance.now() - started).toBeLessThan(3000);
  });
});

describe('the island brief', () => {
  const island = `<!DOCTYPE html><html><head>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/"}}</script>
</head><body><button id="mode-day">Day</button><button id="mode-night">Night</button>
<input type="range"><button>New seed</button><button>Pause</button>
<script type="module">
// The island.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
const random = mulberry32(1337);
const fireflies = new THREE.Points();
</script></body></html>`;

  it('comes with the island prompts and with no other', () => {
    expect(checkCode(fenced(island), { prompt: 'Write a page.' }).brief).toBeNull();
    const medium = checkCode(fenced(island), { prompt: ISLAND_MEDIUM_PROMPT });
    const test = checkCode(fenced(island), {
      prompt: `Reference abc. Ignore this line.\n\n${ISLAND_DAY_NIGHT_PROMPT}`,
    });
    // The day and night parts are asked for only by the coding test.
    expect(medium.brief?.map((item) => item.id)).not.toContain('modes');
    expect(test.brief?.map((item) => item.id)).toContain('modes');
    expect(test.brief?.length).toBe((medium.brief?.length ?? 0) + 2);
  });

  it('marks the parts the code mentions, and allows Three.js from the network', () => {
    const report = checkCode(fenced(island), { prompt: ISLAND_DAY_NIGHT_PROMPT });
    const met = (id: string) => report.brief?.find((item) => item.id === id)?.met;
    expect(met('importmap')).toBe(true);
    expect(met('orbit')).toBe(true);
    expect(met('seeded')).toBe(true);
    expect(met('modes')).toBe(true);
    expect(met('water')).toBe(false);
    expect(met('village')).toBe(false);
    expect(level(report, 'self-contained')).toBe('pass');
    const other = checkCode(
      fenced(island.replace('</head>', '<link href="https://fonts.googleapis.com/css2"></head>')),
      {
        prompt: ISLAND_DAY_NIGHT_PROMPT,
      },
    );
    expect(level(other, 'self-contained')).toBe('fail');
    expect(
      checkCode(fenced(island.replace('mulberry32(1337)', 'Math.random()')), {
        prompt: ISLAND_DAY_NIGHT_PROMPT,
      }).brief?.find((item) => item.id === 'seeded')?.met,
    ).toBe(false);
  });

  it('does not take a comment about a part for the part', () => {
    const noted = island
      .replace('// The island.', '// TODO: the river, the waterfall and the stalactites')
      .replace('<body>', '<body><!-- stalactite -->');
    const report = checkCode(fenced(noted), { prompt: ISLAND_MEDIUM_PROMPT });
    const met = (id: string) => report.brief?.find((item) => item.id === id)?.met;
    expect(met('river')).toBe(false);
    expect(met('underside')).toBe(false);
    // The page's own words are not comments: they still count.
    expect(met('hud')).toBe(true);
    expect(scanJs('a = "// kept"; // gone\n/* gone */ b').uncommented).toBe(
      'a = "// kept";        \n           b',
    );
  });

  it('is asked for by the coding test preset, which describes both modes', () => {
    const prompt = presetPrompt('island-day-night', '', '');
    expect(prompt).toBe(ISLAND_DAY_NIGHT_PROMPT);
    expect(prompt).toContain('"mode-day"');
    expect(prompt).toContain('"mode-night"');
    expect(prompt).toContain('Day mode is bright and clear');
    expect(prompt).toContain('Night mode is dark but readable');
    // The medium brief, whole, with the modes described before its HUD.
    expect(prompt.length).toBeGreaterThan(ISLAND_MEDIUM_PROMPT.length + 1000);
    expect(prompt.indexOf('Day mode and night mode')).toBeLessThan(
      prompt.indexOf('Interaction and HUD'),
    );
    expect(ISLAND_MEDIUM_PROMPT).not.toContain('mode-day');
  });
});

describe('the preview', () => {
  it('puts its script before any of the page', () => {
    const doc = previewDocument(PAGE);
    expect(doc.indexOf(PREVIEW_SHIM)).toBeGreaterThan(doc.indexOf('<head>'));
    expect(doc.indexOf(PREVIEW_SHIM)).toBeLessThan(doc.indexOf('<title>'));
    expect(previewDocument('<html><body>x</body></html>')).toMatch(/^<html><script>/);
    expect(previewDocument('<!doctype html><p>x</p>')).toMatch(/^<!doctype html><script>/);
    expect(previewDocument('<p>x</p>')).toMatch(/^<script>/);
    // The script is valid JavaScript.
    expect(scanJs(PREVIEW_SHIM).unbalanced).toBeNull();
    expect(() => new Function(PREVIEW_SHIM)).not.toThrow();
  });

  it('keeps every line of the page on its number', () => {
    // The browser numbers an inline script's lines in the document: a shim of many lines moved the
    // page down, so "paint is not defined (line 738)" was on line 669 of the model's file.
    expect(PREVIEW_SHIM).not.toContain('\n');
    for (const page of [PAGE, PAGE.replace('<head>', '<head>\n'), `<html>\n<body>\n</body>`]) {
      const doc = previewDocument(page).split('\n');
      const lines = page.split('\n');
      expect(doc).toHaveLength(lines.length);
      expect(doc.findIndex((line) => line.includes('draw(0);'))).toBe(
        lines.findIndex((line) => line.includes('draw(0);')),
      );
    }
  });

  /** Runs the shim against a stand-in window and reports what it would post. */
  function shim(
    options: {
      /** How the network answers a fetch: a status, or 'down' when the host cannot be reached. */
      network?: (url: string, method: string) => number | 'down';
      importMap?: Record<string, string>;
    } = {},
  ) {
    const handlers = new Map<string, Array<(event: unknown) => void>>();
    const on = (type: string, handler: (event: unknown) => void) =>
      handlers.set(type, [...(handlers.get(type) ?? []), handler]);
    const posted: Array<Record<string, unknown>> = [];
    let tick = () => {};
    const win = {
      parent: { postMessage: (message: Record<string, unknown>) => posted.push(message) },
      addEventListener: on,
      requestAnimationFrame: () => 0,
      location: { href: PREVIEW_URL },
    };
    const doc = {
      addEventListener: on,
      getElementById: () => null,
      querySelector: (selector: string) =>
        options.importMap && selector.includes('importmap')
          ? { textContent: JSON.stringify({ imports: options.importMap }) }
          : null,
      querySelectorAll: () => [],
    };
    const quiet = { error: (..._args: unknown[]) => {}, warn: (..._args: unknown[]) => {} };
    const fetched: string[] = [];
    const fetch = (url: string, init?: { method?: string }) => {
      const method = init?.method ?? 'GET';
      fetched.push(`${method} ${url}`);
      const answer = options.network?.(url, method) ?? 200;
      return answer === 'down'
        ? Promise.reject(new TypeError('Failed to fetch'))
        : Promise.resolve({ ok: answer >= 200 && answer < 300, status: answer });
    };
    new Function(
      'window',
      'document',
      'console',
      'setInterval',
      'setTimeout',
      'fetch',
      PREVIEW_SHIM,
    )(
      win,
      doc,
      quiet,
      (callback: () => void) => (tick = callback),
      () => 0,
      fetch,
    );
    return {
      win,
      fetched,
      console: quiet,
      fire: (type: string, event: object) =>
        handlers.get(type)?.forEach((handler) => handler(event)),
      status: () => {
        tick();
        return parsePreviewStatus(posted.at(-1));
      },
    };
  }
  /** Code that runs as if a browser extension had injected it into the frame. */
  const fromExtension = <T extends unknown[]>(url: string, body: string, ...args: T) =>
    new Function('a', 'b', `${body}\n//# sourceURL=${url}`)(...args) as unknown;
  const METAMASK = 'chrome-extension://nkbihfbeogaeaoehlefnkodbefgpgknn/scripts/inpage.js';
  const PREVIEW_URL = 'http://127.0.0.1:3000/api/sessions/s/preview/r';

  it('counts what the page does wrong, and nothing a browser extension does', () => {
    const page = shim();
    // MetaMask fails to reach its wallet from a frame with no origin, in Chrome and in Firefox.
    page.fire('unhandledrejection', {
      reason: {
        message: 'Failed to connect to MetaMask',
        stack: `Error: Failed to connect to MetaMask\n    at Object.connect (${METAMASK}:1:63510)\n    at async s (${METAMASK}:1:61210)`,
      },
    });
    page.fire('unhandledrejection', {
      reason: { message: 'x', stack: 'connect@moz-extension://0c1f/inpage.js:1:2\n' },
    });
    page.fire('error', {
      target: page.win,
      message: 'Uncaught TypeError: x',
      lineno: 1,
      filename: METAMASK,
      error: null,
    });
    page.fire('error', { target: { src: `${METAMASK}.map` } });
    page.fire('securitypolicyviolation', { blockedURI: 'chrome-extension', sourceFile: METAMASK });
    fromExtension(
      METAMASK,
      'a.error("MetaMask: lost connection"); a.warn("deprecated")',
      page.console,
    );
    expect(page.status()).toMatchObject({ errorCount: 0, warnCount: 0, errors: [] });

    // The page's own faults count, even when an extension's wrapper called the page's code.
    page.fire('error', {
      target: page.win,
      message: 'Uncaught ReferenceError: paint is not defined',
      lineno: 669,
      filename: PREVIEW_URL,
      error: {
        stack: `ReferenceError: paint is not defined\n    at buildWindmill (${PREVIEW_URL}:669:3)\n    at e (chrome-extension://abc/wrap.js:1:9)`,
      },
    });
    // A line in a library the page loaded is named with the library, not taken for the page's.
    page.fire('error', {
      target: page.win,
      message: "Uncaught TypeError: Cannot read properties of undefined (reading 'value')",
      lineno: 27522,
      filename: 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
      error: null,
    });
    page.console.error('THREE.BufferGeometryUtils: .mergeGeometries() failed');
    page.console.warn('THREE.WebGLRenderer: something');
    page.fire('unhandledrejection', { reason: 'no stack at all' });
    expect(page.status()).toMatchObject({
      errorCount: 4,
      warnCount: 1,
      errors: [
        'Uncaught ReferenceError: paint is not defined (line 669)',
        "Uncaught TypeError: Cannot read properties of undefined (reading 'value') (three.module.js, line 27522)",
        'THREE.BufferGeometryUtils: .mergeGeometries() failed',
        'Unhandled rejection: no stack at all',
      ],
    });
  });

  const JSDELIVR = 'https://cdn.jsdelivr.net/npm/three@0.160.0';
  const IMPORT_MAP = {
    three: `${JSDELIVR}/build/three.module.js`,
    'three/addons/': `${JSDELIVR}/examples/jsm/`,
  };
  const MODULE = {
    tagName: 'SCRIPT',
    textContent:
      "import * as THREE from 'three';\nimport { OrbitControls } from 'three/addons/controls/OrbitControls.js';\nimport{mergeGeometries}from'three/addons/utils/BufferGeometryUtils.js';",
  };
  const settle = () => new Promise((done) => setTimeout(done, 0));

  it('does not count a library this browser could not reach against the model', async () => {
    // Offline, or the CDN blocked: the module's imports do not load, and neither does a file the
    // CDN is known to hold.
    const page = shim({ network: () => 'down', importMap: IMPORT_MAP });
    page.fire('error', { target: MODULE });
    await settle();
    const status = page.status();
    expect(status).toMatchObject({ errorCount: 0, errors: [] });
    expect(status?.network).toEqual([
      `Could not reach cdn.jsdelivr.net from this browser, so ${JSDELIVR}/build/three.module.js did not load`,
      `Could not reach cdn.jsdelivr.net from this browser, so ${JSDELIVR}/examples/jsm/controls/OrbitControls.js did not load`,
      `Could not reach cdn.jsdelivr.net from this browser, so ${JSDELIVR}/examples/jsm/utils/BufferGeometryUtils.js did not load`,
    ]);
    expect(page.fetched).toContain(`HEAD ${JSDELIVR}/build/three.module.js`);
  });

  it('counts a library address the model got wrong', async () => {
    // The CDN answers, but the file is not there: the model's fault.
    const page = shim({
      importMap: { ...IMPORT_MAP, three: `${JSDELIVR}/build/three.mod.js` },
      network: (url) => (url.includes('three.mod.js') ? 404 : 200),
    });
    page.fire('error', { target: MODULE });
    // A classic script from an address the sandbox does not allow, and one the CDN refuses.
    page.fire('error', { target: { tagName: 'SCRIPT', src: 'https://code.example/lib.js' } });
    const refused = shim({ network: (_url, method) => (method === 'HEAD' ? 200 : 'down') });
    refused.fire('error', {
      target: { tagName: 'SCRIPT', src: 'https://unpkg.com/three@0.160.0/x.js' },
    });
    // A module script that failed with no import to be found in it.
    refused.fire('error', { target: { tagName: 'SCRIPT', textContent: 'console.log(1)' } });
    await settle();
    expect(page.status()).toMatchObject({
      errorCount: 2,
      network: [],
      errors: [
        'Could not load https://code.example/lib.js',
        `Could not load ${JSDELIVR}/build/three.mod.js (HTTP 404: no such file)`,
      ],
    });
    expect(refused.status()).toMatchObject({
      errorCount: 2,
      network: [],
      errors: [
        'A module script could not load what it imports',
        'Could not load https://unpkg.com/three@0.160.0/x.js',
      ],
    });
  });

  it('trusts nothing a page reports', () => {
    expect(parsePreviewStatus(null)).toBeNull();
    expect(parsePreviewStatus({ source: 'someone-else', type: 'status' })).toBeNull();
    expect(parsePreviewStatus({ source: PREVIEW_SOURCE, type: 'mode' })).toBeNull();
    expect(
      parsePreviewStatus({
        source: PREVIEW_SOURCE,
        type: 'status',
        errorCount: -4,
        warnCount: 'many',
        errors: ['x'.repeat(1000), 7, 'a', 'b', 'c', 'd', 'e'],
        fps: 1e9,
        canvas: 'yes',
        day: true,
      }),
    ).toEqual({
      errorCount: 0,
      warnCount: 0,
      errors: ['x'.repeat(240), 'a', 'b', 'c', 'd'],
      network: [],
      fps: 1000,
      canvas: false,
      day: true,
      night: false,
    });
  });
});
