/**
 * Rules a program can check in a reply, for the instructions pack: each says something about the
 * text itself (how many words, lines or bullets, what it must or must not hold), never about how
 * good it is. The idea is IFEval's (Zhou et al., 2023); the rules and prompts are this project's.
 */
export type Rule =
  /** Words in the whole reply, both ends included. */
  | { rule: 'words'; min?: number; max?: number }
  /** Lines that are not empty. */
  | { rule: 'lines'; count: number }
  /** Blocks of text with an empty line between them. */
  | { rule: 'paragraphs'; count: number }
  /** Lines that start with "- " or "* ". */
  | { rule: 'bullets'; count: number }
  /** Lines that start with "1.", "2." and so on, in order from 1. */
  | { rule: 'numbered'; count: number }
  /** A word or phrase, whatever its capitals, an exact number of times or at least so often. */
  | { rule: 'includes'; text: string; times?: number; atLeast?: number }
  /** Words that may not appear, whatever their capitals. */
  | { rule: 'excludes'; words: readonly string[] }
  /** Characters that may not appear, whatever their capitals. */
  | { rule: 'without'; characters: string }
  | { rule: 'startsWith'; text: string }
  | { rule: 'endsWith'; text: string }
  | { rule: 'lowercase' }
  | { rule: 'uppercase' }
  /** Words on every line that is not empty. */
  | { rule: 'lineWords'; count: number }
  /** Every line that is not empty ends with this. */
  | { rule: 'lineEnds'; text: string }
  /** The first letters of the lines, read down, spell this. */
  | { rule: 'acrostic'; word: string }
  /** The lines are in alphabetical order. */
  | { rule: 'sorted'; direction: 'asc' | 'desc' }
  /** No word (of four letters or more) is used twice. */
  | { rule: 'noRepeats' }
  /** Placeholders in square brackets, such as [name]. */
  | { rule: 'placeholders'; count: number }
  /** The whole reply is one JSON value with exactly these keys, in this order. */
  | { rule: 'json'; keys: readonly string[]; checks?: readonly JsonCheck[] };

/** What one key of a JSON reply must hold. */
export type JsonCheck =
  | { key: string; type: 'string' | 'number' | 'integer' | 'boolean' | 'null' }
  | { key: string; type: 'array'; length: number; of: 'string' | 'number' | 'integer' }
  | { key: string; type: 'equals'; value: string | number | boolean };

const wordsOf = (text: string): string[] =>
  text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
const linesOf = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '');
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** How often a word or phrase appears on its own, not inside a longer word. */
const timesOf = (text: string, phrase: string): number =>
  text.match(new RegExp(`(?<![\\p{L}\\p{N}])${escaped(phrase)}(?![\\p{L}\\p{N}])`, 'giu'))
    ?.length ?? 0;
const many = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;

function jsonProblem(text: string, rule: Extract<Rule, { rule: 'json' }>): string | null {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return 'the reply is not JSON on its own';
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    return 'the reply is not one JSON object';
  }
  const object = value as Record<string, unknown>;
  const keys = Object.keys(object);
  if (keys.join('\n') !== rule.keys.join('\n')) {
    return `the keys are ${keys.join(', ') || 'missing'}, not ${rule.keys.join(', ')}`;
  }
  const fits = (item: unknown, type: string) =>
    type === 'integer'
      ? Number.isInteger(item)
      : type === 'null'
        ? item === null
        : typeof item === type;
  for (const check of rule.checks ?? []) {
    const item = object[check.key];
    if (check.type === 'equals') {
      if (item !== check.value) return `"${check.key}" is not ${JSON.stringify(check.value)}`;
    } else if (check.type === 'array') {
      if (!Array.isArray(item) || item.length !== check.length) {
        return `"${check.key}" is not a list of ${check.length}`;
      }
      if (!item.every((entry) => fits(entry, check.of))) {
        return `"${check.key}" holds something that is not ${check.of === 'integer' ? 'a whole number' : `a ${check.of}`}`;
      }
    } else if (!fits(item, check.type)) {
      return `"${check.key}" is not ${check.type === 'null' ? 'null' : `a ${check.type}`}`;
    }
  }
  return null;
}

