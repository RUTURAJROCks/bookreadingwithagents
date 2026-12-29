import { isLang } from '@/lib/languages';
import { check, route } from '@/lib/route';
import { markAnswer } from '@/lib/sarvam';

export const maxDuration = 60;

const text = (value: unknown, max: number): value is string => typeof value === 'string' && value.trim() !== '' && value.length <= max;

export const POST = route(async (req) => {
  const { question, expected, paragraph, passage, answer, lang } = await req.json();
  check(text(question, 1000) && text(expected, 2000) && Number.isInteger(paragraph), 'question');
  check(text(passage, 12000), 'passage');
  check(text(answer, 2000), 'answer');
  check(isLang(lang), 'language');
  return Response.json(await markAnswer({ question, expected, paragraph, passage, answer, lang }));
});
