import { ask, type AskProblem } from './ask';

/** The science pack: 20 problems of chemistry, biology and earth science, each of a few steps. */
const PROBLEMS: ReadonlyArray<
  readonly [string, string, string | number, string?, (readonly string[])?]
> = [
  [
    'butane',
    'Balance the complete combustion of butane, C4H10 + O2 -> CO2 + H2O, with the smallest whole-number coefficients. What is the sum of all four coefficients?',
    33,
  ],
  [
    'permanganate',
    'Balance KMnO4 + HCl -> KCl + MnCl2 + H2O + Cl2 with the smallest whole-number coefficients. What is the sum of all six coefficients?',
    35,
  ],
  [
    'limiting',
    '6.0 mol of hydrogen gas and 2.0 mol of oxygen gas react completely to water until one of them is used up. How many moles of gas other than water are left?',
    2,
  ],
  [
    'ph',
    'Equal volumes of 0.05 mol/L HCl and 0.03 mol/L NaOH are mixed. What is the pH of the mixture at 25 °C?',
    2,
  ],
  [
    'dilution',
    'How many millilitres of 12 mol/L hydrochloric acid are needed to make 500 mL of 0.30 mol/L acid?',
    12.5,
  ],
  ['oxidation', 'What is the oxidation number of chromium in potassium dichromate, K2Cr2O7?', 6],
  [
    'iron-ion',
    'How many neutrons and electrons, added together, does one ion of iron-56 with charge 2+ have? Iron has atomic number 26.',
    54,
  ],
  [
    'isotopes',
    'An element has two isotopes, with masses of 10.0 u and 11.0 u. Its average atomic mass is 10.8 u. What percentage of its atoms are the heavier isotope?',
    80,
  ],
  [
    'carbonate',
    'Calcium carbonate decomposes on heating: CaCO3 -> CaO + CO2. How many litres of CO2, measured at 0 °C and 1 atm where a mole takes 22.4 L, come from 0.50 mol of CaCO3?',
    11.2,
  ],
  [
    'testcross',
    'A plant AaBb is crossed with a plant aabb. The two genes are on different chromosomes. Of 160 offspring, how many are expected to be aabb?',
    40,
  ],
  [
    'trihybrid',
    'Two plants AaBbCc are crossed. The three genes assort independently and capital letters are fully dominant. The probability that an offspring shows both dominant traits A and B and the recessive trait c is p/q in lowest terms. What is p + q?',
    73,
  ],
  [
    'carrier',
    'Red-green colour blindness is recessive and X-linked. A woman who carries it and a man with normal vision have two sons, not identical twins. What is the probability, in percent, that both sons are colour-blind?',
    25,
  ],
  [
    'hardy',
    'In a population in Hardy-Weinberg equilibrium, 9 percent of people show a recessive trait. What percentage are carriers without showing it?',
    42,
  ],
  [
    'bases',
    'In a double-stranded DNA molecule, 22 percent of the bases are adenine. What percentage are guanine?',
    28,
  ],
  [
    'transcript',
    'A DNA template strand reads 3’-TACGGACTT-5’. What is the sequence of the mRNA made from it, written from 5’ to 3’?',
    'AUGCCUGAA',
    'the letters without spaces',
  ],
  [
    'codons',
    'The coding region of an mRNA, from the start codon to the stop codon with both included, is 456 nucleotides long. How many amino acids does the protein have when it is first made?',
    151,
  ],
  [
    'growth',
    'A culture starts with 500 bacteria, and the number doubles every 20 minutes. How many are there after 3 hours?',
    256000,
  ],
  [
    'quake',
    'An earthquake’s P waves travel at 8.0 km/s and its S waves at 4.5 km/s. At a station the S waves arrive 35 seconds after the P waves. How many kilometres away is the earthquake?',
    360,
  ],
  [
    'solar-time',
    'It is exactly solar noon at a place at longitude 45° east. What is the local solar time at a place at longitude 30° west?',
    '0700',
    'four digits on the 24-hour clock, such as 1630',
    ['07:00', '7:00'],
  ],
  [
    'strata',
    'A cliff shows undisturbed, flat layers: sandstone M lies at the bottom and limestone K on top of it. A dike G cuts through M and K, but stops at an eroded surface on top of K. Shale B lies on that surface. A fault W shifts M, K, G and B. List the five from oldest to youngest.',
    'M, K, G, B, W',
    'the five letters in order, separated by commas',
  ],
];

export const SCIENCE: readonly AskProblem[] = PROBLEMS.map(
  ([name, question, answer, format, accept]) =>
    ask('science', name, question, answer, format, accept),
);
