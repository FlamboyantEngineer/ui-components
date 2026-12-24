import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import { requireDefined } from '../../utils/require-defined.js';
import { Markdown } from './markdown.js';
import type { MarkdownBlock, MarkdownNode } from './markdown-nodes.js';
import { signMarkdownNode } from './markdown-signature.js';
import { parseMarkdown } from './parse-markdown.js';

const paragraphs = [
  'Lisbon has mild winters and long, sunny summers.',
  'Porto is three hours north by train.',
  'Book the coastal line early in **August**.',
  'Sintra makes an easy day trip.',
];

/** The stream of chunks that writes the paragraphs, three chunks each. */
function streamChunks(): string[] {
  const sources: string[] = [];
  let text = '';
  for (const [index, paragraph] of paragraphs.entries()) {
    const third = Math.ceil(paragraph.length / 3);
    for (let part = 0; part < 3; part += 1) {
      if (part === 0 && index > 0) text += '\n\n';
      text += paragraph.slice(part * third, (part + 1) * third);
      sources.push(text);
    }
  }
  return sources;
}

/** Counts `renderNode` calls for paragraphs and the renders of the component it draws them with. */
function createCounter() {
  const counts = { calls: 0, renders: 0 };
  function CountedParagraph({ children }: { children: ReactNode }) {
    counts.renders += 1;
    return <p>{children}</p>;
  }
  const renderNode = (node: MarkdownNode, children: ReactNode) => {
    if (node.type !== 'paragraph') return undefined;
    counts.calls += 1;
    return <CountedParagraph>{children}</CountedParagraph>;
  };
  return { counts, renderNode };
}

describe('useMarkdownBlocks', () => {
  it('UIC-MARKDOWN-2.12 UIC-MARKDOWN-2.13 renders only the last block for each chunk of a stream', () => {
    const chunks = streamChunks();
    const { counts, renderNode } = createCounter();
    const { rerender } = render(
      <Markdown source={requireDefined(chunks[0])} isStreaming renderNode={renderNode} />,
    );
    for (const source of chunks.slice(1)) {
      rerender(<Markdown source={source} isStreaming renderNode={renderNode} />);
    }
    expect(screen.getAllByRole('paragraph').map((paragraph) => paragraph.textContent)).toEqual(
      paragraphs.map((paragraph) => paragraph.replaceAll('**', '')),
    );
    // One paragraph per chunk: the one the chunk grew.
    expect(counts).toEqual({ calls: chunks.length, renders: chunks.length });
  });

  it('UIC-MARKDOWN-2.12 renders every block again without streaming, or for a new renderNode', () => {
    const chunks = streamChunks();
    const plain = createCounter();
    const { rerender } = render(
      <Markdown source={requireDefined(chunks[0])} renderNode={plain.renderNode} />,
    );
    for (const source of chunks.slice(1)) {
      rerender(<Markdown source={source} renderNode={plain.renderNode} />);
    }
    const written = chunks.map((source) => source.split('\n\n').length);
    expect(plain.counts.calls).toBe(written.reduce((sum, count) => sum + count, 0));
    const next = createCounter();
    rerender(
      <Markdown source={requireDefined(chunks.at(-1))} isStreaming renderNode={next.renderNode} />,
    );
    expect(next.counts.calls).toBe(paragraphs.length);
  });

  it('UIC-MARKDOWN-2.12 redraws only fragment links while a heading streams in', () => {
    const start = `${paragraphs.join('\n\n')}\n\nSee [the intro](#intro).\n\n# I`;
    const chunks = ['I', 'In', 'Int', 'Intr', 'Intro'].map(
      (heading) => `${start.slice(0, -1)}${heading}`,
    );
    for (const headingIdPrefix of [undefined, 'doc-']) {
      const { counts, renderNode } = createCounter();
      const { rerender, unmount } = render(
        <Markdown
          source={requireDefined(chunks[0])}
          isStreaming
          headingIdPrefix={headingIdPrefix}
          renderNode={renderNode}
        />,
      );
      const first = counts.calls;
      for (const source of chunks.slice(1)) {
        rerender(
          <Markdown
            source={source}
            isStreaming
            headingIdPrefix={headingIdPrefix}
            renderNode={renderNode}
          />,
        );
      }
      // The paragraph with the link follows the ids with a prefix; the others are kept.
      const perChunk = headingIdPrefix === undefined ? 0 : 1;
      expect(counts.calls - first).toBe(perChunk * (chunks.length - 1));
      if (headingIdPrefix !== undefined) {
        expect(screen.getByRole('link', { name: 'the intro' })).toHaveAttribute(
          'href',
          '#doc-intro',
        );
      }
      unmount();
    }
  });

  it('UIC-MARKDOWN-2.12 renders nothing again for the same source and renderNode', () => {
    const { counts, renderNode } = createCounter();
    const source = paragraphs.join('\n\n');
    const { rerender } = render(<Markdown source={source} renderNode={renderNode} />);
    rerender(<Markdown source={source} renderNode={renderNode} className="again" />);
    expect(counts).toEqual({ calls: paragraphs.length, renders: paragraphs.length });
  });

  it('UIC-MARKDOWN-2.12 keeps a block that renderNode hid', () => {
    let calls = 0;
    const renderNode = (node: MarkdownNode) => {
      if (node.type !== 'heading') return undefined;
      calls += 1;
      return null;
    };
    const { rerender, container } = render(
      <Markdown source={'# Hidden\n\nText'} isStreaming renderNode={renderNode} />,
    );
    rerender(<Markdown source={'# Hidden\n\nText grows'} isStreaming renderNode={renderNode} />);
    expect(calls).toBe(1);
    expect(container.querySelector('h1')).toBeNull();
  });
});

