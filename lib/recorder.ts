/** Sarvam's simple speech endpoint takes up to 30 seconds. */
export const MAX_SECONDS = 28;

export interface Recording {
  stop: () => void;
  cancel: () => void;
  /** Resolves with the sound, or null when cancelled. */
  done: Promise<Blob | null>;
}

export async function record(): Promise<Recording> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('The mic needs a secure (https) page. You can type your question instead.');
  }
  const stream = await navigator.mediaDevices
    .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } })
    .catch(() => {
      throw new Error('The mic is not available. Allow it in your browser, or type your question.');
    });
  const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks: Blob[] = [];
  let cancelled = false;
  const done = new Promise<Blob | null>((resolve) => {
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      clearTimeout(limit);
      stream.getTracks().forEach((t) => t.stop());
      resolve(cancelled ? null : new Blob(chunks, { type: recorder.mimeType }));
    };
  });
  const stop = () => recorder.state !== 'inactive' && recorder.stop();
  const limit = setTimeout(stop, MAX_SECONDS * 1000);
  recorder.start();
  return { stop, cancel: () => ((cancelled = true), stop()), done };
}
