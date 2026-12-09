// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
// oxlint-disable-next-line import/no-namespace -- spies on one of the module's exports, which needs the module object
import * as lines from './markdown-lines.js';
import { parseMarkdown } from './parse-markdown.js';

describe('Markdown table cell construction', () => {
  for (const width of [32, 128, 512]) {
    for (const height of [1, 16]) {
      it(`UIC-MARKDOWN-1.13 splits each row once for ${width} columns and ${height} body rows`, () => {
        const header = '|' + Array.from({ length: width }, (_, i) => `Column ${i}|`).join('');
        const row = '|' + Array.from({ length: width }, (_, i) => `Value ${i}|`).join('');
        const source = [
          header,
          '|' + '---|'.repeat(width),
          ...Array<string>(height).fill(row),
        ].join('\n');
        // This imported boundary observes cell construction; classifier scans in markdown-lines
        // call their local splitter directly and are not counted here.
        const split = vi.spyOn(lines, 'splitTableCells');
        try {
          const [table] = parseMarkdown(source).children;
          expect(table?.type).toBe('table');
          if (table?.type !== 'table') throw new Error('Expected a table');
          expect(table.header).toHaveLength(width);
          expect(table.rows).toHaveLength(height);
          expect(table.header[0]).toEqual([{ type: 'text', text: 'Column 0' }]);
          expect(table.header.at(-1)).toEqual([{ type: 'text', text: `Column ${width - 1}` }]);
          for (const cells of table.rows) {
            expect(cells).toHaveLength(width);
            expect(cells[0]).toEqual([{ type: 'text', text: 'Value 0' }]);
            expect(cells.at(-1)).toEqual([{ type: 'text', text: `Value ${width - 1}` }]);
          }
          expect(split.mock.calls.reduce((total, [line]) => total + line.length, 0)).toBe(
            header.length + height * row.length,
          );
          expect(split).toHaveBeenCalledTimes(height + 1);
        } finally {
          split.mockRestore();
        }
      });
    }
  }
});

const cellCount = (blocks: ReturnType<typeof parseMarkdown>['children']) =>
  blocks.reduce(
    (total, block) =>
      block.type === 'table'
        ? total + block.header.length + block.rows.reduce((sum, row) => sum + row.length, 0)
        : total,
    0,
  );

describe('Markdown table padding', () => {
  it('UIC-MARKDOWN-1.13 bounds the cells a ragged table pads by the source length', () => {
    const source = '|a'.repeat(200) + '|\n' + '|-'.repeat(200) + '|\n' + 'a\n'.repeat(2000);
    const { children } = parseMarkdown(source);
    const [table, rest] = children;
    expect(table?.type).toBe('table');
    expect(cellCount(children)).toBeLessThanOrEqual(200 + 10_000 + 200 * 50);
    // The rows past the padding allowance stay text, so none of the source is lost.
    expect(rest?.type).toBe('paragraph');
  });

  it('UIC-MARKDOWN-1.13 keeps every row of an ordinary sparse table', () => {
    const header = '|' + Array.from({ length: 10 }, (_, i) => `C${i}|`).join('');
    const source = [header, '|' + '---|'.repeat(10), ...Array<string>(500).fill('|x|')].join('\n');
    const [table, ...rest] = parseMarkdown(source).children;
    if (table?.type !== 'table') throw new Error('Expected a table');
    expect(table.rows).toHaveLength(500);
    expect(table.rows[499]).toHaveLength(10);
    expect(rest).toHaveLength(0);
  });
});
