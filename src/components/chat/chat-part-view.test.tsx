import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { SparklesGlyph } from '../../core/glyphs.js';
import { requireDefined } from '../../utils/require-defined.js';
import type { ChatPart, ChatQuestionPart, ChatToolCallPart } from './chat-part.js';
import { ChatParts, type ChatToolRenderer } from './chat-parts.js';

const approvalCall: ChatToolCallPart = {
  type: 'tool-call',
  id: 'call-1',
  name: 'delete_draft',
  label: 'Delete the old draft',
  status: 'approval-requested',
  args: { draft: 'menu-v1' },
  approval: { scopeLabel: 'this chat' },
};

const question: ChatQuestionPart = {
  type: 'question',
  id: 'ask-1',
  status: 'pending',
  questions: [
    {
      id: 'diet',
      question: 'Which menu should I plan?',
      selectionMode: 'single',
      options: [
        { id: 'veggie', label: 'Vegetarian' },
        { id: 'fish', label: 'Fish' },
      ],
    },
  ],
};

const toolCard = (container: HTMLElement) => container.querySelector('.ui-chat-tool-call');

const view = (messageId: string) => (
  <ChatParts messageId={messageId} parts={[approvalCall, question]} />
);

const call = (id: string): ChatPart => ({ ...approvalCall, id });

