import type { Book, Chapter } from './book';

/** Where a page of the book begins: a paragraph, and how many characters into it. */
export interface PageStart {
  n: number;
  at: number;
  /** The number printed on the page. Empty when the page has none, as in front matter. */
  label: string;
}

/** The part of a paragraph that is on one page. */
export interface Slice {
  n: number;
  from: number;
  to: number;
}

const SENTENCE_END = /[.!?।]+["'”’)\]]*\s+/g;

/** A full page of a paperback: 30 lines of about 60 letters. Used when a file does not say where its printed pages begin. */
const LINES = 30;
const LETTERS = 60;
/** The title and the space around it at the start of a chapter. */
const OPENING = 7;

/** Pages filled to the bottom, as in a printed book. Each chapter starts a new one. */
export function standardPages(paragraphs: string[], chapters: Chapter[]): PageStart[] {
  const pages: PageStart[] = [];
  const add = (n: number, at: number) => pages.push({ n, at, label: String(pages.length + 1) });
  for (const chapter of chapters) {
    add(chapter.start, 0);
    let left = LINES - OPENING;
    for (let n = chapter.start; n < chapter.end; n++) {
      const text = paragraphs[n];
      let from = 0;
      for (;;) {
        const lines = Math.ceil((text.length - from) / LETTERS);
        if (lines <= left) {
          left -= lines;
          break;
        }
        // No single line of a paragraph is left alone at the foot or the top of a page.
        const take = Math.min(left, lines - 2);
        if (take >= 2) {
          const room = from + take * LETTERS;
          const sentence = [...text.slice(from, room).matchAll(SENTENCE_END)].map((m) => from + m.index + m[0].length).at(-1) ?? 0;
          from = sentence > room - 2 * LETTERS ? sentence : text.lastIndexOf(' ', room) + 1 || room;
        }
        add(n, from);
        left = LINES;
      }
    }
  }
  return pages;
}

/** The pages seen together when the book lies open: even numbers on the left, as printed. Null is a blank side. */
export function openPages(book: Book, page: number): [number | null, number | null] {
  const number = (i: number) => (book.printed && /^\d+$/.test(book.pages[i]?.label ?? '') ? Number(book.pages[i].label) : null);
  const own = number(page);
  if (own === null) {
    // Without printed numbers, pages simply go in pairs.
    const first = book.printed ? 0 : page - (page % 2);
    const left = book.printed ? page - ((page - first) % 2) : first;
    return [left, left + 1 < book.pages.length && number(left + 1) === null ? left + 1 : null];
  }
  if (own % 2) return [number(page - 1) === own - 1 ? page - 1 : null, page];
  return [page, number(page + 1) === own + 1 ? page + 1 : null];
}

/** Puts the starts found in a file in order, at word starts, with no page left empty. */
export function tidyPages(paragraphs: string[], found: PageStart[]): PageStart[] {
  const pages: PageStart[] = [];
  for (const { n, at, label } of found) {
    const text = paragraphs[n];
    if (text === undefined) continue;
    let start = Math.max(0, Math.min(at, text.length));
    while (start > 0 && start < text.length && !/\s/.test(text[start - 1])) start--;
    const page = start >= text.length ? { n: n + 1, at: 0, label } : { n, at: start, label };
    if (page.n >= paragraphs.length) continue;
    const last = pages.at(-1);
    if (last && (page.n < last.n || (page.n === last.n && page.at < last.at))) continue;
    if (last && page.n === last.n && page.at === last.at) pages[pages.length - 1] = page;
    else pages.push(page);
  }
  if (pages[0] && (pages[0].n > 0 || pages[0].at > 0)) pages.unshift({ n: 0, at: 0, label: '' });
  return pages;
}

/** Finds the place in a translation that matches `at` in the source. Prefers a sentence end close by, then a word. */
export function matchPlace(source: string, at: number, text: string): number {
  if (text === source || at <= 0) return Math.min(at, text.length);
  if (at >= source.length) return text.length;
  const goal = (at / source.length) * text.length;
  const near = (places: number[]) => places.toSorted((a, b) => Math.abs(a - goal) - Math.abs(b - goal))[0];
  const sentence = near([...text.matchAll(SENTENCE_END)].map((m) => m.index + m[0].length));
  if (sentence !== undefined && Math.abs(sentence - goal) <= text.length * 0.08) return sentence;
  return near([...text.matchAll(/\s+/g)].map((m) => m.index + m[0].length)) ?? Math.round(goal);
}

/** The page that holds character `at` of paragraph `n`. Pass `text` when `at` counts along a translation. */
export function pageOf(book: Book, n: number, at = 0, text = book.paragraphs[n]): number {
  let low = 0;
  let high = book.pages.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (book.pages[mid].n <= n) low = mid;
    else high = mid - 1;
  }
  while (low > 0 && book.pages[low].n === n && matchPlace(book.paragraphs[n], book.pages[low].at, text) > at) low--;
  return low;
}

/** What is on a page, as parts of the source text. */
export function slicesOf(book: Book, page: number): Slice[] {
  const start = book.pages[page];
  const next = book.pages[page + 1] ?? { n: book.paragraphs.length, at: 0 };
  const slices: Slice[] = [];
  for (let n = start.n; n < book.paragraphs.length && (n < next.n || (n === next.n && next.at > 0)); n++) {
    slices.push({ n, from: n === start.n ? start.at : 0, to: n === next.n ? next.at : book.paragraphs[n].length });
  }
  return slices;
}
