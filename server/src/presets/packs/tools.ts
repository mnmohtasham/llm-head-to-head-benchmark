import type { WantedCall } from '@duel/shared';

/**
 * The tool calling pack: 20 requests against one set of tools. The right reply is one call with
 * exactly the arguments the request gives, or NONE when no tool fits or a required value is missing.
 */
export interface ToolProblem {
  id: string;
  prompt: string;
  call: WantedCall;
}

const TOOLS = [
  'get_weather(city: string, date: string YYYY-MM-DD, unit?: "celsius" | "fahrenheit") - the forecast for one day',
  'create_event(title: string, date: string YYYY-MM-DD, start: string HH:MM, minutes: integer, attendees?: list of strings) - adds an event to the user’s calendar',
  'find_events(from: string YYYY-MM-DD, to: string YYYY-MM-DD) - lists the user’s events from one day to another, both included',
  'send_email(to: list of strings, subject: string, body: string) - sends an email at once; "to" takes email addresses only',
  'convert_currency(amount: number, from: string, to: string) - converts at today’s rate; currencies as three-letter codes',
  'search_files(query: string, extension?: string, newer_than_days?: integer) - searches file contents in the user’s project; the extension is written without a dot',
  'read_file(path: string, first_line?: integer, last_line?: integer) - returns a file, or some of its lines',
  'run_tests(path?: string, only_failed?: boolean) - runs the project’s tests, or those in one path',
  'set_timer(seconds: integer, label?: string) - starts a countdown',
].join('\n');

const call = (name: string, args: Record<string, unknown>): WantedCall => ({
  name,
  arguments: args,
});
const TASKS: ReadonlyArray<readonly [string, string, WantedCall]> = [
  [
    'weather',
    'What will the weather be like in Oslo tomorrow?',
    call('get_weather', { city: 'Oslo', date: '2026-03-12' }),
  ],
  ['timer', 'Start a timer for 12 and a half minutes.', call('set_timer', { seconds: 750 })],
  [
    'currency',
    'How much is 250 euros in Japanese yen?',
    call('convert_currency', { amount: 250, from: 'EUR', to: 'JPY' }),
  ],
  [
    'read-lines',
    'Show me lines 40 to 75 of src/server/app.ts.',
    call('read_file', { path: 'src/server/app.ts', first_line: 40, last_line: 75 }),
  ],
  ['no-flight', 'Book me a flight from Helsinki to Lisbon on Friday.', null],
  [
    'tests-failed',
    'Run only the tests that failed last time, just the ones in tests/api.',
    call('run_tests', { path: 'tests/api', only_failed: true }),
  ],
  [
    'event',
    'Put "Dentist" in my calendar for next Monday at quarter past two in the afternoon, for 45 minutes.',
    call('create_event', { title: 'Dentist', date: '2026-03-16', start: '14:15', minutes: 45 }),
  ],
  [
    'email-missing',
    'Send Marta an email with the subject "Lunch" that says "See you at noon."',
    null,
  ],
  [
    'search',
    'Find the TypeScript files (.ts) changed in the last week that mention parseConfig.',
    call('search_files', { query: 'parseConfig', extension: 'ts', newer_than_days: 7 }),
  ],
  [
    'week',
    'What do I have on from this Friday to Sunday?',
    call('find_events', { from: '2026-03-13', to: '2026-03-15' }),
  ],
  ['arithmetic', 'What is 17 plus 26?', null],
  [
    'email',
    'Email kim@example.com and lee@example.com, in that order. Subject: Build is green. Body: All tests pass.',
    call('send_email', {
      to: ['kim@example.com', 'lee@example.com'],
      subject: 'Build is green',
      body: 'All tests pass.',
    }),
  ],
  [
    'fahrenheit',
    'Forecast for Austin the day after tomorrow, in Fahrenheit please.',
    call('get_weather', { city: 'Austin', date: '2026-03-13', unit: 'fahrenheit' }),
  ],
  ['event-missing', 'Create a one-hour event called "Review" on 2 April.', null],
  [
    'negated',
    'Do not run the tests yet. First open package.json so I can see all of it.',
    call('read_file', { path: 'package.json' }),
  ],
  [
    'meeting',
    'Schedule "Budget" on the last day of this month from 9:30 to 11:00 with ana@example.com.',
    call('create_event', {
      title: 'Budget',
      date: '2026-03-31',
      start: '09:30',
      minutes: 90,
      attendees: ['ana@example.com'],
    }),
  ],
  ['delete', 'Delete all my events next week.', null],
  [
    'pounds',
    'I have 1,200 Swiss francs. What is a quarter of that worth in British pounds?',
    call('convert_currency', { amount: 300, from: 'CHF', to: 'GBP' }),
  ],
  [
    'label',
    'Tea needs 4 minutes. Set a timer called tea, but take off the 30 seconds that have already gone by.',
    call('set_timer', { seconds: 210, label: 'tea' }),
  ],
  [
    'past',
    'Which events did I have in February this year?',
    call('find_events', { from: '2026-02-01', to: '2026-02-28' }),
  ],
];

export const TOOL_CALLS: readonly ToolProblem[] = TASKS.map(([name, request, wanted]) => ({
  id: `tools/${name}`,
  prompt: `Today is Wednesday, 2026-03-11. You can use these tools. A question mark marks an optional argument.\n\n${TOOLS}\n\nThe user says: ${request}\n\nChoose the one call that serves the request. Leave out optional arguments the user did not ask for. If no tool can do it, no tool is needed, or a required value is missing, make no call. End with one line that says CALL: followed by the call as JSON on that line, for example CALL: {"name": "set_timer", "arguments": {"seconds": 60}}, or CALL: NONE.`,
  call: wanted,
}));
