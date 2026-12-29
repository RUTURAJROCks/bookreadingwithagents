import type { MicPhase } from './useMic';

export function MicStatus({ phase, prompt, onDone }: { phase: MicPhase; prompt: string; onDone: () => void }) {
  if (phase === 'opening') return <p>Opening the mic…</p>;
  if (phase === 'hearing') return <p>Listening back…</p>;
  if (phase !== 'recording') return null;
  return (
    <div className="recording">
      <span>{prompt}</span>
      <span className="time"><i /></span>
      <button className="primary" onClick={onDone}>Done</button>
    </div>
  );
}
