import { describe, expect, it } from 'vitest';
import { parseMentions, serializeMention } from './comment-mentions.js';

const MENTION_BOUNDS =
  'Mention names and ids must each be a nonblank line of up to 256 UTF-16 units.';

describe('comment mention tokens', () => {
  it('UIC-COMMENT-COMPOSER-2.3 writes a person as @[Name](id)', () => {
    expect(serializeMention({ id: 'ana', name: 'Ana Lopez' })).toBe('@[Ana Lopez](ana)');
  });

  it('UIC-COMMENT-COMPOSER-2.3 splits text into runs and mentions', () => {
    expect(parseMentions('Hi @[Ana Lopez](ana) and @[Jon](j-1)!')).toEqual([
      { kind: 'text', text: 'Hi ' },
      {
        kind: 'mention',
        text: '@[Ana Lopez](ana)',
        id: 'ana',
        name: 'Ana Lopez',
        mentionKind: 'person',
      },
      { kind: 'text', text: ' and ' },
      { kind: 'mention', text: '@[Jon](j-1)', id: 'j-1', name: 'Jon', mentionKind: 'person' },
      { kind: 'text', text: '!' },
    ]);
    expect(parseMentions('')).toEqual([]);
    expect(parseMentions('mail me @ noon [x](y)')).toEqual([
      { kind: 'text', text: 'mail me @ noon [x](y)' },
    ]);
  });

  it('UIC-COMMENT-COMPOSER-2.3 escapes brackets and backslashes so any name and id round-trip', () => {
    const person = { id: String.raw`a)b\c`, name: String.raw`Jo [the] \ one` };
    const token = serializeMention(person);
    expect(token).toBe(String.raw`@[Jo [the\] \\ one](a\)b\\c)`);
    expect(parseMentions(`x${token}y`)).toEqual([
      { kind: 'text', text: 'x' },
      { kind: 'mention', text: token, ...person, mentionKind: 'person' },
      { kind: 'text', text: 'y' },
    ]);
  });

  it('UIC-COMMENT-COMPOSER-2.4 writes and reads a kind before the brackets', () => {
    const group = { kind: 'group', id: 'g-1', name: 'Bakers' } as const;
    expect(serializeMention(group)).toBe('@group[Bakers](g-1)');
    expect(serializeMention({ kind: 'person', id: 'ana', name: 'Ana' })).toBe('@[Ana](ana)');
    expect(parseMentions('Ask @group[Bakers](g-1) or @assistant[Helper](bot)')).toEqual([
      { kind: 'text', text: 'Ask ' },
      {
        kind: 'mention',
        text: '@group[Bakers](g-1)',
        id: 'g-1',
        name: 'Bakers',
        mentionKind: 'group',
      },
      { kind: 'text', text: ' or ' },
      {
        kind: 'mention',
        text: '@assistant[Helper](bot)',
        id: 'bot',
        name: 'Helper',
        mentionKind: 'assistant',
      },
    ]);
    expect(() => serializeMention({ kind: 'Team Lead', id: 'x', name: 'X' })).toThrow(
      'Mention kind "Team Lead" is not lower-case words.',
    );
  });

  it('UIC-COMMENT-COMPOSER-2.4 counts the unescaped name and id when checking token bounds', () => {
    const candidate = { name: ']'.repeat(256), id: ')'.repeat(256), kind: 'a'.repeat(64) };
    const token = serializeMention(candidate);
    expect(parseMentions(token)).toEqual([
      {
        kind: 'mention',
        name: candidate.name,
        id: candidate.id,
        mentionKind: candidate.kind,
        text: token,
      },
    ]);
    for (const field of ['name', 'id'] as const) {
      expect(() => serializeMention({ ...candidate, [field]: candidate[field] + 'x' })).toThrow(
        MENTION_BOUNDS,
      );
    }
    // A kind is up to 64 characters of lower-case words; one more fails its pattern.
    expect(() => serializeMention({ ...candidate, kind: `${candidate.kind}x` })).toThrow(
      `Mention kind "${candidate.kind}x" is not lower-case words.`,
    );
  });

  it('UIC-COMMENT-COMPOSER-2.5 keeps blank names and ids literal and refuses to serialize them', () => {
    for (const part of ['', ' ', '\t']) {
      for (const candidate of [
        { id: '7', name: part },
        { id: part, name: 'Ana' },
      ]) {
        expect(() => serializeMention(candidate)).toThrow(MENTION_BOUNDS);
        const text = `@[${candidate.name}](${candidate.id})`;
        expect(parseMentions(text)).toEqual([{ kind: 'text', text }]);
      }
    }
  });

  it('UIC-COMMENT-COMPOSER-2.5 recovers a later mention after an unfinished name or id', () => {
    for (const prefix of ['Type @[ then ', 'Ask @[First](oops and ']) {
      const token = '@group[Team](a)';
      expect(parseMentions(prefix + token)).toEqual([
        { kind: 'text', text: prefix },
        { kind: 'mention', text: token, name: 'Team', id: 'a', mentionKind: 'group' },
      ]);
    }
  });

  it('UIC-COMMENT-COMPOSER-2.5 quotes embedded openers and keeps unknown escapes intact', () => {
    const person = { name: 'Alias @[A]', id: '@group[Team](a)' };
    const token = serializeMention(person);
    expect(token).toBe(String.raw`@[Alias \@[A\]](\@group[Team](a\))`);
    expect(parseMentions(token)).toEqual([
      { kind: 'mention', text: token, ...person, mentionKind: 'person' },
    ]);
    const text = String.raw`@[A\n](org\ana)`;
    expect(parseMentions(text)).toEqual([
      {
        kind: 'mention',
        text,
        name: String.raw`A\n`,
        id: String.raw`org\ana`,
        mentionKind: 'person',
      },
    ]);
  });

  it('UIC-COMMENT-COMPOSER-2.4 leaves multiline tokens as plain text and refuses to write one', () => {
    for (const candidate of [
      { name: 'A\nB', id: '7' },
      { name: 'A', id: 'a\rb' },
    ]) {
      expect(() => serializeMention(candidate)).toThrow(MENTION_BOUNDS);
      const text = `@[${candidate.name}](${candidate.id})`;
      expect(parseMentions(text)).toEqual([{ kind: 'text', text }]);
    }
  });

  it('UIC-COMMENT-COMPOSER-2.4 keeps tokens in code spans and after a backslash as text', () => {
    const text =
      'Use `@[Ana](ana)` or ``a ` @[Jon](jon)`` or \\@[Kim](kim), then @[Lee](lee) `open';
    const segments = parseMentions(text);
    expect(segments.map((segment) => segment.text).join('')).toBe(text);
    expect(segments.filter((segment) => segment.kind === 'mention')).toEqual([
      { kind: 'mention', text: '@[Lee](lee)', id: 'lee', name: 'Lee', mentionKind: 'person' },
    ]);
    expect(parseMentions('`@[Ana](ana)')).toEqual([
      { kind: 'text', text: '`' },
      { kind: 'mention', text: '@[Ana](ana)', id: 'ana', name: 'Ana', mentionKind: 'person' },
    ]);
  });

  it('UIC-COMMENT-COMPOSER-2.5 ends inline code at a blank line and preserves single line breaks', () => {
    for (const line of ['\n', '\r\n', '\r']) {
      const inside = ['`before', '@[Ana](a)`'].join(line);
      expect(parseMentions(inside)).toEqual([{ kind: 'text', text: inside }]);
      const example = ['`before', ' \t', '@[Ana](a) and `stock.csv`'].join(line);
      expect(parseMentions(example).filter((segment) => segment.kind === 'mention')).toEqual([
        { kind: 'mention', name: 'Ana', id: 'a', text: '@[Ana](a)', mentionKind: 'person' },
      ]);
    }
  });

  it('UIC-COMMENT-COMPOSER-2.4 skips an escaped opening backtick and closes on a whole matching run', () => {
    const text = '\\`` @[Inside](i) ``` ` @[Outside](o)';
    expect(parseMentions(text).filter((entry) => entry.kind === 'mention')).toEqual([
      { kind: 'mention', text: '@[Outside](o)', id: 'o', name: 'Outside', mentionKind: 'person' },
    ]);
  });

  it('UIC-COMMENT-COMPOSER-2.4 reads long unclosed tokens and backtick runs in linear time', () => {
    const tokens = '@['.repeat(50_000);
    const runs = Array.from({ length: 1800 }, (_, index) => `${'`'.repeat(index + 1)}a`).join('');
    const started = performance.now();
    expect(parseMentions(`${tokens} @[Ana](ana)`).at(-1)).toMatchObject({ id: 'ana' });
    expect(parseMentions(runs)).toEqual([{ kind: 'text', text: runs }]);
    expect(performance.now() - started).toBeLessThan(2000);
    const long = 'n'.repeat(257);
    expect(parseMentions(`@[${long}](ana)`)).toEqual([{ kind: 'text', text: `@[${long}](ana)` }]);
  });
});
