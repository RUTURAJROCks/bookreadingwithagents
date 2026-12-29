import { describe, expect, it } from 'vitest';
import { detectLang } from '@/lib/languages';
import { splitForSpeech } from '@/lib/split';
import { parseTranslation } from '@/lib/translation-format';

describe('splitForSpeech', () => {
  it('cuts at sentence ends and loses nothing', () => {
    const text = 'पहला वाक्य यहाँ है। दूसरा वाक्य थोड़ा लंबा है। “सच?” उसने पूछा। '.repeat(30).trim();
    const pieces = splitForSpeech(text, 200);
    expect(pieces.every((p) => p.text.length <= 200)).toBe(true);
    expect(pieces.every((p) => text.startsWith(p.text, p.at))).toBe(true);
    expect(pieces.map((p) => p.text).join(' ').replace(/\s+/g, ' ')).toBe(text);
  });
  it('cuts a sentence that is too long, and skips a line with nothing to say', () => {
    expect(splitForSpeech('word '.repeat(100), 60).every((p) => p.text.length <= 60)).toBe(true);
    expect(splitForSpeech('* * *')).toEqual([]);
  });
});

describe('parseTranslation', () => {
  it('reads numbered paragraphs and names, ignoring numbers it did not ask for', () => {
    expect(parseTranslation('[3] पहला।\nऔर।\n\n[4] दूसरा [sic] है।\n[9] नहीं\n\nNAMES\n- Ira Sawant = इरा सावंत\nbad line', [3, 4])).toEqual({
      texts: { 3: 'पहला। और।', 4: 'दूसरा [sic] है।' },
      names: { 'Ira Sawant': 'इरा सावंत' },
    });
  });
});

it('detects the language of a book', () => {
  expect(detectLang('The sea was flat.')).toBe('en');
  expect(detectLang('समुद्र शांत है।')).toBe('hi');
  expect(detectLang('समुद्र शांत आहे आणि वेळ झाली.')).toBe('mr');
});
