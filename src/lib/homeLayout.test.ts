import { describe, expect, it } from 'vitest';
import { addTitle, moveSection, moveTitle, releaseAll, releaseTitle, sameLayout, shown, type HomeKey, type HomeSection, type HomeTitle } from './homeLayout';

const t = (n: number): HomeTitle => ({ id: `t${n}`, title: `Title ${n}`, kind: 'series', coverUrl: null, popularity: 100 - n, averageScore: n });
const section = (key: HomeKey, placed: number[], usual: number[]): HomeSection => ({ key, visible: true, arrangeable: true, placed: placed.map(t), usual: usual.map(t) });
const ids = (l: HomeTitle[]) => l.map((x) => Number(x.id.slice(1)));

describe('arranging titles', () => {
  it('moving a usual title up holds it and everything above it', () => {
    const s = moveTitle(section('series', [], [1, 2, 3, 4, 5]), 3, 1);
    expect([ids(s.placed), ids(s.usual)]).toEqual([[1, 4], [2, 3, 5]]);
  });
  it('moving down holds the ones that came up', () => {
    const s = moveTitle(section('series', [], [1, 2, 3]), 0, 1);
    expect([ids(s.placed), ids(s.usual)]).toEqual([[2, 1], [3]]);
  });
  it('moving among the placed ones holds no more than before', () => {
    const s = moveTitle(section('series', [5, 4, 3], [1, 2]), 2, 0);
    expect([ids(s.placed), ids(s.usual)]).toEqual([[3, 5, 4], [1, 2]]);
  });
  it('a usual title dropped among placed ones joins them', () => {
    const s = moveTitle(section('series', [5, 4], [1, 2, 3]), 3, 0);
    expect([ids(s.placed), ids(s.usual)]).toEqual([[2, 5, 4], [1, 3]]);
  });
  it('a place outside the list is brought inside', () => {
    expect(ids(shown(moveTitle(section('series', [], [1, 2, 3]), 0, 99)))).toEqual([2, 3, 1]);
    expect(ids(shown(moveTitle(section('series', [], [1, 2, 3]), 2, -5)))).toEqual([3, 1, 2]);
  });
  it('adds in first place, and moves a title that is already there', () => {
    expect(ids(shown(addTitle(section('series', [5], [1, 2]), t(9))))).toEqual([9, 5, 1, 2]);
    const again = addTitle(section('series', [5, 4], [1, 2]), t(4));
    expect([ids(again.placed), ids(again.usual)]).toEqual([[4, 5], [1, 2]]);
    const usual = addTitle(section('series', [5], [1, 2]), t(2));
    expect([ids(usual.placed), ids(usual.usual)]).toEqual([[2, 5], [1]]);
  });
  it('a released title goes back to its usual place', () => {
    const s = releaseTitle(section('series', [3, 5], [1, 2, 4]), 't3');
    expect([ids(s.placed), ids(s.usual)]).toEqual([[5], [1, 2, 3, 4]]);
    expect(ids(releaseTitle(section('top', [3], [5, 4, 2, 1]), 't3').usual)).toEqual([5, 4, 3, 2, 1]);
    const all = releaseAll(section('series', [3, 5], [1, 2, 4]));
    expect([ids(all.placed), ids(all.usual)]).toEqual([[], [1, 2, 3, 4, 5]]);
  });
  it('a released title from far down the list is not shown at the end of what is listed', () => {
    const listed = Array.from({ length: 30 }, (_, i) => i + 1);
    expect(ids(releaseTitle(section('series', [90], listed), 't90').usual)).toEqual(listed);
    expect(ids(releaseTitle(section('series', [90], listed.slice(0, 29)), 't90').usual)).toEqual([...listed.slice(0, 29), 90]);
  });
  it('the banner is chosen as a whole', () => {
    const s = section('spotlight', [], [1, 2, 3]);
    expect(ids(shown(moveTitle(s, 2, 0)))).toEqual([3, 1, 2]);
    expect(ids(moveTitle(s, 2, 0).placed)).toEqual([3, 1, 2]);
    expect(ids(releaseTitle(s, 't2').placed)).toEqual([1, 3]);
    expect(ids(addTitle(s, t(9)).placed)).toEqual([9, 1, 2, 3]);
    expect(ids(shown(releaseAll(moveTitle(s, 2, 0))))).toEqual([1, 2, 3]);
  });
});

describe('arranging the page', () => {
  const page = (['spotlight', 'ready', 'series', 'movies'] as HomeKey[]).map((k) => section(k, [], []));
  it('parts move; the banner stays first', () => {
    expect(moveSection(page, 3, 1).map((s) => s.key)).toEqual(['spotlight', 'movies', 'ready', 'series']);
    expect(moveSection(page, 1, 0)).toBe(page);
    expect(moveSection(page, 0, 2)).toBe(page);
  });
  it('knows when there is something to publish', () => {
    const l = { version: 1, updatedAt: null, sections: page };
    expect(sameLayout(l, { ...l, version: 2 })).toBe(true);
    expect(sameLayout(l, { ...l, sections: moveSection(page, 3, 1) })).toBe(false);
  });
});