/** What is wrong with a reply by one rule, in a few words, or null when it follows it. */
export function ruleProblem(reply: string, rule: Rule): string | null {
  const text = reply.trim();
  const lines = linesOf(text);
  switch (rule.rule) {
    case 'words': {
      const n = wordsOf(text).length;
      if (rule.min !== undefined && n < rule.min) return `${many(n, 'word')}, under ${rule.min}`;
      if (rule.max !== undefined && n > rule.max) return `${many(n, 'word')}, over ${rule.max}`;
      return null;
    }
    case 'lines':
      return lines.length === rule.count
        ? null
        : `${many(lines.length, 'line')}, not ${rule.count}`;
    case 'paragraphs': {
      const n = text.split(/\r?\n\s*\r?\n/).filter((block) => block.trim() !== '').length;
      return n === rule.count ? null : `${many(n, 'paragraph')}, not ${rule.count}`;
    }
    case 'bullets': {
      const n = lines.filter((line) => /^[-*•]\s+\S/.test(line)).length;
      return n === rule.count ? null : `${many(n, 'bullet')}, not ${rule.count}`;
    }
    case 'numbered': {
      const found = lines
        .map((line) => /^(\d+)[.)]\s+\S/.exec(line)?.[1])
        .filter((n): n is string => n !== undefined)
        .map(Number);
      return found.length === rule.count && found.every((n, i) => n === i + 1)
        ? null
        : `${many(found.length, 'numbered line')}, not 1 to ${rule.count}`;
    }
    case 'includes': {
      const n = timesOf(text, rule.text);
      if (rule.times !== undefined) {
        return n === rule.times ? null : `"${rule.text}" ${many(n, 'time')}, not ${rule.times}`;
      }
      const least = rule.atLeast ?? 1;
      return n >= least ? null : `"${rule.text}" ${many(n, 'time')}, under ${least}`;
    }
    case 'excludes': {
      const used = rule.words.filter((word) => timesOf(text, word) > 0);
      return used.length === 0 ? null : `it uses ${used.map((word) => `"${word}"`).join(' and ')}`;
    }
    case 'without': {
      const lower = text.toLowerCase();
      const used = [...rule.characters.toLowerCase()].filter((c) => lower.includes(c));
      return used.length === 0 ? null : `it uses ${used.map((c) => `"${c}"`).join(' and ')}`;
    }
    case 'startsWith':
      return text.startsWith(rule.text) ? null : `it does not start with "${rule.text}"`;
    case 'endsWith':
      return text.endsWith(rule.text) ? null : `it does not end with "${rule.text}"`;
    case 'lowercase':
      return text === text.toLowerCase() ? null : 'it has capital letters';
    case 'uppercase':
      return text === text.toUpperCase() ? null : 'it has small letters';
    case 'lineWords': {
      const off = lines.find((line) => wordsOf(line).length !== rule.count);
      return off === undefined
        ? null
        : `a line has ${many(wordsOf(off).length, 'word')}, not ${rule.count}`;
    }
    case 'lineEnds':
      return lines.every((line) => line.endsWith(rule.text))
        ? null
        : `a line does not end with "${rule.text}"`;
    case 'acrostic': {
      const spelt = lines.map((line) => /\p{L}/u.exec(line)?.[0]?.toUpperCase() ?? '?').join('');
      return spelt === rule.word.toUpperCase() ? null : `the lines spell ${spelt || 'nothing'}`;
    }
    case 'sorted': {
      const keys = lines.map((line) =>
        line
          .replace(/^(?:[-*•]|\d+[.)])\s+/, '')
          .toLowerCase()
          .trim(),
      );
      const right = keys.every((key, i) => {
        const before = keys[i - 1];
        if (before === undefined) return true;
        return rule.direction === 'asc' ? before <= key : before >= key;
      });
      return right ? null : 'the lines are out of order';
    }
    case 'noRepeats': {
      const seen = new Set<string>();
      for (const word of wordsOf(text.toLowerCase())) {
        if (word.length < 4) continue;
        if (seen.has(word)) return `"${word}" is used twice`;
        seen.add(word);
      }
      return null;
    }
    case 'placeholders': {
      const n = text.match(/\[[^[\]\n]+\]/g)?.length ?? 0;
      return n === rule.count ? null : `${many(n, 'placeholder')}, not ${rule.count}`;
    }
    case 'json':
      return jsonProblem(text, rule);
  }
}

/** Every rule a reply breaks, in words; empty when it follows them all. */
export function brokenRules(reply: string, rules: readonly Rule[]): string[] {
  if (reply.trim() === '') return ['the reply is empty'];
  return rules.map((rule) => ruleProblem(reply, rule)).filter((p): p is string => p !== null);
}
