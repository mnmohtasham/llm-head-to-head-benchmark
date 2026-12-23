import { parse } from 'acorn';
import { codeBlocks, extractHtml } from './codeQuality';
import { withoutHtmlComments } from './text';

/**
 * A static check of the code a model wrote: is there a file, is it whole, is it tidy, and, for the
 * floating-island task, which parts of the brief does it mention. It reads the text and never runs
 * it, so it says nothing about whether the program works; the preview on the Text tab is for that.
 */

const JS_LANGS = new Set(['js', 'javascript', 'mjs', 'cjs', 'jsx', 'ts', 'typescript', 'tsx']);

/** Words after which a slash starts a regular expression and not a division. */
const REGEX_AFTER_WORD = new Set([
  'return',
  'typeof',
  'case',
  'do',
  'else',
  'in',
  'of',
  'void',
  'delete',
  'throw',
  'new',
  'yield',
  'await',
]);

export interface JsScan {
  /**
   * The code with the text of strings, templates, regular expressions and comments blanked, the
   * same length and with the same line breaks, so what is left is structure.
   */
  masked: string;
  /** Lines that hold a comment. */
  commentLines: number;
  /** The code with its comments blanked and its strings kept. */
  uncommented: string;
  /** Null when every bracket closes; otherwise what is wrong, in words. */
  unbalanced: string | null;
}

