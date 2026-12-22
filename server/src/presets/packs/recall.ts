import { firstWords } from '@duel/shared';
import { ON_LIBERTY } from '../on-liberty';
import { seededRandom, type Random } from './random';

/**
 * The long recall pack: about 6,000 tokens of Mill's On Liberty with two dozen archive notes put
 * between its sentences, and a question only the notes answer. The notes look alike on purpose,
 * so finding one that is close is not enough. Each problem starts at another place in the book, so
 * a prompt cache has nothing to reuse from the one before. A quantized KV cache and a context that
 * is cut short both show here first.
 */
export interface RecallProblem {
  id: string;
  kind: 'lookup' | 'chain' | 'latest' | 'count';
  prompt: string;
  expected: string;
}

const WORDS = 4900;
const CITIES = ['Lisbon', 'Turku', 'Quito', 'Osaka', 'Perth', 'Accra', 'Tallinn', 'Bergen'];
const COLOURS = ['red', 'green', 'blue', 'grey', 'brown', 'white'];
const KEEPERS = [
  'Ines Moreau',
  'Tomas Lind',
  'Priya Nair',
  'Owen Clarke',
  'Mei Tanaka',
  'Sofia Rossi',
  'Jonas Weber',
  'Leila Haddad',
];
const OFFICES = ['north', 'south', 'east', 'west', 'harbour', 'garden', 'tower', 'bridge'];

interface Made {
  kind: RecallProblem['kind'];
  notes: string[];
  question: string;
  expected: string;
  format: string;
}

/** Different whole numbers. */
function numbers(r: Random, count: number, low: number, high: number): number[] {
  const found = new Set<number>();
  while (found.size < count) found.add(r.int(low, high));
  return [...found];
}

const note = (text: string) => `Archive note: ${text}`;

/** One note among many of the same form. */
function lookup(r: Random): Made {
  const cities = r.shuffle(CITIES).slice(0, 6);
  const colours = r.shuffle(COLOURS).slice(0, 4);
  const rooms = numbers(r, 24, 100, 999);
  const entries = cities.flatMap((city, c) =>
    colours.map((colour, k) => ({ city, colour, room: rooms[c * 4 + k] as number })),
  );
  const asked = r.pick(entries);
  return {
    kind: 'lookup',
    notes: r
      .shuffle(entries)
      .map((e) => note(`the ${e.colour} ledger of ${e.city} is kept in room ${e.room}.`)),
    question: `In which room is the ${asked.colour} ledger of ${asked.city} kept?`,
    expected: String(asked.room),
    format: 'the room number',
  };
}

/** Three notes that have to be joined: the papers' keeper, the keeper's office, its extension. */
function chain(r: Random): Made {
  const cities = r.shuffle(CITIES);
  const keepers = r.shuffle(KEEPERS);
  const offices = r.shuffle(OFFICES);
  const lines = numbers(r, 8, 1000, 9999);
  const asked = r.int(0, 7);
  return {
    kind: 'chain',
    notes: r.shuffle([
      ...cities.map((city, i) => note(`the ${city} papers are in the care of ${keepers[i]}.`)),
      ...keepers.map((keeper, i) => note(`${keeper} works in the ${offices[i]} office.`)),
      ...offices.map((office, i) => note(`the ${office} office answers on extension ${lines[i]}.`)),
    ]),
    question: `Which extension reaches the office of the person who cares for the ${cities[asked]} papers?`,
    expected: String(lines[asked]),
    format: 'the extension',
  };
}

/** Shelves that later notes change, by a move or by two seals changing places. */
function latest(r: Random): Made {
  const cities = r.shuffle(CITIES).slice(0, 6);
  const values = numbers(r, 24, 100, 999);
  const shelf = cities.map((_, c) => values[c] as number);
  const notes = r
    .shuffle(cities.map((_, c) => c))
    .map((c) => note(`the ${cities[c]} seal is on shelf ${shelf[c]}.`));
  for (let i = 6; i < 24; i += 1) {
    if (i % 3 === 2) {
      const [a, b] = r.shuffle(cities.map((_, c) => c)) as [number, number];
      [shelf[a], shelf[b]] = [shelf[b] as number, shelf[a] as number];
      notes.push(note(`the ${cities[a]} seal and the ${cities[b]} seal have changed places.`));
    } else {
      const c = r.int(0, 5);
      shelf[c] = values[i] as number;
      notes.push(note(`the ${cities[c]} seal has been moved to shelf ${shelf[c]}.`));
    }
  }
  const asked = r.int(0, 5);
  return {
    kind: 'latest',
    notes,
    question: `The notes are in the order they were written. On which shelf is the ${cities[asked]} seal after the last of them?`,
    expected: String(shelf[asked]),
    format: 'the shelf number',
  };
}

/** How many notes say one thing. */
function countNotes(r: Random): Made {
  const cities = r.shuffle(CITIES).slice(0, 3);
  const asked = r.int(6, 12);
  const crates = numbers(r, 24, 10, 99);
  const places = crates.map((_, i) =>
    i < asked ? cities[0] : i % 2 === 0 ? cities[1] : cities[2],
  );
  return {
    kind: 'count',
    notes: r.shuffle(crates.map((crate, i) => note(`crate ${crate} was sent to ${places[i]}.`))),
    question: `How many crates were sent to ${cities[0]}?`,
    expected: String(asked),
    format: 'the number of crates',
  };
}

const KINDS = [lookup, chain, latest, countNotes] as const;
const SENTENCES = ON_LIBERTY.split(/(?<=[.!?]["')\]”’]?)\s+/);

/** The book from its `start`-th sentence on, for `WORDS` words, as sentences. */
function passage(start: number): string[] {
  const text = firstWords(SENTENCES.slice(start).join(' '), WORDS);
  return text.split(/(?<=[.!?]["')\]”’]?)\s+/);
}

export const RECALL: readonly RecallProblem[] = Array.from({ length: 20 }, (_, i) => {
  const r = seededRandom(28_900 + i);
  const made = (KINDS[i % KINDS.length] as (typeof KINDS)[number])(r);
  // Far enough apart that no two problems open alike, and early enough to leave a whole passage.
  const sentences = passage(3 + i * 9);
  // The notes keep their order and spread over the whole passage.
  const span = sentences.length / made.notes.length;
  made.notes.forEach((text, n) => {
    const at = Math.min(
      sentences.length - 1,
      Math.floor(span * n + r.int(0, Math.floor(span) - 1)),
    );
    sentences[at] = `${sentences[at]} ${text}`;
  });
  return {
    id: `recall/${made.kind}-${Math.floor(i / KINDS.length) + 1}`,
    kind: made.kind,
    prompt: [
      sentences.join(' '),
      '',
      'Sentences that begin with "Archive note:" are spread through the text above. Answer from them alone.',
      made.question,
      '',
      `End with one line that says ANSWER: followed by ${made.format}.`,
    ].join('\n'),
    expected: made.expected,
  };
});
