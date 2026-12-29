import { chapterOf, firstReadingParagraph, type Book } from './book';

/** A chapter the reader has begun, as the AI is told about it. Later chapters are never listed. */
export interface ChapterNote {
  /** Its first paragraph. */
  from: number;
  number: number | null;
  title: string;
  finished: boolean;
}

const WORDS: string[][] = [
  ['one', 'first', '1st', 'पहला', 'पहले', 'पहली', 'पहिला', 'पहिल्या', 'पहिले', 'एक', 'वन', 'પહેલું', 'પહેલા', 'முதல்', 'మొదటి'],
  ['two', 'second', '2nd', 'दूसरा', 'दूसरे', 'दूसरी', 'दुसरा', 'दुसऱ्या', 'दुसरे', 'दो', 'दोन', 'टू', 'બીજું', 'બીજા', 'இரண்டாம்', 'రెండవ', 'రెండో'],
  ['three', 'third', '3rd', 'तीसरा', 'तीसरे', 'तीसरी', 'तिसरा', 'तिसऱ्या', 'तीन', 'थ्री', 'ત્રીજું', 'ત્રીજા', 'மூன்றாம்', 'మూడవ', 'మూడో'],
  ['four', 'fourth', '4th', 'चौथा', 'चौथे', 'चौथी', 'चौथ्या', 'चार'],
  ['five', 'fifth', '5th', 'पाँचवाँ', 'पांचवा', 'पाँचवें', 'पांचवें', 'पाचवा', 'पाचव्या', 'पाँच', 'पांच', 'पाच'],
  ['six', 'sixth', '6th', 'छठा', 'छठे', 'सहावा', 'सहाव्या', 'छह', 'सहा'],
  ['seven', 'seventh', '7th', 'सातवाँ', 'सातवां', 'सातवें', 'सातवा', 'सातव्या', 'सात'],
  ['eight', 'eighth', '8th', 'आठवाँ', 'आठवां', 'आठवें', 'आठवा', 'आठव्या', 'आठ'],
  ['nine', 'ninth', '9th', 'नौवाँ', 'नौवां', 'नौवें', 'नववा', 'नवव्या', 'नौ', 'नऊ'],
  ['ten', 'tenth', '10th', 'दसवाँ', 'दसवां', 'दसवें', 'दहावा', 'दहाव्या', 'दस', 'दहा'],
];
const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii', 'xiii', 'xiv', 'xv', 'xvi', 'xvii', 'xviii', 'xix', 'xx'];

const split = (s: string) => s.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
function toNumber(word: string | undefined): number | null {
  if (!word) return null;
  if (/^\p{Nd}{1,3}$/u.test(word)) return Number([...word].map((c) => (/\d/.test(c) ? c : String(digit(c)))).join(''));
  const i = WORDS.findIndex((w) => w.includes(word));
  return i < 0 ? null : i + 1;
}
/** Digits of any script sit in runs of ten. */
export function digit(c: string): number {
  let zero = c.codePointAt(0)!;
  while (/\p{Nd}/u.test(String.fromCodePoint(zero - 1)) && c.codePointAt(0)! - zero < 9) zero--;
  return c.codePointAt(0)! - zero;
}

/** The number a reader would use for each chapter: the one in its title, or its place after the front matter. */
function numbers(book: Book): (number | null)[] {
  const titled = book.chapters.map((c) => {
    const [first, second] = split(c.title);
    if (first === 'chapter') return toNumber(second) ?? (ROMAN.indexOf(second) + 1 || null);
    return /^\d{1,3}$/.test(first ?? '') ? Number(first) : null;
  });
  if (titled.some((n) => n !== null)) return titled;
  const start = chapterOf(book, firstReadingParagraph(book));
  return book.chapters.map((_, i) => (i < start ? null : i - start + 1));
}

export function chaptersUpTo(book: Book, mark: number): ChapterNote[] {
  const all = numbers(book);
  return book.chapters.flatMap((c, i) =>
    c.start <= mark ? [{ from: c.start, number: all[i], title: c.title, finished: c.end - 1 <= mark }] : [],
  );
}

const CHAPTER = /^(chapter|chapters|अध्याय|चैप्टर|चॅप्टर|पाठ|प्रकरण|धडा|પ્રકરણ|અધ્યાય|ચેપ્ટર|அத்தியாயம்|அத்தியாயத்தை|అధ్యాయం|చాప్టర్)/;
const THIS = new Set(['this', 'current', 'इस', 'यह', 'या', 'ह्या', 'આ', 'இந்த', 'ఈ']);
const BEFORE = new Set(['last', 'previous', 'पिछला', 'पिछले', 'पिछली', 'मागचा', 'मागच्या', 'मागील', 'છેલ્લા', 'પાછલા', 'முந்தைய', 'గత']);

/** The chapter a question is about, when it names one the reader has begun: "chapter 1", "पहला अध्याय", "the last chapter", or a title. */
export function chapterAsked(book: Book, mark: number, question: string): number | null {
  const words = split(question);
  const begun = chaptersUpTo(book, mark);
  const now = chapterOf(book, mark);
  for (let i = 0; i < words.length; i++) {
    if (!CHAPTER.test(words[i])) continue;
    const near = [words[i + 1], words[i - 1]];
    if (words[i + 1] === 'number' || words[i + 1] === 'नंबर') near.unshift(words[i + 2]);
    for (const word of near) {
      const n = toNumber(word);
      if (n !== null) {
        const found = begun.findIndex((c) => c.number === n);
        return found < 0 ? null : found;
      }
      if (THIS.has(word)) return now;
      if (BEFORE.has(word)) return Math.max(0, now - 1);
    }
  }
  const asked = ` ${words.join(' ')} `;
  const named = begun.findIndex((c) => {
    const title = split(c.title.replace(/^\s*\d+[\s.:)-]*/, '')).join(' ');
    return title.length >= 6 && title.includes(' ') && asked.includes(` ${title} `);
  });
  return named < 0 ? null : named;
}
