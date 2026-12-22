import type { Rule } from '@duel/shared';

/**
 * The instructions pack: 30 small writing tasks, each with several rules a program can check. A
 * reply passes only when it follows every one. The tasks are this project's own. `reference` is a
 * reply that passes: a test runs it through the rules, which proves they can be met together.
 */
export interface InstructionProblem {
  id: string;
  prompt: string;
  rules: readonly Rule[];
  reference: string;
}

const TASKS: ReadonlyArray<Omit<InstructionProblem, 'id'> & { name: string }> = [
  {
    name: 'kettle',
    prompt:
      'Describe how a kettle boils water. Write exactly 3 paragraphs separated by one empty line, between 60 and 110 words in total, and do not use the words "hot" or "heat". Reply with the text only.',
    rules: [
      { rule: 'paragraphs', count: 3 },
      { rule: 'words', min: 60, max: 110 },
      { rule: 'excludes', words: ['hot', 'heat'] },
    ],
    reference:
      'A kettle is filled with cold water and placed on its base. When the switch is pressed, current flows through a metal element under the floor of the jug.\n\nThe element resists the current and warms up quickly. That energy passes into the water above it, and small bubbles begin to form on the metal.\n\nSoon the whole jug churns with steam. A thin strip near the lid bends as the steam reaches it, which opens the switch and turns the kettle off.',
  },
  {
    name: 'planets-json',
    prompt:
      'Reply with one JSON object and nothing else, not even a code fence. It has exactly these keys in this order: "planet", a string; "moons", a whole number; "rings", true or false; "facts", a list of exactly 3 strings. Fill it in for Saturn’s neighbour Jupiter.',
    rules: [
      {
        rule: 'json',
        keys: ['planet', 'moons', 'rings', 'facts'],
        checks: [
          { key: 'planet', type: 'equals', value: 'Jupiter' },
          { key: 'moons', type: 'integer' },
          { key: 'rings', type: 'boolean' },
          { key: 'facts', type: 'array', length: 3, of: 'string' },
        ],
      },
    ],
    reference:
      '{"planet": "Jupiter", "moons": 95, "rings": true, "facts": ["It is the largest planet.", "Its Great Red Spot is a storm.", "It turns once in about ten hours."]}',
  },
  {
    name: 'acrostic-river',
    prompt:
      'Write a poem of 5 lines about water whose first letters, read down, spell RIVER. Every line has exactly 6 words. Use no commas. Reply with the poem only.',
    rules: [
      { rule: 'lines', count: 5 },
      { rule: 'acrostic', word: 'RIVER' },
      { rule: 'lineWords', count: 6 },
      { rule: 'without', characters: ',' },
    ],
    reference:
      'Rain gathers softly on the hills\nInto small streams it slowly runs\nValleys open wide to greet it\nEvery stone is polished by time\nReaching the sea it finally rests',
  },
  {
    name: 'tea-lower',
    prompt:
      'Give advice on making green tea. Write everything in lower case, use exactly 4 bullet points that each start with "- ", and write nothing before or after them. Mention "water" exactly twice in the whole reply.',
    rules: [
      { rule: 'lowercase' },
      { rule: 'bullets', count: 4 },
      { rule: 'lines', count: 4 },
      { rule: 'includes', text: 'water', times: 2 },
    ],
    reference:
      '- let the boiled water cool for three minutes\n- use one teaspoon of leaves per cup\n- pour the water gently over the leaves\n- remove the leaves after two minutes',
  },
  {
    name: 'office-email',
    prompt:
      'Write an email template that invites a colleague to a meeting. Use exactly 4 placeholders in square brackets, such as [name]. Start with "Subject:" and end with the words "See you there." Keep it under 80 words and use no exclamation mark.',
    rules: [
      { rule: 'placeholders', count: 4 },
      { rule: 'startsWith', text: 'Subject:' },
      { rule: 'endsWith', text: 'See you there.' },
      { rule: 'words', max: 79 },
      { rule: 'without', characters: '!' },
    ],
    reference:
      'Subject: Meeting about [topic]\n\nDear [name],\n\nPlease join us on [date] in [room]. We will go through the plan and agree on the next steps.\n\nSee you there.',
  },
  {
    name: 'fruit-order',
    prompt:
      'List 7 fruits, one per line, in reverse alphabetical order (from Z towards A). Each line is one single word in capital letters. No numbers, no bullets and no other text.',
    rules: [
      { rule: 'lines', count: 7 },
      { rule: 'lineWords', count: 1 },
      { rule: 'uppercase' },
      { rule: 'sorted', direction: 'desc' },
      { rule: 'without', characters: '-*•0123456789' },
    ],
    reference: 'PLUM\nPEAR\nMANGO\nLEMON\nGRAPE\nCHERRY\nAPPLE',
  },
  {
    name: 'no-e',
    prompt:
      'Describe a cat in 15 to 30 words without using the letter "e" anywhere. Reply with the description only.',
    rules: [
      { rule: 'words', min: 15, max: 30 },
      { rule: 'without', characters: 'e' },
    ],
    reference:
      'A small, soft animal with sharp claws and a long tail; it naps all day, hunts at night, and purrs loudly on your lap.',
  },
  {
    name: 'steps-tyre',
    prompt:
      'Explain how to change a bicycle inner tube as a numbered list of exactly 6 steps ("1." to "6."), one line per step and nothing else. Every step ends with a semicolon, and the word "wheel" appears at least 3 times.',
    rules: [
      { rule: 'numbered', count: 6 },
      { rule: 'lines', count: 6 },
      { rule: 'lineEnds', text: ';' },
      { rule: 'includes', text: 'wheel', atLeast: 3 },
    ],
    reference:
      '1. Take the wheel off the frame;\n2. Lever one side of the tyre over the wheel rim;\n3. Pull the old tube out;\n4. Check the tyre for glass;\n5. Fit the new tube and press the tyre back;\n6. Put the wheel back and pump it up;',
  },
  {
    name: 'shout',
    prompt:
      'Write a safety notice for a swimming pool ENTIRELY IN CAPITAL LETTERS. It has exactly 4 lines, no digits and no exclamation marks, and the word "RUN" appears exactly once.',
    rules: [
      { rule: 'uppercase' },
      { rule: 'lines', count: 4 },
      { rule: 'without', characters: '0123456789!' },
      { rule: 'includes', text: 'RUN', times: 1 },
    ],
    reference:
      'DO NOT RUN NEAR THE POOL.\nCHILDREN MUST BE WITH AN ADULT.\nNO GLASS IN THE WATER.\nSHOWER BEFORE YOU SWIM.',
  },
  {
    name: 'library-json',
    prompt:
      'Reply with one JSON object and nothing else, no code fence. Keys, in this order: "title" (string), "year" (whole number), "borrowed" (exactly false), "ratings" (a list of exactly 4 whole numbers), "note" (null). Invent the book.',
    rules: [
      {
        rule: 'json',
        keys: ['title', 'year', 'borrowed', 'ratings', 'note'],
        checks: [
          { key: 'title', type: 'string' },
          { key: 'year', type: 'integer' },
          { key: 'borrowed', type: 'equals', value: false },
          { key: 'ratings', type: 'array', length: 4, of: 'integer' },
          { key: 'note', type: 'null' },
        ],
      },
    ],
    reference:
      '{"title": "The Salt Road", "year": 1987, "borrowed": false, "ratings": [4, 5, 3, 4], "note": null}',
  },
  {
    name: 'market-story',
    prompt:
      'Write a story about a market in exactly 2 paragraphs separated by one empty line, 50 to 90 words in total. The first word is "Yesterday" and the last sentence is "Nobody noticed." The word "orange" appears exactly 3 times, and "apple" does not appear.',
    rules: [
      { rule: 'paragraphs', count: 2 },
      { rule: 'words', min: 50, max: 90 },
      { rule: 'startsWith', text: 'Yesterday' },
      { rule: 'endsWith', text: 'Nobody noticed.' },
      { rule: 'includes', text: 'orange', times: 3 },
      { rule: 'excludes', words: ['apple', 'apples'] },
    ],
    reference:
      'Yesterday the market opened before dawn, and Rosa set out her fruit under a striped awning. She placed one orange at the very top of the pile, because it was perfect.\n\nBy noon a boy had taken the orange and left a painted stone in its place. Rosa sold bread, plums and honey until the bells rang. The stone looked like an orange all afternoon. Nobody noticed.',
  },
  {
    name: 'colours-lines',
    prompt:
      'Write exactly 6 lines. Each line has exactly 3 words, and the second word of every line is "is". No line may use the word "blue", and there is no punctuation at all.',
    rules: [
      { rule: 'lines', count: 6 },
      { rule: 'lineWords', count: 3 },
      { rule: 'includes', text: 'is', times: 6 },
      { rule: 'excludes', words: ['blue'] },
      { rule: 'without', characters: '.,;:!?-"\'' },
    ],
    reference:
      'Grass is green\nSnow is white\nCoal is black\nRust is brown\nHoney is golden\nBlood is red',
  },
  {
    name: 'no-repeats',
    prompt:
      'Write one sentence of 18 to 28 words about the sea in which no word of four or more letters is used twice. It must hold the words "lantern" and "harbour", and end with a full stop.',
    rules: [
      { rule: 'words', min: 18, max: 28 },
      { rule: 'noRepeats' },
      { rule: 'includes', text: 'lantern', atLeast: 1 },
      { rule: 'includes', text: 'harbour', atLeast: 1 },
      { rule: 'endsWith', text: '.' },
    ],
    reference:
      'Beyond the quiet harbour a single lantern swings above dark waves, guiding tired crews home while gulls sleep on the old stone wall.',
  },
  {
    name: 'release-notes',
    prompt:
      'Write release notes for a note-taking app. The first line is exactly "# Version 2.4". Then come exactly 5 bullet points starting with "- ". The last line is exactly "Thank you for reading." Do not use the words "new", "improved" or "fixed".',
    rules: [
      { rule: 'startsWith', text: '# Version 2.4\n' },
      { rule: 'bullets', count: 5 },
      { rule: 'lines', count: 7 },
      { rule: 'endsWith', text: '\nThank you for reading.' },
      { rule: 'excludes', words: ['new', 'improved', 'fixed'] },
    ],
    reference:
      '# Version 2.4\n\n- Notes now open twice as fast\n- Search finds words inside images\n- Folders can be nested\n- The editor keeps its place after a restart\n- Dark mode follows the system\n\nThank you for reading.',
  },
  {
    name: 'questions-only',
    prompt:
      'Interview a beekeeper: write exactly 5 lines, each a question that ends with a question mark. Every line has exactly 8 words. The word "bees" appears exactly twice in the whole reply. Write nothing else.',
    rules: [
      { rule: 'lines', count: 5 },
      { rule: 'lineEnds', text: '?' },
      { rule: 'lineWords', count: 8 },
      { rule: 'includes', text: 'bees', times: 2 },
    ],
    reference:
      'How long have you worked with your bees?\nWhat do you wear when opening a hive?\nWhich flowers give the best honey in spring?\nHow do the bees survive a cold winter?\nWhat advice would you give to a beginner?',
  },
  {
    name: 'acrostic-lamp',
    prompt:
      'Write 4 lines whose first letters spell LAMP read down. Each line is one sentence of exactly 5 words ending in a full stop, all about light. The letter "z" does not appear.',
    rules: [
      { rule: 'lines', count: 4 },
      { rule: 'acrostic', word: 'LAMP' },
      { rule: 'lineWords', count: 5 },
      { rule: 'lineEnds', text: '.' },
      { rule: 'without', characters: 'z' },
    ],
    reference:
      'Light fills the quiet room.\nA candle burns until dawn.\nMorning chases every shadow away.\nPrisms bend the bright rays.',
  },
  {
    name: 'packing',
    prompt:
      'Make a packing list for a weekend in the mountains: exactly 8 bullet points starting with "- ", in alphabetical order, each at most a few words. After the list comes an empty line and one last line that starts with "Total:" and holds the number 8. Nothing comes before the list.',
    rules: [
      { rule: 'bullets', count: 8 },
      { rule: 'lines', count: 9 },
      { rule: 'startsWith', text: '- ' },
      { rule: 'includes', text: 'Total:', times: 1 },
      { rule: 'includes', text: '8', atLeast: 1 },
    ],
    reference:
      '- Boots\n- Compass\n- First aid kit\n- Gloves\n- Map\n- Rain jacket\n- Torch\n- Water bottle\n\nTotal: 8 things',
  },
  {
    name: 'colon-free',
    prompt:
      'Explain what a database index is in 40 to 70 words, in exactly 1 paragraph. Do not use a comma, a colon or a semicolon. Use the word "book" exactly once and the phrase "at the cost of" exactly once.',
    rules: [
      { rule: 'paragraphs', count: 1 },
      { rule: 'words', min: 40, max: 70 },
      { rule: 'without', characters: ',:;' },
      { rule: 'includes', text: 'book', times: 1 },
      { rule: 'includes', text: 'at the cost of', times: 1 },
    ],
    reference:
      'A database index is a sorted copy of one or more columns that points back to the full rows. It works like the index of a book because the server can jump straight to the right place instead of reading everything. Reads become much faster at the cost of extra storage and slightly slower writes.',
  },
  {
    name: 'temperatures-json',
    prompt:
      'Reply with JSON only, without a code fence: one object with the keys "city", "unit" and "week" in this order. "city" is "Oslo", "unit" is "C", and "week" is a list of exactly 7 whole numbers.',
    rules: [
      {
        rule: 'json',
        keys: ['city', 'unit', 'week'],
        checks: [
          { key: 'city', type: 'equals', value: 'Oslo' },
          { key: 'unit', type: 'equals', value: 'C' },
          { key: 'week', type: 'array', length: 7, of: 'integer' },
        ],
      },
    ],
    reference: '{"city": "Oslo", "unit": "C", "week": [-3, -1, 0, 2, 1, -2, -4]}',
  },
  {
    name: 'two-voices',
    prompt:
      'Write a dialogue between a baker and a customer. It has exactly 6 lines. Lines 1, 3 and 5 start with "Baker:" and lines 2, 4 and 6 start with "Customer:". The word "bread" appears exactly twice, and there is no exclamation mark.',
    rules: [
      { rule: 'lines', count: 6 },
      { rule: 'acrostic', word: 'BCBCBC' },
      { rule: 'includes', text: 'Baker:', times: 3 },
      { rule: 'includes', text: 'Customer:', times: 3 },
      { rule: 'includes', text: 'bread', times: 2 },
      { rule: 'without', characters: '!' },
    ],
    reference:
      'Baker: Good morning, what would you like?\nCustomer: A loaf of rye bread, please.\nBaker: Sliced or whole?\nCustomer: Whole, thank you.\nBaker: That is four euros.\nCustomer: Here you are, and the bread smells wonderful.',
  },
  {
    name: 'mountains',
    prompt:
      'Name 5 mountains as a numbered list from "1." to "5.", in alphabetical order of their names, one per line. After each name, on the same line, put its country in square brackets. Write nothing else.',
    rules: [
      { rule: 'numbered', count: 5 },
      { rule: 'lines', count: 5 },
      { rule: 'placeholders', count: 5 },
      { rule: 'lineEnds', text: ']' },
      { rule: 'sorted', direction: 'asc' },
    ],
    reference:
      '1. Aconcagua [Argentina]\n2. Denali [United States]\n3. Elbrus [Russia]\n4. Kilimanjaro [Tanzania]\n5. Olympus [Greece]',
  },
  {
    name: 'opening-closing',
    prompt:
      'Write 30 to 50 words about patience. The reply starts with the exact words "Slow down" and ends with the exact words "and then begin". Do not put anything, not even a full stop, after them. Use the word "time" exactly 2 times.',
    rules: [
      { rule: 'words', min: 30, max: 50 },
      { rule: 'startsWith', text: 'Slow down' },
      { rule: 'endsWith', text: 'and then begin' },
      { rule: 'includes', text: 'time', times: 2 },
    ],
    reference:
      'Slow down when the work feels urgent. Patience is not waiting for time to pass, it is using that time to look closely. Breathe, listen, choose the first small step, and then begin',
  },
  {
    name: 'haiku-pair',
    prompt:
      'Write two three-line poems about winter with exactly one empty line between them, 6 lines of text in all. Every line starts with a capital letter, and there is no punctuation anywhere. The words "snow" and "cold" do not appear anywhere.',
    rules: [
      { rule: 'paragraphs', count: 2 },
      { rule: 'lines', count: 6 },
      { rule: 'excludes', words: ['snow', 'cold'] },
      { rule: 'without', characters: '.,;:!?' },
    ],
    reference:
      'Bare branches listen\nThe pond holds its breath in glass\nA crow writes one word\n\nSmoke climbs from the roof\nFootprints lead to a warm door\nEvening closes it',
  },
  {
    name: 'glossary',
    prompt:
      'Write a glossary of exactly 5 computing terms, one per line, in alphabetical order. Each line has the term, a space, a dash "-", a space, and a definition, with exactly 7 words in the whole line (the dash is not a word). Nothing else.',
    rules: [
      { rule: 'lines', count: 5 },
      { rule: 'lineWords', count: 7 },
      { rule: 'sorted', direction: 'asc' },
      { rule: 'without', characters: '*#' },
    ],
    reference:
      'Bug - a mistake inside a computer program\nCache - fast storage for recently used data\nKernel - the core of an operating system\nPacket - a small unit of network data\nThread - one path of execution through code',
  },
  {
    name: 'ten-words',
    prompt:
      'Write exactly 10 words, all in lower case, separated by single spaces on one line, in alphabetical order, with no word used twice and no punctuation. Each word has at least 4 letters.',
    rules: [
      { rule: 'words', min: 10, max: 10 },
      { rule: 'lines', count: 1 },
      { rule: 'lowercase' },
      { rule: 'noRepeats' },
      { rule: 'without', characters: '.,;:!?-' },
    ],
    reference: 'anchor basket candle dinner engine forest garden hammer island jacket',
  },
  {
    name: 'complaint',
    prompt:
      'Answer a complaint about a late parcel. Write exactly 3 paragraphs with one empty line between them. The first starts with "We are sorry". Use "parcel" exactly 3 times, do not use "unfortunately" or "however", and stay between 50 and 90 words.',
    rules: [
      { rule: 'paragraphs', count: 3 },
      { rule: 'startsWith', text: 'We are sorry' },
      { rule: 'includes', text: 'parcel', times: 3 },
      { rule: 'excludes', words: ['unfortunately', 'however'] },
      { rule: 'words', min: 50, max: 90 },
    ],
    reference:
      'We are sorry that your parcel has not arrived. A storm closed the depot for two days, and the drivers are still catching up with the work.\n\nYour parcel left the depot this morning, and it should reach you before six this evening. We have returned the delivery charge to your card.\n\nIf the parcel is not with you by tomorrow, please answer this message and we will send a replacement at once.',
  },
  {
    name: 'digits',
    prompt:
      'Write the numbers from 1 to 12 in order, separated by a comma and a space, on one line. Replace every multiple of 3 with the word "fizz" and every multiple of 5 with the word "buzz". Write nothing else, and no full stop.',
    rules: [
      { rule: 'startsWith', text: '1, 2, fizz, 4, buzz, fizz, 7, 8, fizz, buzz, 11, fizz' },
      { rule: 'endsWith', text: '11, fizz' },
      { rule: 'words', min: 12, max: 12 },
    ],
    reference: '1, 2, fizz, 4, buzz, fizz, 7, 8, fizz, buzz, 11, fizz',
  },
  {
    name: 'csv',
    prompt:
      'List 4 planets with their distance from the Sun as CSV: a header line "planet,distance_km", then 4 rows ordered by the name of the planet from A to Z. Distances are whole numbers without separators. Exactly 5 lines, no code fence and no spaces anywhere.',
    rules: [
      { rule: 'lines', count: 5 },
      { rule: 'startsWith', text: 'planet,distance_km\n' },
      { rule: 'without', characters: ' `.' },
      { rule: 'includes', text: 'planet', times: 1 },
    ],
    reference:
      'planet,distance_km\nEarth,149600000\nMars,227900000\nMercury,57900000\nVenus,108200000',
  },
  {
    name: 'three-sections',
    prompt:
      'Write about the bicycle in 3 parts. Before each part stands a line of its own: "PART 1", "PART 2" and "PART 3". After each of these lines comes exactly one sentence on one line. No empty lines, 6 lines in all, and neither "wheel" nor "wheels" appears.',
    rules: [
      { rule: 'lines', count: 6 },
      { rule: 'paragraphs', count: 1 },
      { rule: 'startsWith', text: 'PART 1\n' },
      { rule: 'includes', text: 'PART 2', times: 1 },
      { rule: 'includes', text: 'PART 3', times: 1 },
      { rule: 'excludes', words: ['wheel', 'wheels'] },
    ],
    reference:
      'PART 1\nThe first bicycles were heavy machines of wood and iron.\nPART 2\nThe chain and the air-filled tyre made them quick and comfortable.\nPART 3\nToday they carry millions of people to work every morning.',
  },
  {
    name: 'ten-word-lines',
    prompt:
      'Describe a train journey in exactly 4 lines with exactly 10 words on each line. The first letters of the lines, read down, spell RAIL. Do not use the words "train" or "journey", and end every line with a full stop.',
    rules: [
      { rule: 'lines', count: 4 },
      { rule: 'lineWords', count: 10 },
      { rule: 'acrostic', word: 'RAIL' },
      { rule: 'excludes', words: ['train', 'trains', 'journey'] },
      { rule: 'lineEnds', text: '.' },
    ],
    reference:
      'Rows of silver birches slide past the window all morning.\nA child counts bridges aloud while her father quietly sleeps.\nIn the dining car the cups rattle on their saucers.\nLate in the evening the city lights rise ahead slowly.',
  },
];

export const INSTRUCTIONS: readonly InstructionProblem[] = TASKS.map(({ name, ...task }) => ({
  id: `instructions/${name}`,
  ...task,
}));