describe('ChatParts part views', () => {
  it('UIC-CHAT-27.1 renders reasoning, streaming its Markdown', () => {
    const { container } = render(
      <ChatParts
        parts={[{ type: 'reasoning', id: 'r1', text: 'Comparing **menus', status: 'streaming' }]}
      />,
    );
    const panel = screen.getByRole('group', { name: 'Thinking…' });
    expect(within(panel).getByText('menus').tagName).toBe('STRONG');
    expect(container.querySelector('.ui-chat-reasoning__text')).toHaveAttribute(
      'data-streaming',
      'true',
    );
  });

  it('UIC-CHAT-27.1 labels streaming reasoning by its title, closed without expandsActivity', () => {
    render(
      <ChatParts
        parts={[
          {
            type: 'reasoning',
            id: 'r1',
            text: 'Hm',
            title: 'Comparing menus',
            status: 'streaming',
          },
        ]}
        expandsActivity={false}
      />,
    );
    expect(screen.getByRole('button', { name: 'Comparing menus' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('UIC-CHAT-27.2 calls the approval callbacks with both raw ids', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const onDeny = vi.fn();
    const onAlwaysAllow = vi.fn();
    render(
      <ChatParts
        parts={[approvalCall]}
        messageId="m-1"
        onApprove={onApprove}
        onDeny={onDeny}
        onAlwaysAllow={onAlwaysAllow}
      />,
    );
    await user.click(screen.getByRole('button', { name: /^Approve/ }));
    expect(onApprove).toHaveBeenCalledWith({ messageId: 'm-1', partId: 'call-1' });
    await user.click(screen.getByRole('button', { name: 'Always allow in this chat' }));
    expect(onAlwaysAllow).toHaveBeenCalledWith({ messageId: 'm-1', partId: 'call-1' });
    await user.click(screen.getByRole('button', { name: /^Deny/ }));
    await user.keyboard('Not yet{Enter}');
    expect(onDeny).toHaveBeenCalledWith({ messageId: 'm-1', partId: 'call-1' }, 'Not yet');
  });

  it('UIC-CHAT-27.2 shows no approval buttons without their callbacks', () => {
    const { container } = render(<ChatParts parts={[approvalCall]} />);
    expect(toolCard(container)).toHaveAttribute('data-status', 'approval-requested');
    expect(screen.queryByRole('button', { name: /^Approve/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Deny/ })).not.toBeInTheDocument();
  });

  it('UIC-CHAT-25.2 prefixes the DOM ids of tool calls and questions with the message id', () => {
    const parts: ChatPart[] = [approvalCall, question];
    const { container, rerender } = render(<ChatParts parts={parts} messageId="m7" />);
    expect(toolCard(container)).toHaveAttribute('id', expect.stringMatching(/-m7-call-1$/));
    expect(container.querySelector('.ui-chat-question')).toHaveAttribute(
      'id',
      expect.stringMatching(/-m7-ask-1$/),
    );
    rerender(<ChatParts parts={parts} />);
    expect(toolCard(container)).toHaveAttribute('id', expect.stringMatching(/-call-1$/));
    expect(container.querySelector('.ui-chat-question')).toHaveAttribute(
      'id',
      expect.stringMatching(/-ask-1$/),
    );
  });

  it('UIC-CHAT-25.2 accepts opaque message ids with isolated UTF-16 code units without collisions', () => {
    const { container, rerender } = render(view('📄-1'));
    expect(toolCard(container)).toHaveAttribute(
      'id',
      expect.stringMatching(/-%F0%9F%93%84%2D1-call-1$/),
    );
    const controls = new Set<string | undefined>();
    for (const id of ['\ud800', '\ud801', '\udc00', '\ufffd', '%uD800', String.raw`\ud800`]) {
      rerender(view(id));
      const tool = toolCard(container);
      const card = container.querySelector('.ui-chat-question');
      expect(card).toHaveAttribute('id');
      controls.add(tool?.id);
    }
    expect(controls.has(undefined)).toBe(false);
    expect(controls.size).toBe(6);
  });

  it('UIC-CHAT-25.2 keeps the DOM ids of two messages apart whatever hyphens their ids hold', () => {
    const { container } = render(
      <>
        <ChatParts parts={[call('p')]} messageId="m-1" />
        <ChatParts parts={[call('1-p')]} messageId="m" />
        <ChatParts parts={[call('x')]} messageId="a b%" />
      </>,
    );
    const ids = [...container.querySelectorAll('.ui-chat-tool-call')].map((card) => card.id);
    expect(ids).toEqual([
      expect.stringMatching(/-m%2D1-p$/),
      expect.stringMatching(/-m-1-p$/),
      expect.stringMatching(/-a%20b%25-x$/),
    ]);
    expect(new Set(ids).size).toBe(3);
  });

  it('UIC-CHAT-27.3 draws a tool renderer in place of the body, with the bound handlers', async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const render_ = vi.fn<ChatToolRenderer['render']>((call, handlers) => (
      <button type="button" onClick={() => void handlers.onApprove?.()}>
        Keep{' '}
        {typeof call.args === 'object' && call.args !== null && 'draft' in call.args
          ? String(call.args.draft)
          : ''}
      </button>
    ));
    const { container } = render(
      <ChatParts
        messageId="m-1"
        parts={[{ ...approvalCall, status: 'succeeded', approval: undefined }]}
        toolRenderers={{ delete_draft: { render: render_ } }}
        onApprove={onApprove}
        expandedParts={{ parts: { 'call-1': true }, groups: { 'call-1': true } }}
      />,
    );
    const card = htmlElement(toolCard(container));
    await user.click(within(card).getByRole('button', { name: 'Keep menu-v1' }));
    expect(onApprove).toHaveBeenCalledWith({ messageId: 'm-1', partId: 'call-1' });
    expect(within(card).queryByText('Arguments')).not.toBeInTheDocument();
    const [, handlers] = requireDefined(render_.mock.lastCall);
    expect(handlers.onDeny).toBeUndefined();
    expect(handlers.onAlwaysAllow).toBeUndefined();
  });

  it('UIC-CHAT-27.3 draws a card renderer in place of the whole card', () => {
    const { container } = render(
      <ChatParts
        parts={[approvalCall, { ...approvalCall, id: 'call-2', name: 'search_recipes' }]}
        toolRenderers={{
          delete_draft: { replaces: 'card', render: (call) => <p>Custom card for {call.id}</p> },
        }}
      />,
    );
    expect(screen.getByText('Custom card for call-1')).toBeInTheDocument();
    expect(container.querySelectorAll('.ui-chat-tool-call')).toHaveLength(1);
    expect(toolCard(container)).toHaveAttribute('id', expect.stringMatching(/-call-2$/));
  });

  it('UIC-CHAT-27.5 gives a tool its glyph by name and passes on the source', () => {
    const done = { ...approvalCall, status: 'succeeded', approval: undefined } as const;
    const { container } = render(
      <ChatParts
        parts={[
          done,
          { ...done, id: 'call-2', name: 'read_files', source: 'OneDrive' },
          { ...done, id: 'call-3', name: 'toString' },
        ]}
        toolGlyphs={{ delete_draft: SparklesGlyph }}
        expandedParts={{ parts: {}, groups: { 'call-1': true } }}
      />,
    );
    const glyphs = Array.from(
      container.querySelectorAll('.ui-chat-tool-call__status-glyph'),
      (glyph) => glyph.getAttribute('data-letter') ?? glyph.getAttribute('data-glyph'),
    );
    expect(glyphs).toEqual(['sparkles', 'O', 'T']);
  });

  it('UIC-CHAT-27.4 reports answers and dismissal with the question id', async () => {
    const user = userEvent.setup();
    const onAnswerQuestion = vi.fn();
    const onDismissQuestion = vi.fn();
    const { rerender } = render(<ChatParts parts={[question]} />);
    expect(screen.queryByRole('button', { name: 'Dismiss' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit' })).not.toBeInTheDocument();
    expect(screen.getByRole('radiogroup')).toHaveAttribute('aria-readonly', 'true');
    rerender(
      <ChatParts
        parts={[question]}
        onAnswerQuestion={onAnswerQuestion}
        onDismissQuestion={onDismissQuestion}
      />,
    );
    await user.click(screen.getByRole('radio', { name: 'Fish' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onAnswerQuestion).toHaveBeenCalledWith(
      { messageId: expect.any(String), partId: 'ask-1' },
      [{ questionId: 'diet', optionIds: ['fish'] }],
    );
    await user.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(onDismissQuestion).toHaveBeenCalledWith({
      messageId: expect.any(String),
      partId: 'ask-1',
    });
  });

  it('UIC-CHAT-27.4 lets the card await the answers the host accepts asynchronously', async () => {
    const user = userEvent.setup();
    const onAnswerQuestion = vi.fn(() => new Promise<void>(() => {}));
    const { container } = render(
      <ChatParts parts={[question]} messageId="m7" onAnswerQuestion={onAnswerQuestion} />,
    );
    await user.click(screen.getByRole('radio', { name: 'Fish' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onAnswerQuestion).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.ui-chat-question')).toHaveAttribute('data-submitting', 'true');
  });

  it('UIC-CHAT-28.1 UIC-CHAT-28.2 renders plans and collapsed sources', async () => {
    const user = userEvent.setup();
    render(
      <ChatParts
        parts={[
          {
            type: 'plan',
            id: 'plan',
            title: 'Dinner for six',
            steps: [
              { id: 'shop', label: 'Shop', status: 'done' },
              { id: 'cook', label: 'Cook', status: 'in-progress' },
            ],
          },
          { type: 'sources', sources: [{ id: 's1', title: 'Seasonal produce' }] },
        ]}
      />,
    );
    expect(screen.getByRole('list', { name: 'Dinner for six' })).toHaveClass('ui-chat-plan__list');
    const trigger = screen.getByRole('button', { name: 'Sources (1)' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await user.click(trigger);
    expect(screen.getByRole('list', { name: 'Sources (1)' })).toHaveTextContent('Seasonal produce');
  });

  it('UIC-CHAT-28.2 UIC-CHAT-30.1 keeps the reader’s choice for sources by part id', async () => {
    const user = userEvent.setup();
    const onExpandedPartsChange = vi.fn();
    const parts: ChatPart[] = [
      { type: 'sources', id: 'cited', sources: [{ id: 's1', title: 'Seasonal produce' }] },
    ];
    const { rerender } = render(
      <ChatParts
        parts={parts}
        expandedParts={{ parts: {}, groups: {} }}
        onExpandedPartsChange={onExpandedPartsChange}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Sources (1)' }));
    expect(onExpandedPartsChange).toHaveBeenLastCalledWith({ parts: { cited: true }, groups: {} });
    rerender(<ChatParts parts={parts} expandedParts={{ parts: { cited: true }, groups: {} }} />);
    expect(screen.getByRole('list', { name: 'Sources (1)' })).toBeInTheDocument();
  });

  it('UIC-CHAT-28.3 renders attachments and retries a failed upload by id', async () => {
    const user = userEvent.setup();
    const onRetryAttachment = vi.fn();
    const parts: ChatPart[] = [
      {
        type: 'files',
        attachments: [
          { id: 'a1', name: 'menu.pdf', mediaType: 'application/pdf', size: 2048 },
          { id: 'a2', name: 'list.txt', mediaType: 'text/plain', status: 'error' },
        ],
      },
    ];
    const { rerender } = render(<ChatParts parts={parts} />);
    expect(screen.getByRole('list', { name: 'Attachments' })).toHaveTextContent('menu.pdf');
    expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    rerender(<ChatParts parts={parts} onRetryAttachment={onRetryAttachment} />);
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetryAttachment).toHaveBeenCalledWith('a2');
  });

  it('UIC-CHAT-28.4 renders code and terminal parts, applying with the part', async () => {
    const user = userEvent.setup();
    const onApplyCode = vi.fn();
    const code: ChatPart = { type: 'code', code: 'const salt = 1;', title: 'recipe.ts' };
    render(
      <ChatParts
        parts={[code, { type: 'code', code: '$ ls\nrecipes', variant: 'terminal' }]}
        onApplyCode={onApplyCode}
      />,
    );
    const block = screen.getByRole('group', { name: 'recipe.ts' });
    await user.click(within(block).getByRole('button', { name: 'Apply' }));
    expect(onApplyCode).toHaveBeenCalledWith('const salt = 1;', code);
    expect(screen.getByRole('group', { name: 'Terminal' })).toHaveAttribute(
      'data-variant',
      'terminal',
    );
  });

  it('UIC-CHAT-28.4 highlights a code part by its language', () => {
    render(
      <ChatParts
        parts={[{ type: 'code', code: 'def soak(): pass', language: 'python', title: 'soak.py' }]}
      />,
    );
    const block = screen.getByRole('group', { name: 'soak.py' });
    expect(block.querySelector('[data-token="keyword"]')).toHaveTextContent('def');
  });

  it('UIC-CHAT-28.5 renders a diff under its title', () => {
    const { container } = render(
      <ChatParts
        parts={[
          { type: 'diff', title: 'shopping.md', oldText: 'eggs\nmilk', newText: 'eggs\noat milk' },
          { type: 'diff', oldText: 'a', newText: 'b' },
        ]}
      />,
    );
    const [titled, untitled] = container.querySelectorAll('.ui-chat-parts__diff');
    expect(titled?.querySelector('.ui-chat-parts__diff-title')).toHaveTextContent('shopping.md');
    expect(screen.getByRole('group', { name: 'shopping.md' })).toHaveClass('ui-text-diff');
    expect(untitled?.querySelector('.ui-chat-parts__diff-title')).toBeNull();
    expect(untitled?.querySelector('.ui-text-diff')).not.toHaveAttribute('aria-labelledby');
    expectHooksMatchSpec(container, 'CHAT', {
      slots: ['ui-chat-parts__diff', 'ui-chat-parts__diff-title'],
    });
  });

  it('UIC-CHAT-28.6 draws custom parts through renderPart, and nothing without it', () => {
    const custom: ChatPart = { type: 'custom', name: 'weather', data: { high: 21 } };
    const renderPart = vi.fn(() => <p>21 degrees</p>);
    const { container, rerender } = render(<ChatParts parts={[custom]} renderPart={renderPart} />);
    expect(screen.getByText('21 degrees')).toBeInTheDocument();
    expect(renderPart).toHaveBeenCalledWith(custom);
    rerender(<ChatParts parts={[custom]} />);
    expect(container.querySelector('.ui-chat-parts')).toBeEmptyDOMElement();
  });
});
