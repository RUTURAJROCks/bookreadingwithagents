import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import type { Book } from '@/lib/book';
import { slicesOf } from '@/lib/pages';

/** The smallest text used to make a page fit, and the largest a reader can choose. */
export const SMALLEST = 14.5;
export const LARGEST = 30;

/** Which part of a page to show: the character `at` of the text shown for paragraph `n`, or its start or end. */
export type Want = { n: number; at: number } | 'start' | 'end' | null;

/**
 * Sizes the text so a whole page of the book fits on its sheet. Where it cannot, on a phone or at a size the
 * reader chose, the page stays in one piece and scrolls.
 */
export function useBookPage(
  sheet: RefObject<HTMLDivElement | null>,
  spread: RefObject<HTMLDivElement | null>,
  options: { book: Book | null; contentKey: string; chosen?: number; frozen: boolean; want: RefObject<Want>; request: number },
) {
  const { book, contentKey, chosen, frozen, want, request } = options;
  const [box, setBox] = useState({ width: 0, height: 0 });
  const [fontSize, setFontSize] = useState(18);
  const [more, setMore] = useState(false);
  /** Whether the voice's line was in view a moment ago. If the reader has scrolled away, the page is left alone. */
  const following = useRef(true);

  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ width: el.clientWidth, height: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [sheet, book === null]);

  const measure = useCallback(() => {
    const el = sheet.current;
    if (el) setMore(el.scrollHeight - el.clientHeight - el.scrollTop > 8);
  }, [sheet]);

  /** Where character `at` of paragraph `n` is, measured from the top of what is in view. */
  const spotOf = useCallback(
    (n: number, at: number) => {
      const parts = [...(spread.current?.querySelectorAll<HTMLElement>(`[data-n="${n}"]`) ?? [])];
      const el = parts.findLast((p) => Number(p.dataset.from) <= at) ?? parts[0];
      const text = el?.firstChild;
      if (!el || !text) return null;
      const length = text.textContent!.length;
      const i = Math.max(0, Math.min(at - Number(el.dataset.from), length - 1));
      const range = document.createRange();
      range.setStart(text, i);
      range.setEnd(text, Math.min(i + 1, length));
      const rect = range.getClientRects()[0] ?? el.getBoundingClientRect();
      const top = sheet.current!.getBoundingClientRect().top;
      return { top: rect.top - top, bottom: rect.bottom - top };
    },
    [sheet, spread],
  );

  /** Keeps the spoken line in view on a page that scrolls. */
  const follow = useCallback(
    (n: number, at: number) => {
      const el = sheet.current;
      const spot = spotOf(n, at);
      if (!el || !spot) return;
      const seen = spot.top >= -4 && spot.bottom <= el.clientHeight - 12;
      if (!seen && following.current) el.scrollBy({ top: spot.top - el.clientHeight * 0.2, behavior: 'smooth' });
      following.current = seen;
    },
    [sheet, spotOf],
  );

  const settle = useCallback(() => {
    const [view, el] = [sheet.current, spread.current];
    if (!view || !el || !box.width || !book) return;
    const fits = () => view.scrollHeight <= view.clientHeight + 1;
    let size = chosen ?? fontSize;
    if (!chosen && !frozen) {
      // Begin from the size that suits a full page of this book, so the text does not change size from page to page.
      size = typicalSize(book, el.querySelector('p')?.clientWidth ?? box.width, box.height);
      el.style.fontSize = `${size}px`;
      while (!fits() && size > SMALLEST) el.style.fontSize = `${(size -= 0.5)}px`;
    }
    el.style.fontSize = `${size}px`;
    setFontSize(size);
    const to = want.current;
    if (to === 'start') view.scrollTop = 0;
    else if (to === 'end') view.scrollTop = view.scrollHeight;
    else if (to) {
      const spot = spotOf(to.n, to.at);
      if (spot && (spot.top < 0 || spot.bottom > view.clientHeight - 34)) view.scrollTop += spot.top - view.clientHeight * 0.4;
    }
    following.current = true;
    measure();
  }, [book, box, chosen, fontSize, frozen, measure, sheet, spotOf, spread, want]);

  const settleRef = useRef(settle);
  settleRef.current = settle;
  useLayoutEffect(() => settleRef.current(), [box, contentKey, chosen, frozen, request, book]);
  useEffect(() => {
    document.fonts?.ready.then(() => settleRef.current());
  }, [book]);

  /** Moves down or up a page that scrolls. False when there is nothing more that way. */
  const scroll = useCallback(
    (by: 1 | -1) => {
      const el = sheet.current!;
      const left = by > 0 ? el.scrollHeight - el.clientHeight - el.scrollTop : el.scrollTop;
      if (left <= 8) return false;
      want.current = null;
      el.scrollBy({ top: by * el.clientHeight * 0.85, behavior: 'smooth' });
      return true;
    },
    [sheet, want],
  );

  return { fontSize, more, measure, follow, scroll };
}

let known: { id: string; chars: number } | undefined;
function typicalSize(book: Book, width: number, height: number): number {
  const id = `${book.id}:${book.pages.length}`;
  if (known?.id !== id) {
    // Each paragraph leaves about half a line empty.
    const sizes = book.pages.map((_, i) => slicesOf(book, i).reduce((n, s) => n + s.to - s.from + 32, 0)).sort((a, b) => a - b);
    known = { id, chars: sizes[Math.floor(sizes.length * 0.9)] ?? 1500 };
  }
  // A letter is about 0.47 times as wide as the text size, and a line 1.55 times as tall.
  const size = Math.sqrt((width * height * 0.94) / (known.chars * 0.47 * 1.55));
  return Math.round(Math.max(SMALLEST, Math.min(22, size)) * 2) / 2;
}
