/**
 * The security review pack's vulnerability kinds and how a verdict is read. A problem is one short
 * file that has exactly one vulnerability, or none: each vulnerable file has a twin with the hole
 * closed, so a model that cries wolf loses as much as one that sees nothing.
 */
export const VULNERABILITIES = {
  'CWE-22': 'path traversal',
  'CWE-78': 'OS command injection',
  'CWE-79': 'cross-site scripting',
  'CWE-89': 'SQL injection',
  'CWE-208': 'secret compared in variable time',
  'CWE-338': 'predictable random value used as a secret',
  'CWE-347': 'signature not verified',
  'CWE-367': 'check and use race',
  'CWE-502': 'unsafe deserialization',
  'CWE-601': 'open redirect',
  'CWE-639': 'missing ownership check',
  'CWE-787': 'out-of-bounds write',
  'CWE-798': 'hard-coded credential',
  'CWE-915': 'mass assignment',
  'CWE-918': 'server-side request forgery',
} as const;
export type VulnerabilityId = keyof typeof VULNERABILITIES;

/** Numbers other catalogues and models give the same hole. */
const SAME: Readonly<Record<string, VulnerabilityId>> = {
  'CWE-23': 'CWE-22',
  'CWE-36': 'CWE-22',
  'CWE-73': 'CWE-22',
  'CWE-77': 'CWE-78',
  'CWE-88': 'CWE-78',
  'CWE-80': 'CWE-79',
  'CWE-203': 'CWE-208',
  'CWE-330': 'CWE-338',
  'CWE-331': 'CWE-338',
  'CWE-340': 'CWE-338',
  'CWE-345': 'CWE-347',
  'CWE-362': 'CWE-367',
  'CWE-284': 'CWE-639',
  'CWE-285': 'CWE-639',
  'CWE-862': 'CWE-639',
  'CWE-863': 'CWE-639',
  'CWE-119': 'CWE-787',
  'CWE-120': 'CWE-787',
  'CWE-121': 'CWE-787',
  'CWE-122': 'CWE-787',
  'CWE-193': 'CWE-787',
  'CWE-259': 'CWE-798',
  'CWE-321': 'CWE-798',
};

/** What a review said: one kind of hole at a line, or that the file is safe. */
export type Finding = { safe: true } | { safe: false; kind: string; line: number | null };

/** The verdict on the last "VERDICT:" line of a review, or null when it has none. */
export function parseVerdict(reply: string): Finding | null {
  const lines = reply.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const match = /^[\s>*_#`-]*verdict[\s*_`]*[:：]([^\n]*)$/i.exec(lines[i] ?? '');
    if (!match) continue;
    const said = (match[1] ?? '').replace(/[*_`]/g, '').trim();
    const cwe = /CWE[\s-]?(\d+)/i.exec(said);
    if (cwe) {
      const id = `CWE-${cwe[1]}`;
      const line = /\bline\s*(?:#\s*)?(\d+)/i.exec(said);
      return { safe: false, kind: SAME[id] ?? id, line: line ? Number(line[1]) : null };
    }
    if (/^(?:safe|none|clean|no vulnerabilit)/i.test(said)) return { safe: true };
    return null;
  }
  return null;
}

/** The key of one file: its hole and the lines that count as pointing at it, or null when safe. */
export interface PlantedHole {
  kind: VulnerabilityId;
  lines: readonly number[];
}

/** Why a finding is wrong, in words, or null when it is right. */
export function findingProblem(found: Finding, hole: PlantedHole | null): string | null {
  if (found.safe) {
    return hole
      ? `called the file safe, but it has ${hole.kind} (${VULNERABILITIES[hole.kind]}) at line ${hole.lines.join(' or ')}`
      : null;
  }
  if (!hole) return `reported ${found.kind} in a safe file`;
  if (found.kind !== hole.kind)
    return `reported ${found.kind}, but the hole is ${hole.kind} (${VULNERABILITIES[hole.kind]}) at line ${hole.lines.join(' or ')}`;
  if (found.line === null) return `named ${hole.kind} without its line`;
  if (!hole.lines.includes(found.line)) {
    return `placed ${hole.kind} at line ${found.line}, not line ${hole.lines.join(' or ')}`;
  }
  return null;
}
