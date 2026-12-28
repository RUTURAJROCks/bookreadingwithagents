import type { Book } from './book';
import { speech, translated } from './client';
import type { Lang } from './languages';
import { splitForSpeech } from './split';

const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';

type Status = 'stopped' | 'loading' | 'playing';

/** One audio element for narration and answers. iPad only lets an element play later if a tap started it once. */
export class Player {
  private audio = new Audio();
  private run = 0;
  private url = '';

  constructor(
    private on: {
      status: (s: Status) => void;
      paragraph: (n: number) => void;
      error: (message: string) => void;
    },
  ) {}

  /** Call inside a tap. */
  unlock() {
    this.audio.src = SILENCE;
    this.audio.play().catch(() => {});
  }

  stop() {
    this.run++;
    this.audio.pause();
    this.on.status('stopped');
  }

  async read(book: Book, lang: Lang, from: number) {
    const run = ++this.run;
    this.audio.pause();
    try {
      for (let n = from; n < book.paragraphs.length; n++) {
        this.on.status('loading');
        this.on.paragraph(n);
        const pieces = splitForSpeech(await translated(book, lang, n));
        if (run !== this.run) return;
        this.prepare(book, lang, n + 1);
        for (let i = 0; i < pieces.length; i++) {
          if (pieces[i + 1]) speech(pieces[i + 1], lang).catch(() => {});
          const blob = await speech(pieces[i], lang);
          if (run !== this.run) return;
          this.on.status('playing');
          await this.play(blob);
          if (run !== this.run) return;
        }
      }
      this.stop();
    } catch (e) {
      if (run !== this.run) return;
      this.stop();
      this.on.error((e as Error).message);
    }
  }

  async say(text: string, lang: Lang) {
    const run = ++this.run;
    this.audio.pause();
    try {
      for (const piece of splitForSpeech(text)) {
        const blob = await speech(piece, lang);
        if (run !== this.run) return;
        this.on.status('playing');
        await this.play(blob);
        if (run !== this.run) return;
      }
      this.stop();
    } catch (e) {
      if (run !== this.run) return;
      this.stop();
      this.on.error((e as Error).message);
    }
  }

  /** Gets the next two paragraphs ready, so narration does not pause between them. */
  private async prepare(book: Book, lang: Lang, from: number) {
    const run = this.run;
    try {
      for (let n = from; n < Math.min(from + 2, book.paragraphs.length); n++) {
        const [first] = splitForSpeech(await translated(book, lang, n));
        if (run !== this.run) return;
        if (first) await speech(first, lang);
      }
    } catch {
      // The main loop reports it if it still fails when its turn comes.
    }
  }

  private play(blob: Blob): Promise<void> {
    return new Promise((resolve, reject) => {
      if (this.url) URL.revokeObjectURL(this.url);
      this.url = URL.createObjectURL(blob);
      const run = this.run;
      this.audio.onended = () => resolve();
      this.audio.onerror = () => reject(new Error('This sound could not be played.'));
      // stop() pauses the element, which never fires "ended".
      this.audio.onpause = () => {
        if (run !== this.run) resolve();
      };
      this.audio.src = this.url;
      this.audio.play().catch((e) => (run === this.run ? reject(new Error(e.name === 'NotAllowedError' ? 'Tap Listen again to start the sound.' : 'This sound could not be played.')) : resolve()));
    });
  }
}
