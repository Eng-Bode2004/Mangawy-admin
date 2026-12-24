import { describe, expect, test } from 'vitest';
import { chapterNumberIn } from './chapterFiles';
import { planPages } from './pdfPages';

describe('the chapter number in a file name', () => {
  test.each([
    ['012.pdf', 12],
    ['Chapter 7.pdf', 7],
    ['One Piece - Ch.1044.pdf', 1044],
    ['one_piece_ch_10.5.PDF', 10.5],
    ['Vol. 3 Ch. 21 [Team] (2024).pdf', 21],
    ['Naruto v02 c015.pdf', 15],
    ['الفصل ١٢.pdf', 12],
    ['ون بيس فصل 3.pdf', 3],
    ['20th Century Boys 05.pdf', 5],
    ['Manga vol 4.pdf', null],
    ['Prologue.pdf', null],
  ])('%s', (name, n) => expect(chapterNumberIn(name)).toBe(n));
});

describe('page pictures', () => {
  test('a normal page is one picture, a spread is wider, a strip is cut without gaps', () => {
    expect(planPages([{ width: 100, height: 150 }])).toEqual([{ page: 1, from: 0, to: 1, width: 1600, height: 2400 }]);
    expect(planPages([{ width: 300, height: 200 }])[0]).toMatchObject({ width: 2400, height: 1600 });
    const strip = planPages([{ width: 100, height: 150 }, { width: 800, height: 16_000 }]).slice(1);
    expect(strip).toHaveLength(10);
    expect(strip.every((p, i) => p.page === 2 && Math.abs(p.from - (strip[i - 1]?.to ?? 0)) < 1e-9 && p.height === 2400)).toBe(true);
    expect(strip.at(-1)!.to).toBe(1);
  });
});
