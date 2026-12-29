import { useCallback, useEffect, useRef, useState } from 'react';
import type { Book } from '@/lib/book';
import { chapterQuestion, markAnswer, type ChapterQuestion } from '@/lib/client';
import type { Lang } from '@/lib/languages';
import type { Player } from '@/lib/player';
import { Close } from './icons';
import { MicStatus } from './MicStatus';
import { useMic } from './useMic';

/** One spoken question about the chapter just finished. There is no score to keep and nothing to dismiss. */
export function QuestionPanel(props: {
  book: Book;
  chapter: number;
  lang: Lang;
  player: Player;
  onPassage: (n: number) => void;
  onClose: () => void;
}) {
  const { book, chapter, lang, player } = props;
  const [asked, setAsked] = useState<ChapterQuestion | null>(null);
  const [answer, setAnswer] = useState('');
  const [feedback, setFeedback] = useState('');
  const [marking, setMarking] = useState(false);
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');
  const live = useRef(true);

  const load = useCallback(async () => {
    setError('');
    try {
      const q = await chapterQuestion(book, chapter, lang);
      if (!live.current) return;
      setAsked(q);
      player.say(q.question, lang);
    } catch (e) {
      if (live.current) setError((e as Error).message);
    }
  }, [book, chapter, lang, player]);

  useEffect(() => {
    live.current = true;
    load();
    return () => {
      live.current = false;
    };
  }, [load]);

  const send = async (text: string) => {
    if (!asked) return;
    player.stop();
    setAnswer(text);
    setFeedback('');
    setError('');
    setMarking(true);
    try {
      const result = await markAnswer(book, asked, text, lang);
      if (!live.current) return;
      setFeedback(result.feedback);
      player.say(result.feedback, lang);
    } catch (e) {
      if (live.current) setError((e as Error).message);
    }
    if (live.current) setMarking(false);
  };

  const mic = useMic(book, book.chapters[chapter].end - 1, send);
  const ready = mic.phase === 'closed' && !marking;
  const problem = error || mic.error;
  return (
    <section className="panel" aria-label="Question about this chapter" aria-live="polite">
      <Close onClick={props.onClose} label="Back to the book" />
      {!asked && !problem && <p>Thinking of a question…</p>}
      {asked && <p className="answer" lang={lang}>{asked.question}</p>}
      {answer && mic.phase === 'closed' && <p className="asked">{answer}</p>}
      <MicStatus phase={mic.phase} prompt="Say your answer" onDone={mic.stop} />
      {marking && <p>Thinking about your answer…</p>}
      {ready && feedback && <p className="answer" lang={lang}>{feedback}</p>}
      {ready && problem && <p role="alert">{problem}</p>}
      {ready && (
        <div className="row">
          {asked ? (
            <button className={feedback ? 'second' : 'primary'} onClick={() => { player.stop(); player.unlock(); setError(''); mic.open(); }}>
              {answer ? 'Answer again' : 'Answer aloud'}
            </button>
          ) : (
            problem && <button className="primary" onClick={() => { player.unlock(); load(); }}>Try again</button>
          )}
          {asked && feedback && <button className="primary" onClick={() => props.onPassage(asked.paragraph)}>Show me the passage</button>}
        </div>
      )}
      {ready && asked && !feedback && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!typed.trim()) return;
            player.unlock();
            send(typed.trim());
            setTyped('');
          }}
        >
          <input id="typed-answer" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Or type your answer" aria-label="Type your answer" maxLength={500} />
          <button className="second">Send</button>
        </form>
      )}
    </section>
  );
}
