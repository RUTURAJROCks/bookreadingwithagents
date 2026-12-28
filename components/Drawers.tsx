import { useRef } from 'react';
import type { Book } from '@/lib/book';
import { LANGUAGES, type Lang } from '@/lib/languages';
import type { Shelf } from '@/lib/store';

export function ContentsDrawer(props: {
  book: Book;
  current: number;
  shelf: Shelf;
  onChapter: (i: number) => void;
  onFile: (file: File) => void;
  onBook: (id: string) => void;
  canShrink: boolean;
  canGrow: boolean;
  onSize: (by: 1 | -1) => void;
}) {
  const { book, shelf } = props;
  const input = useRef<HTMLInputElement>(null);
  const others = [...shelf.books, { id: 'sample', title: 'The Lamp at Kelshi (sample)' }].filter((b) => b.id !== book.id);
  return (
    <aside className="drawer contents" aria-label="Contents">
      <h1>{book.title}</h1>
      {book.author && <p className="by">{book.author}</p>}
      <h2>Text size</h2>
      <div className="sizes">
        <button className="second" onClick={() => props.onSize(-1)} disabled={!props.canShrink}>Smaller</button>
        <button className="second" onClick={() => props.onSize(1)} disabled={!props.canGrow}>Larger</button>
      </div>
      <h2>Chapters</h2>
      {book.chapters.map((c, i) => (
        <button key={c.start} aria-current={i === props.current} onClick={() => props.onChapter(i)}>{c.title}</button>
      ))}
      <h2>Books</h2>
      <button onClick={() => input.current!.click()}>Open a book from this device</button>
      <input
        ref={input}
        id="book-file"
        type="file"
        hidden
        accept=".epub,.pdf,.txt,.md,application/epub+zip,application/pdf,text/plain"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) props.onFile(file);
        }}
      />
      {others.map((b) => (
        <button key={b.id} onClick={() => props.onBook(b.id)}>{b.title}</button>
      ))}
    </aside>
  );
}

export function LanguageMenu({ lang, onChoose }: { lang: Lang; onChoose: (l: Lang) => void }) {
  return (
    <div className="drawer languages" role="group" aria-label="Language">
      {(Object.keys(LANGUAGES) as Lang[]).map((l) => (
        <button key={l} aria-current={l === lang} onClick={() => onChoose(l)}>
          {LANGUAGES[l].name}
          {l !== 'en' && <span className="native" lang={l}>{LANGUAGES[l].native}</span>}
        </button>
      ))}
    </div>
  );
}
