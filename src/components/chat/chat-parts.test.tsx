import { render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { htmlElement } from '../../../test/elements.js';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import { requireDefined } from '../../utils/require-defined.js';
import type { ChatPart, ChatReasoningPart, ChatToolCallPart } from './chat-part.js';
import {
  ChatParts,
  type ChatPartsExpansion,
  type ChatToolGroup,
  type ChatToolGroupLabels,
} from './chat-parts.js';

const reasoning = (overrides: Partial<ChatReasoningPart> = {}): ChatReasoningPart => ({
  type: 'reasoning',
  id: 'r1',
  text: 'Checking the pantry first.',
  status: 'complete',
  durationMs: 1200,
  ...overrides,
});
const call = (overrides: Partial<ChatToolCallPart> = {}): ChatToolCallPart => ({
  type: 'tool-call',
  id: 'c1',
  name: 'search_recipes',
  label: 'Search recipes',
  kind: 'search',
  status: 'running',
  args: { query: 'lentil soup' },
  ...overrides,
});
const answer = (text: string): ChatPart => ({ type: 'text', text, status: 'streaming' });

const stepsTrigger = (container: HTMLElement) =>
  requireDefined(
    within(htmlElement(container.querySelector('.ui-chat-steps'))).getAllByRole('button')[0],
  );

const trains = call({ id: 'c1', label: 'Search trains', status: 'succeeded', durationMs: 800 });
const hotels = (status: ChatToolCallPart['status'], id = 'c2') =>
  call({
    id,
    name: 'search_hotels',
    label: 'Search hotels',
    status,
    error: status === 'failed' ? 'The hotel service timed out.' : undefined,
  });
const forecast = (status: ChatToolCallPart['status']) =>
  call({ id: 'c3', name: 'get_forecast', label: 'Check the forecast', status });
const done = (text: string): ChatPart => ({ type: 'text', text });
const hotelsTrigger = () => screen.getByRole('button', { name: /^Search hotels/ });

const hotelsError = () => screen.getByText('The hotel service timed out.');

const view = (status: ChatToolCallPart['status'], isStreaming = true) => (
  <ChatParts
    parts={[
      reasoning(),
      call({ status, approval: status === 'succeeded' ? { decision: 'approved' } : {} }),
    ]}
    isStreaming={isStreaming}
    onApprove={vi.fn()}
  />
);

describe('ChatParts', () => {
  it('UIC-CHAT-25.1 UIC-CHAT-25.3 renders the parts in order in its root', () => {
    const { container } = render(
      <ChatParts
        className="extra"
        id="parts-1"
        data-part="answer"
        parts={[
          { type: 'text', text: 'Here is the plan.' },
          { type: 'plan', id: 'p', steps: [{ id: 's', label: 'Soak', status: 'pending' }] },
          { type: 'code', code: 'soak(lentils)' },
        ]}
      />,
    );
    const root = htmlElement(container.querySelector('.ui-chat-parts'));
    expect(root).toHaveClass('extra');
    expect(root).toHaveAttribute('id', 'parts-1');
    expect(root).toHaveAttribute('data-part', 'answer');
    expect([...root.children].map((child) => child.classList[0])).toEqual([
      'ui-markdown',
      'ui-chat-plan',
      'ui-code-block',
    ]);
    expectHooksMatchSpec(container, 'CHAT', { callerAttributes: ['data-part'] });
  });

  it('UIC-CHAT-25.1 keeps each part element while the message streams', () => {
    const code: ChatPart = { type: 'code', code: 'soak(lentils)' };
    const { container, rerender } = render(<ChatParts parts={[answer('Soak'), code]} />);
    const text = container.querySelector('.ui-chat-parts__text');
    const block = container.querySelector('.ui-code-block');
    rerender(<ChatParts parts={[answer('Soak the lentils'), code, answer('Then')]} />);
    expect(container.querySelector('.ui-chat-parts__text')).toBe(text);
    expect(container.querySelector('.ui-code-block')).toBe(block);
    expect(text).toHaveTextContent('Soak the lentils');
  });

  it('UIC-CHAT-29.1 UIC-CHAT-29.2 runs a group at the end and collapses it once the answer follows', () => {
    const { container, rerender } = render(<ChatParts parts={[reasoning(), call()]} isStreaming />);
    const trigger = screen.getByRole('button', { name: 'Working…' });
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const panel = screen.getByRole('group', { name: 'Working…' });
    expect(panel.querySelector('.ui-chat-reasoning')).not.toBeNull();
    expect(panel.querySelector('.ui-chat-tool-call')).not.toBeNull();
    rerender(
      <ChatParts
        parts={[reasoning(), call({ status: 'succeeded', durationMs: 1800 }), answer('Soup')]}
        isStreaming
      />,
    );
    expect(stepsTrigger(container)).toHaveAccessibleName('Ran a search');
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-CHAT-29.2 runs a group while a step in it works, and ends it with the stream', () => {
    const parts = [call({ status: 'pending' }), answer('Soup')];
    const { container, rerender } = render(<ChatParts parts={parts} isStreaming />);
    expect(stepsTrigger(container)).toHaveAccessibleName('Working…');
    rerender(<ChatParts parts={parts} />);
    expect(stepsTrigger(container)).toHaveAccessibleName('1 step not done');
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-CHAT-29.2 UIC-CHAT-12.9 runs a group while a call in it runs, after its message stopped streaming', () => {
    const { container } = render(<ChatParts parts={[call(), answer('Steered')]} />);
    expect(stepsTrigger(container)).toHaveAccessibleName('Working…');
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'true');
  });

  it('UIC-CHAT-29.2 labels a running group by its streaming reasoning’s title, closed without expandsActivity', () => {
    const parts = [
      call({ status: 'succeeded' }),
      reasoning({ status: 'streaming', title: 'Weighing fares' }),
    ];
    const { container, rerender } = render(
      <ChatParts parts={parts} isStreaming expandsActivity={false} />,
    );
    expect(stepsTrigger(container)).toHaveAccessibleName('Weighing fares');
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'false');
    rerender(<ChatParts parts={parts} isStreaming />);
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'true');
    rerender(<ChatParts parts={[...parts.slice(0, 1), reasoning()]} isStreaming />);
    expect(stepsTrigger(container)).toHaveAccessibleName('Working…');
  });

  it('UIC-CHAT-29.1 keeps a single tool call in one group as parts stream after it', () => {
    const { container, rerender } = render(<ChatParts parts={[call()]} isStreaming />);
    const group = container.querySelector('.ui-chat-steps');
    expect(group).not.toBeNull();
    const card = container.querySelector('.ui-chat-tool-call');
    rerender(<ChatParts parts={[call({ status: 'succeeded' }), answer('Soup')]} isStreaming />);
    expect(container.querySelector('.ui-chat-steps')).toBe(group);
    expect(stepsTrigger(container)).toHaveAccessibleName('Ran a search');
    expect(container.querySelector('.ui-chat-steps__glyph')).toHaveAttribute(
      'data-glyph',
      'search',
    );
    rerender(
      <ChatParts
        parts={[call({ status: 'succeeded' }), answer('Soup')]}
        isStreaming
        expandedParts={{ parts: {}, groups: { c1: true } }}
      />,
    );
    expect(container.querySelector('.ui-chat-tool-call')).toBe(card);
  });

  it('UIC-CHAT-29.1 keeps a denial reason and its focus when text streams after the call', async () => {
    const user = userEvent.setup();
    const asking = call({ status: 'approval-requested', approval: {} });
    const props = { onApprove: vi.fn(), onDeny: vi.fn(), isStreaming: true };
    const { rerender } = render(<ChatParts parts={[asking]} {...props} />);
    await user.click(screen.getByRole('button', { name: /^Deny/ }));
    await user.keyboard('Do not send private data');
    const reason = screen.getByRole('textbox');
    rerender(<ChatParts parts={[asking, answer('Working...')]} {...props} />);
    expect(screen.getByRole('textbox')).toBe(reason);
    expect(reason).toHaveValue('Do not send private data');
    expect(reason).toHaveFocus();
  });

  it('UIC-CHAT-27.2 draws every tool call as a row in a group', () => {
    const { container } = render(
      <ChatParts
        parts={[
          call({ id: 'c1', status: 'succeeded' }),
          call({ id: 'c2', status: 'succeeded' }),
          done('Now the forecast.'),
          forecast('failed'),
        ]}
        expandedParts={{ parts: {}, groups: { c1: true, c3: true } }}
      />,
    );
    const calls = [...container.querySelectorAll('.ui-chat-tool-call')];
    expect(calls.map((card) => card.closest('.ui-chat-steps') !== null)).toEqual([
      true,
      true,
      true,
    ]);
    calls.forEach((card) => expect(card).toHaveAttribute('data-variant', 'row'));
  });

  it('UIC-CHAT-29.1 shows text written between tool calls as text, between their groups', () => {
    const { container } = render(
      <ChatParts
        parts={[
          call({ id: 'c1', kind: 'edit', status: 'succeeded' }),
          call({ id: 'c2', kind: 'read', status: 'succeeded' }),
          done('The fix is in; now checking it.'),
          call({ id: 'c3', kind: 'command', status: 'succeeded' }),
          done('All checks pass.'),
        ]}
      />,
    );
    const root = htmlElement(container.querySelector('.ui-chat-parts'));
    expect(
      [...root.children].map((child) =>
        ['ui-chat-steps', 'ui-markdown'].find((name) => child.classList.contains(name)),
      ),
    ).toEqual(['ui-chat-steps', 'ui-markdown', 'ui-chat-steps', 'ui-markdown']);
    expect(screen.getByRole('button', { name: 'Edited a file, read a file' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ran a command' })).toBeVisible();
  });

  it.each(['denied', 'cancelled', 'failed'] as const)(
    'UIC-CHAT-29.2 does not sum up a %s call as done',
    (status) => {
      const edit = call({ id: 'c1', kind: 'edit', status });
      const { rerender } = render(<ChatParts parts={[reasoning(), edit]} />);
      expect(screen.getByRole('button', { name: '1 step not done' })).toBeVisible();
      const read = call({ id: 'c2', kind: 'read', status: 'succeeded' });
      rerender(<ChatParts parts={[reasoning(), edit, read]} />);
      expect(screen.getByRole('button', { name: 'Read a file, 1 step not done' })).toBeVisible();
    },
  );

  it('UIC-CHAT-29.3 opens a group whose tool call waits for approval', () => {
    const { container } = render(
      <ChatParts
        parts={[reasoning(), call({ status: 'approval-requested' })]}
        onApprove={vi.fn()}
      />,
    );
    expect(stepsTrigger(container)).toHaveAccessibleName('1 step not done');
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /^Approve/ })).toBeVisible();
  });

  it('UIC-CHAT-29.3 reopens a closed group once a call in it waits, then keeps it closed when asked', async () => {
    const user = userEvent.setup();
    const onExpandedPartsChange = vi.fn();
    const view = (status: ChatToolCallPart['status']) => (
      <ChatParts
        parts={[reasoning(), call({ status })]}
        isStreaming
        onExpandedPartsChange={onExpandedPartsChange}
      />
    );
    const { container, rerender } = render(view('running'));
    await user.click(stepsTrigger(container));
    expect(onExpandedPartsChange).toHaveBeenLastCalledWith({ parts: {}, groups: { r1: false } });
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'false');
    rerender(view('approval-requested'));
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'true');
    expect(onExpandedPartsChange).toHaveBeenLastCalledWith({ parts: {}, groups: { r1: true } });
    await user.click(stepsTrigger(container));
    rerender(view('approval-requested'));
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-CHAT-29.3 keeps a reopened group open once the reader decides', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(view('running'));
    await user.click(stepsTrigger(container));
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'false');
    rerender(view('approval-requested', false));
    await user.click(screen.getByRole('button', { name: /^Approve/ }));
    rerender(view('succeeded', false));
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: /^Approve/ })).toHaveFocus();
  });

  it('UIC-CHAT-29.3 reopens a kept closed group whose call already waits as it mounts', () => {
    const onExpandedPartsChange = vi.fn();
    const { container } = render(
      <ChatParts
        parts={[reasoning(), call({ status: 'approval-requested' })]}
        onApprove={vi.fn()}
        expandedParts={{ parts: {}, groups: { r1: false } }}
        onExpandedPartsChange={onExpandedPartsChange}
      />,
    );
    expect(onExpandedPartsChange).toHaveBeenCalledExactlyOnceWith({
      parts: {},
      groups: { r1: true },
    });
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'false');
  });

  it('UIC-CHAT-30.1 keeps the reader’s choice as a part moves into a group', async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ChatParts parts={[reasoning()]} isStreaming />);
    await user.click(screen.getByRole('button', { name: 'Thought for 1 s' }));
    rerender(<ChatParts parts={[reasoning(), call()]} isStreaming />);
    const panel = screen.getByRole('group', { name: 'Working…' });
    expect(within(panel).getByRole('button', { name: 'Thought for 1 s' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('UIC-CHAT-30.1 follows a controlled record, across remounts', async () => {
    const user = userEvent.setup();
    const onExpandedPartsChange = vi.fn();
    const expandedParts = { parts: { r1: true, c1: true }, groups: { r1: true } };
    const parts = [reasoning(), call({ status: 'succeeded' }), answer('Soup')];
    const view = (
      <ChatParts
        parts={parts}
        expandedParts={expandedParts}
        onExpandedPartsChange={onExpandedPartsChange}
      />
    );
    const { container, unmount } = render(view);
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Thought for 1 s' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByText('Arguments')).toBeVisible();
    await user.click(stepsTrigger(container));
    expect(onExpandedPartsChange).toHaveBeenCalledWith({ ...expandedParts, groups: { r1: false } });
    expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'true');
    unmount();
    const { container: remounted } = render(view);
    expect(stepsTrigger(remounted)).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('Arguments')).toBeVisible();
  });

  describe('failures in a group', () => {
    it('UIC-CHAT-29.4 collapses a group around a failure once the answer follows, with the error closed', () => {
      const { container, rerender } = render(
        <ChatParts parts={[reasoning(), trains, hotels('running')]} isStreaming />,
      );
      rerender(
        <ChatParts
          parts={[reasoning(), trains, hotels('failed'), forecast('running')]}
          isStreaming
        />,
      );
      expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'true');
      expect(hotelsTrigger()).toHaveAttribute('aria-expanded', 'false');
      expect(hotelsTrigger()).toHaveAccessibleName(/Failed/);
      expect(hotelsError()).not.toBeVisible();
      const steps = [reasoning(), trains, hotels('failed'), forecast('succeeded')];
      rerender(<ChatParts parts={[...steps, answer('Pack a jacket')]} isStreaming />);
      expect(stepsTrigger(container)).toHaveAccessibleName('Ran searches, 1 step not done');
      expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'false');
      rerender(<ChatParts parts={[...steps, done('Pack a jacket.')]} />);
      expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'false');
    });

    it('UIC-CHAT-29.4 keeps the group and card the reader closed when a failure arrives as the run ends', async () => {
      const user = userEvent.setup();
      const onExpandedPartsChange = vi.fn();
      const { container, rerender } = render(
        <ChatParts
          parts={[reasoning(), trains, hotels('running')]}
          isStreaming
          onExpandedPartsChange={onExpandedPartsChange}
        />,
      );
      await user.click(stepsTrigger(container));
      expect(onExpandedPartsChange).toHaveBeenCalledExactlyOnceWith({
        parts: {},
        groups: { r1: false },
      });
      rerender(
        <ChatParts
          parts={[reasoning(), trains, hotels('failed'), done('Pack a jacket.')]}
          onExpandedPartsChange={onExpandedPartsChange}
        />,
      );
      expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'false');
      expect(onExpandedPartsChange).toHaveBeenCalledTimes(1);
    });

    it('UIC-CHAT-29.4 shows the error when the reader opens the failed row and hides it again on close', async () => {
      const user = userEvent.setup();
      const parts = [reasoning(), trains, hotels('failed'), done('Pack a jacket.')];
      const { container, rerender } = render(<ChatParts parts={parts} />);
      await user.click(stepsTrigger(container));
      expect(hotelsError()).not.toBeVisible();
      await user.click(hotelsTrigger());
      expect(hotelsError()).toBeVisible();
      rerender(<ChatParts parts={[...parts]} />);
      expect(hotelsError()).toBeVisible();
      hotelsTrigger().focus();
      await user.keyboard('{Enter}');
      expect(hotelsTrigger()).toHaveAttribute('aria-expanded', 'false');
      expect(hotelsTrigger()).toHaveFocus();
      expect(hotelsError()).not.toBeVisible();
      const card = requireDefined(container.querySelector<HTMLElement>('[id$="-c2"]'));
      expect(within(card).getByText('Arguments')).not.toBeVisible();
    });

    it('UIC-CHAT-29.4 keeps a group of successful, denied and cancelled calls compact', () => {
      const onExpandedPartsChange = vi.fn();
      const view = (status: ChatToolCallPart['status'], isStreaming = true) => (
        <ChatParts
          parts={[reasoning(), trains, hotels('denied'), forecast(status), done('Pack a jacket.')]}
          isStreaming={isStreaming}
          onExpandedPartsChange={onExpandedPartsChange}
        />
      );
      const { container, rerender } = render(view('running'));
      expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'true');
      rerender(view('cancelled', false));
      expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'false');
      expect(onExpandedPartsChange).not.toHaveBeenCalled();
    });

    it('UIC-CHAT-29.3 UIC-CHAT-29.4 reveals an approval but not a failure that arrive together', async () => {
      const user = userEvent.setup();
      const onExpandedPartsChange = vi.fn();
      const view = (first: ChatToolCallPart['status'], second: ChatToolCallPart['status']) => (
        <ChatParts
          parts={[
            reasoning(),
            call({ status: first }),
            done('Then the hotels.'),
            reasoning({ id: 'r2' }),
            hotels(second),
          ]}
          isStreaming
          onApprove={vi.fn()}
          onExpandedPartsChange={onExpandedPartsChange}
        />
      );
      const { container, rerender } = render(view('running', 'running'));
      const [first, second] = [...container.querySelectorAll<HTMLElement>('.ui-chat-steps')].map(
        (group) => requireDefined(within(group).getAllByRole('button')[0]),
      );
      await user.click(requireDefined(first));
      await user.click(requireDefined(second));
      rerender(view('approval-requested', 'failed'));
      expect(first).toHaveAttribute('aria-expanded', 'true');
      expect(second).toHaveAttribute('aria-expanded', 'false');
      expect(onExpandedPartsChange).toHaveBeenLastCalledWith({
        parts: {},
        groups: { r1: true, r2: false },
      });
    });

    it('UIC-CHAT-29.4 UIC-CHAT-30.1 loads a failure in history collapsed, then follows the kept record', () => {
      const onExpandedPartsChange = vi.fn();
      const history = [reasoning(), trains, hotels('failed'), done('Pack a jacket.')];
      const view = (expandedParts: ChatPartsExpansion) => (
        <ChatParts
          parts={history}
          expandedParts={expandedParts}
          onExpandedPartsChange={onExpandedPartsChange}
        />
      );
      const { container, unmount } = render(view({ parts: {}, groups: {} }));
      expect(stepsTrigger(container)).toHaveAttribute('aria-expanded', 'false');
      unmount();
      const { container: remounted } = render(view({ parts: { c2: true }, groups: { r1: true } }));
      expect(stepsTrigger(remounted)).toHaveAttribute('aria-expanded', 'true');
      expect(hotelsTrigger()).toHaveAttribute('aria-expanded', 'true');
      expect(hotelsError()).toBeVisible();
      expect(onExpandedPartsChange).not.toHaveBeenCalled();
    });
  });
});

