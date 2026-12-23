import type { CheckLevel } from './codeCheck';
import type { PresetId } from './presets';

/**
 * The page check: a page a model wrote runs alone, at a fixed size, in the preview's sandbox, and
 * a script in it looks at the picture it draws. The script only measures; `judgePage` scores the
 * measurements on the server. It says whether the page works, not whether it is beautiful: that is
 * what the blind vote is for.
 */

/** A change to what is measured or how it is judged needs a new version: scores compare within one. */
const PAGE_CHECK_VERSION = 1;
/** The size every page is checked at, in CSS pixels. */
export const PAGE_CHECK_SIZE = { width: 960, height: 600 } as const;
/** When the page around gives up on a page that says nothing, such as one stuck in a loop. */
export const PAGE_CHECK_LIMIT_MS = 100_000;

/** What the script in the page measured. */
export interface PageMeasure {
  /** Uncaught errors, failed loads and console.error calls during the whole check. */
  errors: number;
  warnings: number;
  /** The first few error messages. */
  messages: string[];
  /** Distinct colours in the picture, shrunk to 96 by 60 cells; null with no canvas. */
  colours: number | null;
  /** Share of cells that changed within two seconds with nobody touching the page. */
  moved: number | null;
  /** What switched the time of day: the two named buttons, a slider, or nothing. */
  control: 'buttons' | 'slider' | null;
  /** Mean brightness of the picture by day and by night, 0 to 1. */
  day: number | null;
  night: number | null;
  /** Share of cells that differ between day and night. */
  changed: number | null;
  /** Frames a second while it was watched; depends on the graphics card, so it is not scored. */
  fps: number;
}

export const PAGE_CHECKS = ['runs', 'draws', 'moves', 'modes'] as const;
export type PageCheckId = (typeof PAGE_CHECKS)[number];
export const PAGE_CHECK_LABELS: Readonly<Record<PageCheckId, string>> = {
  runs: 'Runs without errors',
  draws: 'Draws a picture',
  moves: 'Moves by itself',
  modes: 'Changes from day to night',
};

export interface PageFinding {
  id: PageCheckId;
  level: CheckLevel;
  detail: string;
}

/** A page check as kept with the run. */
export interface RunPageCheck {
  version: number;
  /** Out of 100: a quarter for each check, half of that for one that only partly passes. */
  score: number;
  checks: PageFinding[];
  measure: PageMeasure;
  at: string;
}

const PAGE_PRESETS: ReadonlySet<string> = new Set<PresetId>([
  'island-day-night',
  'island-medium',
  'island-large',
]);
/** Whether a prompt asks for a page the check knows what to expect of. */
export const hasPageCheck = (preset: string): boolean => PAGE_PRESETS.has(preset);

/** Fewer colours than this is an empty or plain canvas. */
const MIN_COLOURS = 4;
/** A still picture changes by nothing at all, so a handful of cells is movement. */
const MIN_MOVED = 0.001;
const MIN_DARKER = 0.08;
const MIN_CHANGED = 0.05;
const percent = (share: number) =>
  share > 0 && share < 0.01 ? 'under 1%' : `${Math.round(share * 100)}%`;

/** An error in one line: a shader's log runs over many, and the one marked ERROR says what is wrong. */
function brief(message: string): string {
  const lines = message.split('\n').map((line) => line.trim());
  const cause = lines.find((line, i) => i > 0 && line.startsWith('ERROR'));
  return [lines[0], cause].filter(Boolean).join(' ').slice(0, 200);
}

