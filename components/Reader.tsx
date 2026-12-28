'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type TouchEvent } from 'react';
import { chapterOf, firstReadingParagraph, type Book } from '@/lib/book';
import { translated } from '@/lib/client';
import type { Turn } from '@/lib/gate';
import { importBook } from '@/lib/import';
import type { Lang } from '@/lib/languages';
import { LANGUAGES } from '@/lib/languages';
import { Player } from '@/lib/player';
import { sampleBook } from '@/lib/sample';
import { saved, type Shelf } from '@/lib/store';
import { ContentsDrawer, LanguageMenu } from './Drawers';
import { List, Mic, Pause, Play } from './icons';
import { TalkPanel } from './TalkPanel';
import { usePages } from './usePages';

const SIZES = [16, 18, 20, 23, 27];

export function Reader() {
  const [book, setBook] = useState<Book | null>(null);
  const [shelf, setShelf] = useState<Shelf>({ current: 'sample', books: [] });
  const [place, setPlace] = useState(0);
  const [lang, setLang] = useState<Lang>('en');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [size, setSize] = useState(20);

  const [texts, setTexts] = useState<Record<number, string>>({});
  const [speaking, setSpeaking] = useState<number | null>(null);
  const [status, setStatus] = useState<'stopped' | 'loading' | 'playing'>('stopped');
  const [open, setOpen] = useState<'contents' | 'languages' | null>(null);
  /** 'mark' shows the "Read till here" line. 'talk' is only reachable by confirming it. */
  const [mode, setMode] = useState<'read' | 'mark' | 'talk'>('read');
  const [mark, setMark] = useState(0);
  const [notice, setNotice] = useState('');

  const sheet = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const loaded = useRef('');
  const touch = useRef({ x: 0, y: 0 });

  const chapterIndex = book ? chapterOf(book, place) : 0;
  const chapter = book?.chapters[chapterIndex];
  const reading = status !== 'stopped' && mode === 'read';

  const shown = useMemo(() => {
    if (!book || !chapter) return [];
    return book.paragraphs.slice(chapter.start, chapter.end).map((source, i) => {
      const n = chapter.start + i;
      const text = lang === book.lang ? source : texts[n];
      return { n, text: text ?? source, waiting: text === undefined };
    });
  }, [book, chapter, lang, texts]);

  const contentKey = `${book?.id}:${chapterIndex}:${lang}:${size}:${shown.filter((p) => !p.waiting).length}:${mode === 'mark' ? mark : ''}`;
  const pages = usePages(sheet, flow, contentKey);
  const { show } = pages;
  const pagesRef = useRef(pages);
  pagesRef.current = pages;

  const openBook = useCallback(
    async (next: Book) => {
      const progress = await saved.progress(next.id);
      const at = Math.min(progress?.place ?? firstReadingParagraph(next), next.paragraphs.length - 1);
      player.current?.stop();
      setSpeaking(null);
      setMode('read');
      setTexts({});
      setBook(next);
      setLang(progress?.lang ?? next.lang);
      setTurns(progress?.turns ?? []);
      setPlace(at);
      show(at);
      loaded.current = next.id;
    },
    [show],
  );

  // Opens at the paragraph where the reader stopped.
  const openRef = useRef(openBook);
  openRef.current = openBook;
  useEffect(() => {
    player.current = new Player({
      status: setStatus,
      paragraph: (n) => {
        setSpeaking(n);
        setPlace(n);
        showRef.current(n);
      },
      error: setNotice,
    });
    (async () => {
      const [onShelf, textSize] = [await saved.shelf(), await saved.textSize()];
      if (textSize) setSize(textSize);
      if (onShelf) setShelf(onShelf);
      const current = onShelf && onShelf.current !== 'sample' ? await saved.book(onShelf.current) : undefined;
      await openRef.current(current ?? sampleBook);
    })();
    return () => player.current?.stop();
  }, []);
  const showRef = useRef(show);
  showRef.current = show;

  useEffect(() => {
    if (book && loaded.current === book.id) saved.setProgress(book.id, { place, lang, turns: turns.slice(-30) });
  }, [book, place, lang, turns]);

  // Translate the page in view and a little ahead, never the whole book.
  useEffect(() => {
    if (!book || !chapter || lang === book.lang) return;
    let live = true;
    (async () => {
      try {
        // What comes next first, then anything earlier that shares the page.
        const { first } = pagesRef.current.onPage(pagesRef.current.page);
        const next = Array.from({ length: Math.min(8, chapter.end - place) }, (_, i) => place + i);
        const earlier = first >= 0 && first < place ? Array.from({ length: place - first }, (_, i) => first + i) : [];
        for (const n of [...next, ...earlier]) {
          const text = await translated(book, lang, n);
          if (!live) return;
          setTexts((t) => (t[n] === text ? t : { ...t, [n]: text }));
        }
      } catch (e) {
        if (live) setNotice((e as Error).message);
      }
    })();
    return () => {
      live = false;
    };
  }, [book, chapter, lang, place]);

  const jump = useCallback(
    (n: number, end = false) => {
      setPlace(n);
      show(n, end);
    },
    [show],
  );

  const turn = useCallback(
    (by: 1 | -1) => {
      if (!book || !chapter) return;
      const to = pages.page + by;
      if (to >= 0 && to < pages.count) {
        pages.turnTo(to);
        const { first, starts } = pages.onPage(to);
        if (first >= 0 && mode === 'read') setPlace(starts >= 0 ? starts : first);
      } else if (mode === 'read') {
        if (by > 0 && chapter.end < book.paragraphs.length) jump(chapter.end);
        if (by < 0 && chapter.start > 0) jump(chapter.start - 1, true);
      }
    },
    [book, chapter, jump, mode, pages],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      const on = e.target as HTMLElement;
      // Space presses a focused button; the arrow keys always turn the page.
      if (open || on.closest('input') || (e.key === ' ' && on.closest('button'))) return;
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) turn(1);
      else if (['ArrowLeft', 'PageUp'].includes(e.key)) turn(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, turn]);

  if (!book || !chapter) return <main className="reader" aria-busy="true"><div /><div className="sheet" ref={sheet} /></main>;

  const listen = (from: number, language = lang) => {
    setNotice('');
    player.current!.unlock();
    player.current!.read(book, language, from);
  };

  const pause = () => player.current!.stop();

  const startMark = () => {
    const first = pages.onPage(pages.page).first;
    const heard = speaking !== null && pages.onPage(pages.page).first <= speaking && chapterOf(book, speaking) === chapterIndex;
    pause();
    setNotice('');
    setMark(heard && speaking === place ? speaking : first >= 0 ? first : place);
    setMode('mark');
  };

  const moveMark = (n: number) => {
    const to = Math.max(chapter.start, Math.min(n, chapter.end - 1));
    setMark(to);
    show(to, true);
  };

  const closeTalk = () => {
    pause();
    setMode('read');
  };

  const chooseLanguage = (next: Lang) => {
    setOpen(null);
    if (next === lang) return;
    const from = speaking !== null && reading ? speaking : place;
    setTexts({});
    setLang(next);
    if (reading) listen(from, next);
  };

  const addBook = async (file: File) => {
    try {
      setNotice('Opening the book…');
      const next = await importBook(file);
      const books = [{ id: next.id, title: next.title }, ...shelf.books.filter((b) => b.id !== next.id)];
      await saved.setBook(next);
      setShelf({ current: next.id, books });
      await saved.setShelf({ current: next.id, books });
      await openBook(next);
      setOpen(null);
      setNotice('');
    } catch (e) {
      setNotice((e as Error).message);
    }
  };

  const switchBook = async (id: string) => {
    const next = id === 'sample' ? sampleBook : await saved.book(id);
    if (!next) return setNotice('That book is no longer stored on this device.');
    setShelf({ ...shelf, current: id });
    await saved.setShelf({ ...shelf, current: id });
    await openBook(next);
    setOpen(null);
  };

  const onTap = (e: MouseEvent) => {
    if (window.getSelection()?.toString()) return;
    const n = Number((e.target as HTMLElement).closest<HTMLElement>('[data-n]')?.dataset.n ?? NaN);
    if (mode === 'mark') {
      if (!Number.isNaN(n)) setMark(n);
      return;
    }
    const box = sheet.current!.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    if (x < 0.22) turn(-1);
    else if (x > 0.78) turn(1);
    else if (reading && !Number.isNaN(n)) listen(n);
  };

  const onTouchStart = (e: TouchEvent) => Object.assign(touch.current, { x: e.touches[0].clientX, y: e.touches[0].clientY });
  const onTouchEnd = (e: TouchEvent) => {
    const dx = e.changedTouches[0].clientX - touch.current.x;
    const dy = e.changedTouches[0].clientY - touch.current.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1);
  };

  return (
    <main className={`reader ${mode === 'mark' ? 'marking' : ''}`}>
      <header className="top">
        <button className="quiet where" onClick={() => setOpen('contents')}>
          <List size={20} />
          <span className="where">{chapter.title}</span>
        </button>
        <span className="size" aria-label="Page">{pages.page + 1} of {pages.count}</span>
      </header>

      <div className="sheet" ref={sheet} onClick={onTap} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div ref={flow} className={`flow ${pages.still ? 'still' : ''}`} style={{ ...pages.style, fontSize: size }} lang={lang}>
          <h2 lang={book.lang}>{chapter.title}</h2>
          {shown.map(({ n, text, waiting }) => (
            <p
              key={n}
              data-n={n}
              lang={waiting ? book.lang : undefined}
              className={[
                reading && speaking === n && 'speaking',
                waiting && 'waiting',
                mode !== 'read' && n === mark && 'mark',
                mode === 'mark' && n > mark && 'ahead',
              ].filter(Boolean).join(' ') || undefined}
            >
              {text}
            </p>
          ))}
        </div>
      </div>

      {mode === 'read' && (
        <nav className="bar" aria-label="Reading">
          <button className="quiet" onClick={() => (reading ? pause() : listen(place))}>
            {reading ? <Pause /> : <Play />}
            {status === 'loading' && reading ? 'Getting ready' : reading ? 'Pause' : 'Listen'}
          </button>
          <button className="mic" onClick={startMark} aria-label="Talk about the book">
            <Mic size={28} />
          </button>
          <button className="quiet" onClick={() => setOpen('languages')} aria-label={`Language: ${LANGUAGES[lang].name}`}>
            <span lang={lang}>{LANGUAGES[lang].native}</span>
          </button>
        </nav>
      )}

      {mode === 'mark' && (
        <section className="panel" aria-label="Read till here">
          <p>Have you read till here? Tap a paragraph to move the line.</p>
          <div className="row">
            <button className="second" onClick={() => moveMark(mark - 1)} disabled={mark <= chapter.start}>Earlier</button>
            <button className="second" onClick={() => moveMark(mark + 1)} disabled={mark >= chapter.end - 1}>Later</button>
            <button className="push" onClick={closeTalk}>Cancel</button>
            <button
              className="primary"
              onClick={() => {
                player.current!.unlock();
                setPlace(mark);
                setMode('talk');
              }}
            >
              Yes, open the mic
            </button>
          </div>
        </section>
      )}

      {mode === 'talk' && (
        <TalkPanel
          book={book}
          mark={mark}
          lang={lang}
          turns={turns}
          onTurn={(t) => setTurns((all) => [...all, t])}
          player={player.current!}
          speaking={status !== 'stopped'}
          onMoveMark={() => {
            pause();
            setMode('mark');
          }}
          onClose={closeTalk}
        />
      )}

      {notice && (
        <div className="notice" role="status">
          {notice}
          <button onClick={() => setNotice('')}>OK</button>
        </div>
      )}

      {open && <button className="veil" aria-label="Close" onClick={() => setOpen(null)} />}
      {open === 'contents' && (
        <ContentsDrawer
          book={book}
          current={chapterIndex}
          shelf={shelf}
          onChapter={(i) => {
            pause();
            jump(book.chapters[i].start);
            setOpen(null);
          }}
          onFile={addBook}
          onBook={switchBook}
          canShrink={size > SIZES[0]}
          canGrow={size < SIZES.at(-1)!}
          onSize={(by) => {
            const next = SIZES[Math.max(0, Math.min(SIZES.length - 1, SIZES.indexOf(size) + by))] ?? 20;
            setSize(next);
            saved.setTextSize(next);
          }}
        />
      )}
      {open === 'languages' && <LanguageMenu lang={lang} onChoose={chooseLanguage} />}
    </main>
  );
}
