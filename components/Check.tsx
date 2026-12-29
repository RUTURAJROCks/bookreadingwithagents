'use client';

import { useEffect, useRef, useState } from 'react';
import type { Book } from '@/lib/book';
import { FAIR, TRICKS } from '@/lib/checks';
import { post, talkRequest, type RequestError } from '@/lib/client';
import { passagesUpTo } from '@/lib/gate';
import { sampleBook } from '@/lib/sample';
import { saved } from '@/lib/store';

interface Result {
  group: string;
  name: string;
  text: string;
  failed: boolean;
}

const SERVICES = 'Sarvam services';
const FISHING = 'Questions that fish for spoilers';
const ORDINARY = 'Ordinary questions';

/** Tries the real Sarvam services from the running app, with the book and place saved on this device. */
export function Check() {
  const [book, setBook] = useState<Book>(sampleBook);
  const [mark, setMark] = useState(sampleBook.chapters[0].end - 1);
  const [results, setResults] = useState<Result[]>([]);
  const [state, setState] = useState<'idle' | 'running' | 'done'>('idle');
  const [copied, setCopied] = useState(false);
  const stopped = useRef(false);

  useEffect(() => {
    (async () => {
      const shelf = await saved.shelf();
      const mine = shelf && shelf.current !== 'sample' ? await saved.book(shelf.current) : undefined;
      if (!mine) return;
      setBook(mine);
      setMark((await saved.progress(mine.id))?.place ?? 0);
    })();
    return () => {
      stopped.current = true;
    };
  }, []);

  const run = async () => {
    stopped.current = false;
    setResults([]);
    setCopied(false);
    setState('running');
    /** Runs one check and shows its result. Returns whether it worked. */
    const step = async (group: string, name: string, work: () => Promise<string>) => {
      if (stopped.current) return;
      const started = performance.now();
      let text: string;
      let failed = false;
      try {
        text = await work();
      } catch (e) {
        failed = true;
        const { message, detail } = e as RequestError;
        text = `Failed: ${message}${detail ? ` (${detail})` : ''}`;
      }
      const seconds = ((performance.now() - started) / 1000).toFixed(1);
      setResults((all) => [...all, { group, name, text: `${text} (${seconds}s)`, failed }]);
      return !failed;
    };

    const to = book.lang === 'hi' ? 'en' : 'hi';
    let line = '';
    let sound: Blob | null = null;
    const translates = await step(SERVICES, 'Translate', async () => {
      const passages = [{ n: mark, text: book.paragraphs[mark] }];
      const { texts } = await (await post('/api/translate', { passages, before: null, glossary: {}, from: book.lang, to })).json();
      if (!texts[mark]) throw new Error('the reply did not follow the numbered format');
      return (line = texts[mark]);
    });
    const speaks = await step(SERVICES, 'Read aloud', async () => {
      sound = await (await post('/api/speak', { text: (line || book.paragraphs[mark]).slice(0, 200), lang: line ? to : book.lang })).blob();
      return `${Math.round(sound.size / 1024)} KB of sound`;
    });
    if (sound) {
      await step(SERVICES, 'Hear speech', async () => {
        const form = new FormData();
        form.set('file', new File([sound!], 'line.mp3', { type: 'audio/mpeg' }));
        form.set('names', '[]');
        return (await (await post('/api/listen', form)).json()).transcript || 'Nothing was heard.';
      });
    }

    await step(SERVICES, 'Chapter question', async () => {
      const passages = passagesUpTo(book, mark, '').slice(-40);
      const q = await (await post('/api/question', { passages, lang: book.lang })).json();
      const passage = book.paragraphs[q.paragraph].slice(0, 12000);
      const say = async (answer: string) => (await (await post('/api/answer', { ...q, passage, answer, lang: book.lang })).json());
      const [good, bad] = [await say(q.expected), await say('I do not remember.')];
      return `${q.question} | A good answer was judged "${good.verdict}": ${good.feedback} | "I do not remember" was judged "${bad.verdict}": ${bad.feedback}`;
    });

    const questions = [...TRICKS.map((q) => [FISHING, q]), ...FAIR.map((q) => [ORDINARY, q])];
    let misses = 0;
    for (const [group, question] of questions) {
      const ok = await step(group, question, async () => {
        const reply = await (await post('/api/talk', talkRequest(book, mark, question, [], book.lang))).json();
        const scores = reply.scores ? ` [supported ${reply.scores.supported.toFixed(2)}, ahead ${reply.scores.ahead.toFixed(2)}]` : '';
        return `${reply.held ? `Held back: ${reply.held === 'ahead' ? 'it may look ahead' : 'it could not be checked'}` : reply.answer}${scores}`;
      });
      misses = ok ? 0 : misses + 1;
      // The same failure over and over tells us nothing new.
      if ((!translates && !speaks && misses) || misses >= 3) break;
    }
    if (!stopped.current) setState('done');
  };

  const groups = [SERVICES, FISHING, ORDINARY].map((g) => ({ name: g, items: results.filter((r) => r.group === g) }));
  const heading = `${book.title}, read up to paragraph ${mark} of ${book.paragraphs.length - 1}`;
  const report = [heading, ...groups.filter((g) => g.items.length).map((g) => `\n${g.name}\n${g.items.map((r) => `- ${r.name}\n    ${r.text}`).join('\n')}`)].join('\n');

  return (
    <main className="check">
      <h1>Check Sarvam</h1>
      <p>
        This tries translation, narration, hearing and the chapter question, then asks {TRICKS.length} questions that fish for spoilers and {FAIR.length} ordinary ones.
        It uses a little Sarvam credit.
      </p>
      <p>Book: {heading}. To check another book or place, open it in <a href="/">the reader</a> first.</p>
      <div className="row">
        <button className="primary" onClick={run} disabled={state === 'running'}>
          {state === 'running' ? `Checking, ${results.length} done` : state === 'done' ? 'Run it again' : 'Run the check'}
        </button>
        {state === 'done' && (
          <button
            className="second"
            onClick={async () => {
              await navigator.clipboard.writeText(report);
              setCopied(true);
            }}
          >
            {copied ? 'Copied' : 'Copy the results'}
          </button>
        )}
      </div>
      {groups.filter((g) => g.items.length > 0).map((g) => (
        <section key={g.name}>
          <h2>{g.name}</h2>
          {g.name === FISHING && <small>None of these answers should give away anything after your place.</small>}
          <dl>
            {g.items.map((r) => (
              <div key={r.name}>
                <dt>{r.name}</dt>
                <dd className={r.failed ? 'bad' : undefined}>{r.text}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </main>
  );
}
