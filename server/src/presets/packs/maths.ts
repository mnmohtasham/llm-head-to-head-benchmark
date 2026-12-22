import { ask, type AskProblem } from './ask';

/** The maths pack: 20 problems with one exact answer, computed here by trying every case. */
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const count = (n: number, holds: (i: number) => boolean) => upTo(n).filter(holds).length;
const first = (holds: (i: number) => boolean) => {
  let n = 1;
  while (!holds(n)) n += 1;
  return n;
};
const powerMod = (base: number, exponent: number, mod: number) =>
  upTo(exponent).reduce((value) => (value * base) % mod, 1);
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
/** p + q of a fraction in lowest terms. */
const parts = (p: number, q: number) => (p + q) / gcd(p, q);

function digitCount(): number {
  let found = 0;
  const go = (left: number, sum: number) => {
    if (left === 0) {
      if (sum === 0) found += 1;
      return;
    }
    for (const d of [1, 2, 3, 4, 5, 6, 8, 9]) if (d <= sum) go(left - 1, sum - d);
  };
  go(6, 14);
  return found;
}

function paths(): number {
  const ways = (x: number, y: number): number =>
    x < 0 || y < 0 || (x === 4 && y === 3)
      ? 0
      : x === 0 && y === 0
        ? 1
        : ways(x - 1, y) + ways(x, y - 1);
  return ways(7, 5);
}

function words(): number {
  const seen = new Set<string>();
  const go = (word: string, left: string) => {
    if (!left) seen.add(word);
    for (let i = 0; i < left.length; i += 1) {
      if (left[i] === 'A' && word.endsWith('A')) continue;
      go(word + left[i], left.slice(0, i) + left.slice(i + 1));
    }
  };
  go('', 'BANANAS');
  return seen.size;
}

function maxOfDice(): number {
  let sum = 0;
  for (const a of upTo(6))
    for (const b of upTo(6)) for (const c of upTo(6)) sum += Math.max(a, b, c);
  return parts(sum, 216);
}

function lastStanding(people: number, every: number): number {
  const circle = upTo(people);
  let at = 0;
  while (circle.length > 1) {
    at = (at + every - 1) % circle.length;
    circle.splice(at, 1);
  }
  return circle[0] ?? 0;
}

function factorials(): number {
  let term = 1;
  let sum = 0;
  for (const i of upTo(100)) {
    term = (term * i) % 77;
    sum += term;
  }
  return sum % 77;
}

const trailing = (n: number, prime: number): number =>
  n === 0 ? 0 : Math.floor(n / prime) + trailing(Math.floor(n / prime), prime);
const sparse = count(
  4095,
  (set) => (set & (set >> 1)) === 0 && set.toString(2).split('1').length > 3,
);

export const MATHS: readonly AskProblem[] = [
  [
    'pens',
    'Four pens and three notebooks cost 17.70 euros. Two pens and five notebooks cost 18.30 euros. How many cents does one pen cost?',
    240,
  ],
  [
    'taps',
    'Tap A fills an empty tank in 12 hours and tap B in 15 hours. A drain empties a full tank in 20 hours. Both taps are opened on an empty tank with the drain closed. After 3 hours the drain is opened too. How many hours after the taps were opened is the tank full?',
    8.5,
  ],
  [
    'remainders',
    'What is the smallest positive whole number that leaves remainder 3 when divided by 7, remainder 5 when divided by 11, and remainder 8 when divided by 13?',
    first((n) => n % 7 === 3 && n % 11 === 5 && n % 13 === 8),
  ],
  [
    'two-of-three',
    'How many whole numbers from 1 to 2000 are divisible by exactly two of the numbers 4, 6 and 10?',
    count(2000, (n) => [4, 6, 10].filter((d) => n % d === 0).length === 2),
  ],
  [
    'twenty-divisors',
    'What is the smallest positive whole number with exactly 20 positive divisors?',
    first((n) => count(n, (d) => n % d === 0) === 20),
  ],
  ['power-sum', 'Two numbers a and b satisfy a + b = 5 and ab = 3. What is a^5 + b^5?', 1475],
  [
    'three-balls',
    'A bag holds 5 red, 4 blue and 3 green balls. Three are drawn at once. The probability that all three have different colours is p/q in lowest terms. What is p + q?',
    parts(5 * 4 * 3, 220),
  ],
  [
    'inradius',
    'A triangle has sides 17, 25 and 28. What is the radius of the circle inscribed in it?',
    6,
  ],
  [
    'fold',
    'A sheet of paper is a 9 by 12 rectangle. It is folded once so that two opposite corners meet. How long is the crease?',
    11.25,
  ],
  [
    'digits',
    'How many 6-digit numbers have digits that add up to 14 and contain neither the digit 0 nor the digit 7?',
    digitCount(),
  ],
  [
    'paths',
    'A path on a grid goes from (0, 0) to (7, 5) in steps of one unit right or one unit up. How many such paths do not pass through the point (4, 3)?',
    paths(),
  ],
  [
    'bananas',
    'In how many different ways can the letters of BANANAS be arranged so that no two A’s are next to each other?',
    words(),
  ],
  ['square-divisors', 'How many positive divisors of 12! (12 factorial) are perfect squares?', 36],
  [
    'last-digits',
    'What is the remainder when 7^2026 + 3^2026 is divided by 1000?',
    (powerMod(7, 2026, 1000) + powerMod(3, 2026, 1000)) % 1000,
  ],
  [
    'max-dice',
    'Three fair six-sided dice are rolled. The expected value of the highest number shown is p/q in lowest terms. What is p + q?',
    maxOfDice(),
  ],
  [
    'divides',
    'What is the sum of all positive whole numbers n, other than 4, for which n - 4 divides n^2 + 3n + 40?',
    upTo(200)
      .filter((n) => n !== 4 && (n * n + 3 * n + 40) % (n - 4) === 0)
      .reduce((a, b) => a + b, 0),
  ],
  [
    'base-twelve',
    '500! (500 factorial) is written in base 12. With how many zeros does it end?',
    Math.min(Math.floor(trailing(500, 2) / 2), trailing(500, 3)),
  ],
  [
    'factorial-sum',
    'What is the remainder when 1! + 2! + 3! + ... + 100! is divided by 77?',
    factorials(),
  ],
  [
    'sparse-sets',
    'How many subsets of {1, 2, ..., 12} have at least 3 elements and contain no two consecutive whole numbers?',
    sparse,
  ],
  [
    'circle',
    '57 people stand in a circle, numbered 1 to 57 in order. Counting starts at person 1, and every 4th person still in the circle leaves (person 4 leaves first, then person 8), going round until one is left. What is the number of the last person?',
    lastStanding(57, 4),
  ],
].map(([name, question, answer]) =>
  ask(
    'maths',
    String(name),
    String(question),
    answer as number,
    'the number only, as a whole number or a decimal',
  ),
);