/** Scores what was measured on a page. */
export function judgePage(
  measure: PageMeasure,
  preset: string,
): Pick<RunPageCheck, 'version' | 'score' | 'checks'> {
  const finding = (id: PageCheckId, level: CheckLevel, detail: string) => ({ id, level, detail });
  const drew = (measure.colours ?? 0) >= MIN_COLOURS;
  const runs =
    measure.errors > 0
      ? finding(
          'runs',
          'fail',
          `${measure.errors} ${measure.errors === 1 ? 'error' : 'errors'}${measure.messages[0] ? `: ${brief(measure.messages[0])}` : ''}`,
        )
      : drew && measure.warnings > 0
        ? finding(
            'runs',
            'warn',
            `No errors, ${measure.warnings} ${measure.warnings === 1 ? 'warning' : 'warnings'}`,
          )
        : drew
          ? finding('runs', 'pass', 'No errors or warnings')
          : finding('runs', 'fail', 'No error was reported, but nothing appears');
  const draws =
    measure.colours === null
      ? finding('draws', 'fail', 'No canvas on the page')
      : drew
        ? finding('draws', 'pass', 'The canvas shows a picture')
        : finding('draws', 'fail', 'The canvas stays empty or one plain colour');
  const moves = !drew
    ? finding('moves', 'fail', 'Nothing to see move')
    : (measure.moved ?? 0) >= MIN_MOVED
      ? finding('moves', 'pass', `${percent(measure.moved ?? 0)} of the picture changes in 2 s`)
      : finding('moves', 'fail', 'The picture stands still');
  return withScore([runs, draws, moves, modes()]);

  function modes(): PageFinding {
    const { control, day, night, changed } = measure;
    if (!drew) return finding('modes', 'fail', 'Nothing to see change');
    if (control === null || day === null || night === null) {
      return finding('modes', 'fail', 'No control for the time of day was found');
    }
    const light = `brightness ${percent(day)} by day, ${percent(night)} by night`;
    if (day - night < MIN_DARKER) {
      return (changed ?? 0) >= MIN_CHANGED
        ? finding('modes', 'warn', `The picture changes but gets no darker: ${light}`)
        : finding('modes', 'fail', `Day and night look the same: ${light}`);
    }
    // The coding test asks for two buttons by name.
    if (preset === 'island-day-night' && control !== 'buttons') {
      return finding('modes', 'warn', `Only a slider does it, not the two buttons: ${light}`);
    }
    return finding('modes', 'pass', `Darker at night: ${light}`);
  }
}

function withScore(checks: PageFinding[]) {
  const worth: Record<CheckLevel, number> = { pass: 1, warn: 0.5, fail: 0 };
  const sum = checks.reduce((total, check) => total + worth[check.level], 0);
  return { version: PAGE_CHECK_VERSION, score: Math.round((sum / checks.length) * 100), checks };
}

/**
 * The part of the preview's script that does the check, added to it only when a page is checked.
 * It runs inside the preview's script and uses its counters, so the same rules hold: no line
 * comments, and a semicolon after every statement.
 */
