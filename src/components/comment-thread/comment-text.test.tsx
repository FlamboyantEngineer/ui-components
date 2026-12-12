import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { parseMentions } from '../comment-composer/comment-mentions.js';
import { CommentText } from './comment-text.js';

const stored = 'Ask @[Ana Lopez](ana) and @[Jon Berg](jon).';

describe('CommentText', () => {
  it('UIC-COMMENT-THREAD-3.2 shows stored text with each mention as a chip named by the person', () => {
    const { container } = render(<CommentText text={stored} data-testid="body" />);
    const root = container.querySelector('.ui-comment-text');
    expect(root).toHaveTextContent('Ask Ana Lopez and Jon Berg.');
    expect(root).toHaveAttribute('data-testid', 'body');
    const chips = container.querySelectorAll('.ui-comment-text__mention');
    expect([...chips].map((chip) => chip.textContent)).toEqual(['Ana Lopez', 'Jon Berg']);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expectHooksMatchSpec(container, 'COMMENT-THREAD', {
      slots: ['mention'],
      callerAttributes: ['data-testid'],
    });
  });

  it('UIC-COMMENT-THREAD-3.2 opens the card the host supplies from a mention chip', async () => {
    const user = userEvent.setup();
    render(
      <CommentText
        text={stored}
        renderCard={(person) =>
          person.id === 'ana' ? <p>{`${person.name}, pastry`}</p> : undefined
        }
      />,
    );
    const chip = screen.getByRole('button', { name: 'Ana Lopez' });
    expect(screen.queryByRole('button', { name: 'Jon Berg' })).not.toBeInTheDocument();
    await user.click(chip);
    expect(await screen.findByText('Ana Lopez, pastry')).toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-3.2 marks each chip with its kind and hands the kind to renderCard', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <CommentText
        text="Ask @group[Bakers](bakers), not `@[Ana](ana)`"
        renderCard={(target) => <p>{`${target.name} is a ${target.kind}`}</p>}
      />,
    );
    const chips = container.querySelectorAll('.ui-comment-text__mention');
    expect(chips).toHaveLength(1);
    expect(chips[0]).toHaveAttribute('data-kind', 'group');
    expect(container.querySelector('.ui-comment-text')).toHaveTextContent(
      'Ask Bakers, not `@[Ana](ana)`',
    );
    await user.click(screen.getByRole('button', { name: 'Bakers' }));
    expect(await screen.findByText('Bakers is a group')).toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-3.2 reads mentions in the host format with parse', () => {
    const { container } = render(
      <CommentText
        text="Hi <@ana>"
        parse={(text) => [
          { kind: 'text', text: text.slice(0, 3) },
          { kind: 'mention', text: text.slice(3), id: 'ana', name: 'Ana Lopez' },
        ]}
      />,
    );
    expect(container.querySelector('.ui-comment-text__mention')).toHaveTextContent('Ana Lopez');
  });

  it('UIC-COMMENT-THREAD-3.2 reads the text again only when it changes', () => {
    const parse = vi.fn(parseMentions);
    const { rerender } = render(<CommentText text="Hi @[Ana](ana)" parse={parse} />);
    rerender(<CommentText text="Hi @[Ana](ana)" parse={parse} className="read" />);
    expect(parse).toHaveBeenCalledOnce();
    rerender(<CommentText text="Hi @[Jon](jon)" parse={parse} />);
    expect(parse).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Jon')).toHaveClass('ui-comment-text__mention');
  });
});

