// @vitest-environment jsdom
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { chapterOf, firstReadingParagraph } from '@/lib/book';
import { importEpub, importText, linesToChapters, type Line } from '@/lib/import';

async function epub(files: Record<string, string>) {
  const zip = new JSZip();
  zip.file('META-INF/container.xml', '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OPS/book.opf"/></rootfiles></container>');
  for (const [path, body] of Object.entries(files)) zip.file(path, body);
  return zip.generateAsync({ type: 'arraybuffer' });
}

const filler = 'It rained all week and the river rose. '.repeat(50);

describe('EPUB', () => {
  it('reads chapters in order, by table of contents, skipping front matter', async () => {
    const book = await importEpub(
      await epub({
        'OPS/book.opf': `<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>River Book</dc:title><dc:creator>A. Writer</dc:creator></metadata>
          <manifest><item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/><item id="c" href="text/copy.xhtml" media-type="application/xhtml+xml"/><item id="a" href="text/one%20a.xhtml" media-type="application/xhtml+xml"/><item id="b" href="text/one-b.xhtml" media-type="application/xhtml+xml"/><item id="d" href="text/two.xhtml" media-type="application/xhtml+xml"/></manifest>
          <spine><itemref idref="nav"/><itemref idref="c"/><itemref idref="a"/><itemref idref="b"/><itemref idref="d"/></spine></package>`,
        'OPS/nav.xhtml': `<html xmlns:epub="x"><body><nav epub:type="toc"><a href="text/copy.xhtml">Copyright</a><a href="text/one%20a.xhtml">1. Rain</a><a href="text/two.xhtml#second">2. Flood</a></nav></body></html>`,
        'OPS/text/copy.xhtml': '<html><head><title/></head><body><p>All rights reserved.</p></body></html>',
        'OPS/text/one a.xhtml': `<html><head><title/></head><body><h1>1.<br/>Rain</h1><p>${filler}<sup>1</sup></p><div>A bare <i>div</i> paragraph.</div></body></html>`,
        'OPS/text/one-b.xhtml': '<html><body><p>Still the first chapter.</p></body></html>',
        'OPS/text/two.xhtml': '<html><body><p>Last words.</p><h1 id="second">2. Flood</h1><p>The bridge went.</p></body></html>',
      }),
      'file',
    );
    expect(book.title).toBe('River Book');
    expect(book.chapters.map((c) => c.title)).toEqual(['Copyright', '1. Rain', '2. Flood']);
    expect(book.paragraphs).toEqual([
      'All rights reserved.', filler.trim(), 'A bare div paragraph.', 'Still the first chapter.', 'Last words.', 'The bridge went.',
    ]);
    expect(firstReadingParagraph(book)).toBe(1);
    expect(chapterOf(book, 5)).toBe(2);
  });
});

describe('plain text', () => {
  it('splits chapters on headings', () => {
    const book = importText('Chapter 1\n\nOne line\nwrapped.\n\nTwo.\n\nChapter 2: Later\n\nThree.', 'x');
    expect(book.chapters.map((c) => c.title)).toEqual(['Chapter 1', 'Chapter 2: Later']);
    expect(book.paragraphs).toEqual(['One line wrapped.', 'Two.', 'Three.']);
  });
});

describe('PDF lines', () => {
  it('rebuilds paragraphs, joins hyphens and drops running heads and page numbers', () => {
    const lines: Line[] = [];
    const page = (p: number, body: [string, number, number][]) => {
      lines.push({ text: 'THE RIVER BOOK', x: 150, right: 250, y: 780, size: 10, page: p });
      body.forEach(([text, x, right], i) => lines.push({ text, x, right, y: 740 - i * 14, size: 10, page: p }));
      lines.push({ text: String(p), x: 200, right: 205, y: 30, size: 10, page: p });
    };
    page(1, [['The first paragraph runs over a con-', 50, 350], ['siderable distance and stops here.', 50, 300], ['The second is indented and goes', 65, 350]]);
    page(2, [['over the page without a break.', 50, 250], ['“A third,” she said, starts after', 65, 350], ['a short line.', 50, 120]]);
    page(3, [['A fourth paragraph on the last', 65, 350], ['page of the test ends here now.', 50, 350]]);
    lines.unshift({ text: '1', x: 200, right: 210, y: 770, size: 20, page: 1 }, { text: 'Rain', x: 180, right: 230, y: 760, size: 20, page: 1 });
    const chapters = linesToChapters(lines, 'x').filter((c) => c.paragraphs.length);
    expect(chapters).toEqual([
      {
        title: '1 Rain',
        paragraphs: [
          'The first paragraph runs over a considerable distance and stops here.',
          'The second is indented and goes over the page without a break.',
          '“A third,” she said, starts after a short line.',
          'A fourth paragraph on the last page of the test ends here now.',
        ],
        pages: [{ n: 0, at: 0, label: '1' }, { n: 1, at: 32, label: '2' }, { n: 3, at: 0, label: '3' }],
      },
    ]);
  });
});