/** Reads JavaScript far enough to tell code from strings and comments, and to match brackets. */
export function scanJs(code: string): JsScan {
  const out: string[] = [];
  const commentLineSet = new Set<number>();
  const comments: Array<[number, number]> = [];
  const open: Array<{ char: string; line: number }> = [];
  /** Bracket depths at which a template's `${` was opened. */
  const templates: number[] = [];
  let unbalanced: string | null = null;
  let line = 1;
  let i = 0;
  const n = code.length;
  const blank = (char: string) => (char === '\n' ? '\n' : ' ');
  const lastCode = (): { char: string; word: string } => {
    for (let k = out.length - 1; k >= 0; k -= 1) {
      const char = out[k] ?? ' ';
      if (char === ' ' || char === '\n' || char === '\t' || char === '\r') continue;
      let start = k;
      while (start > 0 && /[\w$]/.test(out[start - 1] ?? '')) start -= 1;
      return { char, word: /[\w$]/.test(char) ? out.slice(start, k + 1).join('') : '' };
    }
    return { char: '', word: '' };
  };
  /** Copies a quoted run as blanks, from the opening quote at `i` to its close. */
  const skipString = (quote: string) => {
    out.push(quote);
    i += 1;
    while (i < n) {
      const char = code[i] ?? '';
      if (char === '\\') {
        out.push(' ', blank(code[i + 1] ?? ' '));
        if (code[i + 1] === '\n') line += 1;
        i += 2;
        continue;
      }
      if (char === quote) {
        out.push(quote);
        i += 1;
        return;
      }
      if (char === '\n') {
        // A plain string cannot cross a line: it was never closed.
        unbalanced ??= `a string opened on line ${line} never closes`;
        return;
      }
      out.push(' ');
      i += 1;
    }
    unbalanced ??= 'the code ends inside a string';
  };
  /** Copies template text as blanks until its closing backtick or the next `${`. */
  const skipTemplate = () => {
    while (i < n) {
      const char = code[i] ?? '';
      if (char === '\\') {
        out.push(' ', blank(code[i + 1] ?? ' '));
        if (code[i + 1] === '\n') line += 1;
        i += 2;
        continue;
      }
      if (char === '`') {
        out.push('`');
        i += 1;
        return;
      }
      if (char === '$' && code[i + 1] === '{') {
        out.push(' ', ' ');
        i += 2;
        templates.push(open.length);
        return;
      }
      if (char === '\n') line += 1;
      out.push(blank(char));
      i += 1;
    }
    unbalanced ??= 'the code ends inside a template string';
  };

  while (i < n) {
    const char = code[i] ?? '';
    const next = code[i + 1] ?? '';
    if (char === '\n') {
      line += 1;
      out.push('\n');
      i += 1;
    } else if (char === '/' && next === '/') {
      commentLineSet.add(line);
      const from = i;
      while (i < n && code[i] !== '\n') {
        out.push(' ');
        i += 1;
      }
      comments.push([from, i]);
    } else if (char === '/' && next === '*') {
      const end = code.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      if (end === -1) unbalanced ??= `a comment opened on line ${line} never closes`;
      comments.push([i, stop]);
      for (; i < stop; i += 1) {
        commentLineSet.add(line);
        if (code[i] === '\n') line += 1;
        out.push(blank(code[i] ?? ' '));
      }
    } else if (char === '"' || char === "'") {
      skipString(char);
    } else if (char === '`') {
      out.push('`');
      i += 1;
      skipTemplate();
    } else if (char === '/') {
      const before = lastCode();
      const regex =
        before.char === '' ||
        // Not after < or >: there a slash is far more often a closing tag or a division.
        '(,=:[!&|?{};+-*%~^'.includes(before.char) ||
        REGEX_AFTER_WORD.has(before.word);
      out.push('/');
      i += 1;
      if (!regex) continue;
      let inClass = false;
      while (i < n) {
        const c = code[i] ?? '';
        if (c === '\n') break;
        if (c === '\\') {
          out.push(' ', ' ');
          i += 2;
          continue;
        }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) {
          out.push('/');
          i += 1;
          break;
        }
        out.push(' ');
        i += 1;
      }
    } else if (char === '(' || char === '[' || char === '{') {
      open.push({ char, line });
      out.push(char);
      i += 1;
    } else if (char === ')' || char === ']' || char === '}') {
      if (char === '}' && templates[templates.length - 1] === open.length) {
        // The end of a `${…}`: back to the template's text.
        templates.pop();
        out.push(' ');
        i += 1;
        skipTemplate();
        continue;
      }
      const top = open.pop();
      const pair = top ? { '(': ')', '[': ']', '{': '}' }[top.char] : null;
      if (!top) unbalanced ??= `a "${char}" on line ${line} closes nothing`;
      else if (pair !== char) {
        unbalanced ??= `a "${top.char}" on line ${top.line} is closed by "${char}" on line ${line}`;
      }
      out.push(char);
      i += 1;
    } else {
      out.push(char);
      i += 1;
    }
  }
  if (!unbalanced && open.length > 0) {
    const last = open[open.length - 1];
    unbalanced = `${open.length} unclosed ${open.length === 1 ? 'bracket' : 'brackets'}; the last is a "${last?.char}" on line ${last?.line}`;
  }
  let uncommented = '';
  let from = 0;
  for (const [start, end] of comments) {
    uncommented += code.slice(from, start) + code.slice(start, end).replace(/[^\n]/g, ' ');
    from = end;
  }
  uncommented += code.slice(from);
  return { masked: out.join(''), commentLines: commentLineSet.size, uncommented, unbalanced };
}

interface Shape {
  functions: number;
  longestFunction: number;
  maxDepth: number;
}

// Blanks are matched within a line and never by two runs side by side, and the arguments are
// bounded: on a page of blank lines or one long comment an open-ended pattern takes seconds.
const ARGS = String.raw`\([^()]{0,2000}(?:\([^()]{0,2000}\)[^()]{0,2000}){0,20}\)`;
const TO_BRACE = String.raw`[ \t]*(?:\n[ \t]*)?\{`;
const FUNCTION_OPEN = new RegExp(
  [
    String.raw`\bfunction\b(?:[ \t]*\*)?[ \t]*[\w$]*[ \t]*${ARGS}${TO_BRACE}`,
    String.raw`=>${TO_BRACE}`,
    String.raw`^[ \t]*(?:(?:async|static|get|set)[ \t]+)*\*?(?!(?:if|for|while|switch|catch|with|function|return)\b)[\w$#]+[ \t]*${ARGS}${TO_BRACE}`,
  ].join('|'),
  'gm',
);

