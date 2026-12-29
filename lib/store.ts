import { createStore, get, set } from 'idb-keyval';
import { withPages, type Book } from './book';
import type { ChapterQuestion } from './client';
import type { Lang } from './languages';
import type { Turn } from './gate';

/** Books, places, translations and audio stay on this device, and nothing is paid for twice. */
const store = () => (db ??= createStore('book-reader', 'kv'));
let db: ReturnType<typeof createStore> | undefined;

async function read<T>(key: string): Promise<T | undefined> {
  try {
    return await get<T>(key, store());
  } catch {
    return undefined;
  }
}

async function write(key: string, value: unknown): Promise<void> {
  try {
    await set(key, value, store());
  } catch (e) {
    console.warn('Could not save', key, e);
  }
}

export interface Shelf {
  current: string;
  books: { id: string; title: string }[];
}

export interface SceneChoice {
  name: string;
  /** Whether the snow or petals also drift across the page. */
  over: boolean;
}

export interface Progress {
  place: number;
  lang: Lang;
  turns: Turn[];
  page?: number;
}

export const saved = {
  shelf: () => read<Shelf>('shelf'),
  setShelf: (s: Shelf) => write('shelf', s),
  book: async (id: string) => {
    const book = await read<Book>(`book:${id}`);
    return book && withPages(book);
  },
  setBook: (b: Book) => write(`book:${b.id}`, b),
  progress: (id: string) => read<Progress>(`progress:${id}`),
  setProgress: (id: string, p: Progress) => write(`progress:${id}`, p),
  translation: (id: string, lang: Lang, n: number) => read<string>(`text:${id}:${lang}:${n}`),
  setTranslation: (id: string, lang: Lang, n: number, text: string) => write(`text:${id}:${lang}:${n}`, text),
  glossary: (id: string, lang: Lang) => read<Record<string, string>>(`names:${id}:${lang}`),
  setGlossary: (id: string, lang: Lang, g: Record<string, string>) => write(`names:${id}:${lang}`, g),
  audio: (key: string) => read<Blob>(`audio:${key}`),
  setAudio: (key: string, blob: Blob) => write(`audio:${key}`, blob),
  /** Missing means the text is sized to fit the page. */
  question: (id: string, start: number, lang: Lang) => read<ChapterQuestion>(`question:${id}:${start}:${lang}`),
  setQuestion: (id: string, start: number, lang: Lang, q: ChapterQuestion) => write(`question:${id}:${start}:${lang}`, q),
  textSize: () => read<number>('page-text-size'),
  setTextSize: (n: number | undefined) => write('page-text-size', n),
  scene: () => read<SceneChoice>('scene'),
  layout: () => read<'single' | 'double'>('layout'),
  setLayout: (l: 'single' | 'double') => write('layout', l),
  setScene: (s: SceneChoice) => write('scene', s),
};
