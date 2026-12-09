import { describe, expect, it } from 'vitest';
import {
  type CommandMatcher,
  type CommandPaletteEntry,
  rankCommands,
  resolveCommandPage,
  toMenuEntries,
} from './command-palette-entries.js';

const fold = (text: string) => text.normalize('NFD').replaceAll(/\p{M}/gu, '').toLowerCase();
const match: CommandMatcher = {
  startsWith: (text, query) => fold(text).startsWith(fold(query)),
  contains: (text, query) => fold(text).includes(fold(query)),
};

function labels(entries: readonly CommandPaletteEntry[]): string[] {
  return entries.flatMap((entry) =>
    entry.type === 'section'
      ? [`[${entry.title ?? ''}]`, ...labels(entry.items)]
      : entry.type === 'separator'
        ? ['---']
        : [entry.label],
  );
}

const entries: CommandPaletteEntry[] = [
  { id: 'theme', label: 'Change theme', keywords: ['appearance', 'dark mode'] },
  { id: 'them', label: 'Them' },
  { id: 'export', label: 'Export theme files', isDisabled: true },
  { id: 'mathematics', label: 'Mathematics' },
  { type: 'separator', id: 'rule' },
  {
    type: 'section',
    id: 'go',
    title: 'Go to',
    items: [
      { id: 'home', label: 'Home' },
      { id: 'themes', label: 'Thèmes', commands: [{ id: 'light', label: 'Light' }] },
    ],
  },
];

const exact = (text: string, input: string) => text === input;

/** The locale's search tests, as React Aria's filter makes them. */
const collator = (locale: string): CommandMatcher => {
  const compare = new Intl.Collator(locale, { usage: 'search', sensitivity: 'base' }).compare;
  return {
    startsWith: (text, query) => compare(text.slice(0, query.length), query) === 0,
    contains: (text, query) =>
      Array.from({ length: text.length - query.length + 1 }, (_, at) => at).some(
        (at) => compare(text.slice(at, at + query.length), query) === 0,
      ),
  };
};

describe('command palette entries', () => {
  it('UIC-COMMAND-PALETTE-2.7 finds a command by a keyword it does not show', () => {
    expect(labels(rankCommands(entries, { query: 'appear', match }))).toEqual(['Change theme']);
    expect(labels(rankCommands(entries, { query: 'DARK', match }))).toEqual(['Change theme']);
  });

  it('UIC-COMMAND-PALETTE-2.7 ranks whole, starting, word-starting and inner label matches, then keywords, ties in order', () => {
    expect(labels(rankCommands(entries, { query: 'them', match }))).toEqual([
      'Them',
      'Change theme',
      'Export theme files',
      'Mathematics',
      '[Go to]',
      'Thèmes',
    ]);
    expect(labels(rankCommands(entries, { query: '  ', match }))).toEqual(labels(entries));
    expect(rankCommands(entries, { query: 'zzz', match })).toEqual([]);
  });

  it('UIC-COMMAND-PALETTE-2.7 matches every typed word in any order, after the whole phrase', () => {
    const words: CommandPaletteEntry[] = [
      { id: 'c5', label: 'Command 5 copy item' },
      { id: 'c12', label: 'Command 12 paste item' },
      { id: 'copy', label: 'Copy 5 lines', keywords: ['duplicate'] },
      { id: 'dark', label: 'Change theme', keywords: ['dark mode'] },
    ];
    expect(labels(rankCommands(words, { query: 'copy 5', match }))).toEqual([
      'Copy 5 lines',
      'Command 5 copy item',
    ]);
    expect(labels(rankCommands(words, { query: '5 copy', match }))).toEqual([
      'Command 5 copy item',
      'Copy 5 lines',
    ]);
    expect(labels(rankCommands(words, { query: 'command  12', match }))).toEqual([
      'Command 12 paste item',
    ]);
    // A word may match a keyword while another matches the label.
    expect(labels(rankCommands(words, { query: 'theme DARK', match }))).toEqual(['Change theme']);
    expect(labels(rankCommands(words, { query: 'copy zzz', match }))).toEqual([]);
  });

  it('UIC-COMMAND-PALETTE-2.7 keeps the locale answer for every text', () => {
    const turkish: CommandPaletteEntry[] = [
      { id: 'insert', label: 'Insert' },
      { id: 'index', label: 'index' },
      { id: 'cafe', label: 'Café menu' },
    ];
    expect(labels(rankCommands(turkish, { query: 'in', match: collator('tr') }))).toEqual([
      'index',
    ]);
    expect(labels(rankCommands(turkish, { query: 'in', match: collator('en') }))).toEqual([
      'Insert',
      'index',
    ]);
    expect(labels(rankCommands(turkish, { query: 'CAFE', match: collator('en') }))).toEqual([
      'Café menu',
    ]);
    expect(labels(rankCommands(turkish, { query: 'café', match: collator('en') }))).toEqual([
      'Café menu',
    ]);
  });

  it('UIC-COMMAND-PALETTE-2.7 retains the order of a large run of matching commands', () => {
    const many = Array.from({ length: 600_000 }, (_, id) => ({ id, label: 'Edit' }));
    const result = rankCommands(many, { query: 'Edit', match, filter: () => true });
    expect(result).toHaveLength(many.length);
    expect(result[0]).toBe(many[0]);
    expect(result.at(-1)).toBe(many.at(-1));
  });

  it('UIC-COMMAND-PALETTE-2.7 lets a filter keep or drop by label and keywords, in the given order', () => {
    expect(labels(rankCommands(entries, { query: 'appearance', match, filter: exact }))).toEqual([
      'Change theme',
    ]);
  });

  it('UIC-COMMAND-PALETTE-2.8 resolves a page path as far as its branches exist', () => {
    expect(labels(resolveCommandPage(entries, ['themes']).entries)).toEqual(['Light']);
    expect(resolveCommandPage(entries, ['themes']).pages).toEqual([
      { id: 'themes', label: 'Thèmes' },
    ]);
    expect(resolveCommandPage(entries, ['gone', 'themes']).pages).toEqual([]);
    expect(resolveCommandPage(entries, ['home']).pages).toEqual([]);
    const menu = toMenuEntries(entries);
    expect(menu[0]).not.toHaveProperty('keywords');
    const section = menu[5];
    expect(section?.type === 'section' ? section.items[1] : null).toMatchObject({
      id: 'themes',
      shouldCloseOnSelect: false,
    });
  });
});
