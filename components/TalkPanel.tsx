import { useCallback, useEffect, useRef, useState } from 'react';
import type { Book } from '@/lib/book';
import { ask, HELD, transcribe, UNSURE } from '@/lib/client';
import type { Turn } from '@/lib/gate';
import type { Lang } from '@/lib/languages';
import type { Player } from '@/lib/player';
import { record, type Recording } from '@/lib/recorder';
import { Close } from './icons';

/** Mounted only after the reader confirms the mark, so the mic cannot open before that. */
export function TalkPanel(props: {
  book: Book;
  mark: number;
  lang: Lang;
  turns: Turn[];
  onTurn: (t: Turn) => void;
  player: Player;
  speaking: boolean;
  onMoveMark: () => void;
  onClose: () => void;
}) {
  const { book, mark, lang, turns, onTurn, player } = props;
  const [state, setState] = useState<'opening' | 'recording' | 'hearing' | 'thinking' | 'ready'>('opening');
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');
  const recording = useRef<Recording | null>(null);
  const live = useRef(true);

  const send = useCallback(
    async (text: string) => {
      setQuestion(text);
      setAnswer('');
      setError('');
      setState('thinking');
      try {
        const reply = await ask(book, mark, text, turns, lang);
        if (!live.current) return;
        if (reply.held === 'unchecked') throw new Error('The answer could not be checked for spoilers, so it is not shown. Try again.');
        const said = reply.answer ?? (reply.held === 'unsure' ? UNSURE : HELD)[lang];
        setAnswer(said);
        if (reply.answer) onTurn({ question: text, answer: reply.answer, mark });
        player.say(said, lang);
      } catch (e) {
        if (live.current) setError((e as Error).message);
      }
      if (live.current) setState('ready');
    },
    [book, lang, mark, onTurn, player, turns],
  );

  const openMic = useCallback(async () => {
    player.stop();
    setError('');
    setState('opening');
    try {
      const rec = await record();
      if (!live.current) return rec.cancel();
      recording.current = rec;
      setState('recording');
      const audio = await rec.done;
      recording.current = null;
      if (!audio || !live.current) return;
      setState('hearing');
      const text = await transcribe(book, mark, audio);
      if (!live.current) return;
      if (!text) throw new Error('I did not catch that. Try again, a little closer to the mic.');
      await send(text);
    } catch (e) {
      if (!live.current) return;
      setError((e as Error).message);
      setState('ready');
    }
  }, [book, mark, player, send]);

  const start = useRef(openMic);
  useEffect(() => {
    live.current = true;
    const t = setTimeout(() => start.current(), 0);
    return () => {
      clearTimeout(t);
      live.current = false;
      recording.current?.cancel();
    };
  }, []);

  return (
    <section className="panel" aria-label="Talk about the book" aria-live="polite">
      <Close onClick={props.onClose} label="Back to the book" />
      {question && state !== 'recording' && state !== 'opening' && <p className="asked">{question}</p>}
      {state === 'opening' && <p>Opening the mic…</p>}
      {state === 'hearing' && <p>Listening back…</p>}
      {state === 'thinking' && <p>Thinking about what you have read…</p>}
      {state === 'recording' && (
        <div className="recording">
          <span>Ask about the book</span>
          <span className="time"><i /></span>
          <button className="primary" onClick={() => recording.current?.stop()}>Done</button>
        </div>
      )}
      {state === 'ready' && (
        <>
          {answer && <p className="answer" lang={lang}>{answer}</p>}
          {error && <p role="alert">{error}</p>}
          <div className="row">
            <button className="primary" onClick={() => { player.unlock(); openMic(); }}>{answer ? 'Ask another' : 'Try the mic again'}</button>
            {props.speaking && <button className="second" onClick={() => player.stop()}>Stop the voice</button>}
            <button className="second" onClick={props.onMoveMark}>Move the line</button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!typed.trim()) return;
              player.unlock();
              send(typed.trim());
              setTyped('');
            }}
          >
            <input id="typed-question" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Or type a question" aria-label="Type a question" maxLength={500} />
            <button className="second">Ask</button>
          </form>
        </>
      )}
    </section>
  );
}
