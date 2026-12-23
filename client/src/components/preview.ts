import type { CheckLevel } from '@duel/shared';

export const LEVEL_LABEL: Record<CheckLevel, string> = {
  pass: 'Pass',
  warn: 'Check',
  fail: 'Fail',
};

/** Where the page a run wrote is served, to run in a sandboxed frame. */
export const previewUrl = (sessionId: string, runId: string) =>
  `/api/sessions/${encodeURIComponent(sessionId)}/preview/${encodeURIComponent(runId)}`;