describe('CommentText inline Markdown', () => {
  it('UIC-COMMENT-THREAD-3.3 reads inline Markdown around mention chips', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <CommentText
        format="markdown-inline"
        text={
          '**Ask @[Ana Lopez](ana)** about _the `@[Jon](jon)` token_ ~~today~~\n# not a heading'
        }
        renderCard={(person) => <p>{`${person.name}, pastry`}</p>}
      />,
    );
    const root = container.querySelector('.ui-comment-text');
    expect(root).toHaveAttribute('data-format', 'markdown-inline');
    const strong = container.querySelector('strong');
    expect(strong).toHaveTextContent('Ask Ana Lopez');
    expect(container.querySelector('em code')).toHaveTextContent('@[Jon](jon)');
    expect(container.querySelector('del')).toHaveTextContent('today');
    expect(root).toHaveTextContent('# not a heading');
    await user.click(screen.getByRole('button', { name: 'Ana Lopez' }));
    expect(await screen.findByText('Ana Lopez, pastry')).toBeInTheDocument();
    expectHooksMatchSpec(container, 'COMMENT-THREAD', { slots: ['mention'] });
  });

  it('UIC-COMMENT-THREAD-3.3 keeps raw HTML as text and links only safe addresses', () => {
    const { container } = render(
      <CommentText
        format="markdown-inline"
        text={
          '<img src=x onerror=alert(1)> [docs](https://example.com/a) [bad](javascript:alert(1)) ![pic](https://example.com/p.png) [see @[Ana](ana)](/people)'
        }
        renderCard={(person) => <p>{person.name}</p>}
      />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.ui-comment-text')).toHaveTextContent(
      '<img src=x onerror=alert(1)> docs (opens in a new tab) bad pic see Ana',
    );
    expect(screen.getByRole('link', { name: /docs/ })).toHaveAttribute(
      'href',
      'https://example.com/a',
    );
    expect(screen.queryByRole('link', { name: 'bad' })).not.toBeInTheDocument();
    const inLink = screen.getByRole('link', { name: 'see Ana' });
    expect(inLink.querySelector('.ui-comment-text__mention')).toHaveTextContent('Ana');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-3.3 writes mentions in a link address and title as their tokens', () => {
    render(
      <CommentText
        format="markdown-inline"
        text={'[profile](https://example.com/@[Ana](ana) "About @[Ana](ana)")'}
        renderCard={(person) => <p>{person.name}</p>}
      />,
    );
    const link = screen.getByRole('link', { name: /profile/ });
    expect(link).toHaveAttribute('href', 'https://example.com/@[Ana](ana)');
    expect(link).toHaveAttribute('title', 'About @[Ana](ana)');
  });

  it('UIC-COMMENT-THREAD-3.3 shows plain text as written by default', () => {
    const { container } = render(<CommentText text="**not bold** @[Ana](ana)" />);
    expect(container.querySelector('strong')).toBeNull();
    expect(container.querySelector('.ui-comment-text')).toHaveAttribute('data-format', 'plain');
    expect(container.querySelector('.ui-comment-text')).toHaveTextContent('**not bold** Ana');
  });
});

