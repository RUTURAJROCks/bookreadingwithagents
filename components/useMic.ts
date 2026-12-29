import { useCallback, useEffect, useRef, useState } from 'react';
import type { Book } from '@/lib/book';
import { transcribe } from '@/lib/client';
import { record, type Recording } from '@/lib/recorder';

export type MicPhase = 'closed' | 'opening' | 'recording' | 'hearing';

/** Opens the mic, turns one clip into text and hands it over. Closes with the panel that owns it. */
export function useMic(book: Book, mark: number, onText: (text: string) => void) {
  const [phase, setPhase] = useState<MicPhase>('closed');
  const [error, setError] = useState('');
  const recording = useRef<Recording | null>(null);
  const live = useRef(true);
  const heard = useRef(onText);
  heard.current = onText;

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      recording.current?.cancel();
    };
  }, []);

  const open = useCallback(async () => {
    setError('');
    setPhase('opening');
    try {
      const rec = await record();
      if (!live.current) return rec.cancel();
      recording.current = rec;
      setPhase('recording');
      const audio = await rec.done;
      recording.current = null;
      if (!audio || !live.current) return;
      setPhase('hearing');
      const text = await transcribe(book, mark, audio);
      if (!live.current) return;
      if (!text) throw new Error('I did not catch that. Try again, a little closer to the mic.');
      setPhase('closed');
      heard.current(text);
    } catch (e) {
      if (!live.current) return;
      setError((e as Error).message);
      setPhase('closed');
    }
  }, [book, mark]);

  const stop = useCallback(() => recording.current?.stop(), []);
  return { phase, error, open, stop };
}