it('UIC-CHAT-30.1 lets a host reject, accept and clear missing part and group choices', async () => {
  const user = userEvent.setup();
  const onExpandedPartsChange = vi.fn();
  const parts: ChatPart[] = [
    call({ id: 'x', status: 'succeeded' }),
    { type: 'sources', id: 'steps:x', sources: [{ id: 'one', title: 'Weather' }] },
    call({
      id: 'standalone',
      grouping: 'standalone',
      status: 'succeeded',
      label: 'Check availability',
    }),
    reasoning(),
  ];
  const empty = { parts: {}, groups: {} };
  const view = (expandedParts: ChatPartsExpansion) => (
    <ChatParts
      parts={parts}
      expandedParts={expandedParts}
      onExpandedPartsChange={onExpandedPartsChange}
    />
  );
  const { rerender, unmount } = render(view(empty));
  const sources = screen.getByRole('button', { name: 'Sources (1)' });
  const group = screen.getByRole('button', { name: 'Ran a search' });
  const tool = screen.getByRole('button', { name: /Check availability/ });
  const thought = screen.getByRole('button', { name: /Thought for/ });
  for (const trigger of [sources, group, tool, thought]) {
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  }
  await user.click(sources);
  const onlySources = { parts: { 'steps:x': true }, groups: {} };
  expect(onExpandedPartsChange).toHaveBeenLastCalledWith(onlySources);
  rerender(view(onlySources));
  expect(group).toHaveAttribute('aria-expanded', 'false');
  expect(sources).toHaveAttribute('aria-expanded', 'true');
  const open = { parts: { standalone: true, r1: true }, groups: { x: true } };
  rerender(view(open));
  expect(sources).toHaveAttribute('aria-expanded', 'false');
  for (const trigger of [group, tool, thought])
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
  rerender(view(empty));
  for (const trigger of [sources, group, tool, thought])
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
  unmount();
  render(view(onlySources));
  expect(screen.getByRole('button', { name: 'Sources (1)' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  expect(screen.getByRole('button', { name: 'Ran a search' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
});

it('UIC-CHAT-29.3 distinguishes a single approval id from two ids containing the same punctuation', () => {
  const onExpandedPartsChange = vi.fn();
  const view = (...ids: string[]) => (
    <ChatParts
      parts={[reasoning(), ...ids.map((id) => call({ id, status: 'approval-requested' }))]}
      expandedParts={{ parts: {}, groups: { r1: false } }}
      onExpandedPartsChange={onExpandedPartsChange}
    />
  );
  const { rerender } = render(view('a;approval:b'));
  expect(onExpandedPartsChange).toHaveBeenCalledTimes(1);
  rerender(view('a', 'b'));
  expect(onExpandedPartsChange).toHaveBeenCalledTimes(2);
  expect(onExpandedPartsChange).toHaveBeenLastCalledWith({ parts: {}, groups: { r1: true } });
});

it('UIC-CHAT-30.1 UIC-CHAT-8.4 preserves focus inside a group when its stream ends without a choice', async () => {
  const user = userEvent.setup();
  const expandedParts = { parts: {}, groups: {} };
  const view = (isStreaming: boolean) => (
    <ChatParts
      parts={[call({ status: isStreaming ? 'running' : 'succeeded' })]}
      expandedParts={expandedParts}
      isStreaming={isStreaming}
    />
  );
  const { rerender } = render(view(true));
  const tool = screen.getByRole('button', { name: /^Search recipes/ });
  await user.click(tool);
  expect(tool).toHaveFocus();
  rerender(view(false));
  expect(tool).toHaveFocus();
  const group = screen.getByRole('button', { name: 'Ran a search' });
  expect(group).toHaveAttribute('aria-expanded', 'true');
  await user.click(document.body);
  expect(group).toHaveAttribute('aria-expanded', 'false');
});

const inspection = (group: ChatToolGroup): ChatToolGroupLabels | undefined =>
  group.kinds.every((kind) => kind === 'read' || kind === 'search')
    ? { running: 'Inspecting…', complete: 'Inspected', glyphKind: 'search' }
    : undefined;
const leadGlyph = (container: HTMLElement) =>
  container.querySelector('.ui-chat-steps__trigger .ui-chat-steps__glyph');

describe('ChatParts host labels', () => {
  const read = call({ id: 'c2', name: 'read_file', label: 'Read notes', kind: 'read' });

  it('UIC-CHAT-29.5 gives the host each group’s kinds, statuses and progress', () => {
    const toolGroupLabels = vi.fn(inspection);
    render(
      <ChatParts
        parts={[call({ status: 'succeeded' }), read, reasoning({ id: 'r2' })]}
        isStreaming
        toolGroupLabels={toolGroupLabels}
      />,
    );
    expect(toolGroupLabels).toHaveBeenCalledWith({
      kinds: ['search', 'read'],
      statuses: ['succeeded', 'running'],
      isRunning: true,
    });
  });

  it('UIC-CHAT-29.5 labels an inspection group “Inspecting…” with the animated search glyph, then “Inspected”', () => {
    const before = answer('Let me look.');
    const after = answer('Found it.');
    const { container, rerender } = render(
      <ChatParts parts={[before, call(), read]} isStreaming toolGroupLabels={inspection} />,
    );
    expect(screen.getByRole('button', { name: 'Inspecting…' })).toBeInTheDocument();
    expect(leadGlyph(container)).toHaveAttribute('data-glyph', 'search');
    expect(leadGlyph(container)).toHaveAttribute('data-animated');
    expect(container.querySelector('.ui-chat-steps__spinner')).toBeNull();
    rerender(
      <ChatParts
        parts={[before, call({ status: 'succeeded' }), { ...read, status: 'succeeded' }, after]}
        toolGroupLabels={inspection}
      />,
    );
    // One expandable parent between the two text blocks.
    expect(container.querySelectorAll('.ui-chat-steps')).toHaveLength(1);
    const trigger = screen.getByRole('button', { name: 'Inspected' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(leadGlyph(container)).toHaveAttribute('data-glyph', 'search');
    expect(leadGlyph(container)).not.toHaveAttribute('data-animated');
    expect(screen.getByText('Let me look.')).toBeInTheDocument();
    expect(screen.getByText('Found it.')).toBeInTheDocument();
  });

  it('UIC-CHAT-29.5 keeps the defaults of a mixed group the host leaves alone', () => {
    const edit = call({ id: 'c3', name: 'edit_file', label: 'Edit notes', kind: 'edit' });
    const { container, rerender } = render(
      <ChatParts
        parts={[call({ status: 'succeeded' }), edit]}
        isStreaming
        toolGroupLabels={inspection}
      />,
    );
    expect(screen.getByRole('button', { name: 'Working…' })).toBeInTheDocument();
    expect(leadGlyph(container)).not.toHaveAttribute('data-animated');
    expect(container.querySelector('.ui-chat-steps__spinner')).not.toBeNull();
    rerender(
      <ChatParts
        parts={[call({ status: 'succeeded' }), { ...edit, status: 'succeeded' }]}
        toolGroupLabels={inspection}
      />,
    );
    expect(screen.getByRole('button', { name: 'Ran a search, edited a file' })).toBeInTheDocument();
  });

  it('UIC-CHAT-29.5 leads a one-kind group with its kind when the host names no glyph', () => {
    const { container } = render(
      <ChatParts
        parts={[call({ kind: 'fetch', name: 'web_fetch' })]}
        isStreaming
        toolGroupLabels={() => ({ running: 'Browsing…' })}
      />,
    );
    expect(screen.getByRole('button', { name: 'Browsing…' })).toBeInTheDocument();
    expect(leadGlyph(container)).toHaveAttribute('data-glyph', 'globe');
    expect(leadGlyph(container)).toHaveAttribute('data-animated');
  });
});