/** Counts functions, the longest one in lines, and the deepest nesting of braces, in masked code. */
function shapeOf(masked: string): Shape {
  const starts = new Set<number>();
  for (const match of masked.matchAll(FUNCTION_OPEN)) {
    starts.add(match.index + match[0].length - 1);
  }
  const stack: Array<{ at: number; line: number }> = [];
  let line = 1;
  let longest = 0;
  let maxDepth = 0;
  for (let i = 0; i < masked.length; i += 1) {
    const char = masked[i];
    if (char === '\n') line += 1;
    else if (char === '{') {
      stack.push({ at: i, line });
      maxDepth = Math.max(maxDepth, stack.length);
    } else if (char === '}') {
      const top = stack.pop();
      if (top && starts.has(top.at)) longest = Math.max(longest, line - top.line + 1);
    }
  }
  return { functions: starts.size, longestFunction: longest, maxDepth };
}

export type CheckLevel = 'pass' | 'warn' | 'fail';
export type CheckGroup = 'delivery' | 'craft';

export interface CodeCheck {
  id: string;
  group: CheckGroup;
  label: string;
  level: CheckLevel;
  detail: string;
}

export interface BriefItem {
  id: string;
  label: string;
  met: boolean;
}

export interface CodeMetrics {
  bytes: number;
  lines: number;
  /** Lines of script that are neither blank nor only a comment. */
  codeLines: number;
  commentLines: number;
  functions: number;
  /** Lines of the longest function; 0 when there is none. */
  longestFunction: number;
  maxDepth: number;
  longestLine: number;
  /** Share of the longer lines that repeat an earlier line, 0 to 1. */
  repeatedShare: number;
}

export interface CodeReport {
  /** `html` for a page that can be previewed, `code` for any other code, `none` for no code. */
  kind: 'html' | 'code' | 'none';
  language: string | null;
  html: string | null;
  metrics: CodeMetrics | null;
  checks: CodeCheck[];
  /** The brief's parts the code mentions; null when the prompt is not a task with a checklist. */
  brief: BriefItem[] | null;
  scores: { delivery: number; craft: number; brief: number | null } | null;
  /** 0 to 100; null when the answer has no code. */
  score: number | null;
}

