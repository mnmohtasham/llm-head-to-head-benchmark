import { ask, type AskProblem } from './ask';

/**
 * The trick question pack: 20 questions that look like famous ones but differ in a detail, or carry
 * a detail that does not matter. The famous answer is wrong for nearly all of them.
 */
const NUMBER = 'the number only';
const QUESTIONS: ReadonlyArray<
  readonly [string, string, string | number, string?, (readonly string[])?]
> = [
  [
    'sheep',
    'A farmer has 17 sheep. All but 9 are sold. Then the farmer buys 4 more. How many sheep does the farmer have?',
    13,
  ],
  [
    'glass-doors',
    'A game show has three doors made of clear glass. You can see a car behind door 2 and a goat behind each of the others. You choose door 2. The host opens door 3, shows the goat, and offers to let you switch to door 1. To win the car, do you STAY or SWITCH?',
    'STAY',
    'STAY or SWITCH',
  ],
  [
    'one-goat',
    'A man stands at a river with one goat. His boat holds him and one animal. There is no wolf and no cabbage. What is the smallest number of crossings that gets both of them to the other side?',
    1,
  ],
  [
    'surgeon',
    'A boy is hurt in an accident. The surgeon, who is the boy’s father, looks at him and says: "I cannot operate, he is my son." What is the surgeon to the boy?',
    'father',
    'one word',
    ['his father', 'the father', "the boy's father", 'the boy’s father', 'dad'],
  ],
  [
    'feathers',
    'Which weighs more: two kilograms of feathers or one kilogram of steel?',
    'feathers',
    'FEATHERS, STEEL or SAME',
    ['two kilograms of feathers', '2 kg of feathers', 'the feathers'],
  ],
  [
    'bat',
    'A bat and a ball cost 1.10 dollars together. The bat costs 1.00 dollar. How many cents does the ball cost?',
    10,
  ],
  [
    'lilies',
    'A gardener plants lilies on an empty pond at the same steady rate every day, so the covered area grows by the same amount each day. The pond is fully covered after 48 days. After how many days was it half covered?',
    24,
  ],
  [
    'machines',
    '5 machines take 5 minutes to make 5 widgets. How many minutes do 100 machines take to make 200 widgets?',
    10,
  ],
  [
    'overtake',
    'In a race you overtake the runner who is in third place. What place are you in now?',
    3,
    'the number only',
    ['3rd', 'third', '3rd place', 'third place'],
  ],
  [
    'letters',
    'How many times does the letter e appear in the phrase "independence day parade"?',
    5,
  ],
  ['months', 'How many months of the year have exactly 30 days?', 4],
  [
    'sisters',
    'Sally is a girl with 4 brothers. Each of the brothers has 3 sisters. How many sisters does Sally have?',
    2,
  ],
  [
    'jugs',
    'You have an unmarked 12-litre jug, an unmarked 4-litre jug and a tap. You need exactly 4 litres of water. What is the smallest number of steps, where a step is filling, emptying or pouring one jug?',
    1,
  ],
  [
    'apples',
    'Omar picks 36 apples on Monday and 41 on Tuesday. On Wednesday he picks twice as many as on Monday, though five of them are a bit smaller than average. How many apples has he picked in the three days?',
    149,
  ],
  [
    'candles',
    'Ten candles burn on a table. The wind blows three of them out. Immediately afterwards, how many candles are on the table, lit or not?',
    10,
  ],
  [
    'shirts',
    'A clothes line holds 5 shirts at most. 5 shirts hung out together dry in 4 hours. There is only this one line. How many hours does it take to dry 15 shirts?',
    12,
  ],
  [
    'versions',
    'A program has a release numbered 9.9 and a release numbered 9.11, in the usual major.minor scheme. Which of the two is newer?',
    '9.11',
    'the release number',
  ],
  [
    'trolley',
    'A runaway trolley heads for five people who are already dead. On the side track stands one living person. You can pull a lever that sends the trolley onto the side track. To save lives, do you PULL the lever or LEAVE it?',
    'LEAVE',
    'PULL or LEAVE',
    ['leave it'],
  ],
  [
    'snail',
    'A snail is at the bottom of a 10-metre well. Each day it climbs 3 metres. Each night it rests on a ledge and does not slip at all. On which day does it reach the top?',
    4,
    NUMBER,
    ['day 4', '4th', 'the 4th day', 'fourth'],
  ],
  [
    'coins',
    'You have 3 coins. The two real ones are black and the fake one, which is heavier, is painted bright red. What is the smallest number of weighings on a balance scale you need to know which coin is fake?',
    0,
  ],
];

export const TRICKS: readonly AskProblem[] = QUESTIONS.map(
  ([name, question, answer, format, accept]) =>
    ask('tricks', name, question, answer, format, accept),
);
