import { detectLang, type Lang } from './languages';

/** Paragraphs carry one running number across the whole book: every feature follows that number. */
export interface Book {
  id: string;
  title: string;
  author: string;
  lang: Lang;
  paragraphs: string[];
  chapters: Chapter[];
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
  for (const draft of drafts) {
    const clean = draft.paragraphs.map((p) => p.replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (!clean.length) continue;
    const start = paragraphs.length;
    paragraphs.push(...clean);
    chapters.push({ title: draft.title.trim() || `Section ${chapters.length + 1}`, start, end: paragraphs.length });
  }
  if (!paragraphs.length) throw new Error('No readable text was found in this file.');
  const all = paragraphs.join('\n');
  return {
    id: meta.id ?? hashText(all),
    title: meta.title.trim() || 'Untitled',
    author: meta.author?.trim() ?? '',
    lang: detectLang(all),
    paragraphs,
    chapters,
  };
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