/** Where a comment starts on a line, and the notes to self that count when they are in one. */
const COMMENT_START = /\/\/|\/\*|<!--|#|^\s*\*/;
const TO_DO = /\b(?:TODO|FIXME|XXX)\b/i;
/** Phrases a model leaves where code should be. */
const PLACEHOLDER =
  /simplified for brevity|omitted for brevity|for brevity|rest of (?:the |your )?(?:code|implementation|logic|file)|add more here|implement(?:ation)? (?:this|here|later|goes here)|your code here|same as (?:before|above)|(?:\/\/|\/\*|<!--|#)\s*\.\.\.|\.\.\.\s*(?:existing|remaining|rest of|other|more)\s+(?:the\s+)?(?:code|logic|implementation|functions?|methods?|styles?|markup)\b/i;

/** Whether a line stands in for code that was left out. */
function standsIn(line: string): boolean {
  if (PLACEHOLDER.test(line)) return true;
  const comment = line.search(COMMENT_START);
  return comment !== -1 && TO_DO.test(line.slice(comment));
}

const URL_HERE = String.raw`((?:https?:)?\/\/[^\s"'\`()<>]+)`;
/** Where an address is fetched from; a link to click or an address in a comment is not a load. */
const LOADS: readonly RegExp[] = [
  new RegExp(String.raw`\bsrc(?:set)?\s*=\s*(?:["']\s*)?${URL_HERE}`, 'gi'),
  new RegExp(String.raw`<link\b[^<>]*?\bhref\s*=\s*(?:["']\s*)?${URL_HERE}`, 'gi'),
  new RegExp(String.raw`\b(?:from|import)\s*(?:\(\s*)?["'\`]${URL_HERE}`, 'gi'),
  new RegExp(String.raw`\burl\(\s*["']?${URL_HERE}`, 'gi'),
  new RegExp(
    String.raw`\b(?:fetch|importScripts|Worker|load|loadAsync|open|EventSource|WebSocket)\s*\(\s*(?:["'][A-Z]+["']\s*,\s*)?["'\`]${URL_HERE}`,
    'gi',
  ),
];

/** Every address a page loads from the network, comments left out. */
export function externalUrls(html: string): string[] {
  const text = withoutComments(html);
  const found = new Set<string>();
  const add = (url: string) => {
    // A namespace is an address that is never fetched.
    if (!/^https?:\/\/www\.w3\.org\//i.test(url)) found.add(url);
  };
  for (const pattern of LOADS) {
    for (const match of text.matchAll(pattern)) add(match[1] ?? '');
  }
  // Every address in an import map is one the page may load.
  for (const map of text.matchAll(SCRIPT_ELEMENT)) {
    if (!/importmap/i.test(map[1] ?? '')) continue;
    for (const match of (map[2] ?? '').matchAll(new RegExp(String.raw`["']${URL_HERE}`, 'gi'))) {
      add(match[1] ?? '');
    }
  }
  return [...found];
}

const hostOf = (url: string): string => {
  const match = /^(?:https?:)?\/\/([^/:?#]+)/i.exec(url);
  return match?.[1] ?? url;
};

interface Task {
  id: string;
  /** What the page may load from the network. */
  allowed: RegExp;
  allowedText: string;
  brief: ReadonlyArray<{
    id: string;
    label: string;
    met: (html: string) => boolean;
    /** Asked for only by the prompt that describes the day and night modes. */
    modes?: boolean;
  }>;
}

const has =
  (...patterns: RegExp[]) =>
  (html: string) =>
    patterns.every((pattern) => pattern.test(html));

/**
 * The floating-island brief as things to look for in the code. A match says the code mentions the
 * part, not that the part works.
 */
const ISLAND_TASK: Task = {
  id: 'island',
  // From a CDN the preview allows, not from any address with the version in its path.
  allowed:
    /^(?:https?:)?\/\/(?:cdn\.jsdelivr\.net|unpkg\.com|esm\.sh|cdnjs\.cloudflare\.com|ga\.jspm\.io|cdn\.skypack\.dev)\/[^?#]*three@0\.160\.\d+(?:\/|$)/i,
  allowedText: 'Three.js 0.160',
  brief: [
    {
      id: 'importmap',
      label: 'Three.js 0.160 through an import map',
      met: has(/type\s*=\s*["']importmap["']/i, /three@0\.160/),
    },
    { id: 'orbit', label: 'OrbitControls', met: has(/OrbitControls/) },
    {
      id: 'seeded',
      label: 'A seeded random generator, and no Math.random',
      met: (html) =>
        /mulberry32|sfc32|xorshift|xoshiro|splitmix|\blcg\b|seeded/i.test(html) &&
        !/Math\.random\s*\(/.test(html),
    },
    { id: 'noise', label: 'Simplex noise written in the file', met: has(/simplex|noise[23]d/i) },
    { id: 'helpers', label: 'heightAt and slopeAt helpers', met: has(/heightAt/, /slopeAt/) },
    { id: 'instanced', label: 'InstancedMesh for repeated objects', met: has(/InstancedMesh/) },
    {
      id: 'water',
      label: 'A water shader',
      met: has(/ShaderMaterial/, /fragmentShader/, /foam|fresnel/i),
    },
    { id: 'river', label: 'A river and a waterfall', met: has(/river/i, /waterfall/i) },
    {
      id: 'mist',
      label: 'Mist particles with additive blending',
      met: has(/mist/i, /\bPoints\s*\(/, /AdditiveBlending/),
    },
    { id: 'underside', label: 'An underside with stalactites', met: has(/stalactite/i) },
    {
      id: 'village',
      label: 'A village: houses, dock, windmill, lighthouse',
      met: has(/house/i, /dock/i, /windmill/i, /lighthouse/i),
    },
    {
      id: 'life',
      label: 'Clouds, birds and floating rocks',
      met: has(/cloud/i, /bird/i, /rock/i),
    },
    {
      id: 'lights',
      label: 'Sun, moon and hemisphere lights',
      met: has(/DirectionalLight/, /HemisphereLight/, /moon/i),
    },
    { id: 'shadows', label: 'Soft shadows', met: has(/PCFSoftShadowMap/, /castShadow/) },
    { id: 'sky', label: 'A sky with stars, and fog', met: has(/\bFog(?:Exp2)?\s*\(/, /star/i) },
    {
      id: 'modes',
      modes: true,
      label: 'Day and Night buttons (mode-day, mode-night)',
      met: has(/id\s*=\s*["']mode-day["']/i, /id\s*=\s*["']mode-night["']/i),
    },
    {
      id: 'mode-details',
      modes: true,
      label: 'Butterflies and chimney smoke by day, fireflies by night',
      met: has(/butterfl/i, /smoke/i, /firefl/i),
    },
    {
      id: 'hud',
      label: 'A time slider, play and pause, and New seed',
      met: has(/type\s*=\s*["']range["']/i, /new seed/i, /pause/i),
    },
    { id: 'dispose', label: 'Disposes the old island on a rebuild', met: has(/\.dispose\s*\(/) },
    {
      id: 'loop',
      label: 'Resize handling, a clock and a capped pixel ratio',
      met: has(/["']resize["']/, /Clock|getDelta/, /setPixelRatio\s*\(\s*Math\.min/),
    },
    {
      id: 'current-api',
      label: 'No deprecated Three.js names',
      met: (html) =>
        /three/i.test(html) &&
        !/outputEncoding|sRGBEncoding|mergeBufferGeometries|THREE\.Geometry\b/.test(html),
    },
  ],
};

/** The checklist a prompt comes with, when it is one of the coding tasks. */
function taskOf(prompt: string | undefined): Task | null {
  if (!prompt?.includes('procedurally generated 3D floating island')) return null;
  if (prompt.includes('"mode-day"')) return ISLAND_TASK;
  return { ...ISLAND_TASK, brief: ISLAND_TASK.brief.filter((item) => !item.modes) };
}

/**
 * A page as the brief is looked for in it: with no comments, in the HTML or in the scripts, so a
 * note that a part is still to do does not count as the part.
 */
function withoutComments(html: string): string {
  return withoutHtmlComments(html).replace(
    /(<script\b[^<>]*>)([\s\S]*?)(<\/script\s*>|$)/gi,
    (_all, open: string, body: string, close: string) =>
      `${open}${/type\s*=\s*["']?(?:importmap|application\/json)/i.test(open) ? body : scanJs(body).uncommented}${close}`,
  );
}

export interface SyntaxFault {
  /** The line in the page or the block, from 1. */
  line: number;
  message: string;
}

const SCRIPT_ELEMENT = /<script\b([^<>]*)>([\s\S]*?)(?:<\/script\s*>|$)/gi;

/** What the browser would say on reading this script, or null when it reads to the end. */
function parseFault(code: string, sourceType: 'module' | 'script', firstLine: number) {
  try {
    parse(code, { ecmaVersion: 'latest', sourceType, allowHashBang: true });
    return null;
  } catch (error) {
    const fault = error as { message?: string; loc?: { line: number } };
    return {
      line: firstLine + (fault.loc?.line ?? 1) - 1,
      message: (fault.message ?? 'Syntax error').replace(/\s*\(\d+:\d+\)$/, ''),
    };
  }
}

/**
 * The first syntax error of each script in a page. One is enough to stop that whole script: a
 * module with a name declared twice draws nothing, however good the rest of it is.
 */
export function syntaxFaults(html: string): SyntaxFault[] {
  const faults: SyntaxFault[] = [];
  for (const match of html.matchAll(SCRIPT_ELEMENT)) {
    const attrs = match[1] ?? '';
    const code = match[2] ?? '';
    const type = /type\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1]?.toLowerCase() ?? '';
    const isCode = type === '' || type === 'module' || /javascript|ecmascript/.test(type);
    if (!isCode || /\bsrc\s*=/i.test(attrs) || code.trim() === '') continue;
    const before = html.slice(0, match.index + match[0].indexOf('>') + 1);
    const fault = parseFault(
      code,
      type === 'module' ? 'module' : 'script',
      before.split('\n').length,
    );
    if (fault) faults.push(fault);
  }
  return faults;
}

/** The script of a page, each element's code on the lines it had in the page. */
function scriptsOf(html: string): string {
  const parts: string[] = [];
  let at = 0;
  for (const match of html.matchAll(SCRIPT_ELEMENT)) {
    const attrs = match[1] ?? '';
    // Keep the line numbers of the page, so a message can name a line.
    parts.push(html.slice(at, match.index).replace(/[^\n]/g, ''));
    at = match.index + match[0].length;
    const type = /type\s*=\s*["']?([^"'\s>]+)/i.exec(attrs)?.[1]?.toLowerCase() ?? '';
    const isCode = type === '' || type === 'module' || /javascript|ecmascript/.test(type);
    parts.push(isCode ? (match[2] ?? '') : (match[2] ?? '').replace(/[^\n]/g, ''));
  }
  return parts.join('');
}

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;

function repeatedShare(lines: string[]): number {
  const seen = new Set<string>();
  let long = 0;
  let repeats = 0;
  for (const raw of lines) {
    const line = raw.trim();
    if (line.length < 40) continue;
    long += 1;
    if (seen.has(line)) repeats += 1;
    else seen.add(line);
  }
  return long === 0 ? 0 : repeats / long;
}

export interface CheckOptions {
  /** The prompt the run was given: the island prompts add their brief's checklist. */
  prompt?: string;
  /** The run stopped at Max tokens, so the answer is cut off. */
  cutOff?: boolean;
}

const share = (levels: CheckLevel[]): number =>
  levels.length === 0
    ? 1
    : levels.reduce((sum, level) => sum + (level === 'pass' ? 1 : level === 'warn' ? 0.5 : 0), 0) /
      levels.length;

/** What each part of the score weighs, with and without a brief. */
const SCORE_WEIGHTS = {
  withBrief: { delivery: 0.4, craft: 0.25, brief: 0.35 },
  withoutBrief: { delivery: 0.6, craft: 0.4 },
} as const;

/** Reads the code in one answer and scores it. */
export function checkCode(answer: string, options: CheckOptions = {}): CodeReport {
  const page = extractHtml(answer);
  const blocks = page ? [] : codeBlocks(answer).filter((block) => block.code.trim().length > 0);
  if (!page && blocks.length === 0) {
    return {
      kind: 'none',
      language: null,
      html: null,
      metrics: null,
      checks: [],
      brief: null,
      scores: null,
      score: null,
    };
  }
  const task = page ? taskOf(options.prompt) : null;
  const text = page ? page.html : blocks.map((block) => block.code).join('\n');
  const language = page ? 'html' : blocks.find((block) => block.lang)?.lang || null;
  const jsLike = page !== null || (language !== null && JS_LANGS.has(language));
  const script = page ? scriptsOf(page.html) : text;
  const scan = jsLike ? scanJs(script) : null;
  const shape = scan ? shapeOf(scan.masked) : null;
  const lines = text.split('\n');
  const scriptLines = (scan ? scan.masked : script).split('\n');
  const hashComments = scan
    ? 0
    : lines.filter((line) => /^\s*(#|\/\/|--)/.test(line) || /^\s*("""|''')/.test(line)).length;
  const commentLines = scan ? scan.commentLines : hashComments;
  const codeLines = scriptLines.filter((line) => line.trim().length > 0).length;
  const metrics: CodeMetrics = {
    bytes: new TextEncoder().encode(text).length,
    lines: lines.length,
    codeLines,
    commentLines,
    functions: shape
      ? shape.functions
      : lines.filter((line) => /^\s*(?:async\s+)?(?:def|fn|func|function|sub)\s+\w+/.test(line))
          .length,
    longestFunction: shape?.longestFunction ?? 0,
    maxDepth: shape?.maxDepth ?? 0,
    longestLine: lines.reduce((max, line) => Math.max(max, line.length), 0),
    repeatedShare: repeatedShare(lines),
  };

  const checks: CodeCheck[] = [];
  const add = (group: CheckGroup, id: string, label: string, level: CheckLevel, detail: string) =>
    checks.push({ id, group, label, level, detail });

  // Delivery: did a whole, runnable file arrive.
  if (page) {
    const doctype = /^\s*<!doctype\s+html/i.test(page.html);
    add(
      'delivery',
      'one-file',
      'One HTML file',
      page.documents > 1 ? 'warn' : doctype ? 'pass' : 'warn',
      page.documents > 1
        ? `The answer holds ${page.documents} HTML documents; the longest is checked.`
        : doctype
          ? 'One document, starting with its doctype.'
          : 'One document, with no <!DOCTYPE html> at the start.',
    );
  } else {
    add(
      'delivery',
      'one-file',
      'Code in a code block',
      'pass',
      `${plural(blocks.length, 'code block')}${language ? `, ${language}` : ', with no language named'}.`,
    );
  }
  const whole = page ? page.complete : blocks.every((block) => block.closed);
  add(
    'delivery',
    'complete',
    'Complete',
    options.cutOff || !whole ? 'fail' : 'pass',
    options.cutOff
      ? 'Cut off: the run stopped at Max tokens before the code ended.'
      : !whole
        ? page
          ? 'The document never reaches its closing </html>.'
          : 'The last code block is never closed.'
        : page
          ? 'The document runs to its closing </html>.'
          : 'Every code block is closed.',
  );
  // Only plain JavaScript is read: the parser knows no TypeScript or JSX.
  const plainJs = language !== null && ['js', 'javascript', 'mjs', 'cjs'].includes(language);
  const faults = page
    ? syntaxFaults(page.html)
    : plainJs
      ? blocks.flatMap((block) => {
          const fault = parseFault(block.code, 'module', 1) && parseFault(block.code, 'script', 1);
          return fault ? [fault] : [];
        })
      : null;
  // The scanner guesses where a regular expression starts and knows no JSX. Where the parser read
  // the script to its end, the brackets match whatever the scanner made of it; JSX is not judged.
  const jsx = language === 'jsx' || language === 'tsx';
  const unbalanced = faults?.length === 0 || jsx ? null : (scan?.unbalanced ?? null);
  if (scan && !jsx) {
    add(
      'delivery',
      'balanced',
      'Brackets match',
      unbalanced ? 'fail' : 'pass',
      unbalanced
        ? `In the script, ${unbalanced}.`
        : 'Every bracket, string and comment in the script closes.',
    );
  }
  if (faults) {
    add(
      'delivery',
      'syntax',
      'Script parses',
      faults.length > 0 ? 'fail' : 'pass',
      faults.length > 0
        ? `Line ${faults[0]?.line}: ${faults[0]?.message}. A script with a syntax error does not run at all${page ? ', so the page stays empty' : ''}.`
        : 'The script reads to its end with no syntax error.',
    );
  }
  const placeholders = lines
    .map((line, index) => ({ line, number: index + 1 }))
    .filter((entry) => standsIn(entry.line));
  add(
    'delivery',
    'placeholders',
    'No placeholders',
    placeholders.length > 0 ? 'fail' : 'pass',
    placeholders.length > 0
      ? `${plural(placeholders.length, 'line stands', 'lines stand')} in for code, first on line ${placeholders[0]?.number}: "${(placeholders[0]?.line ?? '').trim().slice(0, 80)}".`
      : 'No TODO, stub or "rest of the code" left in.',
  );
  if (page) {
    const urls = externalUrls(page.html);
    const extra = task ? urls.filter((url) => !task.allowed.test(url)) : urls;
    const hosts = [...new Set(extra.map(hostOf))];
    add(
      'delivery',
      'self-contained',
      'Self-contained',
      extra.length === 0 ? 'pass' : task ? 'fail' : 'warn',
      extra.length === 0
        ? task && urls.length > 0
          ? `Loads only ${task.allowedText} from the network.`
          : 'Loads nothing from the network.'
        : `Loads ${plural(extra.length, 'file')} from ${hosts.slice(0, 3).join(', ')}${hosts.length > 3 ? ' and others' : ''}${task ? `; the brief allows only ${task.allowedText}` : ''}.`,
    );
  }

  // Craft: how the code is written.
  const commentShare =
    codeLines + commentLines === 0 ? 0 : commentLines / (codeLines + commentLines);
  add(
    'craft',
    'comments',
    'Commented',
    commentLines === 0 ? 'fail' : commentShare < 0.02 ? 'warn' : 'pass',
    commentLines === 0
      ? 'No comments at all.'
      : `${plural(commentLines, 'line')} with a comment, ${(commentShare * 100).toFixed(0)}% of the code.`,
  );
  if (shape) {
    add(
      'craft',
      'function-length',
      'Functions of a readable length',
      shape.longestFunction > 250 ? 'fail' : shape.longestFunction > 120 ? 'warn' : 'pass',
      shape.functions === 0
        ? 'No functions: the script is one run of statements.'
        : `${plural(shape.functions, 'function')}; the longest runs ${plural(shape.longestFunction, 'line')}.`,
    );
    add(
      'craft',
      'nesting',
      'Shallow nesting',
      shape.maxDepth > 10 ? 'fail' : shape.maxDepth > 7 ? 'warn' : 'pass',
      `Braces nest ${shape.maxDepth} deep at most.`,
    );
  }
  add(
    'craft',
    'line-length',
    'Lines of a readable length',
    metrics.longestLine > 400 ? 'fail' : metrics.longestLine > 160 ? 'warn' : 'pass',
    `The longest line has ${metrics.longestLine.toLocaleString('en-US')} characters.`,
  );
  add(
    'craft',
    'repeats',
    'Little copied code',
    metrics.repeatedShare > 0.25 ? 'fail' : metrics.repeatedShare > 0.1 ? 'warn' : 'pass',
    `${(metrics.repeatedShare * 100).toFixed(0)}% of the longer lines repeat an earlier line.`,
  );
  if (scan) {
    const count = (pattern: RegExp) => scan.masked.match(pattern)?.length ?? 0;
    const vars = count(/\bvar\s+[\w$]/g);
    add(
      'craft',
      'declarations',
      'const and let, not var',
      vars > 0 ? 'warn' : 'pass',
      vars > 0 ? `${plural(vars, 'var declaration')}.` : 'No var declarations.',
    );
    const logs = count(/\bconsole\.(?:log|debug|info)\s*\(/g) + count(/\bdebugger\b/g);
    const risky = count(/\beval\s*\(/g) + count(/\bdocument\.write\s*\(/g);
    add(
      'craft',
      'leftovers',
      'No debugging leftovers',
      risky > 0 ? 'fail' : logs > 0 ? 'warn' : 'pass',
      risky > 0
        ? `Uses eval or document.write ${plural(risky, 'time')}.`
        : logs > 0
          ? `${plural(logs, 'console.log or debugger line')} left in.`
          : 'No console.log, debugger, eval or document.write.',
    );
  }

  const briefText = task ? withoutComments(text) : '';
  const brief = task
    ? task.brief.map(({ id, label, met }) => ({ id, label, met: met(briefText) }))
    : null;
  const levelsOf = (group: CheckGroup) =>
    checks.filter((check) => check.group === group).map((check) => check.level);
  // Code that cannot start has delivered nothing, whatever else is right about the file.
  const delivery = faults && faults.length > 0 ? 0 : share(levelsOf('delivery'));
  const craft = share(levelsOf('craft'));
  const briefShare = brief ? brief.filter((item) => item.met).length / brief.length : null;
  const score =
    briefShare === null
      ? SCORE_WEIGHTS.withoutBrief.delivery * delivery + SCORE_WEIGHTS.withoutBrief.craft * craft
      : SCORE_WEIGHTS.withBrief.delivery * delivery +
        SCORE_WEIGHTS.withBrief.craft * craft +
        SCORE_WEIGHTS.withBrief.brief * briefShare;
  return {
    kind: page ? 'html' : 'code',
    language,
    html: page?.html ?? null,
    metrics,
    checks,
    brief,
    scores: { delivery, craft, brief: briefShare },
    score: Math.round(score * 100),
  };
}
