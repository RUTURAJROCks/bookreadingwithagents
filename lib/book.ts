import { detectLang, type Lang } from './languages';
import { standardPages, tidyPages, type PageStart } from './pages';

/** Paragraphs carry one running number across the whole book: every feature follows that number. */
export interface Book {
  id: string;
  title: string;
  author: string;
  lang: Lang;
  paragraphs: string[];
  chapters: Chapter[];
  pages: PageStart[];
  /** True when the pages are the ones in the file, false when it has none and they are a standard length. */
  printed: boolean;
}

export interface Chapter {
  title: string;
  /** First paragraph, inclusive. */
  start: number;
  /** Last paragraph, exclusive. */
  end: number;
}

export interface DraftChapter {
  title: string;
  paragraphs: string[];
  /** Page starts found in the file. `n` counts paragraphs within this chapter. */
  pages?: PageStart[];
}

export function hashText(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0');
}

export function makeBook(meta: { title: string; author?: string; id?: string }, drafts: DraftChapter[]): Book {
  const paragraphs: string[] = [];
  const chapters: Chapter[] = [];
  const found: PageStart[] = [];
  for (const draft of drafts) {
    const start = paragraphs.length;
    const clean: string[] = [];
    /** Where each draft paragraph ended up, since empty ones are dropped. */
    const moved = draft.paragraphs.map((p) => {
      const text = p.replace(/\s+/g, ' ').trim();
      return text ? clean.push(text) - 1 : clean.length;
    });
    for (const p of draft.pages ?? []) found.push({ ...p, n: start + (moved[p.n] ?? clean.length) });
    if (!clean.length) continue;
    paragraphs.push(...clean);
    chapters.push({ title: draft.title.trim() || `Section ${chapters.length + 1}`, start, end: paragraphs.length });
  }
  if (!paragraphs.length) throw new Error('No readable text was found in this file.');
  const all = paragraphs.join('\n');
  const pages = tidyPages(paragraphs, found);
  const printed = pages.length > 1;
  return {
    id: meta.id ?? hashText(all),
    title: meta.title.trim() || 'Untitled',
    author: meta.author?.trim() ?? '',
    lang: detectLang(all),
    paragraphs,
    chapters,
    pages: printed ? pages : standardPages(paragraphs, chapters),
    printed,
  };
}

/** Standard pages are worked out afresh. Books saved before pages were kept have only those until the file is opened again. */
export function withPages(book: Book): Book {
  return book.printed ? book : { ...book, pages: standardPages(book.paragraphs, book.chapters), printed: false };
}

export function chapterOf(book: Book, paragraph: number): number {
  const i = book.chapters.findIndex((c) => paragraph < c.end);
  return i < 0 ? book.chapters.length - 1 : i;
}

const FRONT_MATTER = /copyright|contents|dedication|cover|title page|also by|praise|about the|acknowledg|publisher|newsletter|begin reading/i;

/** Where a newly opened book starts: the first real chapter, past the cover and copyright pages. */
export function firstReadingParagraph(book: Book): number {
  const chapter = book.chapters.find(
    (c) =>
      !FRONT_MATTER.test(c.title) &&
      book.paragraphs.slice(c.start, c.end).reduce((n, p) => n + p.length, 0) > 1500,
  );
  return chapter?.start ?? 0;
}
