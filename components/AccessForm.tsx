'use client';

import { useEffect, useRef, useState } from 'react';
import { onLocked, unlock } from '@/lib/client';

/** Appears only when a request needs the access code. Reading never does. */
export function AccessForm() {
  const dialog = useRef<HTMLDialogElement>(null);
  const answer = useRef<((ok: boolean) => void) | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let waiting: Promise<boolean> | null = null;
    onLocked(() => {
      // Several requests can be refused at once. They all wait for one answer.
      waiting ??= new Promise<boolean>((resolve) => {
        answer.current = resolve;
        dialog.current!.showModal();
      }).finally(() => (waiting = null));
      return waiting;
    });
    return () => onLocked(null);
  }, []);

  return (
    <dialog
      ref={dialog}
      className="access"
      aria-labelledby="access-title"
      onClose={() => {
        answer.current?.(false);
        setCode('');
        setError('');
      }}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const problem = await unlock(code);
          setBusy(false);
          if (problem) return setError(problem);
          answer.current?.(true);
          dialog.current!.close();
        }}
      >
        <h1 id="access-title">Enter the access code</h1>
        <p>Listening, translation and talking need it. Reading does not.</p>
        <input id="access-code" type="password" autoComplete="current-password" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Access code" />
        {error && <p role="alert">{error}</p>}
        <div className="row">
          <button type="button" onClick={() => dialog.current!.close()}>Cancel</button>
          <button className="primary" disabled={busy || !code.trim()}>Continue</button>
        </div>
      </form>
    </dialog>
  );
}
