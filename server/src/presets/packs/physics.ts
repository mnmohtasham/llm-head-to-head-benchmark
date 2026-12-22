import type { MeasureProblem } from './ask';

/** The physics pack: 20 problems worked out here from their formulas, right within 2 percent. */
const G = 9.8;
const deg = Math.PI / 180;

const PROBLEMS: ReadonlyArray<readonly [string, string, number, string]> = [
  [
    'braking',
    'A car moving at 25 m/s brakes with all wheels locked. The coefficient of kinetic friction between tyres and road is 0.60. How far does it slide before it stops?',
    25 ** 2 / (2 * 0.6 * G),
    'm',
  ],
  [
    'cliff',
    'A stone is thrown horizontally at 12 m/s from the top of a cliff 45 m high. Ignoring air resistance, how far from the foot of the cliff does it land?',
    12 * Math.sqrt(90 / G),
    'm',
  ],
  [
    'pulley',
    'Masses of 3.0 kg and 5.0 kg hang from the two ends of a light string over a frictionless, massless pulley. They are released. What is the tension in the string while they move?',
    (2 * 3 * 5 * G) / 8,
    'N',
  ],
  [
    'incline',
    'A block slides down a plane inclined at 30 degrees to the horizontal. The coefficient of kinetic friction is 0.20. What is its acceleration?',
    G * (Math.sin(30 * deg) - 0.2 * Math.cos(30 * deg)),
    'm/s^2',
  ],
  [
    'spring',
    'A 2.0 kg block is dropped from rest 0.50 m above the top of a light vertical spring with spring constant 800 N/m. What is the greatest distance the spring is compressed?',
    ((2 * G + Math.sqrt((2 * G) ** 2 + 4 * 400 * 2 * G * 0.5)) / 800) * 100,
    'cm',
  ],
  [
    'collision',
    'A 1200 kg car moving at 20 m/s runs into a parked 1800 kg car and they stick together. How much kinetic energy is lost in the collision?',
    (0.5 * 1200 * 400 * 1800) / 3000 / 1000,
    'kJ',
  ],
  [
    'pendulum-bullet',
    'A 10 g bullet moving horizontally at 400 m/s lodges in a 1.99 kg block of wood that hangs at rest on long strings. How high does the block rise?',
    (((0.01 * 400) / 2) ** 2 / (2 * G)) * 100,
    'cm',
  ],
  [
    'circuit',
    'A battery of 12 V with an internal resistance of 0.50 ohm is connected to a 1.5 ohm resistor in series with a parallel pair of 6.0 ohm and 3.0 ohm. How much power does the 6.0 ohm resistor use?',
    6,
    'W',
  ],
  [
    'capacitor',
    'An uncharged 47 microfarad capacitor is charged through a 10 kilo-ohm resistor from a constant voltage source. How long does it take to reach 90 percent of the source voltage?',
    0.47 * Math.log(10),
    's',
  ],
  [
    'ice',
    '200 g of ice at -10 °C is put into 1.00 kg of water at 40 °C in an insulated container of negligible heat capacity. Specific heat of ice 2.1 J/(g K), of water 4.2 J/(g K); heat of fusion 334 J/g. What is the final temperature?',
    (1000 * 4.2 * 40 - 200 * (21 + 334)) / (1200 * 4.2),
    '°C',
  ],
  [
    'tyre',
    'The air in a tyre has an absolute pressure of 320 kPa at 15 °C. After a drive it is at 45 °C and the volume has not changed. What is the absolute pressure now?',
    (320 * 318.15) / 288.15,
    'kPa',
  ],
  [
    'siren',
    'An ambulance drives straight towards you at 30 m/s with a siren of 800 Hz. The speed of sound is 340 m/s. What frequency do you hear?',
    (800 * 340) / 310,
    'Hz',
  ],
  [
    'two-lenses',
    'An object stands 15 cm in front of a thin converging lens with a focal length of 10 cm. A second thin converging lens, focal length 20 cm, stands 40 cm behind the first. How far from the second lens is the final image?',
    20,
    'cm',
  ],
  [
    'critical',
    'Light travels in glass with refractive index 1.50 towards a flat boundary with water, refractive index 1.33. What is the critical angle for total internal reflection?',
    Math.asin(1.33 / 1.5) / deg,
    'degrees',
  ],
  [
    'orbit',
    'A satellite moves in a circular orbit 400 km above the surface of the Earth. Take the radius of the Earth as 6371 km and GM as 3.986e14 m^3/s^2. What is its orbital period?',
    (2 * Math.PI * Math.sqrt(6.771e6 ** 3 / 3.986e14)) / 60,
    'minutes',
  ],
  [
    'raft',
    'A 2.0 kg block of wood with density 0.60 g/cm^3 floats in fresh water. What mass must be placed on top of it so that the block is just fully under water, with the added mass above it?',
    2 / 0.6 - 2,
    'kg',
  ],
  [
    'pipe',
    'Water flows at 1.5 m/s through a horizontal pipe 4.0 cm in diameter that narrows to 2.0 cm. Ignoring friction, by how much is the pressure lower in the narrow part?',
    (0.5 * 1000 * (6 ** 2 - 1.5 ** 2)) / 1000,
    'kPa',
  ],
  [
    'rolling',
    'A solid uniform sphere starts from rest and rolls without slipping down a slope, dropping 2.0 m in height. How fast is its centre moving at the bottom?',
    Math.sqrt((10 / 7) * G * 2),
    'm/s',
  ],
  [
    'string',
    'A guitar string 0.65 m long has a mass per length of 1.0 g/m and a tension of 70 N. What is its fundamental frequency?',
    Math.sqrt(70 / 0.001) / 1.3,
    'Hz',
  ],
  [
    'decay',
    'A radioactive sample has a half-life of 8.0 days. After how many days is 15 percent of it left?',
    8 * Math.log2(1 / 0.15),
    'days',
  ],
];

export const PHYSICS: readonly MeasureProblem[] = PROBLEMS.map(
  ([name, question, expected, unit]) => ({
    id: `physics/${name}`,
    prompt: `${question}\n\nUse g = 9.8 m/s^2 where you need it. Work it out, then end with one line that says ANSWER: followed by the number in ${unit}, to at least 3 significant figures.`,
    expected,
    unit,
  }),
);
