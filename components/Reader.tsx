'use client';

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent, type TouchEvent } from 'react';
import { chapterOf, firstReadingParagraph, type Book } from '@/lib/book';
import { translated } from '@/lib/client';
import type { Turn } from '@/lib/gate';
import { importBook } from '@/lib/import';
import type { Lang } from '@/lib/languages';
import { LANGUAGES } from '@/lib/languages';
import { matchPlace, openPages, pageOf, slicesOf } from '@/lib/pages';
import { Player } from '@/lib/player';
import { sampleBook } from '@/lib/sample';
import { saved, type SceneChoice, type Shelf } from '@/lib/store';
import { ContentsDrawer, LanguageMenu, SceneMenu } from './Drawers';
import { Close, Landscape, List, Mic, OnePage, Pause, Play, TwoPages } from './icons';
import { Falling, Scenery, sceneOf } from './Scene';
import { QuestionPanel } from './QuestionPanel';
import { TalkPanel } from './TalkPanel';
import { LARGEST, SMALLEST, useBookPage, type Want } from './useBookPage';

export function Reader() {
  const [book, setBook] = useState<Book | null>(null);
  const [shelf, setShelf] = useState<Shelf>({ current: 'sample', books: [] });
  /** The page of the book on screen, and the paragraph the reader has got to on it. */
  const [page, setPage] = useState(0);
  const [place, setPlace] = useState(0);
  const [lang, setLang] = useState<Lang>('en');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [chosen, setChosen] = useState<number>();
  const [scene, setScene] = useState<SceneChoice>({ name: 'plain', over: true });
  const [layout, setLayout] = useState<'single' | 'double'>('single');
  /** Wide enough for two pages side by side. */
  const [wide, setWide] = useState(false);
  const [forward, setForward] = useState(true);
  const [request, setRequest] = useState(0);

  const [texts, setTexts] = useState<Record<number, string>>({});
  const [speaking, setSpeaking] = useState<number | null>(null);
  const [status, setStatus] = useState<'stopped' | 'loading' | 'playing'>('stopped');
  const [open, setOpen] = useState<'contents' | 'languages' | 'scenes' | null>(null);
  /** 'mark' shows the "Read till here" line. 'talk' is only reachable by confirming it. */
  const [mode, setMode] = useState<'read' | 'mark' | 'talk' | 'question'>('read');
  /** The chapter being asked about, and the paragraph that answers it, highlighted until the page turns. */
  const [asked, setAsked] = useState(0);
  const [found, setFound] = useState<number | null>(null);
  const [mark, setMark] = useState(0);
  const [notice, setNotice] = useState('');

  const sheet = useRef<HTMLDivElement>(null);
  const flow = useRef<HTMLDivElement>(null);
  const player = useRef<Player | null>(null);
  const loaded = useRef('');
  const touch = useRef({ x: 0, y: 0 });

  const want = useRef<Want>(null);
  /** The page the voice is on, so the book follows it only while the reader is on that page too. */
  const voicePage = useRef(-1);
  const leave = useRef(() => {});

  const reading = status !== 'stopped' && mode === 'read';
  /** The page or two on screen. Null is a blank side of an open book. */
  const leaves = useMemo((): (number | null)[] => (!book ? [] : layout === 'double' && wide ? openPages(book, page) : [page]), [book, layout, page, wide]);
  const slices = useMemo(() => (book ? leaves.flatMap((p) => (p === null ? [] : slicesOf(book, p).map((s) => ({ ...s, page: p })))) : []), [book, leaves]);
  const chapterIndex = book ? chapterOf(book, slices[0]?.n ?? 0) : 0;
  const chapter = book?.chapters[chapterIndex];
  const contentPages = leaves.filter((p) => p !== null);

  const shown = useMemo(() => {
    if (!book) return [];
    return slices.map(({ n, from, to, page }) => {
      const source = book.paragraphs[n];
      const translation = lang === book.lang ? source : texts[n];
      const text = translation ?? source;
      const [start, end] = [matchPlace(source, from, text), matchPlace(source, to, text)];
      return {
        n,
        page,
        from: start,
        text: text.slice(start, end),
        waiting: translation === undefined,
        begins: from === 0,
        ends: to === source.length,
        finishes: to === source.length ? book.chapters.findIndex((c) => c.end - 1 === n) : -1,
        title: from === 0 ? book.chapters.find((c) => c.start === n)?.title : undefined,
      };
    });
  }, [book, lang, slices, texts]);

  const contentKey = `${leaves}:${lang}:${shown.filter((p) => !p.waiting).length}:${mode === 'mark' ? mark : ''}`;
  const view = useBookPage(sheet, flow, { book, contentKey, chosen, frozen: mode !== 'read', want, request });
  useEffect(() => {
    const query = matchMedia('(min-width: 900px) and (min-aspect-ratio: 6/5)');
    const update = () => setWide(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  const pageRef = useRef(page);
  pageRef.current = page;

  const goTo = useCallback((to: number, show: Want = null) => {
    want.current = show ?? 'start';
    setForward(to >= pageRef.current);
    pageRef.current = to;
    setPage(to);
    setRequest((r) => r + 1);
  }, []);

  /** Shows character `at` of paragraph `n`, counted along `text`. */
  const show = useCallback(
    (of: Book, n: number, at = 0, text?: string) => goTo(pageOf(of, n, at, text), { n, at }),
    [goTo],
  );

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
      const last = progress?.page;
      if (last !== undefined && last < next.pages.length && slicesOf(next, last).some((s) => s.n === at)) goTo(last);
      else show(next, at);
      loaded.current = next.id;
    },
    [goTo, show],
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
      },
      position: (n, at, text) => followRef.current(n, at, text),
      error: setNotice,
    });
    (async () => {
      const [onShelf, textSize, savedScene, savedLayout] = await Promise.all([saved.shelf(), saved.textSize(), saved.scene(), saved.layout()]);
      if (savedLayout) setLayout(savedLayout);
      if (textSize) setChosen(textSize);
      if (savedScene) setScene(savedScene);
      if (onShelf) setShelf(onShelf);
      const current = onShelf && onShelf.current !== 'sample' ? await saved.book(onShelf.current) : undefined;
      await openRef.current(current ?? sampleBook);
    })();
    return () => player.current?.stop();
  }, []);
  /** Turns the page at the word where the voice crosses over, even in the middle of a paragraph. */
  const follow = (n: number, at: number, text: string) => {
    if (!book || mode !== 'read') return;
    const to = pageOf(book, n, at, text);
    const before = voicePage.current;
    voicePage.current = to;
    if (leaves.includes(to)) view.follow(n, at);
    else if (before === -1 || leaves.includes(before)) goTo(to, { n, at });
  };
  const followRef = useRef(follow);
  followRef.current = follow;

  useEffect(() => {
    if (book && loaded.current === book.id) saved.setProgress(book.id, { place, page, lang, turns: turns.slice(-30) });
  }, [book, place, page, lang, turns]);

  // Translate the page in view and a little ahead, never the whole book.
  useEffect(() => {
    if (!book || lang === book.lang) return;
    let live = true;
    (async () => {
      try {
        const from = slices[0].n;
        const until = Math.min(book.paragraphs.length, slices.at(-1)!.n + 5);
        const next = Array.from({ length: until - from }, (_, i) => from + i);
        for (const n of next) {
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
  }, [book, lang, slices]);

  const turn = useCallback(
    (by: 1 | -1, scrollFirst = true) => {
      if (!book || (scrollFirst && view.scroll(by))) return;
      const shownPages = leaves.filter((p) => p !== null);
      const to = by > 0 ? shownPages.at(-1)! + 1 : shownPages[0] - 1;
      if (to < 0 || to >= book.pages.length) return;
      setFound(null);
      goTo(to, by < 0 && scrollFirst ? 'end' : null);
      if (mode === 'read') {
        const on = slicesOf(book, to);
        setPlace((on.find((s) => s.from === 0) ?? on[0]).n);
      }
    },
    [book, goTo, leaves, mode, view],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (open) setOpen(null);
        else if (mode !== 'read') leave.current();
      }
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
  }, [mode, open, turn]);

  if (!book || !chapter) return <div className="room"><main className="reader" aria-busy="true" /></div>;

  const listen = (from: number, language = lang, start?: (text: string) => number) => {
    setNotice('');
    voicePage.current = -1;
    player.current!.unlock();
    player.current!.read(book, language, from, start);
  };

  /** Starts at the top of the page. When that is mid-paragraph, at the first sentence that begins on the page. */
  const listenHere = () => {
    const { n, from } = slices[0];
    const source = book.paragraphs[n];
    if (from === 0) return listen(n);
    const sentence = [...source.matchAll(/[.!?।]+["'”’)\]]*\s+/g)].map((m) => m.index + m[0].length).find((i) => i >= from && i < slices[0].to);
    listen(n, lang, (text) => matchPlace(source, sentence ?? from, text));
  };

  const pause = () => player.current!.stop();

  const startMark = () => {
    const heard = speaking !== null && speaking === place && slices.some((s) => s.n === speaking);
    // The first paragraph that ends here, so the line is in view and never claims more than the reader may have read.
    const ending = slices.find((s) => s.to === book.paragraphs[s.n].length)?.n ?? Math.max(0, slices[0].n - 1);
    pause();
    setNotice('');
    setMode('mark');
    moveMark(heard ? speaking : ending);
  };

  const moveMark = (n: number) => {
    const to = Math.max(0, Math.min(n, book.paragraphs.length - 1));
    const text = (lang !== book.lang && texts[to]) || book.paragraphs[to];
    setMark(to);
    show(book, to, text.length - 1, text);
  };

  const closeTalk = () => {
    pause();
    setMode('read');
  };

  leave.current = closeTalk;

  const chooseLanguage = (next: Lang) => {
    setOpen(null);
    if (next === lang) return;
    setTexts({});
    setLang(next);
    if (reading) listen(speaking ?? place, next);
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
    e.stopPropagation();
    if (window.getSelection()?.toString()) return;
    if (mode === 'talk' || mode === 'question') return closeTalk();
    const n = Number((e.target as HTMLElement).closest<HTMLElement>('[data-n]')?.dataset.n ?? NaN);
    if (mode === 'mark') {
      // A tap on a paragraph moves the line. A tap beside the text goes back to reading.
      if (Number.isNaN(n)) closeTalk();
      else moveMark(n);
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
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.5) turn(dx < 0 ? 1 : -1, false);
  };

  const labels = contentPages.map((p) => book.pages[p].label).filter(Boolean);
  const lastLabel = book.pages.at(-1)!.label;

  return (
    <div className={`room ${sceneOf(scene.name).name}`} onClick={() => mode !== 'read' && closeTalk()}>
    <Scenery name={scene.name} />
    <main className={`reader ${leaves.length > 1 ? 'double' : 'single'} ${mode === 'mark' ? 'marking' : ''}`} onClick={(e) => e.stopPropagation()}>
      <header className="top">
        <button className="quiet where" onClick={() => setOpen('contents')}>
          <List size={20} />
          <span className="where">{chapter.title}</span>
        </button>
        <span className="size">
          {labels.length ? `Page${labels.length > 1 ? 's' : ''} ${labels.join('–')}${/^\d+$/.test(labels[0] + lastLabel) ? ` of ${lastLabel}` : ''}` : 'Opening pages'}
        </span>
        {wide && (
          <span className="layout" role="group" aria-label="Page view">
            {([['single', 'Single page', OnePage], ['double', 'Two pages', TwoPages]] as const).map(([name, label, Icon]) => (
              <button
                key={name}
                aria-pressed={layout === name}
                aria-label={label}
                title={label}
                onClick={() => {
                  setLayout(name);
                  saved.setLayout(name);
                }}
              >
                <Icon size={20} />
              </button>
            ))}
          </span>
        )}
        <button className="quiet" onClick={() => setOpen('scenes')} aria-label="Background"><Landscape size={20} /></button>
      </header>

      <div className={`sheet ${view.more ? 'more' : ''}`} ref={sheet} onScroll={view.measure} onClick={onTap} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <div key={leaves.join()} ref={flow} className={`spread ${forward ? 'next' : 'back'}`} style={{ fontSize: view.fontSize }} lang={lang}>
          {leaves.map((leaf, side) => (
            <article key={side} className="leaf">
              {shown.filter((p) => p.page === leaf).map(({ n, from, text, waiting, begins, ends, finishes, title }) => (
                <Fragment key={n}>
                  {title && <h2 lang={book.lang}>{title}</h2>}
                  <p
                    data-n={n}
                    data-from={from}
                    lang={waiting ? book.lang : undefined}
                    className={[
                      ((reading && speaking === n) || found === n) && 'speaking',
                      waiting && 'waiting',
                      !begins && 'continued',
                      (mode === 'mark' || mode === 'talk') && n === mark && ends && 'mark',
                      mode === 'mark' && n > mark && 'ahead',
                    ].filter(Boolean).join(' ') || undefined}
                  >
                    {text}
                  </p>
                  {finishes >= 0 && mode === 'read' && (
                    <button
                      className="finished"
                      onClick={(e) => {
                        e.stopPropagation();
                        pause();
                        player.current!.unlock();
                        setNotice('');
                        setFound(null);
                        // Tapping this says the chapter is finished, so the reader's place moves to its end.
                        setPlace(n);
                        setAsked(finishes);
                        setMode('question');
                      }}
                    >
                      Finished the chapter? Answer one question
                    </button>
                  )}
                </Fragment>
              ))}
              {leaf !== null && <footer>{book.pages[leaf].label}</footer>}
            </article>
          ))}
        </div>
      </div>

      {mode === 'read' && (
        <nav className="bar" aria-label="Reading">
          <button className="quiet" onClick={() => (reading ? pause() : listenHere())}>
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
          <Close onClick={closeTalk} label="Back to the book" />
          <p>Have you read till here? Tap a paragraph to move the line.</p>
          <div className="row">
            <button className="second" onClick={() => moveMark(mark - 1)} disabled={mark <= 0}>Earlier</button>
            <button className="second" onClick={() => moveMark(mark + 1)} disabled={mark >= book.paragraphs.length - 1}>Later</button>
            <button
              className="primary push"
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

      {mode === 'question' && (
        <QuestionPanel
          book={book}
          chapter={asked}
          lang={lang}
          player={player.current!}
          onPassage={(n) => {
            closeTalk();
            setFound(n);
            show(book, n);
          }}
          onClose={closeTalk}
        />
      )}

      {notice && (
        <div className="notice" role="status">
          {notice}
          <Close onClick={() => setNotice('')} />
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
            setPlace(book.chapters[i].start);
            show(book, book.chapters[i].start);
            setOpen(null);
          }}
          onFile={addBook}
          onBook={switchBook}
          onClose={() => setOpen(null)}
          size={chosen}
          onSize={(by) => {
            const next = by === 0 ? undefined : Math.max(SMALLEST, Math.min(LARGEST, Math.round(view.fontSize) + by * 2));
            setChosen(next);
            saved.setTextSize(next);
          }}
        />
      )}
      {open === 'languages' && <LanguageMenu lang={lang} onChoose={chooseLanguage} onClose={() => setOpen(null)} />}
      {open === 'scenes' && (
        <SceneMenu
          onClose={() => setOpen(null)}
          scene={scene}
          onChange={(next) => {
            setScene(next);
            saved.setScene(next);
          }}
        />
      )}
    </main>
    {scene.over && <Falling name={scene.name} front />}
    </div>
  );
}
