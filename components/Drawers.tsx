import { useRef } from 'react';
import type { Book } from '@/lib/book';
import { LANGUAGES, type Lang } from '@/lib/languages';
import type { SceneChoice, Shelf } from '@/lib/store';
import { Close } from './icons';
import { SCENES } from './Scene';

export function ContentsDrawer(props: {
  book: Book;
  current: number;
  shelf: Shelf;
  onChapter: (i: number) => void;
  onFile: (file: File) => void;
  onBook: (id: string) => void;
  /** Missing when the text is sized to fit the page. */
  size?: number;
  onSize: (by: 1 | 0 | -1) => void;
  onClose: () => void;
}) {
  const { book, shelf } = props;
  const input = useRef<HTMLInputElement>(null);
  const others = [...shelf.books, { id: 'sample', title: 'The Lamp at Kelshi (sample)' }].filter((b) => b.id !== book.id);
  return (
    <aside className="drawer contents" aria-label="Contents">
      <Close onClick={props.onClose} />
      <h1>{book.title}</h1>
      {book.author && <p className="by">{book.author}</p>}
      <h2>Text size</h2>
      <div className="sizes">
        <button className="second" onClick={() => props.onSize(-1)} aria-label="Smaller text">Smaller</button>
        <button className="second" onClick={() => props.onSize(1)} aria-label="Larger text">Larger</button>
      </div>
      <button aria-current={props.size === undefined} onClick={() => props.onSize(0)}>Fit the page</button>
      <p className="by">
        {book.printed
          ? 'Pages match the ones in your file.'
          : 'This file does not say where its printed pages begin, so pages are a standard length.'}
      </p>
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

export function LanguageMenu({ lang, onChoose, onClose }: { lang: Lang; onChoose: (l: Lang) => void; onClose: () => void }) {
  return (
    <div className="drawer languages" role="group" aria-label="Language">
      <header>Language <Close onClick={onClose} /></header>
      {(Object.keys(LANGUAGES) as Lang[]).map((l) => (
        <button key={l} aria-current={l === lang} onClick={() => onChoose(l)}>
          {LANGUAGES[l].name}
          {l !== 'en' && <span className="native" lang={l}>{LANGUAGES[l].native}</span>}
        </button>
      ))}
    </div>
  );
}

export function SceneMenu({ scene, onChange, onClose }: { scene: SceneChoice; onChange: (s: SceneChoice) => void; onClose: () => void }) {
  const falls = SCENES.find((s) => s.name === scene.name)?.falls;
  return (
    <div className="drawer scenes" role="group" aria-label="Background">
      <header>Background <Close onClick={onClose} /></header>
      <div className="swatches">
        {SCENES.map((s) => (
          <button key={s.name} aria-pressed={s.name === scene.name} onClick={() => onChange({ ...scene, name: s.name })}>
            <i style={{ background: `linear-gradient(${s.sky.join(',')})` }} />
            {s.title}
          </button>
        ))}
      </div>
      {falls && falls !== 'star' && (
        <label>
          <input type="checkbox" checked={scene.over} onChange={(e) => onChange({ ...scene, over: e.target.checked })} />
          Let it drift over the page
        </label>
      )}
    </div>
  );
}
