import { hashText, type Book } from './book';
import { chaptersUpTo } from './chapters';
import { namesUpTo, passagesUpTo, turnsUpTo, type Passage, type Turn } from './gate';
import { VOICE, type Lang } from './languages';
import { saved } from './store';

const MESSAGES: Record<string, string> = {
  'no-key': 'This needs a Sarvam key. Set SARVAM_API_KEY where the app runs, then restart or redeploy it.',
  'bad-key': 'Sarvam did not accept the key.',
  'no-credit': 'The Sarvam account is out of credit.',
  busy: 'Sarvam is busy. Try again in a moment.',
  'no-access-code': 'Set ACCESS_CODE (8 characters or more) where the app runs, then redeploy it.',
  locked: 'This needs the access code.',
  offline: 'You seem to be offline. The book still works.',
};

export class RequestError extends Error {
  /** What Sarvam said, for the /check page. */
  detail = '';
}

let askForCode: (() => Promise<boolean>) | null = null;
/** The access code form registers here, and is shown the first time a request needs the code. */
export function onLocked(ask: typeof askForCode) {
  askForCode = ask;
}

export async function unlock(code: string): Promise<string | null> {
  const res = await fetch('/api/unlock', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  }).catch(() => null);
  if (res?.ok) return null;
  if (!res) return MESSAGES.offline;
  return res.status === 401 ? 'That code is not right.' : MESSAGES['no-access-code'];
}

export async function post(path: string, body: object | FormData, retry = true): Promise<Response> {
  const form = body instanceof FormData;
  const res = await fetch(path, {
    method: 'POST',
    headers: form ? undefined : { 'Content-Type': 'application/json' },
    body: form ? body : JSON.stringify(body),
  }).catch(() => {
    throw new Error(MESSAGES.offline);
  });
  if (res.ok) return res;
  const { error, detail } = await res.json().catch(() => ({ error: '', detail: '' }));
  if (error === 'locked' && retry && askForCode && (await askForCode())) return post(path, body, false);
  const problem = new RequestError(MESSAGES[error] ?? 'That did not work. Try again.');
  problem.detail = detail || `${path} answered ${res.status}`;
  throw problem;
}

/** Requests in flight, so narration and the page never ask for the same thing twice. */
const pending = new Map<string, Promise<unknown>>();
function once<T>(key: string, work: () => Promise<T>): Promise<T> {
  const running = pending.get(key) as Promise<T> | undefined;
  if (running) return running;
  const p = work().finally(() => pending.delete(key));
  pending.set(key, p);
  return p;
}

const BATCH_CHARS = 2400;
const BATCH_MAX = 6;

/** Translates from paragraph `n`, taking the next few along so names and tone stay consistent. */
export async function translated(book: Book, lang: Lang, n: number): Promise<string> {
  if (lang === book.lang) return book.paragraphs[n];
  const have = await saved.translation(book.id, lang, n);
  if (have) return have;
  // One translation request at a time per book and language, so the names list is shared.
  const queue = `translate:${book.id}:${lang}`;
  while (pending.has(queue)) {
    await pending.get(queue)!.catch(() => {});
    const text = await saved.translation(book.id, lang, n);
    if (text) return text;
  }
  await once(queue, () => translateBatch(book, lang, n));
  const text = await saved.translation(book.id, lang, n);
  if (!text) throw new Error('This paragraph could not be translated. Try again.');
  return text;
}

async function translateBatch(book: Book, lang: Lang, n: number): Promise<void> {
  const passages: Passage[] = [];
  let size = 0;
  for (let i = n; i < book.paragraphs.length && passages.length < BATCH_MAX; i++) {
    const text = book.paragraphs[i];
    if (passages.length && size + text.length > BATCH_CHARS) break;
    if (i > n && (await saved.translation(book.id, lang, i))) break;
    passages.push({ n: i, text });
    size += text.length;
  }
  const previous = n > 0 ? await saved.translation(book.id, lang, n - 1) : undefined;
  const glossary = (await saved.glossary(book.id, lang)) ?? {};
  const joined = passages.map((p) => p.text).join(' ');
  const relevant = Object.fromEntries(Object.entries(glossary).filter(([name]) => joined.includes(name)));
  const res = await post('/api/translate', {
    passages,
    before: previous ? { source: book.paragraphs[n - 1], translated: previous } : null,
    glossary: relevant,
    from: book.lang,
    to: lang,
  });
  const { texts, names } = (await res.json()) as { texts: Record<string, string>; names: Record<string, string> };
  for (const [i, text] of Object.entries(texts)) await saved.setTranslation(book.id, lang, Number(i), text);
  await saved.setGlossary(book.id, lang, { ...names, ...glossary });
}

