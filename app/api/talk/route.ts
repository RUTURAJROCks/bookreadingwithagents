import { isLang } from '@/lib/languages';
import { check, isPassages, route } from '@/lib/route';
import { talk } from '@/lib/sarvam';

export const maxDuration = 60;

export const POST = route(async (req) => {
  const { passages, question, history, lang } = await req.json();
  check(isPassages(passages, 70000), 'passages');
  check(typeof question === 'string' && question.trim() && question.length <= 2000, 'question');
  check(isLang(lang), 'language');
  check(
    Array.isArray(history) && history.length <= 6 &&
      history.every((t) => typeof t?.question === 'string' && typeof t?.answer === 'string' && t.answer.length < 4000),
    'history',
  );
  return Response.json(await talk({ passages, question: question.trim(), history, lang }));
});
