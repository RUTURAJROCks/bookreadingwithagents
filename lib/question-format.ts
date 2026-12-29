import { digit } from './chapters';

/** Reads the three labelled lines the model is asked for. Tolerates bold labels and digits in other scripts. */
export function parseQuestion(reply: string): { question: string; expected: string; paragraph: number } | null {
  const field = (label: string) =>
    reply.match(new RegExp(`^[*\\s]*${label}[*\\s]*:[*\\s]*([\\s\\S]*?)(?=^[*\\s]*(?:QUESTION|ANSWER|PARAGRAPH)[*\\s]*:|$(?![\\s\\S]))`, 'mi'))?.[1].replace(/\s+/g, ' ').trim() ?? '';
  const question = field('QUESTION');
  const expected = field('ANSWER');
  const digits = field('PARAGRAPH').replace(/\p{Nd}/gu, (c) => String(digit(c)));
  const paragraph = digits.match(/\d+/)?.[0];
  return question && expected && paragraph ? { question, expected, paragraph: Number(paragraph) } : null;
}