/** Lists the text nodes `renderNode` is called for, in order. */
function createTextCounter() {
  const drawn: string[] = [];
  const renderNode = (node: MarkdownNode) => {
    if (node.type === 'text') drawn.push(node.text);
    return undefined;
  };
  return { drawn, renderNode };
}

/** Streams the sources one after another, listing the texts each one after the first draws. */
function stream(sources: readonly string[], props: { headingIdPrefix?: string } = {}) {
  const { drawn, renderNode } = createTextCounter();
  const view = render(
    <Markdown {...props} source={sources[0] ?? ''} isStreaming renderNode={renderNode} />,
  );
  const chunks = sources.slice(1).map((source) => {
    drawn.length = 0;
    view.rerender(<Markdown {...props} source={source} isStreaming renderNode={renderNode} />);
    return [...drawn];
  });
  return { ...view, chunks, renderNode };
}

describe('streamed lists and tables', () => {
  it('UIC-MARKDOWN-2.12 draws only the items a chunk adds to or changes in a list', () => {
    const start = '- one\n- two\n- thr';
    const { chunks, container } = stream([start, `${start}ee`, `${start}ee\n- four`]);
    expect(chunks).toEqual([['three'], ['four']]);
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'one',
      'two',
      'three',
      'four',
    ]);
    expect(container.querySelector('li p')).toBeNull();
  });

  it('UIC-MARKDOWN-2.12 draws every item again once a blank line spreads the list out', () => {
    const { chunks } = stream(['- one\n- two', '- one\n- two\n\n- three']);
    expect(chunks).toEqual([['one', 'two', 'three']]);
    const items = screen.getAllByRole('listitem');
    expect(items.map((item) => item.querySelector('p')?.textContent)).toEqual([
      'one',
      'two',
      'three',
    ]);
  });

  it('UIC-MARKDOWN-2.12 draws only the rows a chunk adds to or changes in a table', () => {
    const start = '| City | Days |\n| --- | ---: |\n| Porto | 2 |\n| Faro | 3 |\n';
    const { chunks, renderNode, rerender } = stream([start, `${start}| Evora | 1 |\n`]);
    expect(chunks).toEqual([['Evora', '1']]);
    const [heading, porto] = screen.getAllByRole('row');
    expect(heading).toHaveTextContent('CityDays');
    expect(screen.getByRole('cell', { name: '1' })).toHaveAttribute('data-align', 'end');
    // Ending the stream keeps the drawn rows in place.
    rerender(<Markdown source={`${start}| Evora | 1 |\n`} renderNode={renderNode} />);
    expect(screen.getAllByRole('row')[1]).toBe(porto);
  });

  it('UIC-MARKDOWN-2.12 keeps a growing list to the items whose fragment links gained a heading', () => {
    const start = '- plain\n- [the intro](#intro)\n- # Int';
    const { chunks } = stream([start, `${start}ro`], { headingIdPrefix: 'doc-' });
    expect(chunks).toEqual([['the intro', 'Intro']]);
    expect(screen.getByRole('link', { name: 'the intro' })).toHaveAttribute('href', '#doc-intro');
  });

  it('UIC-MARKDOWN-2.12 hands renderNode the whole list or table that grew', () => {
    const seen: string[] = [];
    const renderNode = (node: MarkdownNode, children: ReactNode) => {
      if (node.type === 'table') return <p>{node.rows.length} rows</p>;
      if (node.type !== 'list') return undefined;
      seen.push(`${node.children.length} items`);
      return <section aria-label="Steps">{children}</section>;
    };
    const table = '| A |\n| --- |\n| 1 |\n';
    const { rerender } = render(
      <Markdown source={`- one\n- two`} isStreaming renderNode={renderNode} />,
    );
    rerender(<Markdown source={`- one\n- two\n- three`} isStreaming renderNode={renderNode} />);
    expect(seen).toEqual(['2 items', '3 items']);
    expect(screen.getByRole('region', { name: 'Steps' })).toHaveTextContent('onetwothree');
    rerender(<Markdown source={table} isStreaming renderNode={renderNode} />);
    rerender(<Markdown source={`${table}| 2 |\n`} isStreaming renderNode={renderNode} />);
    expect(screen.getByRole('paragraph')).toHaveTextContent('2 rows');
  });
});

describe('signMarkdownNode', () => {
  it(
    'UIC-MARKDOWN-2.12 signs blocks by their content, without recursive calls',
    { timeout: 15_000 },
    () => {
      const [first, second, third] = parseMarkdown('A *b*\n\nA *b*\n\nA **b**').children;
      expect(signMarkdownNode(requireDefined(first))).toBe(
        signMarkdownNode(requireDefined(second)),
      );
      expect(signMarkdownNode(requireDefined(first))).not.toBe(
        signMarkdownNode(requireDefined(third)),
      );
      // The parser opens no more than the drawn depth, so build a deeper tree by hand.
      let deep: MarkdownBlock = {
        type: 'paragraph',
        children: [{ type: 'text', text: 'deep' }],
      };
      for (let level = 0; level < 5000; level += 1) {
        deep = { type: 'blockquote', children: [deep] };
      }
      expect(signMarkdownNode(deep)).toContain('"deep"');
    },
  );
});
