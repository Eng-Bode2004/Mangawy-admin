// Which chapter a dropped PDF is, from its name.

const western = (s: string) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));

/** "One Piece - Ch.1044.pdf" → 1044, "الفصل ١٢.pdf" → 12, "012.pdf" → 12. null: no number. */
export function chapterNumberIn(fileName: string): number | null {
  const name = western(fileName)
    .replace(/\.pdf$/i, '')
    // [Group] and (2024) are not the chapter.
    .replace(/\[[^\]]*\]|\([^)]*\)/g, ' ')
    .replace(/_/g, ' ');
  const named = [...name.matchAll(/(?:^|[^\p{L}])(?:chapter|chap|ch|c|ep|episode|(?:ال)?فصل|#)[\s.:_-]*(\d{1,4}(?:\.\d{1,2})?)(?!\d)/giu)].at(-1);
  if (named) return Number(named[1]);
  const rest = name.replace(/(?:^|[^\p{L}])(?:volume|vol|v|season|s|المجلد|مجلد)[\s.:_-]*\d+/giu, ' ');
  const numbers = [...rest.matchAll(/(?<![\d.\p{L}])(\d{1,4}(?:\.\d{1,2})?)(?![\d\p{L}])/gu)].map((m) => Number(m[1]));
  return numbers.at(-1) ?? null;
}

/** Files in reading order: 2 before 10. */
export const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true });
