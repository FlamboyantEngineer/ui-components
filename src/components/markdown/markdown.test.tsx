import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, renderHook, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { isValidElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { expectRootProps } from '../../../test/root-props.js';
import { UiProvider } from '../../core/provider.js';
import { maxMarkupDepth } from '../../utils/markup.js';
import { TextMatchProvider } from '../text-match/text-match.js';
import { Markdown } from './markdown.js';
import { listMarkdownHeadings } from './markdown-headings.js';
import type { MarkdownBlock, MarkdownDocument } from './markdown-nodes.js';
import { parseMarkdown } from './parse-markdown.js';

const article = [
  '# Orchard guide',
  '',
  'Pick *ripe* fruit, **gently**, and ~~quickly~~.  ',
  'Store it cool.',
  '',
  '> Apples keep for months.',
  '',
  '- Apples',
  '- Pears',
  '',
  '3. Wash',
  '4. Slice',
  '',
  '1) Loose',
  '',
  '2) List',
  '',
  '***',
  '',
  '![A pear on a branch](/images/pear.png "Pear")',
].join('\n');

describe('Markdown', () => {
  it('UIC-MARKDOWN-1.17 draws the line breaks a person typed with lineBreaks, also while streaming', () => {
    const { container, rerender } = render(
      <Markdown source={'First line\nSecond line'} lineBreaks />,
    );
    const paragraph = htmlElement(container.querySelector('p'));
    expect(paragraph.querySelectorAll('br')).toHaveLength(1);
    expect(paragraph).toHaveTextContent('First lineSecond line');
    rerender(<Markdown source={'First line\nSecond line\nThi'} lineBreaks isStreaming />);
    expect(htmlElement(container.querySelector('p')).querySelectorAll('br')).toHaveLength(2);
    rerender(<Markdown source={'First line\nSecond line'} />);
    expect(htmlElement(container.querySelector('p')).querySelectorAll('br')).toHaveLength(0);
  });

  it('UIC-MARKDOWN-2.1 renders each node as its HTML element', () => {
    const { container } = render(<Markdown source={article} />);
    const root = htmlElement(container.firstElementChild);
    expect(root.tagName).toBe('DIV');
    expect(screen.getByRole('heading', { level: 1, name: 'Orchard guide' })).not.toHaveAttribute(
      'id',
    );
    const paragraph = htmlElement(root.querySelector('p'));
    expect(paragraph.querySelector('em')).toHaveTextContent('ripe');
    expect(paragraph.querySelector('strong')).toHaveTextContent('gently');
    expect(paragraph.querySelector('del')).toHaveTextContent('quickly');
    expect(paragraph.querySelector('br')).not.toBeNull();
    expect(root.querySelector('blockquote > p')).toHaveTextContent('Apples keep for months.');
    const [bullets, numbered, loose] = [...root.querySelectorAll('ul, ol')];
    expect(bullets?.tagName).toBe('UL');
    expect(bullets?.querySelector('li')?.innerHTML).toBe('Apples');
    expect(numbered).toHaveAttribute('start', '3');
    expect(loose).not.toHaveAttribute('start');
    expect(loose?.querySelectorAll('li > p')).toHaveLength(2);
    expect(root.querySelector('hr.ui-separator')).not.toBeNull();
    const image = screen.getByRole('img', { name: 'A pear on a branch' });
    expect(image).toHaveAttribute('src', '/images/pear.png');
    expect(image).toHaveAttribute('title', 'Pear');
    expect(image).toHaveClass('ui-markdown__image');
    expectHooksMatchSpec(container, 'MARKDOWN', { slots: ['image'] });
  });

  it('UIC-MARKDOWN-2.2 gives headings prefixed ids and points in-page links at them', () => {
    const source =
      '## Setup\n\n## Setup\n\nSee [setup](#setup), [again](#setup-2) and [top](#top).';
    const { rerender } = render(<Markdown source={source} headingIdPrefix="guide-" />);
    const [first, second] = screen.getAllByRole('heading', { level: 2 });
    expect(first).toHaveAttribute('id', 'guide-setup');
    expect(second).toHaveAttribute('id', 'guide-setup-2');
    expect(screen.getByRole('link', { name: 'setup' })).toHaveAttribute('href', '#guide-setup');
    expect(screen.getByRole('link', { name: 'again' })).toHaveAttribute('href', '#guide-setup-2');
    expect(screen.getByRole('link', { name: 'top' })).toHaveAttribute('href', '#top');
    rerender(<Markdown source={source} headingIdPrefix="" />);
    expect(screen.getAllByRole('heading')[0]).toHaveAttribute('id', 'setup');
    expect(screen.getByRole('link', { name: 'setup' })).toHaveAttribute('href', '#setup');
    rerender(<Markdown source={source} />);
    expect(screen.getAllByRole('heading')[0]).not.toHaveAttribute('id');
  });

  it('UIC-MARKDOWN-2.3 draws links through Link and the provider, opening absolute URLs in a new tab', () => {
    const { container } = render(
      <UiProvider renderLink={(props) => <a {...props} data-routed="true" />}>
        <Markdown source="[Docs](/docs 'Our docs') and [Example](https://example.com) and <mail@example.com>" />
      </UiProvider>,
    );
    const internal = screen.getByRole('link', { name: 'Docs' });
    expect(internal).toHaveClass('ui-link');
    expect(internal).toHaveAttribute('data-routed', 'true');
    expect(internal).toHaveAttribute('title', 'Our docs');
    expect(internal).not.toHaveAttribute('target');
    const external = screen.getByRole('link', { name: /Example/ });
    expect(external).toHaveAttribute('target', '_blank');
    expect(external).toHaveAttribute('rel', 'noopener noreferrer');
    expect(external).toHaveAccessibleName('Example (opens in a new tab)');
    expect(screen.getByRole('link', { name: 'mail@example.com' })).toHaveAttribute(
      'href',
      'mailto:mail@example.com',
    );
    expectHooksMatchSpec(container, 'MARKDOWN', { callerAttributes: ['data-routed'] });
  });

  it('UIC-MARKDOWN-2.4 marks code blocks with their language and inline code, without highlighting', () => {
    const { container } = render(
      <Markdown source={'Run `npm test`.\n\n```ts\nconst a = 1;\n```\n\n    plain'} />,
    );
    const [typed, plain] = [...container.querySelectorAll('pre')];
    expect(typed).toHaveClass('ui-markdown__code-block');
    expect(typed).toHaveAttribute('data-language', 'ts');
    expect(typed?.querySelector('code')?.innerHTML).toBe('const a = 1;');
    expect(typed?.querySelector('code')).not.toHaveAttribute('class');
    expect(plain).not.toHaveAttribute('data-language');
    expect(container.querySelector('p code')).toHaveClass('ui-markdown__code');
    expectHooksMatchSpec(container, 'MARKDOWN', { slots: ['code-block', 'code'] });
  });

  it('UIC-MARKDOWN-2.5 renders tables through ProseTable with column alignment', () => {
    render(<Markdown source={'| Fruit | Crates |\n|:--|--:|\n| Apple | 12 |\n| Pear |'} />);
    const table = screen.getByRole('table');
    expect(table).toHaveClass('ui-prose-table');
    expect(
      within(table)
        .getAllByRole('columnheader')
        .map((cell) => cell.textContent),
    ).toEqual(['Fruit', 'Crates']);
    expect(within(table).getAllByRole('cell')[1]).toHaveAttribute('data-align', 'end');
    expect(within(table).getAllByRole('row')).toHaveLength(3);
  });

  it('UIC-MARKDOWN-2.6 draws task items as read-only checkboxes named by their text', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <Markdown source={'- [x] Pick apples\n- [ ] Press **cider**\n\n  Later.\n- Plain'} />,
    );
    const done = screen.getByRole('checkbox', { name: 'Pick apples' });
    const open = screen.getByRole('checkbox', { name: 'Press cider' });
    expect(done).toBeChecked();
    expect(open).not.toBeChecked();
    await user.click(open);
    expect(open).not.toBeChecked();
    const tasks = container.querySelectorAll('li.ui-markdown__task');
    expect(tasks).toHaveLength(2);
    expect(tasks[1]?.querySelector('p')).toHaveTextContent('Later.');
    expectHooksMatchSpec(container, 'MARKDOWN', { slots: ['task'] });
  });

  it('UIC-MARKDOWN-2.3 UIC-MARKDOWN-2.6 keeps task labels free of links and later paragraphs interactive', () => {
    render(
      <Markdown source={'- [x] [Read **this**](/guide) or <ask@example.com>\n\n  [More](/more)'} />,
    );
    expect(screen.getByRole('checkbox', { name: 'Read this or ask@example.com' })).toBeChecked();
    expect(screen.getByText('this').tagName).toBe('STRONG');
    expect(screen.getByRole('link')).toHaveAttribute('href', '/more');
  });

  it('UIC-MARKDOWN-2.3 renders nested links in a supplied document as one anchor', () => {
    const source: MarkdownDocument = {
      type: 'document',
      children: [
        {
          type: 'paragraph',
          children: [
            {
              type: 'link',
              href: '/outer',
              title: null,
              children: [
                {
                  type: 'link',
                  href: '/inner',
                  title: null,
                  children: [{ type: 'text', text: 'Guide' }],
                },
              ],
            },
          ],
        },
      ],
    };
    render(<Markdown source={source} />);
    expect(screen.getByRole('link')).toHaveAttribute('href', '/outer');
    expect(screen.getByRole('link')).toHaveAccessibleName('Guide');
  });

  it('UIC-MARKDOWN-2.1 builds deeply nested block quotes without recursive calls', () => {
    // The parser opens 32 containers at most (UIC-MARKDOWN-1.5), so the deep tree is built here.
    let deepest: MarkdownBlock = {
      type: 'paragraph',
      children: [{ type: 'text', text: 'deep' }],
    };
    for (let level = 0; level < 5000; level += 1) {
      deepest = { type: 'blockquote', children: [deepest] };
    }
    const document: MarkdownDocument = { type: 'document', children: [deepest] };
    // Build the element tree without mounting it, so the check does not depend on the host
    // renderer's own nesting limit.
    const { result } = renderHook(() => Markdown({ source: document }));
    const tags: unknown[] = [];
    const texts: string[] = [];
    const pending: unknown[] = [result.current];
    while (pending.length > 0) {
      const node = pending.pop();
      if (Array.isArray(node)) pending.push(...node);
      else if (typeof node === 'string') texts.push(node);
      else if (isValidElement<{ children?: unknown }>(node)) {
        tags.push(node.type);
        pending.push(node.props.children);
      }
    }
    // Quotes past the drawing depth are unwrapped (UIC-MARKUP-1.6).
    expect(tags.filter((tag) => tag === 'blockquote')).toHaveLength(maxMarkupDepth);
    expect(texts.join('')).toContain('deep');
  });

  it('UIC-MARKDOWN-2.8 renders each node of a task item once', () => {
    const seen: string[] = [];
    const paragraphs: unknown[] = [];
    render(
      <Markdown
        source={'- [x] Buy pears\n\n  Ripe ones.'}
        renderNode={(node) => {
          if (node.type === 'text') seen.push(node.text);
          if (node.type === 'paragraph') paragraphs.push(node);
          return undefined;
        }}
      />,
    );
    expect(seen).toEqual(['Buy pears', 'Ripe ones.']);
    expect(paragraphs).toHaveLength(1);
    expect(screen.getByRole('checkbox', { name: 'Buy pears' })).toBeChecked();
  });

  it('UIC-MARKDOWN-2.7 renders text through TextMatch so a provider highlights the query', () => {
    const { container } = render(
      <TextMatchProvider query="pear">
        <Markdown source={'A **pear** tree.\n\n```\npear()\n```'} />
      </TextMatchProvider>,
    );
    const marks = container.querySelectorAll('mark.ui-text-match');
    expect([...marks].map((mark) => mark.textContent)).toEqual(['pear', 'pear']);
  });

  it('UIC-MARKDOWN-2.8 lets the caller replace the rendering of any node', () => {
    const renderNode = vi.fn((node, children) => {
      if (node.type === 'codeBlock' && node.language === 'chart') {
        return <figure aria-label="Chart">{node.text}</figure>;
      }
      if (node.type === 'image') return null;
      if (node.type === 'strong') return <b title="Bold">{children}</b>;
      return undefined;
    });
    render(
      <Markdown
        source={'```chart\npie\n```\n\n![gone](/x.png) **kept**'}
        renderNode={renderNode}
      />,
    );
    expect(screen.getByRole('figure', { name: 'Chart' })).toHaveTextContent('pie');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByTitle('Bold')).toHaveTextContent('kept');
    expect(renderNode).toHaveBeenCalledWith(expect.objectContaining({ type: 'image' }), null, {
      isInteractive: false,
    });
  });

  it('UIC-MARKDOWN-2.9 renders a parsed document shared with an outline', () => {
    const document = parseMarkdown('# Guide\n\n## Planting');
    render(<Markdown source={document} headingIdPrefix="doc-" />);
    const ids = listMarkdownHeadings(document, 'doc-').map((heading) => heading.id);
    expect(screen.getAllByRole('heading').map((heading) => heading.id)).toEqual(ids);
  });

  it('UIC-MARKDOWN-2.10 carries its hooks, the caller class, id and data attributes', () => {
    const root = expectRootProps(
      (props) => <Markdown {...props} source="Text" />,
      'ui-markdown',
      'MARKDOWN',
    );
    expect(root).toBe(screen.getByText('Text').closest('.caller'));
  });

  it('UIC-MARKDOWN-2.10 keeps its own streaming state over a caller data-streaming', () => {
    render(<Markdown source="Text" data-streaming="caller" />);
    expect(screen.getByText('Text').closest('.ui-markdown')).not.toHaveAttribute('data-streaming');
  });

  it('UIC-MARKDOWN-2.11 renders the end of a streaming source as it will once complete', () => {
    const { container, rerender } = render(
      <Markdown source={'Pack **light** and *warm layers, see [the gu'} isStreaming />,
    );
    const root = htmlElement(container.firstElementChild);
    expect(root).toHaveAttribute('data-streaming', 'true');
    expect(root.querySelector('em')).toHaveTextContent('warm layers, see the gu');
    expect(root).not.toHaveTextContent(/[*[]/);
    const table = '| City | Days |\n|---|--:|\n| Lisbon | 3 |';
    rerender(<Markdown source={`${table}\n| Por`} isStreaming />);
    expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2);
    rerender(<Markdown source={'Run:\n\n```sh\nnpm test\n`'} isStreaming />);
    expect(root.querySelector('pre code')?.innerHTML).toBe('npm test');
    rerender(<Markdown source={'Pack *warm'} />);
    expect(root).not.toHaveAttribute('data-streaming');
    expect(root).toHaveTextContent('Pack *warm');
    expectHooksMatchSpec(container, 'MARKDOWN');
  });

  it('UIC-MARKDOWN-2.12 keeps the rendered elements, and focus, when a stream ends', async () => {
    const user = userEvent.setup();
    const source = 'See [the guide](/guide).\n\nPack light';
    const { rerender } = render(<Markdown source={source} isStreaming />);
    const link = screen.getByRole('link', { name: 'the guide' });
    await user.tab();
    expect(link).toHaveFocus();
    rerender(<Markdown source={`${source}.`} isStreaming={false} />);
    expect(screen.getByRole('link', { name: 'the guide' })).toBe(link);
    expect(link).toHaveFocus();
  });

  it('UIC-MARKDOWN-3.1 keeps native semantics and never injects raw HTML', () => {
    const { container } = render(
      <Markdown source={'## Notes\n\n<img src=x onerror="alert(1)"><script>alert(1)</script>'} />,
    );
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Notes');
    expect(container.querySelector('script, img')).toBeNull();
    expect(container.querySelector('p')).toHaveTextContent('<img src=x onerror="alert(1)">');
    for (const file of [
      'markdown.tsx',
      'markdown-render.tsx',
      'parse-markdown.ts',
      'markdown-inlines.ts',
    ]) {
      const code = readFileSync(join(process.cwd(), 'src/components/markdown', file), 'utf8');
      expect(code).not.toMatch(/dangerouslySetInnerHTML|innerHTML|DOMParser|document\./);
    }
  });

  it('UIC-MARKDOWN-1.14 lays inline code and code blocks out left to right', () => {
    const { container } = render(
      <div dir="rtl">
        <Markdown source={'النص `items.length;` هنا.\n\n```json\n{ "count": 12 }\n```'} />
      </div>,
    );
    expect(container.querySelector('p code')).toHaveAttribute('dir', 'ltr');
    expect(container.querySelector('pre')).toHaveAttribute('dir', 'ltr');
    expect(container.querySelector('p')).not.toHaveAttribute('dir');
  });
});