export const PAGE_CHECK_SOURCE = `
  var CELLS_X = 96, CELLS_Y = 60;
  var later = window.setTimeout, unreadable = false;
  var getContext = HTMLCanvasElement.prototype.getContext;
  /* A WebGL picture is gone once it is shown, unless its buffer is kept. */
  HTMLCanvasElement.prototype.getContext = function (kind, options) {
    if (String(kind) === 'webgpu') unreadable = true;
    if (/^(?:experimental-)?webgl/.test(String(kind))) {
      return getContext.call(this, kind, Object.assign({}, options, { preserveDrawingBuffer: true }));
    }
    return getContext.apply(this, arguments);
  };
  var pad = document.createElement('canvas');
  pad.width = CELLS_X;
  pad.height = CELLS_Y;
  var pen = getContext.call(pad, '2d', { willReadFrequently: true });
  pen.imageSmoothingQuality = 'high';
  function look() {
    var all = document.querySelectorAll('canvas'), found = false;
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, CELLS_X, CELLS_Y);
    for (var i = 0; i < all.length; i += 1) {
      var box = all[i].getBoundingClientRect();
      if (all[i].width === 0 || all[i].height === 0 || box.width * box.height === 0) continue;
      found = true;
      try {
        pen.drawImage(all[i], box.left / window.innerWidth * CELLS_X, box.top / window.innerHeight * CELLS_Y,
          box.width / window.innerWidth * CELLS_X, box.height / window.innerHeight * CELLS_Y);
      } catch (e) { unreadable = true; }
    }
    return found ? pen.getImageData(0, 0, CELLS_X, CELLS_Y).data : null;
  }
  function coloursIn(picture) {
    var seen = {}, count = 0;
    for (var i = 0; i < picture.length; i += 4) {
      var key = (picture[i] >> 4) * 256 + (picture[i + 1] >> 4) * 16 + (picture[i + 2] >> 4);
      if (!seen[key]) { seen[key] = true; count += 1; }
    }
    return count;
  }
  function differ(a, b) {
    var cells = 0;
    for (var i = 0; i < a.length; i += 4) {
      if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > 12) cells += 1;
    }
    return cells / (CELLS_X * CELLS_Y);
  }
  function light(picture) {
    var sum = 0;
    for (var i = 0; i < picture.length; i += 4) {
      sum += 0.2126 * picture[i] + 0.7152 * picture[i + 1] + 0.0722 * picture[i + 2];
    }
    return sum / 255 / (CELLS_X * CELLS_Y);
  }
  function wait(ms) { return new Promise(function (done) { later.call(window, done, ms); }); }
  /* A page may fade from one time of day to the other: wait until the light stays put. */
  async function settled() {
    await wait(3500);
    var before = look();
    for (var i = 0; i < 12; i += 1) {
      await wait(1000);
      var now = look();
      if (!before || !now || Math.abs(light(now) - light(before)) < 0.005) return now;
      before = now;
    }
    return before;
  }
  function slider() {
    var all = document.querySelectorAll('input[type="range"]');
    for (var i = 0; i < all.length; i += 1) {
      var labels = Array.prototype.map.call(all[i].labels || [], function (l) { return l.textContent; }).join(' ');
      var about = [all[i].id, all[i].name, all[i].className, all[i].getAttribute('aria-label'), labels].join(' ');
      if (/time|hour|day|clock|tod/i.test(about)) return all[i];
    }
    return all.length === 1 ? all[0] : null;
  }
  function slide(el, share) {
    var low = Number(el.min || 0), high = Number(el.max || 100);
    el.value = String(low + (high - low) * share);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  (async function check() {
    var began = Date.now(), picture = null, colours = null;
    var result = { type: 'check', moved: null, control: null, day: null, night: null, changed: null, fps: 0 };
    while (Date.now() - began < 40000) {
      await wait(500);
      picture = look();
      colours = picture ? coloursIn(picture) : null;
      if (colours !== null && colours >= ${MIN_COLOURS}) break;
      if (network.length > 0 || (errorCount > 0 && Date.now() - began > 10000)) break;
    }
    if (colours !== null && colours >= ${MIN_COLOURS}) {
      await wait(2000);
      var last = look(), rates = [];
      for (var i = 0; i < 3; i += 1) {
        await wait(2000);
        var next = look();
        if (last && next) result.moved = Math.max(result.moved || 0, differ(last, next));
        last = next;
        rates.push(fps);
      }
      result.fps = Math.max.apply(null, rates);
      var day = control('day'), night = control('night'), range = slider(), noon = null, midnight = null;
      if (day && night) {
        result.control = 'buttons';
        day.click();
        noon = await settled();
        night.click();
        midnight = await settled();
      } else if (range) {
        result.control = 'slider';
        slide(range, 0.5);
        noon = await settled();
        slide(range, 0);
        midnight = await settled();
      }
      if (noon && midnight) {
        result.day = light(noon);
        result.night = light(midnight);
        result.changed = differ(noon, midnight);
        colours = Math.max(colours, coloursIn(noon));
      }
    }
    result.errors = errorCount;
    result.warnings = warnCount;
    result.messages = errors;
    result.network = network;
    result.unreadable = unreadable;
    result.colours = colours;
    post(result);
  })();
`;

/** What a checked page reports at the end: the measurements, or why there is no verdict. */
export type PageReport =
  | { ok: true; measure: PageMeasure }
  | { ok: false; reason: 'network' | 'unreadable'; detail: string };

const texts = (value: unknown): string[] =>
  Array.isArray(value)
    ? value
        .filter((entry): entry is string => typeof entry === 'string')
        .slice(0, 5)
        .map((entry) => entry.slice(0, 240))
    : [];

/** Reads a checked page's report, trusting none of it; null when it is not one. */
export function parsePageReport(data: unknown, source: string): PageReport | null {
  if (typeof data !== 'object' || data === null) return null;
  const m = data as Record<string, unknown>;
  if (m.source !== source || m.type !== 'check') return null;
  const network = texts(m.network);
  if (network.length > 0) return { ok: false, reason: 'network', detail: network[0] ?? '' };
  if (m.unreadable === true) {
    return { ok: false, reason: 'unreadable', detail: 'Its picture cannot be read (WebGPU).' };
  }
  const number = (value: unknown, max: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(0, value)) : null;
  const whole = (value: unknown, max: number) => Math.round(number(value, max) ?? 0);
  const share = (value: unknown) => {
    const n = number(value, 1);
    return n === null ? null : Number(n.toFixed(4));
  };
  return {
    ok: true,
    measure: {
      errors: whole(m.errors, 1_000_000),
      warnings: whole(m.warnings, 1_000_000),
      messages: texts(m.messages),
      colours: typeof m.colours === 'number' ? whole(m.colours, 4096) : null,
      moved: share(m.moved),
      control: m.control === 'buttons' || m.control === 'slider' ? m.control : null,
      day: share(m.day),
      night: share(m.night),
      changed: share(m.changed),
      fps: whole(m.fps, 1000),
    },
  };
}
