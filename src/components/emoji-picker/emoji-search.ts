import { type EmojiEntry, getEmojiLabel, plainGlyph } from './emoji-catalog.js';

/** One entry with the fields the search matches, lower-cased once. */
interface IndexedEmoji {
  entry: EmojiEntry;
  /** The plain glyph of a standard emoji, so a query of the emoji itself finds it. */
  glyph: string | null;
  shortcodes: readonly string[];
  label: string;
  keywords: readonly string[];
}

const searchWeights = {
  glyph: 120,
  shortcodes: [100, 80, 50],
  label: [70, 60, 40],
  keywords: [30, 25, 10],
} as const;

function lower(values: readonly string[]): string[] {
  return values.map((value) => value.toLowerCase());
}

function indexEntry(entry: EmojiEntry): IndexedEmoji {
  const label = getEmojiLabel(entry).toLowerCase();
  if (entry.kind === 'native') {
    const { unicode, shortcodes, keywords } = entry.emoji;
    return {
      entry,
      glyph: plainGlyph(unicode),
      shortcodes: lower(shortcodes),
      label,
      keywords: lower(keywords),
    };
  }
  const { shortcode, keywords = [] } = entry.emoji;
  return {
    entry,
    glyph: null,
    shortcodes: [shortcode.toLowerCase()],
    label,
    keywords: lower(keywords),
  };
}

/** The search index of a list of entries; the picker builds it as it opens, not on the first key. */
export function indexEmoji(entries: readonly EmojiEntry[]): readonly IndexedEmoji[] {
  return entries.map(indexEntry);
}

/** The text without the colons at its start and end (`:smile:`), read from each end in linear time. */
function trimColons(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && text[start] === ':') start += 1;
  while (end > start && text[end - 1] === ':') end -= 1;
  return text.slice(start, end);
}

function bestScore(values: readonly string[], query: string, weights: readonly number[]): number {
  const [exact = 0, prefix = 0, contains = 0] = weights;
  let best = 0;
  for (const text of values) {
    if (text === query) return exact;
    if (text.startsWith(query)) best = Math.max(best, prefix);
    else if (text.includes(query)) best = Math.max(best, contains);
  }
  return best;
}

function scoreEntry(item: IndexedEmoji, query: string, glyph: string): number {
  if (item.glyph !== null && item.glyph === glyph) return searchWeights.glyph;
  return Math.max(
    bestScore(item.shortcodes, query, searchWeights.shortcodes),
    bestScore([item.label], query, searchWeights.label),
    bestScore(item.keywords, query, searchWeights.keywords),
  );
}

/** The indexed entries matching a query, as `searchEmoji` ranks them. */
export function searchEmojiIndex(
  index: readonly IndexedEmoji[],
  query: string,
  limit: number,
): EmojiEntry[] {
  const normalized = trimColons(query.trim().toLowerCase());
  if (!normalized) return [];
  const glyph = plainGlyph(normalized);
  return index
    .flatMap((item) => {
      const match = { item, score: scoreEntry(item, normalized, glyph) };
      return match.score > 0 ? [match] : [];
    })
    .sort(
      (a, b) =>
        b.score - a.score || getEmojiLabel(a.item.entry).localeCompare(getEmojiLabel(b.item.entry)),
    )
    .slice(0, limit)
    .map((match) => match.item.entry);
}

/**
 * The entries matching a query by the emoji itself (in any skin tone), shortcode, label or keyword,
 * best first and at most `limit`. Surrounding colons in the query are ignored; an empty query
 * matches nothing.
 */
export function searchEmoji(
  entries: readonly EmojiEntry[],
  query: string,
  limit: number,
): EmojiEntry[] {
  return searchEmojiIndex(indexEmoji(entries), query, limit);
}