describe('CommentText block Markdown', () => {
  const blocks = [
    '# Plan for @[Ana Lopez](ana)',
    '',
    '1. Taste the **sauce**',
    '   - with @[Jon](jon)',
    '- [x] Jars washed by @[Ana Lopez](ana)',
    '',
    '> Too thin',
    '',
    '| Item | Jars |',
    '| --- | ---: |',
    '| Pear | 24 |',
    '',
    '```',
    'ask @[Jon](jon)',
    '```',
  ].join('\n');

  it('UIC-COMMENT-THREAD-3.4 reads lists, quotes, tables and code blocks around chips', async () => {
    const user = userEvent.setup();
    const { container } = render(
      <CommentText
        format="markdown"
        text={blocks}
        renderCard={(person) => <p>{`${person.name}, pastry`}</p>}
      />,
    );
    const root = container.querySelector('.ui-comment-text');
    expect(root?.tagName).toBe('DIV');
    expect(root).toHaveAttribute('data-format', 'markdown');
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    expect(container.querySelector('p > strong')).toHaveTextContent('Plan for Ana Lopez');
    const ordered = container.querySelector('ol');
    expect(ordered?.querySelector(':scope > li > strong')).toHaveTextContent('sauce');
    expect(ordered?.querySelector('ul .ui-comment-text__mention')).toHaveTextContent('Jon');
    expect(screen.getByRole('checkbox', { name: 'Jars washed by Ana Lopez' })).toBeChecked();
    expect(container.querySelector('blockquote')).toHaveTextContent('Too thin');
    const table = screen.getByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Jars' })).toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: '24' })).toBeInTheDocument();
    expect(container.querySelector('pre code')).toHaveTextContent('ask @[Jon](jon)');
    // The heading's and the list's chips open cards; the one in the task label does not.
    expect(screen.getAllByRole('button', { name: 'Ana Lopez' })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Ana Lopez' }));
    expect(await screen.findByText('Ana Lopez, pastry')).toBeInTheDocument();
  });

  it('UIC-COMMENT-THREAD-3.4 keeps code fences and table delimiters local to their blocks', () => {
    const text = [
      '~~~',
      '`',
      '~~~',
      '',
      'Ask @[Ana](ana) for `stock.csv`',
      '',
      '| Group |',
      '| --- |',
      '| @group[Salt | Pepper](g) |',
    ].join('\n');
    render(<CommentText text={text} format="markdown" />);
    expect(screen.getByText('Ana')).toHaveClass('ui-comment-text__mention');
    expect(screen.getByRole('cell', { name: 'Salt | Pepper' })).toBeVisible();
  });

  it('UIC-COMMENT-THREAD-3.4 keeps raw HTML as text and links only safe addresses', () => {
    const { container } = render(
      <CommentText
        format="markdown"
        text={
          '- <img src=x onerror=alert(1)>\n- [bad](javascript:alert(1)) ![pic](https://example.com/p.png)\n- [see @[Ana](ana)](https://example.com/@[Ana](ana))'
        }
        renderCard={(person) => <p>{person.name}</p>}
      />,
    );
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('ul')).toHaveTextContent('<img src=x onerror=alert(1)>');
    expect(screen.queryByRole('link', { name: 'bad' })).not.toBeInTheDocument();
    expect(container.querySelector('ul')).toHaveTextContent('bad pic');
    const link = screen.getByRole('link', { name: /see Ana/ });
    expect(link).toHaveAttribute('href', 'https://example.com/@[Ana](ana)');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe.each(['markdown-inline', 'markdown'] as const)('CommentText %s', (format) => {
  it('UIC-COMMENT-THREAD-3.3 UIC-COMMENT-THREAD-3.4 keeps Unicode and decoded entities separate from mentions', () => {
    const text = '𐀀 \ue0000\ue001 &#xE000;0&#xE001; &#xD800;0z @[Ana](ana) @[Jon](jon) \ud8000z';
    const { container } = render(<CommentText format={format} text={text} />);
    expect(container).toHaveTextContent('𐀀 \ue0000\ue001 \ue0000\ue001 �0z Ana Jon \ud8000z');
    expect(container.querySelectorAll('.ui-comment-text__mention')).toHaveLength(2);
  });

  it('UIC-COMMENT-THREAD-3.3 UIC-COMMENT-THREAD-3.4 preserves quoted tokens without creating links', () => {
    const text = String.raw`\@[**Ana**](ana) \\@group[Team](t) \\\@[Jon](jon)` + ' `\\@[Lee](lee)`';
    const { container } = render(<CommentText format={format} text={text} />);
    expect(container).toHaveTextContent(
      String.raw`@[**Ana**](ana) \Team \@[Jon](jon) \@[Lee](lee)`,
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Team')).toHaveClass('ui-comment-text__mention');
    expect(container.querySelectorAll('.ui-comment-text__mention')).toHaveLength(1);
  });

  it('UIC-COMMENT-THREAD-3.3 UIC-COMMENT-THREAD-3.4 rechecks restored link destinations after custom parsing', () => {
    render(
      <CommentText
        format={format}
        text="[profile](javascript:example)"
        parse={() => [
          { kind: 'text', text: '[profile](' },
          { kind: 'mention', id: 'a', name: 'Ana', text: 'javascript:example' },
          { kind: 'text', text: ')' },
        ]}
      />,
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('profile')).toBeVisible();
  });

  it('UIC-COMMENT-THREAD-3.3 UIC-COMMENT-THREAD-3.4 UIC-MARKUP-1.6 keeps deep emphasis content on the server and client', () => {
    const text = '*a '.repeat(2000) + '@[Ana](ana) ' + 'b*'.repeat(2000);
    const element = <CommentText format={format} text={text} />;
    expect(renderToString(element)).toContain('Ana');
    const { container } = render(element);
    expect(container.textContent?.replaceAll(/\s+/g, '')).toBe(
      'a'.repeat(2000) + 'Ana' + 'b'.repeat(2000),
    );
    expect(screen.getByText('Ana')).toHaveClass('ui-comment-text__mention');
  });
});
