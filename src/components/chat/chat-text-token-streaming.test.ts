import { describe, expect, it, vi } from 'vitest';
// oxlint-disable-next-line import/no-namespace -- the module's whole shape (typeof the namespace) is the type it checks or fakes
import type * as ParseModule from '../markdown/parse-markdown.js';
import { writeTokenSource } from './chat-text-tokens.js';

const parsed = vi.hoisted(() => ({ length: 0 }));

// Counts the source the token analysis parses, to check that a growing text parses only its end.
// oxlint-disable-next-line anti-slop/no-module-mocking -- wraps the real parser, unchanged, to count the source a growing text parses; nothing is replaced.
vi.mock('../markdown/parse-markdown.js', async (importOriginal) => {
  const actual = await importOriginal<typeof ParseModule>();
  return {
    ...actual,
    parseMarkdownBlocks: (...args: Parameters<typeof actual.parseMarkdownBlocks>) => {
      parsed.length += args[0].length;
      return actual.parseMarkdownBlocks(...args);
    },
  };
});

describe('writeTokenSource while a text streams', () => {
  it('UIC-CHAT-26.4 parses only the unsettled end of a text that continues the last one', () => {
    const token = { kind: 'mention', id: 'ana', label: 'Ana', start: 0, end: 4 } as const;
    const paragraph = 'A finished paragraph with `code` and [a link](https://example.com).\n\n';
    let text = '@Ana says\n\n';
    let written = writeTokenSource(text, [token]);
    const perChunk: number[] = [];
    const markerWork: number[] = [];
    const scans = vi.spyOn(String.prototype, 'matchAll');
    for (let chunk = 0; chunk < 200; chunk += 1) {
      text += paragraph;
      parsed.length = 0;
      scans.mockClear();
      written = writeTokenSource(text, [token], written.parses);
      perChunk.push(parsed.length);
      markerWork.push(
        scans.mock.contexts.reduce<number>(
          (sum, value) => sum + (typeof value === 'string' ? value.length : 0),
          0,
        ),
      );
      scans.mockClear();
      expect(written.source).toBe(writeTokenSource(text, [token]).source);
    }
    scans.mockRestore();
    expect(Math.max(...markerWork)).toBeGreaterThan(0);
    expect(Math.max(...markerWork.slice(100))).toBeLessThanOrEqual(
      Math.max(...markerWork.slice(0, 10)),
    );
    expect(Math.max(...markerWork)).toBeLessThan(paragraph.length * 12);
    // The work per chunk stays the same however long the text grows.
    expect(Math.max(...perChunk.slice(100))).toBeLessThanOrEqual(
      Math.max(...perChunk.slice(0, 10)),
    );
    expect(Math.max(...perChunk)).toBeLessThan(paragraph.length * 8);
  });

  it('UIC-CHAT-26.4 parses a growing block once per chunk until an entity could spell a marker', () => {
    const token = { kind: 'mention', id: 'ana', label: 'Ana', start: 2, end: 6 } as const;
    const list = `- @Ana\n${'- A finished item\n'.repeat(50)}`;
    const readWork = (text: string) => {
      const { parses } = writeTokenSource(text, [token]);
      parsed.length = 0;
      writeTokenSource(`${text} and more`, [token], parses);
      return parsed.length / text.length;
    };
    expect(readWork(`${list}- Plain &amp; growing`)).toBeLessThan(1.2);
    expect(readWork(`${list}- Growing &#8226;`)).toBeGreaterThan(1.8);
  });
});

it('UIC-CHAT-26.4 changes marker when the first entity of a streamed text spells it', () => {
  const token = { kind: 'mention', id: 'ana', label: 'Ana', start: 0, end: 4 } as const;
  let text = '@Ana says\n\n- One item &';
  let written = writeTokenSource(text, [token]);
  expect(written.marker).toBe('\uFFF90\uFFFA');
  for (const chunk of ['#xFF', 'F9;0&#xFFFA;', '0&#xFFFB;', '\n\nThe end.']) {
    text += chunk;
    written = writeTokenSource(text, [token], written.parses);
    expect(written.source).toBe(writeTokenSource(text, [token]).source);
  }
  expect(written.marker).toBe('\uFFF91\uFFFA');
});

it('UIC-CHAT-26.4 keeps literal tokens and changes marker on split raw or decoded collisions', () => {
  const token = { kind: 'mention', id: 'ana', label: 'Ana', start: 0, end: 4 } as const;
  const inCode = { ...token, start: 7, end: 11 };
  const tokens = [token, inCode];
  let text = '@Ana ` @Ana`\n\nOther text\n\n';
  let written = writeTokenSource(text, tokens);
  const chunks = [
    'More \uFFF9',
    '0',
    '\uFFFA0\uFFFB',
    '\n\nNext &#xFFF9;',
    '1&#xFF',
    'FA;0&#xFFFB;',
    '\n\nA final sentence.',
  ];
  for (const chunk of chunks) {
    text += chunk;
    written = writeTokenSource(text, tokens, written.parses);
    const fresh = writeTokenSource(text, tokens);
    expect(written.source).toBe(fresh.source);
    expect(written.marker).toBe(fresh.marker);
    expect(written.source).toContain('` @Ana`');
  }
  expect(written.marker).toBe('\uFFF92\uFFFA');
  expect(writeTokenSource('@Ana', [token], written.parses).marker).toBe('\uFFF90\uFFFA');
});
