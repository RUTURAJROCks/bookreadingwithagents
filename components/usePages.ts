import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

const GAP = 48;

/**
 * Lays a chapter out as fixed pages using CSS columns, and keeps the reader's paragraph on the page
 * when the text changes underneath it: a new language, a bigger size, a rotated iPad.
 */
export function usePages(sheet: RefObject<HTMLDivElement | null>, flow: RefObject<HTMLDivElement | null>, contentKey: string) {
  const [page, setPage] = useState(0);
  const [still, setStill] = useState(true);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [count, setCount] = useState(1);
  /** The paragraph being read, and how many pages into it the reader is. */
  const anchor = useRef<{ n: number; offset: number }>({ n: 0, offset: 0 });
  const step = size.width + GAP;

  const spanOf = useCallback(
    (n: number): [number, number] | null => {
      const el = flow.current?.querySelector(`[data-n="${n}"]`);
      if (!el || !size.width) return null;
      const origin = flow.current!.getBoundingClientRect().left;
      const pages = [...el.getClientRects()].map((r) => Math.round((r.left - origin) / step));
      return pages.length ? [Math.min(...pages), Math.max(...pages)] : null;
    },
    [flow, size.width, step],
  );

  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [sheet]);

  const settle = useCallback(() => {
    if (!flow.current || !size.width) return;
    setCount(Math.max(1, Math.round((flow.current.scrollWidth + GAP) / step)));
    const span = spanOf(anchor.current.n);
    if (span) {
      // A first paragraph sits below the chapter title, so both show together.
      setStill(true);
      setPage(Math.min(span[0] + anchor.current.offset, span[1]));
    }
  }, [flow, size.width, spanOf, step]);

  useLayoutEffect(settle, [settle, contentKey, size.height]);
  useEffect(() => {
    document.fonts?.ready.then(settle);
  }, [settle]);

  /** First paragraph with any text on a page, and the first one that starts there. */
  const onPage = useCallback(
    (p: number) => {
      let first = -1;
      let starts = -1;
      for (const el of flow.current?.querySelectorAll('[data-n]') ?? []) {
        const n = Number((el as HTMLElement).dataset.n);
        const span = spanOf(n);
        if (!span || span[1] < p) continue;
        if (span[0] > p) break;
        if (first < 0) first = n;
        if (span[0] === p) {
          starts = n;
          break;
        }
      }
      return { first, starts };
    },
    [flow, spanOf],
  );

  const turnTo = useCallback(
    (p: number) => {
      const { first } = onPage(p);
      if (first >= 0) anchor.current = { n: first, offset: p - spanOf(first)![0] };
      setStill(false);
      setPage(p);
    },
    [onPage, spanOf],
  );

  /** Shows paragraph `n`. With `end`, shows the page where it finishes. */
  const show = useCallback(
    (n: number, end = false) => {
      const span = spanOf(n);
      anchor.current = { n, offset: end && span ? span[1] - span[0] : end ? 999 : 0 };
      if (span) {
        setStill(false);
        setPage(end ? span[1] : span[0]);
      }
    },
    [spanOf],
  );

  const style = {
    columnWidth: size.width || undefined,
    columnGap: GAP,
    transform: `translate3d(${-page * step}px,0,0)`,
  };
  return { page, count, still, style, turnTo, show, onPage };
}
