// How the Home page is arranged in the admin: pure list work, no requests.

export type HomeKey = 'spotlight' | 'ready' | 'creators' | 'series' | 'discover' | 'movies' | 'top' | 'genres' | 'manga' | 'shops';

export interface HomeTitle {
  id: string;
  title: string;
  kind: string;
  coverUrl: string | null;
  seasonYear?: number | null;
  averageScore?: number | null;
  popularity?: number | null;
  /** false: hidden from users until it is published again. */
  isPublished?: boolean;
}
export interface HomeSection {
  key: HomeKey;
  visible: boolean;
  /** Whether it lists titles that can be arranged. */
  arrangeable: boolean;
  /** Titles in the places an admin gave them, first to last. */
  placed: HomeTitle[];
  /** The usual order that follows them. */
  usual: HomeTitle[];
}
export interface HomeLayout {
  version: number;
  updatedAt: string | null;
  sections: HomeSection[];
}

export const MAX_PLACED = 100;
export const MAX_BANNER = 10;
/** How much of the usual order the server lists below the placed titles. */
const USUAL_SHOWN = 30;
export const maxPlaced = (key: HomeKey) => (key === 'spotlight' ? MAX_BANNER : MAX_PLACED);

/** What users see: the placed titles, then the usual ones. The banner shows only the chosen ones, once there are any. */
export const shown = (s: HomeSection) => (s.key === 'spotlight' && s.placed.length ? s.placed : [...s.placed, ...s.usual]);

/** Puts `list` in the section with its first `count` titles held in place. */
function hold(s: HomeSection, list: HomeTitle[], count: number): HomeSection {
  // The banner is chosen as a whole, so touching one title holds all of them.
  if (s.key === 'spotlight') return { ...s, placed: list };
  const n = Math.min(count, maxPlaced(s.key));
  return { ...s, placed: list.slice(0, n), usual: list.slice(n) };
}

/** Moves the title at `from` to `to`; everything above its new place is held there too. */
export function moveTitle(s: HomeSection, from: number, to: number): HomeSection {
  const list = [...shown(s)];
  const target = Math.max(0, Math.min(to, list.length - 1));
  if (from === target || !list[from]) return s;
  const [item] = list.splice(from, 1);
  list.splice(target, 0, item!);
  return hold(s, list, Math.max(from >= s.placed.length ? s.placed.length + 1 : s.placed.length, target + 1));
}

/** Adds a title in first place (or moves it there). */
export function addTitle(s: HomeSection, title: HomeTitle): HomeSection {
  const at = shown(s).findIndex((t) => t.id === title.id);
  if (at >= 0 && at < s.placed.length) return moveTitle(s, at, 0);
  const rest = shown(s).filter((t) => t.id !== title.id);
  return hold(s, [title, ...rest], s.placed.length + 1);
}

const usualOrder = (key: HomeKey) => (a: HomeTitle, b: HomeTitle) =>
  (key === 'top' ? (b.averageScore ?? -1) - (a.averageScore ?? -1) : 0) || (b.popularity ?? -1) - (a.popularity ?? -1) || (a.id < b.id ? -1 : 1);

/** Lets a placed title go back to where the usual order puts it; in the banner it is taken out. */
export function releaseTitle(s: HomeSection, id: string): HomeSection {
  if (s.key === 'spotlight') return { ...s, placed: shown(s).filter((t) => t.id !== id) };
  const item = s.placed.find((t) => t.id === id);
  if (!item) return s;
  const usual = [...s.usual, item].filter((t) => t.isPublished !== false).sort(usualOrder(s.key));
  // Its usual place is somewhere below what is listed, not at the end of it.
  if (s.usual.length >= USUAL_SHOWN && usual.at(-1) === item) usual.pop();
  return { ...s, placed: s.placed.filter((t) => t.id !== id), usual };
}

/** Everything back to the usual order. */
export const releaseAll = (s: HomeSection): HomeSection => (s.key === 'spotlight' ? { ...s, placed: [] } : [...s.placed].reduce((acc, t) => releaseTitle(acc, t.id), s));

/** Moves a part of the page up or down; the banner keeps the first place. */
export function moveSection(list: HomeSection[], from: number, to: number): HomeSection[] {
  const first = list[0]?.key === 'spotlight' ? 1 : 0;
  if (from < first || to < first || to >= list.length || from === to) return list;
  const next = [...list];
  next.splice(to, 0, next.splice(from, 1)[0]!);
  return next;
}

export const toRequest = (l: HomeLayout) => ({ version: l.version, sections: l.sections.map((s) => ({ key: s.key, visible: s.visible, ids: s.placed.map((t) => t.id) })) });
export const sameLayout = (a: HomeLayout, b: HomeLayout) => JSON.stringify(toRequest(a).sections) === JSON.stringify(toRequest(b).sections);
