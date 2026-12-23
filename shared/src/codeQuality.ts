import { PAGE_CHECK_SOURCE } from './pageCheck';

/**
 * The code in an answer: its fenced blocks, the HTML page it holds, and that page made ready to run in
 * the preview. What the code is worth is in `codeCheck.ts`.
 */

export interface CodeBlock {
  /** The fence's language tag in lower case; empty when it had none. */
  lang: string;
  code: string;
  /** False when the answer ended before the closing fence. */
  closed: boolean;
}

/** A line that opens or closes a fence: its mark, the language after it and the rest; else null. */
function fenceOf(line: string): { mark: string; lang: string; rest: string } | null {
  const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line);
  if (!mark) return null;
  const info = line.slice(mark[0].length).replace(/\r$/, '');
  if (info.includes('`')) return null;
  const lang = /^[ \t]*([\w+#-]*)/.exec(info);
  return { mark: mark[1] ?? '```', lang: lang?.[1] ?? '', rest: info.slice(lang?.[0].length ?? 0) };
}

/** The fenced code blocks of an answer, in order. */
export function codeBlocks(answer: string): CodeBlock[] {
  const blocks: CodeBlock[] = [];
  let open: { fence: string; lang: string; lines: string[] } | null = null;
  for (const line of answer.split('\n')) {
    // An opening fence may say more than a language: ```js title="a.js", ```html:index.html.
    const fence = fenceOf(line);
    if (!open) {
      if (fence) open = { fence: fence.mark, lang: fence.lang.toLowerCase(), lines: [] };
      continue;
    }
    // A fence closes on the same character, at least as long, with nothing after it.
    if (fence && !fence.lang && !fence.rest.trim() && fence.mark.startsWith(open.fence)) {
      blocks.push({ lang: open.lang, code: open.lines.join('\n'), closed: true });
      open = null;
      continue;
    }
    open.lines.push(line);
  }
  if (open) blocks.push({ lang: open.lang, code: open.lines.join('\n'), closed: false });
  return blocks;
}

export interface ExtractedHtml {
  html: string;
  /** The document has its closing tag and its code block was closed. */
  complete: boolean;
  /** How many HTML documents the answer holds; the longest is the one returned. */
  documents: number;
}

const HTML_START = /<!doctype\s+html|<html[\s>]/i;
const HTML_LANGS = new Set(['html', 'htm', 'xhtml', 'html5']);

/** The HTML document in an answer: the longest fenced one, or one written with no fence. */
export function extractHtml(answer: string): ExtractedHtml | null {
  const blocks = codeBlocks(answer);
  // A block in another language that only mentions HTML, a Python string say, is not a page.
  const fenced = blocks.filter((block) =>
    HTML_LANGS.has(block.lang)
      ? /<\w+/.test(block.code)
      : !block.lang && HTML_START.test(block.code),
  );
  if (fenced.length > 0) {
    const best = fenced.reduce((a, b) => (b.code.length > a.code.length ? b : a));
    const html = best.code.trim();
    return {
      html,
      complete: best.closed && /<\/html\s*>/i.test(html),
      documents: fenced.length,
    };
  }
  const start = blocks.length > 0 ? -1 : answer.search(HTML_START);
  if (start === -1) return null;
  const rest = answer.slice(start);
  const end = rest.toLowerCase().lastIndexOf('</html>');
  const html = (end === -1 ? rest : rest.slice(0, end + '</html>'.length)).trim();
  return { html, complete: end !== -1, documents: 1 };
}

/**
 * The module CDNs a previewed page may load scripts from, each with a file that is known to be
 * there: when a page cannot load a library, the preview fetches that file to tell a CDN it cannot
 * reach (the network's fault) from an address that is wrong (the model's). Same-host redirects
 * only, since the sandbox lets a page reach nothing but these hosts.
 */
export const PREVIEW_CDNS: Readonly<Record<string, string>> = {
  'cdn.jsdelivr.net': '/npm/three@0.160.0/build/three.module.js',
  'unpkg.com': '/three@0.160.0/build/three.module.js',
  'esm.sh': '/three@0.160.0/build/three.module.js',
  'cdnjs.cloudflare.com': '/ajax/libs/three.js/0.160.0/three.module.min.js',
  'ga.jspm.io': '/npm:three@0.160.0/build/three.module.js',
  'cdn.skypack.dev': '/three@0.160.0',
};

/** The name the preview's messages carry, so the page can tell them from anything else. */
export const PREVIEW_SOURCE = 'model-duel-preview';
/** The name of the messages the page sends into a preview. */
export const PREVIEW_COMMAND = 'model-duel';

/** What a running preview reports about itself, about once a second. */
export interface PreviewStatus {
  /** Uncaught errors, failed loads and console.error calls so far. */
  errorCount: number;
  warnCount: number;
  /** The first few error messages. */
  errors: string[];
  /**
   * Files the page could not load because this browser could not reach the CDN at all: the
   * network's fault, not the model's, so they are not in the error count.
   */
  network: string[];
  /** Frames drawn in the last second. */
  fps: number;
  /** The page has a canvas with a size. */
  canvas: boolean;
  /** The page has a control for each mode. */
  day: boolean;
  night: boolean;
}

/**
 * Runs inside the preview, before the model's own code: counts errors and frames, reports them to
 * the page around it, and presses the Day or Night button when asked. Plain old JavaScript, since
 * it must run whatever the model's page does next.
 *
 * It goes into the page as one line (PREVIEW_SHIM), so it holds no line comment and ends every
 * statement with a semicolon.
 */
const shimSource = (extra: string) => `(function () {
  var alone = window.parent === window;
  var SOURCE = ${JSON.stringify(PREVIEW_SOURCE)};
  var COMMAND = ${JSON.stringify(PREVIEW_COMMAND)};
  var CDNS = ${JSON.stringify(PREVIEW_CDNS)};
  var errors = [], errorCount = 0, warnCount = 0, frames = 0, fps = 0;
  var network = [], probed = {};
  function text(value) {
    try {
      if (value && value.stack && value.message) return String(value.message);
      return typeof value === 'string' ? value : String(value);
    } catch (e) { return 'unreadable value'; }
  }
  /* A browser extension, MetaMask say, runs scripts of its own in every frame, this one included:
     what they throw or log is not the page's. Only the frame where it starts counts, since an
     extension that wraps a timer also shows in the stack of the page's own errors. */
  function foreign(where) {
    where = String(where || '');
    return where.indexOf('-extension://') !== -1 || where.indexOf('webkit-masked-url:') !== -1;
  }
  function frameOf(stack, skip) {
    var lines = String(stack || '').split('\\n'), found = 0;
    for (var i = 0; i < lines.length; i += 1) {
      if (/:\\d+:\\d+\\)?\\s*$/.test(lines[i]) && found++ === skip) return lines[i];
    }
    return '';
  }
  function thrownByExtension(value) {
    try { return !!value && foreign(frameOf(value.stack, 0) || value.fileName); } catch (e) { return false; }
  }
  function calledByExtension() {
    try { return foreign(frameOf(new Error().stack, 2)); } catch (e) { return false; }
  }
  function fail(message) {
    errorCount += 1;
    if (errors.length < 5) errors.push(String(message).slice(0, 240));
    if (alone) banner();
  }
  /* Opened in a tab of its own there is no page around to show the errors, so they go on top. */
  function banner() {
    var box = document.getElementById('model-duel-errors');
    if (!box) {
      if (!document.body) { document.addEventListener('DOMContentLoaded', banner); return; }
      box = document.createElement('div');
      box.id = 'model-duel-errors';
      box.setAttribute('role', 'alert');
      box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;' +
        'padding:10px 14px;border-radius:8px;background:#2a1512;color:#ffd9d2;' +
        'border:1px solid #ef7d6d;font:13px/1.5 system-ui,sans-serif;white-space:pre-wrap;';
      document.body.appendChild(box);
    }
    var parts = [];
    if (errorCount > 0) {
      parts.push('Model Duel: this page reported ' + errorCount +
        (errorCount === 1 ? ' error' : ' errors') + '.\\n' + errors.join('\\n'));
    }
    if (network.length > 0) {
      parts.push('Model Duel: a network problem, not counted against the model.\\n' + network.join('\\n'));
    }
    box.textContent = parts.join('\\n\\n');
  }
  window.addEventListener('error', function (event) {
    var el = event.target;
    var url = el && el !== window ? el.src || el.href || '' : '';
    if (url) {
      if (!foreign(url)) loadFailed([url]);
    } else if (el && el !== window && String(el.tagName).toUpperCase() === 'SCRIPT') {
      /* A module script whose imports did not load: the event names no file, so find them. */
      loadFailed(importsOf(el.textContent || ''));
    } else if (!foreign(event.filename) && !thrownByExtension(event.error)) {
      fail((event.message || 'Error') + place(event.filename, event.lineno));
    }
  }, true);
  /* A file that did not load is the model's fault when its address is wrong, and the network's
     when this browser cannot reach the CDN at all: fetch the file, and if that fails, a file the
     CDN is known to hold. Only a CDN out of reach is left out of the count. */
  function loadFailed(urls) {
    var fresh = [];
    for (var i = 0; i < urls.length; i += 1) {
      if (!probed[urls[i]] && !foreign(urls[i])) { probed[urls[i]] = true; fresh.push(urls[i]); }
    }
    if (urls.length === 0) { fail('A module script could not load what it imports'); return; }
    if (fresh.length === 0) return;
    Promise.all(fresh.map(probe)).then(function (results) {
      var bad = results.filter(function (result) { return result.kind !== 'ok'; });
      if (bad.length === 0) {
        fail(fresh.length === 1 ? 'Could not load ' + fresh[0] : 'A module script could not load what it imports');
      }
      for (var j = 0; j < bad.length; j += 1) judge(bad[j]);
    });
  }
  function probe(url) {
    var host = '';
    try { host = new URL(url).hostname; } catch (e) { host = ''; }
    if (!Object.prototype.hasOwnProperty.call(CDNS, host)) return Promise.resolve({ url: url, kind: 'failed' });
    return fetch(url).then(function (response) {
      return { url: url, kind: response.ok ? 'ok' : 'missing', status: response.status };
    }, function () {
      return fetch('https://' + host + CDNS[host], { method: 'HEAD', cache: 'no-store' }).then(
        function () { return { url: url, kind: 'failed' }; },
        function () { return { url: url, kind: 'offline', host: host }; });
    });
  }
  function judge(result) {
    if (result.kind === 'missing') {
      fail('Could not load ' + result.url + ' (HTTP ' + result.status + ': no such file)');
    } else if (result.kind === 'offline') {
      if (network.length < 5) {
        network.push(('Could not reach ' + result.host + ' from this browser, so ' + result.url +
          ' did not load').slice(0, 240));
      }
      if (alone) banner();
    } else {
      fail('Could not load ' + result.url);
    }
  }
  /* The files a module script imports, through the page's import map. */
  function importsOf(code) {
    var map = {}, found = [], seen = {}, match;
    try {
      map = JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports || {};
    } catch (e) { map = {}; }
    var pattern = /(?:\\bfrom|\\bimport)\\s*\\(?\\s*(['"])([^'"\\n]+)\\1/g;
    while ((match = pattern.exec(code))) {
      var url = resolve(match[2], map);
      if (url && !seen[url]) { seen[url] = true; found.push(url); }
    }
    return found;
  }
  function resolve(spec, map) {
    var best = '';
    if (Object.prototype.hasOwnProperty.call(map, spec)) {
      spec = map[spec];
    } else {
      for (var key in map) {
        if (key.charAt(key.length - 1) === '/' && spec.indexOf(key) === 0 && key.length > best.length) best = key;
      }
      if (best) spec = map[best] + spec.slice(best.length);
      else if (!/^(?:[a-z]+:|\\/|\\.)/i.test(spec)) return '';
    }
    try { return new URL(spec, String(window.location.href)).href; } catch (e) { return ''; }
  }
  /* A line in the page is a line of the file the model wrote; a line in a library it loaded is
     named with the library's file, so line 27522 of three.module.js is not taken for the page's. */
  function place(file, line) {
    if (!line) return '';
    var page = String((window.location && window.location.href) || '').split('#')[0];
    file = String(file || '').split('#')[0];
    if (!file || file === page) return ' (line ' + line + ')';
    return ' (' + (file.split('?')[0].split('/').pop() || file) + ', line ' + line + ')';
  }
  window.addEventListener('unhandledrejection', function (event) {
    if (!thrownByExtension(event.reason)) fail('Unhandled rejection: ' + text(event.reason));
  });
  document.addEventListener('securitypolicyviolation', function (event) {
    if (foreign(event.blockedURI) || foreign(event.sourceFile)) return;
    fail('Blocked by the preview sandbox: ' + (event.blockedURI || event.violatedDirective));
  });
  var realError = console.error, realWarn = console.warn;
  console.error = function () {
    if (!calledByExtension()) fail(Array.prototype.map.call(arguments, text).join(' '));
    return realError.apply(console, arguments);
  };
  console.warn = function () {
    if (!calledByExtension()) warnCount += 1;
    return realWarn.apply(console, arguments);
  };
  function control(mode) {
    var el = document.getElementById('mode-' + mode);
    if (el) return el;
    var all = document.querySelectorAll('button, [role="button"], input[type="button"]');
    var word = new RegExp('^\\\\W*' + mode + '\\\\b', 'i');
    for (var i = 0; i < all.length; i += 1) {
      if (word.test(all[i].textContent || all[i].value || '')) return all[i];
    }
    return null;
  }
  function post(message) {
    if (alone) return;
    message.source = SOURCE;
    try { window.parent.postMessage(message, '*'); } catch (e) { /* the page around is gone */ }
  }
  function report() {
    var canvas = document.querySelector('canvas');
    post({
      type: 'status', errorCount: errorCount, warnCount: warnCount, errors: errors,
      network: network, fps: fps,
      canvas: !!(canvas && canvas.width > 0 && canvas.height > 0),
      day: !!control('day'), night: !!control('night')
    });
  }
  var tick = window.requestAnimationFrame;
  (function count() { frames += 1; tick.call(window, count); })();
  setInterval(function () { fps = frames; frames = 0; report(); }, 1000);
  window.addEventListener('load', function () { setTimeout(report, 50); });
  window.addEventListener('message', function (event) {
    var data = event.data;
    if (event.source !== window.parent || !data || data.source !== COMMAND) return;
    if (data.mode !== 'day' && data.mode !== 'night') return;
    var el = control(data.mode);
    if (el) el.click();
    post({ type: 'mode', mode: data.mode, ok: !!el });
  });${extra}
})();`;
const oneLine = (source: string) => source.replace(/\n\s*/g, ' ');

/**
 * The shim as it goes into a page: on one line, the line of the page's <head>, so every line of the
 * page keeps its number and an error on line 669 is on line 669 of the file the model wrote.
 */
export const PREVIEW_SHIM = oneLine(shimSource(''));
/** The same with the page check in it. */
export const PAGE_CHECK_SHIM = oneLine(shimSource(PAGE_CHECK_SOURCE));

/** The page a preview frame loads: the model's HTML with the shim as its first script. */
export function previewDocument(html: string, check = false): string {
  const shim = `<script>${check ? PAGE_CHECK_SHIM : PREVIEW_SHIM}</script>`;
  const head = /<head\b[^<>]*>/i.exec(html);
  if (head) {
    const at = head.index + head[0].length;
    return `${html.slice(0, at)}${shim}${html.slice(at)}`;
  }
  const root = /<html\b[^<>]*>/i.exec(html);
  if (root) {
    const at = root.index + root[0].length;
    return `${html.slice(0, at)}${shim}${html.slice(at)}`;
  }
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html);
  const at = doctype ? doctype[0].length : 0;
  return `${html.slice(0, at)}${shim}${html.slice(at)}`;
}

/** Reads a message from a preview, trusting none of it; null when it is not a status. */
export function parsePreviewStatus(data: unknown): PreviewStatus | null {
  if (typeof data !== 'object' || data === null) return null;
  const message = data as Record<string, unknown>;
  if (message.source !== PREVIEW_SOURCE || message.type !== 'status') return null;
  const count = (value: unknown, max: number) =>
    typeof value === 'number' && Number.isFinite(value)
      ? Math.min(max, Math.max(0, Math.round(value)))
      : 0;
  const texts = (value: unknown) =>
    Array.isArray(value)
      ? value
          .filter((entry): entry is string => typeof entry === 'string')
          .slice(0, 5)
          .map((entry) => entry.slice(0, 240))
      : [];
  return {
    errorCount: count(message.errorCount, 1_000_000),
    warnCount: count(message.warnCount, 1_000_000),
    errors: texts(message.errors),
    network: texts(message.network),
    fps: count(message.fps, 1000),
    canvas: message.canvas === true,
    day: message.day === true,
    night: message.night === true,
  };
}