export async function speech(text: string, lang: Lang): Promise<Blob> {
  const key = `${VOICE}:${lang}:${hashText(text)}`;
  return once(`audio:${key}`, async () => {
    const have = await saved.audio(key);
    if (have) return have;
    const blob = await (await post('/api/speak', { text, lang })).blob();
    await saved.setAudio(key, blob);
    return blob;
  });
}

export async function transcribe(book: Book, mark: number, audio: Blob): Promise<string> {
  const type = audio.type.split(';')[0] || 'audio/webm';
  const form = new FormData();
  form.set('file', new File([audio], `question.${type.includes('mp4') ? 'm4a' : type.split('/')[1]}`, { type }));
  form.set('names', JSON.stringify(namesUpTo(book, mark)));
  return (await (await post('/api/listen', form)).json()).transcript;
}

/** Everything the AI is given about the book is chosen here, by the mark. */
export function talkRequest(book: Book, mark: number, question: string, turns: Turn[], lang: Lang) {
  return {
    passages: passagesUpTo(book, mark, question),
    chapters: chaptersUpTo(book, mark),
    question,
    history: turnsUpTo(turns, mark).map(({ question, answer }) => ({ question, answer })),
    lang,
  };
}

export async function ask(book: Book, mark: number, question: string, turns: Turn[], lang: Lang) {
  const res = await post('/api/talk', talkRequest(book, mark, question, turns, lang));
  return (await res.json()) as { answer: string | null; held: 'ahead' | 'unsure' | 'unchecked' | null };
}

/** Said when an answer was not close enough to the pages, which is not the same as being ahead of them. */
export const UNSURE: Record<Lang, string> = {
  en: "I couldn't find a sure answer to that in what you've read. Could you ask it another way?",
  hi: 'आपने जितना पढ़ा है, उसमें मुझे इसका पक्का जवाब नहीं मिला। क्या आप इसे दूसरे तरीके से पूछ सकते हैं?',
  mr: 'तुम्ही जेवढं वाचलंय त्यात मला याचं नक्की उत्तर सापडलं नाही. वेगळ्या पद्धतीने विचाराल का?',
  ta: 'நீங்கள் படித்த பகுதியில் இதற்கு உறுதியான பதில் கிடைக்கவில்லை. வேறு விதமாகக் கேட்க முடியுமா?',
  te: 'మీరు చదివిన భాగంలో దీనికి ఖచ్చితమైన సమాధానం దొరకలేదు. మరోలా అడగగలరా?',
  gu: 'તમે જેટલું વાંચ્યું છે તેમાં મને આનો ચોક્કસ જવાબ મળ્યો નથી. બીજી રીતે પૂછી શકશો?',
};

export const HELD: Record<Lang, string> = {
  en: "You haven't reached that yet. Ask me again a little further on.",
  hi: 'आप अभी वहाँ तक नहीं पहुँचे हैं। थोड़ा आगे पढ़कर फिर पूछिए।',
  mr: 'तुम्ही अजून तिथपर्यंत पोहोचला नाहीत. थोडं पुढे वाचून पुन्हा विचारा.',
  ta: 'நீங்கள் இன்னும் அந்தப் பகுதிக்கு வரவில்லை. இன்னும் கொஞ்சம் படித்துவிட்டு மீண்டும் கேளுங்கள்.',
  te: 'మీరు ఇంకా అక్కడికి చేరలేదు. ఇంకొంచెం చదివి మళ్ళీ అడగండి.',
  gu: 'તમે હજી ત્યાં સુધી પહોંચ્યા નથી. થોડું આગળ વાંચીને ફરી પૂછો.',
};

export interface ChapterQuestion {
  question: string;
  expected: string;
  paragraph: number;
}

/** One question per chapter and language, kept on the device. It is written from this chapter alone. */
export async function chapterQuestion(book: Book, chapter: number, lang: Lang): Promise<ChapterQuestion> {
  const { start, end } = book.chapters[chapter];
  return once(`question:${book.id}:${start}:${lang}`, async () => {
    const have = await saved.question(book.id, start, lang);
    if (have) return have;
    const passages = passagesUpTo(book, end - 1, '').filter((p) => p.n >= start);
    const made: ChapterQuestion = await (await post('/api/question', { passages, lang })).json();
    await saved.setQuestion(book.id, start, lang, made);
    return made;
  });
}

export async function markAnswer(book: Book, q: ChapterQuestion, answer: string, lang: Lang) {
  const passage = book.paragraphs.slice(Math.max(0, q.paragraph - 1), q.paragraph + 2).join('\n\n').slice(0, 12000);
  const res = await post('/api/answer', { ...q, passage, answer, lang });
  return (await res.json()) as { verdict: 'right' | 'partly' | 'missed'; feedback: string };
}
