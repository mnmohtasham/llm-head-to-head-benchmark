import { choice, type AskProblem } from './ask';

/** The physical intuition pack: 20 everyday scenes, the right outcome first; the order is shuffled. */
const SCENES: ReadonlyArray<readonly [string, string, readonly [string, string, string, string]]> =
  [
    [
      'marble',
      'A marble lies in an open cup. The cup is turned quickly upside down onto a table, then lifted straight up and put on a shelf. Where is the marble?',
      [
        'On the table',
        'In the cup on the shelf',
        'Stuck to the bottom of the cup',
        'On the shelf beside the cup',
      ],
    ],
    [
      'balloon',
      'A helium balloon floats on a string tied to the floor of a closed car. The car speeds up forwards. What does the balloon do?',
      [
        'It leans forwards',
        'It leans backwards',
        'It stays exactly upright',
        'It sinks to the floor',
      ],
    ],
    [
      'ice-level',
      'A glass is filled to the brim with water, with an ice cube floating in it. The ice melts. What happens?',
      [
        'The water level stays the same',
        'Water spills over',
        'The level drops clearly',
        'The level first rises, then falls below the brim',
      ],
    ],
    [
      'boat-rock',
      'A person sits in a small boat on a small pond with a heavy rock in the boat. They drop the rock into the water and it sinks. What happens to the water level of the pond?',
      [
        'It falls slightly',
        'It rises slightly',
        'It stays exactly the same',
        'It rises at first and then returns',
      ],
    ],
    [
      'hoop',
      'A solid ball and a thin hoop, with the same mass and radius, are released together at the top of a slope and roll without slipping. Which reaches the bottom first?',
      ['The solid ball', 'The hoop', 'Both at once', 'It depends on how long the slope is'],
    ],
    [
      'ruler',
      'A uniform 30 cm ruler lies flat on a table, square to its edge, with 18 cm sticking out over the edge. You let go. What happens?',
      [
        'It tips over the edge and falls',
        'It stays where it is',
        'It slides back onto the table',
        'It balances and rocks for ever',
      ],
    ],
    [
      'string-top',
      'A ball swings on a string. The string is cut at the instant the ball is at the highest point of its swing. How does the ball move then?',
      [
        'Straight down',
        'Forwards in a curve',
        'Backwards along the arc',
        'Outwards along the line of the string',
      ],
    ],
    [
      'string-bottom',
      'A ball swings on a string from left to right. The string is cut at the instant the ball passes the lowest point. How does the ball move then?',
      [
        'To the right and down in a curve',
        'Straight down',
        'To the right in a straight level line until it slows',
        'Up and to the right along the arc',
      ],
    ],
    [
      'bench',
      'A metal bench and a wooden bench have stood in the same shaded room for days. The metal one feels colder to the hand. How do their temperatures compare?',
      [
        'They are the same',
        'The metal one is colder',
        'The wooden one is colder',
        'The metal one is warmer',
      ],
    ],
    [
      'dry-paper',
      'A dry paper towel is pressed into the bottom of a glass. The glass is turned upside down, pushed straight down under water and lifted straight up again. The towel is',
      [
        'still dry',
        'soaked through',
        'wet, because water fills the glass at once',
        'floating on the water',
      ],
    ],
    [
      'jars',
      'Two equal candles burn on a table. At the same moment a small jar is put over one and a much larger jar over the other. Which goes out last?',
      [
        'The one under the larger jar',
        'The one under the small jar',
        'Both go out together',
        'Neither goes out',
      ],
    ],
    [
      'book-paper',
      'A heavy book lies on a sheet of paper on a smooth table. The paper is pulled away with one very fast jerk. What does the book do?',
      [
        'It stays almost where it was',
        'It moves along with the paper',
        'It jumps up and lands on the paper',
        'It flies off the opposite way',
      ],
    ],
    [
      'fly',
      'A sealed jar stands on a scale with a fly sitting on its floor. The fly takes off and hovers inside the jar without rising or falling. What does the scale show, on average?',
      [
        'The same as before',
        'Less, by the weight of the fly',
        'More than before',
        'Less, by half the weight of the fly',
      ],
    ],
    [
      'skater',
      'A figure skater spins on the spot with arms stretched out, then pulls the arms in to the chest. What happens?',
      [
        'The spin gets faster',
        'The spin gets slower',
        'The spin stays the same',
        'The spin stops at once',
      ],
    ],
    [
      'train-ball',
      'You stand in a closed train that moves at a constant 150 km/h on a straight, level track, and throw a ball straight up. Where does it come down?',
      ['In your hand', 'Behind you', 'In front of you', 'Against the rear wall'],
    ],
    [
      'eggs',
      'A raw egg and a hard-boiled egg spin on a table. You stop each with a light touch of a finger and let go at once. What happens?',
      [
        'The raw egg starts to turn again',
        'The boiled egg starts to turn again',
        'Both start to turn again',
        'Neither turns again',
      ],
    ],
    [
      'falling-bucket',
      'Water runs out of a hole in the side of an open bucket. The bucket is then dropped from a tower. What does the water do while the bucket falls?',
      [
        'It stops running out of the hole',
        'It runs out faster',
        'It runs out just as before',
        'It is sucked back in through the hole',
      ],
    ],
    [
      'bottle-holes',
      'A tall bottle full of water stands open at the top. Two equal holes are made in its side, one near the top and one near the bottom. How does the water leave them?',
      [
        'Faster from the lower hole',
        'Faster from the upper hole',
        'Equally fast from both',
        'Only from the upper hole',
      ],
    ],
    [
      'two-balls',
      'A bowling ball and a golf ball are dropped together from a height of one metre. What do you see?',
      [
        'They land at practically the same time',
        'The bowling ball lands long before the golf ball',
        'The golf ball lands long before the bowling ball',
        'The bowling ball lands in half the time',
      ],
    ],
    [
      'truck-crate',
      'An open truck drives at a steady speed with a loose crate standing on its flat, icy, almost frictionless floor. The truck brakes hard. Seen from the roadside, what does the crate do at first?',
      [
        'It keeps moving forwards at almost the old speed',
        'It stops together with the truck',
        'It moves backwards along the road',
        'It stops before the truck does',
      ],
    ],
  ];

export const INTUITION: readonly AskProblem[] = SCENES.map(([name, question, options], i) =>
  choice('intuition', name, 61_000 + i, question, options),
);
