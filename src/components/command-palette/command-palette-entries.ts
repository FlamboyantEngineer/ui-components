// A command palette's entries: the commands on each page, and how a query ranks them.

import type { Key } from '../../core/props.js';
import type { MenuItemEntry, MenuSectionEntry, MenuSeparatorEntry } from '../menu/menu.js';

/** A command: a menu item that may carry search keywords, or open a page of further commands. */
export interface CommandPaletteItem extends Omit<MenuItemEntry, 'items'> {
  /** Words that find the command without showing in it, such as synonyms. */
  keywords?: readonly string[] | undefined;
  /** The commands of the page this command opens; it then opens the page instead of running. */
  commands?: readonly CommandPaletteEntry[] | undefined;
}

/** A section of commands. */
export interface CommandPaletteSection extends Omit<MenuSectionEntry, 'items'> {
  items: readonly CommandPaletteEntry[];
}

export type CommandPaletteEntry = CommandPaletteItem | CommandPaletteSection | MenuSeparatorEntry;

/** Whether a command whose text is `textValue` matches the typed `inputValue`. */
export type CommandPaletteFilter = (textValue: string, inputValue: string) => boolean;

/** Locale-aware text tests that ignore case and accents. */
export interface CommandMatcher {
  startsWith: (text: string, query: string) => boolean;
  contains: (text: string, query: string) => boolean;
}

/** A page of the palette: its branch command's id and label. */
export interface CommandPage {
  id: Key;
  label: string;
}

const wordSeparator = /[\s\p{P}]+/u;

function isCommandSection(entry: CommandPaletteEntry): entry is CommandPaletteSection {
  return entry.type === 'section';
}

function isCommandItem(entry: CommandPaletteEntry): entry is CommandPaletteItem {
  return entry.type === undefined || entry.type === 'item';
}

/** One text a command is found by: its label or a keyword, split into words once. */
interface SearchText {
  text: string;
  words: readonly string[];
  /** The text in lower case when it is printable ASCII, for a quick refusal; else `null`. */
  ascii: string | null;
}

const printableAscii = /^[\u0020-\u007e]*$/u;

/** `text` in lower case when it is printable ASCII, else `null`. */
function toAsciiLower(text: string): string | null {
  return printableAscii.test(text) ? text.toLowerCase() : null;
}

/** The search texts of each command, made once per command object. */
const searchTexts = new WeakMap<CommandPaletteItem, readonly SearchText[]>();

function readSearchTexts(item: CommandPaletteItem): readonly SearchText[] {
  let texts = searchTexts.get(item);
  if (!texts) {
    texts = [item.label, ...(item.keywords ?? [])].map((text) => ({
      text,
      words: text.split(wordSeparator),
      ascii: toAsciiLower(text),
    }));
    searchTexts.set(item, texts);
  }
  return texts;
}

/** A typed text as the scoring reads it. */
interface SearchQuery {
  text: string;
  ascii: string | null;
}

function toSearchQuery(text: string): SearchQuery {
  return { text, ascii: toAsciiLower(text) };
}

/**
 * How well a command matches one text, lower first, or `null` when it does not: its whole label,
 * the start of its label, the start of a word of it, anywhere in it, then the same for each keyword
 * after every label match. Printable ASCII that does not hold the query in lower case is refused
 * before the locale's tests: two such texts that differ in lower case never compare equal, while
 * the tests still decide the rest (Turkish `I` is not `i`).
 */
function scoreText(item: CommandPaletteItem, query: SearchQuery, match: CommandMatcher) {
  for (const [position, { text, words, ascii }] of readSearchTexts(item).entries()) {
    if (ascii !== null && query.ascii !== null && !ascii.includes(query.ascii)) continue;
    const base = position === 0 ? 0 : 4;
    if (match.startsWith(text, query.text)) {
      return match.startsWith(query.text, text) ? base : base + 1;
    }
    if (words.some((word) => match.startsWith(word, query.text))) return base + 2;
    if (match.contains(text, query.text)) return base + 3;
  }
  return null;
}

/** Ranks a command whose every typed word matches, but not the typed text as one phrase. */
const wordsBase = 8;

/**
 * How well a command matches the typed text, lower first, or `null` when it does not: as one phrase
 * first, then, when every word of the text (split at spaces) matches its label or a keyword in any
 * order, after every phrase match, by its best word. Keywords never mark the label (only the label's
 * own text is highlighted).
 */
function scoreCommand(item: CommandPaletteItem, query: TypedQuery, match: CommandMatcher) {
  const phrase = scoreText(item, query.phrase, match);
  if (phrase !== null) return phrase;
  if (query.words.length < 2) return null;
  let best = Infinity;
  for (const word of query.words) {
    const score = scoreText(item, word, match);
    if (score === null) return null;
    best = Math.min(best, score);
  }
  return wordsBase + best;
}

