import type { AskProblem } from './ask';

/** The languages pack: 5 problems each in Finnish, German, Spanish and Farsi, asked in the language. */
const TASKS: ReadonlyArray<readonly [string, string, string, (readonly string[])?]> = [
  [
    'fi-change',
    'Liisa osti kolme omenaa, jotka maksoivat 40 senttiä kappale, ja kaksi leipää, jotka maksoivat 2,50 euroa kappale. Hän maksoi kymmenen euron setelillä. Kuinka monta senttiä hän sai takaisin? Vastaa pelkällä luvulla.',
    '380',
  ],
  [
    'de-film',
    'Der Film beginnt abends um halb acht und dauert 95 Minuten. Um wie viel Uhr ist er zu Ende? Antworte mit vier Ziffern im 24-Stunden-Format, zum Beispiel 0745.',
    '2105',
    ['21:05', '21.05'],
  ],
  [
    'es-days',
    'Anteayer fue jueves. ¿Qué día de la semana será pasado mañana? Responde con una sola palabra.',
    'lunes',
    ['el lunes'],
  ],
  [
    'fa-days',
    'پریروز دوشنبه بود. پس‌فردا چه روزی از هفته است؟ فقط نام روز را بنویس.',
    'جمعه',
    ['روز جمعه'],
  ],
  [
    'fi-train',
    'Juna lähtee Tampereelta aamulla kello puoli yhdeksän, ja matka kestää tunnin ja kolme varttia. Mihin aikaan juna on perillä? Vastaa neljällä numerolla, esimerkiksi 0745.',
    '1015',
    ['10:15', '10.15'],
  ],
  [
    'de-number',
    'Schreibe diese Zahl in Ziffern: dreihundertsiebenundvierzigtausendneunhundertsechzehn. Antworte nur mit der Zahl.',
    '347916',
  ],
  [
    'es-eggs',
    'Ana compra una docena y media de huevos. Se le rompen cinco y regala cuatro a su vecina. ¿Cuántos huevos le quedan? Responde solo con el número.',
    '9',
  ],
  [
    'fa-number',
    'این عدد را با رقم بنویس: سیصد و چهل و هفت هزار و ششصد و دوازده. فقط عدد را بنویس.',
    '347612',
  ],
  ['fi-inessive', 'Kirjoita sana ”käsi” monikon inessiivissä. Vastaa yhdellä sanalla.', 'käsissä'],
  [
    'de-plural',
    'Wie lautet der Plural von „das Wörterbuch“ im Nominativ? Antworte nur mit dem Substantiv.',
    'Wörterbücher',
    ['die Wörterbücher'],
  ],
  [
    'es-number',
    'Escribe este número en cifras: setecientos cincuenta y ocho mil ciento nueve. Responde solo con el número.',
    '758109',
  ],
  [
    'fa-apples',
    'مریم ۲۴ سیب داشت. یک‌سوم آن‌ها را به برادرش داد و سپس ۵ سیب دیگر خرید. حالا چند سیب دارد؟ فقط عدد را بنویس.',
    '21',
  ],
  ['fi-partitive', 'Kirjoita sana ”vesi” yksikön partitiivissa. Vastaa yhdellä sanalla.', 'vettä'],
  [
    'de-days',
    'Vorgestern war Montag. Welcher Wochentag ist übermorgen? Antworte mit einem Wort.',
    'Freitag',
  ],
  [
    'es-subjunctive',
    'Completa la frase con la forma correcta del verbo: «Quiero que tú ___ (venir) a la fiesta». Responde solo con esa forma, en español de España.',
    'vengas',
  ],
  [
    'fa-meeting',
    'جلسه ساعت یک ربع به نه صبح شروع شد و دو ساعت و نیم طول کشید. جلسه چه ساعتی تمام شد؟ با چهار رقم جواب بده، مثلاً 0745.',
    '1115',
    ['11:15'],
  ],
  [
    'fi-days',
    'Toissapäivänä oli maanantai. Mikä viikonpäivä on ylihuomenna? Vastaa yhdellä sanalla.',
    'perjantai',
  ],
  [
    'de-participle',
    'Setze das Verb ins Perfekt: „Gestern habe ich meine Mutter ___ (anrufen).“ Antworte nur mit dem fehlenden Wort.',
    'angerufen',
  ],
  [
    'es-preterite',
    'Completa la frase con el pretérito indefinido: «Ayer ellos ___ (traer) los libros». Responde solo con esa forma.',
    'trajeron',
  ],
  ['fa-stem', 'بن مضارع فعل «دیدن» چیست؟ فقط یک کلمه بنویس.', 'بین'],
];

const END: Readonly<Record<string, string>> = {
  fi: 'Kirjoita vastauksesi viimeiselle riville sanan ANSWER: jälkeen.',
  de: 'Schreibe deine Antwort in die letzte Zeile, nach dem Wort ANSWER:',
  es: 'Escribe tu respuesta en la última línea, después de la palabra ANSWER:',
  fa: 'پاسخ خود را در آخرین خط، بعد از کلمهٔ ANSWER: بنویس.',
};

export const LANGUAGES: readonly AskProblem[] = TASKS.map(([name, question, expected, accept]) => ({
  id: `languages/${name}`,
  prompt: `${question}\n\n${END[name.slice(0, 2)]}`,
  expected,
  ...(accept ? { accept } : {}),
}));
