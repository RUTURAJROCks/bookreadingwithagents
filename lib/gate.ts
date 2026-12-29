import type { Book } from './book';
import { chapterAsked } from './chapters';

export interface Passage {
  n: number;
  text: string;
}

export interface Turn {
  question: string;
  answer: string;
  /** The "read till here" mark in force when this was said. */
  mark: number;
}

const STOP = new Set(
  'the and was were that this with from have had has for not but you your they their them his her she him who what when where why how did does are is it its of to in on at a an as be by or if so do i me my we our about there then than would could will can which into'.split(' '),
);

function terms(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{M}\p{N}]{2,}/gu) ?? []).filter((t) => !STOP.has(t));
}

/** Roughly 15k tokens, which leaves room in the 32k window for the conversation and the answer. */
function budgetFor(book: Book): number {
  return book.lang === 'en' ? 60000 : 24000;
}

/**
 * The position gate. Nothing after `mark` is returned, so nothing after it leaves the reader's device.
 * A chapter the question names goes in first, then recent pages; older ones are chosen by how many of the question's words they contain.
 */
export function passagesUpTo(book: Book, mark: number, question: string, budget = budgetFor(book)): Passage[] {
  const last = Math.min(Math.floor(mark), book.paragraphs.length - 1);
  if (!(last >= 0)) return [];
  const chosen = new Set<number>();
  let used = 0;
  const add = (n: number, limit: number) => {
    const size = book.paragraphs[n].length + 8;
    if (chosen.has(n) || (used + size > limit && chosen.size > 0)) return false;
    chosen.add(n);
    used += size;
    return true;
  };

  const asked = chapterAsked(book, last, question);
  if (asked !== null) {
    const { start } = book.chapters[asked];
    const end = Math.min(book.chapters[asked].end, last + 1);
    let size = 0;
    for (let i = start; i < end; i++) size += book.paragraphs[i].length + 8;
    // A very long chapter is thinned evenly, so its end is there as well as its beginning.
    const every = Math.max(1, size / (budget * 0.85));
    for (let i = 0; start + Math.floor(i * every) < end; i++) add(start + Math.floor(i * every), budget * 0.95);
  }

  // Room left for recent pages. A named chapter takes most of the budget, but never all of it.
  const recent = Math.max(budget * 0.6, Math.min(budget, used + budget * 0.1));
  let n = last;
  while (n >= 0 && (chosen.has(n) || add(n, recent))) n--;

  if (n >= 0) {
    const wanted = new Set(terms(question));
    const older: { n: number; score: number }[] = [];
    for (let i = 0; i <= n; i++) {
      const words = new Set(terms(book.paragraphs[i]));
      let score = 0;
      for (const t of wanted) if (words.has(t)) score++;
      older.push({ n: i, score });
    }
    older.sort((a, b) => b.score - a.score || b.n - a.n);
    for (const o of older) add(o.n, budget);
  }
  return [...chosen].sort((a, b) => a - b).map((i) => ({ n: i, text: book.paragraphs[i] }));
}

/** Earlier turns said with a later mark may mention later events, so they are dropped when the mark moves back. */
export function turnsUpTo(turns: Turn[], mark: number, keep = 6): Turn[] {
  return turns.filter((t) => t.mark <= mark).slice(-keep);
}

/** Names from the pages already read, to help the speech model spell them. */
export function namesUpTo(book: Book, mark: number, max = 50): string[] {
  const counts = new Map<string, number>();
  const from = Math.max(0, mark - 400);
  for (const p of book.paragraphs.slice(from, mark + 1)) {
    // A capitalised word after a lower-case one is not just the start of a sentence.
    for (const m of p.matchAll(/(?<=[a-z,;] )\p{Lu}[\p{L}'-]+(?: \p{Lu}[\p{L}'-]+)*/gu)) {
      if (m[0].length <= 64) counts.set(m[0], (counts.get(m[0]) ?? 0) + 1);
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, max).map(([name]) => name);
}