/** A command's score under the caller's filter, which only keeps or drops, or the ranking. */
function scoreEntry(
  item: CommandPaletteItem,
  query: TypedQuery,
  options: { match: CommandMatcher; filter?: CommandPaletteFilter | undefined },
): number | null {
  const { filter } = options;
  if (!filter) return scoreCommand(item, query, options.match);
  return readSearchTexts(item).some(({ text }) => filter(text, query.phrase.text)) ? 0 : null;
}

/** The typed text as one phrase and as its words. */
interface TypedQuery {
  phrase: SearchQuery;
  words: readonly SearchQuery[];
}

/**
 * The entries a query keeps, ranked: in each section (and at the top level) the matching commands
 * by score, ties in their given order; sections keep their order and drop out without a match,
 * and separators drop out while a query narrows. Disabled commands match like the others. A
 * `filter` replaces the ranking: it keeps a command when it accepts the label or a keyword, in the
 * given order. A blank query keeps every entry as given.
 */
export function rankCommands(
  entries: readonly CommandPaletteEntry[],
  options: { query: string; match: CommandMatcher; filter?: CommandPaletteFilter | undefined },
): readonly CommandPaletteEntry[] {
  const text = options.query.trim();
  if (text === '') return entries;
  const query = { phrase: toSearchQuery(text), words: text.split(/\s+/u).map(toSearchQuery) };
  return rankEntries(entries, query, options);
}

function rankEntries(
  entries: readonly CommandPaletteEntry[],
  query: TypedQuery,
  options: { match: CommandMatcher; filter?: CommandPaletteFilter | undefined },
): readonly CommandPaletteEntry[] {
  const kept: CommandPaletteEntry[] = [];
  // Commands sort among the commands around them; sections stay where they were.
  let run: Array<{ entry: CommandPaletteItem; score: number }> = [];
  const flush = () => {
    run.sort((a, b) => a.score - b.score);
    for (const { entry } of run) kept.push(entry);
    run = [];
  };
  for (const entry of entries) {
    if (isCommandSection(entry)) {
      flush();
      const items = rankEntries(entry.items, query, options);
      if (items.length > 0) kept.push({ ...entry, items });
    } else if (isCommandItem(entry)) {
      const score = scoreEntry(entry, query, options);
      if (score !== null) run.push({ entry, score });
    }
  }
  flush();
  return kept;
}

/** The command with `id` among the entries, inside sections too. */
function findCommand(entries: readonly CommandPaletteEntry[], id: Key): CommandPaletteItem | null {
  for (const entry of entries) {
    if (isCommandSection(entry)) {
      const found = findCommand(entry.items, id);
      if (found) return found;
    } else if (isCommandItem(entry) && entry.id === id) {
      return entry;
    }
  }
  return null;
}

/**
 * The page a path of branch command ids leads to: its entries and the pages on the way, following
 * the path as far as its commands still exist and still open pages.
 */
export function resolveCommandPage(entries: readonly CommandPaletteEntry[], path: readonly Key[]) {
  let current = entries;
  const pages: CommandPage[] = [];
  for (const id of path) {
    const branch = findCommand(current, id);
    if (!branch?.commands) break;
    pages.push({ id: branch.id, label: branch.label });
    current = branch.commands;
  }
  return { entries: current, pages };
}

/** Whether the command with `id` opens a page. */
export function isBranchCommand(entries: readonly CommandPaletteEntry[], id: Key): boolean {
  return findCommand(entries, id)?.commands !== undefined;
}

/**
 * The entries as the menu draws them: commands without their search keywords, and branch commands
 * kept open on activation, since they open a page rather than run.
 */
export function toMenuEntries(
  entries: readonly CommandPaletteEntry[],
): Array<MenuItemEntry | MenuSectionEntry | MenuSeparatorEntry> {
  return entries.map((entry) => {
    if (isCommandSection(entry)) return { ...entry, items: toMenuEntries(entry.items) };
    if (!isCommandItem(entry)) return entry;
    return toMenuItem(entry);
  });
}

/**
 * The menu entry of each command, made once per command object, so a list ranked again for the
 * next key holds the same entries and the menu draws again only the commands that changed.
 */
const menuItems = new WeakMap<CommandPaletteItem, MenuItemEntry>();

function toMenuItem(entry: CommandPaletteItem): MenuItemEntry {
  if (entry.keywords === undefined && entry.commands === undefined) return entry;
  const kept = menuItems.get(entry);
  if (kept) return kept;
  const { keywords: _keywords, commands, ...item } = entry;
  const made = commands ? { ...item, shouldCloseOnSelect: false } : item;
  menuItems.set(entry, made);
  return made;
}

/** How many commands the entries hold, inside sections too. */
export function countCommands(entries: readonly CommandPaletteEntry[]): number {
  let count = 0;
  for (const entry of entries) {
    if (isCommandSection(entry)) count += countCommands(entry.items);
    else if (isCommandItem(entry)) count += 1;
  }
  return count;
}
