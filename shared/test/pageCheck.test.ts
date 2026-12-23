import { describe, expect, it } from 'vitest';
import { labelVotes, tallyVotes } from '../src/blind';
import {
  PAGE_CHECK_SHIM,
  PREVIEW_SHIM,
  PREVIEW_SOURCE,
  previewDocument,
  scanJs,
} from '../src/index';
import { hasPageCheck, judgePage, parsePageReport, type PageMeasure } from '../src/pageCheck';
import type { SessionView } from '../src/session';

const GOOD: PageMeasure = {
  errors: 0,
  warnings: 0,
  messages: [],
  colours: 120,
  moved: 0.2,
  control: 'buttons',
  day: 0.6,
  night: 0.1,
  changed: 0.9,
  fps: 60,
};
const DAY_NIGHT = 'island-day-night';
const levels = (measure: Partial<PageMeasure>, preset = DAY_NIGHT) =>
  Object.fromEntries(
    judgePage({ ...GOOD, ...measure }, preset).checks.map((check) => [check.id, check.level]),
  );
const score = (measure: Partial<PageMeasure>, preset = DAY_NIGHT) =>
  judgePage({ ...GOOD, ...measure }, preset).score;

describe('the page check', () => {
  it('gives a page that does everything 100', () => {
    expect(score({})).toBe(100);
    expect(score({ fps: 2 })).toBe(100);
  });

  it('takes a quarter for each thing that fails and half of that for a flaw', () => {
    expect(score({ errors: 3, messages: ['x is not defined'] })).toBe(75);
    expect(score({ warnings: 1 })).toBe(88);
    expect(score({ moved: 0 })).toBe(75);
    expect(levels({ control: null, day: null, night: null, changed: null }).modes).toBe('fail');
    // The picture changes, but night is as bright as day.
    expect(levels({ day: 0.5, night: 0.48, changed: 0.3 }).modes).toBe('warn');
    expect(levels({ day: 0.5, night: 0.5, changed: 0 }).modes).toBe('fail');
  });

  it('asks for the two buttons only where the prompt does', () => {
    expect(levels({ control: 'slider' }).modes).toBe('warn');
    expect(levels({ control: 'slider' }, 'island-medium').modes).toBe('pass');
  });

  it('gives nothing to a page that shows nothing, however quiet it is', () => {
    const empty = { moved: null, control: null, day: null, night: null, changed: null } as const;
    expect(score({ ...empty, colours: null })).toBe(0);
    expect(score({ ...empty, colours: 1, warnings: 2 })).toBe(0);
  });

  it('shows a shader error with its cause, on one line', () => {
    const message =
      'THREE.WebGLProgram: Shader Error 0\n\nFRAGMENT\n\nERROR: 0:203: undeclared fogF\n 198: x';
    const [runs] = judgePage({ ...GOOD, errors: 1, messages: [message] }, DAY_NIGHT).checks;
    expect(runs?.detail).toBe(
      '1 error: THREE.WebGLProgram: Shader Error 0 ERROR: 0:203: undeclared fogF',
    );
  });

  it('is for the island prompts only', () => {
    expect(hasPageCheck('island-large')).toBe(true);
    expect(hasPageCheck('code')).toBe(false);
  });

  it('trusts nothing in a report', () => {
    const report = (data: object) =>
      parsePageReport({ source: PREVIEW_SOURCE, type: 'check', ...data }, PREVIEW_SOURCE);
    expect(report({ ...GOOD, network: [] })).toEqual({ ok: true, measure: GOOD });
    expect(report({ errors: -5, day: 7, moved: 'x', colours: NaN, control: 'magic' })).toEqual({
      ok: true,
      measure: expect.objectContaining({
        errors: 0,
        day: 1,
        moved: null,
        control: null,
        colours: 0,
      }),
    });
    expect(parsePageReport({ source: 'x', type: 'check' }, PREVIEW_SOURCE)).toBeNull();
    expect(parsePageReport('check', PREVIEW_SOURCE)).toBeNull();
    // A CDN out of reach is no verdict on the page.
    expect(report({ ...GOOD, network: ['Could not reach unpkg.com'] })).toMatchObject({
      ok: false,
      reason: 'network',
    });
    expect(report({ ...GOOD, unreadable: true })).toMatchObject({ reason: 'unreadable' });
  });

  it('goes into a page only when asked, on one line, as valid JavaScript', () => {
    expect(PAGE_CHECK_SHIM).not.toContain('\n');
    expect(scanJs(PAGE_CHECK_SHIM).unbalanced).toBeNull();
    expect(() => new Function(PAGE_CHECK_SHIM)).not.toThrow();
    expect(PREVIEW_SHIM).not.toContain('preserveDrawingBuffer');
    expect(previewDocument('<p>x</p>')).not.toContain(PAGE_CHECK_SHIM);
    expect(previewDocument('<p>x</p>', true)).toContain(PAGE_CHECK_SHIM);
  });
});

describe('blind votes on pages', () => {
  it('are counted apart from votes on text', () => {
    const vote = { round: 0, left: 'a', right: 'b', choice: 'left', at: '' } as const;
    const session = {
      provenance: ['a', 'b'].map((machineId) => ({
        machineId,
        statusBefore: { activeModel: machineId, quant: null },
      })),
      votes: [vote, { ...vote, round: 1, pages: true }],
    } as unknown as SessionView;
    expect(tallyVotes(labelVotes(session))).toEqual([
      { a: 'a', b: 'b', winsA: 1, winsB: 0, ties: 0, pages: true },
      { a: 'a', b: 'b', winsA: 1, winsB: 0, ties: 0, pages: false },
    ]);
  });
});
