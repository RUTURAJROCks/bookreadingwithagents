// @vitest-environment jsdom
import JSZip from 'jszip';
import { expect, it } from 'vitest';
import { makeBook, withPages, type Book } from '@/lib/book';
import { importEpub, linesToChapters, type Line } from '@/lib/import';
import { spokenAt } from '@/lib/pace';
import { matchPlace, openPages, pageOf, slicesOf } from '@/lib/pages';

const textOf = (book: Book, page: number) => slicesOf(book, page).map((s) => book.paragraphs[s.n].slice(s.from, s.to));

/** Every word is on exactly one page, in order. */
function whole(book: Book) {
  const all = book.pages.flatMap((_, i) => slicesOf(book, i));
  const joined = book.paragraphs.map((_, n) => all.filter((s) => s.n === n).map((s) => book.paragraphs[n].slice(s.from, s.to)).join(''));
  expect(joined).toEqual(book.paragraphs);
  expect(book.pages.every((_, i) => slicesOf(book, i).length > 0)).toBe(true);
}

it('keeps the pages of a PDF, with their printed numbers', () => {
  const lines: Line[] = [];
  const page = (p: number, body: [string, number, number][]) => {
    body.forEach(([text, x, right], i) => lines.push({ text, x, right, y: 740 - i * 14, size: 10, page: p }));
    lines.push({ text: String(p + 10), x: 200, right: 215, y: 30, size: 10, page: p });
  };
  page(1, [['The first paragraph runs over a con-', 50, 350]]);
  page(2, [['siderable distance and stops here.', 50, 300], ['The second is indented and goes', 65, 350]]);
  page(3, [['over the page without a break.', 50, 250], ['A third starts after it and runs', 65, 350]]);
  // The printed numbers are ahead of the file's count, as in an extract.
  const book = makeBook({ title: 'x' }, linesToChapters(lines, 'x'));
  expect(book.printed).toBe(true);
  expect(book.pages.map((p) => p.label)).toEqual(['11', '12', '13']);
  expect(textOf(book, 1)).toEqual(['considerable distance and stops here.', 'The second is indented and goes ']);
  expect(textOf(book, 2)[0]).toBe('over the page without a break.');
  whole(book);
});

it('keeps the printed pages an EPUB marks, inside and between paragraphs', async () => {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container><rootfiles><rootfile full-path="b.opf"/></rootfiles></container>');
  zip.file('b.opf', `<package xmlns:dc="x"><metadata><dc:title>B</dc:title></metadata><manifest><item id="n" href="n.xhtml" properties="nav"/><item id="a" href="a.xhtml"/></manifest><spine><itemref idref="a"/></spine></package>`);
  zip.file('n.xhtml', '<html><body><nav epub:type="toc"><a href="a.xhtml">One</a></nav><nav epub:type="page-list"><a href="a.xhtml#p9">9</a></nav></body></html>');
  zip.file('a.xhtml', `<html><body><span epub:type="pagebreak" title="7"></span><h1>One</h1><p>Rain fell on <span epub:type="pagebreak" id="p8">8</span>the river all day.</p><div role="doc-pagebreak" aria-label="Page 10"></div><p>It <b id="p9">rose</b>.</p></body></html>`);
  const book = await importEpub(await zip.generateAsync({ type: 'arraybuffer' }), 'f');
  expect(book.paragraphs).toEqual(['Rain fell on the river all day.', 'It rose.']);
  expect(book.pages).toEqual([{ n: 0, at: 0, label: '7' }, { n: 0, at: 13, label: '8' }, { n: 1, at: 0, label: '10' }, { n: 1, at: 3, label: '9' }]);
  whole(book);
});

it('fills standard pages like a printed book, with each chapter on a new one', () => {
  const draft = (title: string) => ({ title, paragraphs: Array.from({ length: 14 }, (_, i) => `The river rose again on day ${i}, and nobody in the town said so. `.repeat(1 + ((i * 5) % 11))) });
  const book = makeBook({ title: 'x' }, [draft('a'), draft('b')]);
  expect(book.printed).toBe(false);
  expect(book.pages.some((p) => p.n === book.chapters[1].start && p.at === 0)).toBe(true);
  const lines = book.pages.map((_, i) => textOf(book, i).reduce((n, t) => n + Math.ceil(t.trim().length / 60), 0));
  const lastOfChapter = book.pages.map((_, i) => i + 1 === book.pages.length || book.chapters.some((c) => c.start === book.pages[i + 1].n && book.pages[i + 1].at === 0));
  lines.forEach((n, i) => {
    expect(n).toBeLessThanOrEqual(31);
    if (!lastOfChapter[i] && !(book.pages[i].at === 0 && book.chapters.some((c) => c.start === book.pages[i].n))) expect(n).toBeGreaterThanOrEqual(26);
  });
  whole(book);
  const { pages: _, printed: __, ...old } = book;
  expect(withPages(old as Book).pages).toEqual(book.pages);
});

it('opens to facing pages with even numbers on the left', () => {
  const base = makeBook({ title: 'x' }, [{ title: 'a', paragraphs: ['One.', 'Two.', 'Three.', 'Four.', 'Five.'] }]);
  const printed: Book = { ...base, printed: true, pages: ['1', '2', '3', '5', '6'].map((label, n) => ({ n, at: 0, label })) };
  expect([0, 1, 2, 3, 4].map((p) => openPages(printed, p))).toEqual([[null, 0], [1, 2], [1, 2], [null, 3], [4, null]]);
  const plain: Book = { ...printed, printed: false };
  expect([0, 1, 2, 4].map((p) => openPages(plain, p))).toEqual([[0, 1], [0, 1], [2, 3], [4, null]]);
});

it('finds the page a word is on, in the book and in a translation', () => {
  const source = 'She lit the lamp and waited. Nothing came for a long time. Then far out at sea a light answered her.';
  const text = 'उसने दीया जलाया और इंतज़ार किया। बहुत देर तक कुछ नहीं हुआ। फिर दूर समुद्र में एक रोशनी ने जवाब दिया।';
  const book: Book = { ...makeBook({ title: 'x' }, [{ title: 'a', paragraphs: [source, 'End.'] }]), pages: [{ n: 0, at: 0, label: '1' }, { n: 0, at: 59, label: '2' }] };
  expect([pageOf(book, 0, 58), pageOf(book, 0, 59), pageOf(book, 1)]).toEqual([0, 1, 1]);
  const cut = matchPlace(source, 59, text);
  expect(text.slice(cut)).toMatch(/^फिर/);
  expect([pageOf(book, 0, cut - 1, text), pageOf(book, 0, cut, text)]).toEqual([0, 1]);
});

it('follows the voice through a text without going back', () => {
  const text = 'One, two. Three and four! “Five?” Six.';
  const at = Array.from({ length: 21 }, (_, i) => spokenAt(text, i / 20));
  expect(at[0]).toBe(0);
  expect(at.at(-1)).toBe(text.length);
  expect(at).toEqual(at.toSorted((a, b) => a - b));
});
