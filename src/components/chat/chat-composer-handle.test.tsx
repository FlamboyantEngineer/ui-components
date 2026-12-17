import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { createRef, type RefObject } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  article,
  assistantPeople,
  message,
  TestChat,
  type TestChatProps,
} from '../../../test/chat-fixtures.js';
import { deferred } from '../../../test/deferred.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';
import { PlusGlyph } from '../../core/glyphs.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage } from '../../core/storage.js';
import { Button } from '../button/button.js';
import type { ChatComposerHandle, ChatDraft } from './chat.js';

installEditorDom();

const box = () => screen.getByRole('textbox', { name: 'Message' });
const ana = { kind: 'mention', id: 'ana', label: '@Ana Lopez' } as const;

const assistantChat: TestChatProps['messages'] = [
  message('q1', 'sam', { text: 'Which trains run on Sunday?' }),
  message('a1', 'helper', { text: 'The 9:15 and the 11:40.' }),
];

/** A chat beside a host's "+" button that adds Ana to the shown conversation's draft. */
function HostChat({
  handle,
  ...props
}: TestChatProps & { handle: RefObject<ChatComposerHandle | null> }) {
  return (
    <>
      <Button
        label="Add Ana"
        icon={PlusGlyph}
        onPress={() => handle.current?.insertToken(ana, { conversationId: props.conversationId })}
      />
      <TestChat
        participants={assistantPeople}
        messages={assistantChat}
        composerHandleRef={handle}
        {...props}
      />
    </>
  );
}

function renderHostChat(props: TestChatProps = {}) {
  const user = userEvent.setup();
  const handle = createRef<ChatComposerHandle>();
  const onSend = vi.fn<NonNullable<TestChatProps['onSend']>>();
  const onDraftChange = vi.fn<(draft: ChatDraft) => void>();
  const all = { handle, onSend, onDraftChange, conversationId: 'trip', ...props };
  const view = render(<HostChat {...all} />);
  const rerenderWith = (next: TestChatProps) => view.rerender(<HostChat {...all} {...next} />);
  return { ...view, user, handle, onSend, onDraftChange, rerenderWith };
}

describe('Chat composer handle', () => {
  it('UIC-CHAT-3.11 inserts a token from a host button pressed from the keyboard, keeps the typed text and focuses the composer', async () => {
    const { user, onSend, onDraftChange } = renderHostChat();
    await user.click(box());
    await user.keyboard('Ask');
    await user.click(document.body);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Add Ana' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(box()).toHaveFocus();
    const tokens = [{ ...ana, start: 4, end: 14 }];
    expect(onDraftChange).toHaveBeenLastCalledWith({
      conversationId: 'trip',
      text: 'Ask @Ana Lopez ',
      tokens,
    });
    await user.keyboard('about Sunday{Enter}');
    expect(onSend).toHaveBeenCalledWith({ text: 'Ask @Ana Lopez about Sunday', tokens });
  });

  it('UIC-CHAT-3.11 inserts record references, sent alone with their identity', async () => {
    const { user, handle, onSend } = renderHostChat();
    const trip = {
      kind: 'reference',
      id: 'rec-4',
      label: 'TRIP-4',
      recordType: 'itinerary',
    } as const;
    const note = { kind: 'reference', id: 'rec-12', label: 'NOTE-12', recordType: 'note' } as const;
    act(() => {
      handle.current?.insertToken(trip);
      handle.current?.insertToken(note);
    });
    expect(
      box().querySelectorAll('.ui-message-composer__pill[data-kind="reference"]'),
    ).toHaveLength(2);
    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledWith({
      text: 'TRIP-4 NOTE-12 ',
      tokens: [
        { ...trip, start: 0, end: 6 },
        { ...note, start: 7, end: 14 },
      ],
    });
  });

  it('UIC-CHAT-3.11 reports the draft as it loads and as pills come and go, so the host can skip a token already there', async () => {
    const storage = createMemoryStorage();
    storage.setItem(
      'chat-draft:trip',
      JSON.stringify({
        text: '@Ana Lopez ',
        tokens: [{ ...ana, label: 'Ana Lopez', start: 0, end: 10 }],
      }),
    );
    const handle = createRef<ChatComposerHandle>();
    const onDraftChange = vi.fn<(draft: ChatDraft) => void>();
    const user = userEvent.setup();
    const chat = (conversationId: string) => (
      <UiProvider storage={storage}>
        <HostChat
          handle={handle}
          conversationId={conversationId}
          onSend={vi.fn()}
          onDraftChange={onDraftChange}
        />
      </UiProvider>
    );
    const { rerender } = render(chat('trip'), { reactStrictMode: true });
    const loaded = {
      conversationId: 'trip',
      text: '@Ana Lopez ',
      tokens: [{ ...ana, start: 0, end: 10 }],
    };
    expect(onDraftChange).toHaveBeenCalledExactlyOnceWith(loaded);
    expect(handle.current?.getDraft()).toEqual(loaded);
    // The host skips a token the draft holds; another conversation's draft does not hold it.
    const hasAna = () => handle.current?.getDraft().tokens.some((token) => token.id === 'ana');
    expect(hasAna()).toBe(true);
    rerender(chat('hotel'));
    expect(onDraftChange).toHaveBeenLastCalledWith({
      conversationId: 'hotel',
      text: '',
      tokens: [],
    });
    expect(hasAna()).toBe(false);
    rerender(chat('trip'));
    await user.click(box());
    await user.keyboard('{Control>}a{/Control}{Backspace}');
    expect(onDraftChange).toHaveBeenLastCalledWith({
      conversationId: 'trip',
      text: '',
      tokens: [],
    });
    expect(hasAna()).toBe(false);
  });

  it('UIC-CHAT-3.11 refuses a handle or a request made for another conversation', () => {
    const { handle, rerenderWith } = renderHostChat();
    const tripHandle = handle.current;
    rerenderWith({ conversationId: 'hotel' });
    let results: string[] = [];
    act(() => {
      results = [
        tripHandle?.insertToken(ana) ?? '',
        handle.current?.insertToken(ana, { conversationId: 'trip' }) ?? '',
      ];
    });
    expect(results).toEqual(['other-conversation', 'other-conversation']);
    expect(handle.current?.getDraft()).toEqual({ conversationId: 'hotel', text: '', tokens: [] });
    act(() => {
      results = [handle.current?.insertToken(ana) ?? ''];
    });
    expect(results).toEqual(['inserted']);
  });

  it('UIC-CHAT-3.11 UIC-CHAT-3.7 refuses while a message waits for acceptance and keeps text, tokens and quote when it is rejected', async () => {
    const sending = deferred();
    const onSend = vi.fn(() => sending.promise);
    const { user, container, handle } = renderHostChat({
      allowsReply: true,
      onSendError: vi.fn(),
      onSend,
    });
    await user.hover(article('a1'));
    await user.click(within(article('a1')).getByRole('button', { name: 'Reply' }));
    await user.click(screen.getByRole('button', { name: 'Add Ana' }));
    await user.keyboard('is it direct?{Enter}');
    expect(onSend).toHaveBeenCalledWith({
      text: '@Ana Lopez is it direct?',
      tokens: [{ ...ana, start: 0, end: 10 }],
      replyTo: 'a1',
    });
    await user.click(screen.getByRole('button', { name: 'Add Ana' }));
    let result: string | undefined;
    act(() => {
      result = handle.current?.insertToken(ana);
    });
    expect(result).toBe('submitting');
    await act(async () => sending.reject(new Error('Offline')));
    expect(container.querySelector('.ui-chat__banner')).toBeInTheDocument();
    expect(handle.current?.getDraft()).toEqual({
      conversationId: 'trip',
      text: '@Ana Lopez is it direct?',
      tokens: [{ ...ana, start: 0, end: 10 }],
    });
  });

  it('UIC-CHAT-3.11 inserts while a reply runs, and refuses while disabled, editing or without a composer', async () => {
    const { user, handle, rerenderWith } = renderHostChat({
      isPending: true,
      onStop: vi.fn(),
      onSend: vi.fn(),
      queue: [{ id: 'later', text: 'And on Monday?' }],
      onQueueChange: vi.fn(),
    });
    const insert = () => {
      let result: string | undefined;
      act(() => {
        result = handle.current?.insertToken(ana);
      });
      return result;
    };
    expect(insert()).toBe('inserted');
    await user.click(screen.getByRole('button', { name: 'Actions for queued message 1' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit queued message 1' }));
    expect(insert()).toBe('editing');
    rerenderWith({ isDisabled: true, onSend: vi.fn() });
    expect(insert()).toBe('disabled');
    const beforeRemoval = handle.current;
    rerenderWith({ onSend: undefined });
    expect(handle.current).toBeNull();
    expect(beforeRemoval?.insertToken(ana)).toBe('unavailable');
  });

  it('UIC-CHAT-3.11 inserts several people and a bare element at once into the shown conversation, keeping the reply, and sends their tokens', async () => {
    const { user, container, handle, onSend, rerenderWith } = renderHostChat({
      allowsReply: true,
      conversationId: 'walk',
    });
    const people = [
      { kind: 'mention', id: 'ada', label: '@Ada Lee' },
      { kind: 'mention', id: 'sam', label: 'Sam Rivera' },
      { kind: 'mention', id: 'map-c4-pin2', label: 'map:C4:pin2', bare: true },
    ] as const;
    await user.hover(article('a1'));
    await user.click(within(article('a1')).getByRole('button', { name: 'Reply' }));
    await user.keyboard('Ask');
    let results: string[] = [];
    act(() => {
      results = [
        handle.current?.insertTokens(people, { conversationId: 'ferry' }) ?? '',
        handle.current?.insertTokens(people, { conversationId: 'walk' }) ?? '',
      ];
    });
    expect(results).toEqual(['other-conversation', 'inserted']);
    expect(box()).toHaveFocus();
    const tokens = [
      { kind: 'mention', id: 'ada', label: '@Ada Lee', start: 4, end: 12 },
      { kind: 'mention', id: 'sam', label: '@Sam Rivera', start: 13, end: 24 },
      { kind: 'mention', id: 'map-c4-pin2', label: 'map:C4:pin2', bare: true, start: 25, end: 36 },
    ];
    expect(handle.current?.getDraft()).toEqual({
      conversationId: 'walk',
      text: 'Ask @Ada Lee @Sam Rivera map:C4:pin2 ',
      tokens,
    });
    expect(container.querySelector('.ui-chat__banner')).toBeInTheDocument();
    await user.click(box());
    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledWith({
      text: 'Ask @Ada Lee @Sam Rivera map:C4:pin2 ',
      tokens,
      replyTo: 'a1',
    });
    // Another conversation keeps its own draft, untouched; coming back restores this one.
    act(() => {
      handle.current?.insertTokens(people.slice(0, 1), { conversationId: 'walk' });
    });
    rerenderWith({ conversationId: 'ferry' });
    expect(handle.current?.getDraft()).toEqual({ conversationId: 'ferry', text: '', tokens: [] });
    rerenderWith({ conversationId: 'walk' });
    expect(handle.current?.getDraft()).toEqual({
      conversationId: 'walk',
      text: '@Ada Lee ',
      tokens: [{ kind: 'mention', id: 'ada', label: '@Ada Lee', start: 0, end: 8 }],
    });
  });

  it('UIC-CHAT-3.12 reads and replaces the composer selection for the shown conversation only, and forwards the composer id, paste and triggers', async () => {
    const onComposerPaste = vi.fn(() => undefined);
    const onComposerSelectionChange = vi.fn();
    const { user, handle, rerenderWith } = renderHostChat({
      conversationId: 'plans',
      composerInputId: 'chat-input',
      onComposerPaste,
      onComposerSelectionChange,
      triggers: [{ id: 'tools', character: '$', getCompletions: () => [] }],
    });
    expect(box()).toHaveAttribute('id', 'chat-input');
    await user.click(box());
    await user.keyboard('Plan the day');
    expect(onComposerSelectionChange).toHaveBeenLastCalledWith({ start: 12, end: 12 });
    let result: string | undefined;
    act(() => {
      handle.current?.setSelection({ start: 5, end: 8 });
      result = handle.current?.replaceSelection({
        text: '@Ana Lopez',
        tokens: [{ ...ana, start: 0, end: 10 }],
      });
    });
    expect(result).toBe('applied');
    expect(handle.current?.getDraft()).toEqual({
      conversationId: 'plans',
      text: 'Plan @Ana Lopez day',
      tokens: [{ ...ana, start: 5, end: 15 }],
    });
    expect(handle.current?.getSelection()).toEqual({ start: 15, end: 15 });
    expect(handle.current?.getSelection({ conversationId: 'other' })).toBeNull();
    expect(
      handle.current?.replaceRange({ start: 0, end: 0 }, 'x', { conversationId: 'other' }),
    ).toBe('other-conversation');
    // A handle kept from before the chat switched serves its own conversation only.
    const stale = handle.current;
    rerenderWith({ conversationId: 'next' });
    expect(stale?.setSelection({ start: 0, end: 0 })).toBe('other-conversation');
  });
});

it('UIC-CHAT-3.11 reports the loaded draft once when the host first enables the composer', () => {
  const storage = createMemoryStorage();
  const draft = { text: 'Later', tokens: [] };
  storage.setItem('chat-draft:later', JSON.stringify(draft));
  const onDraftChange = vi.fn<(draft: ChatDraft) => void>();
  const chat = (enabled: boolean) => (
    <UiProvider storage={storage}>
      <TestChat
        conversationId="later"
        onSend={enabled ? vi.fn() : undefined}
        onDraftChange={(next) => onDraftChange(next)}
      />
    </UiProvider>
  );
  const { rerender } = render(chat(false));
  expect(onDraftChange).not.toHaveBeenCalled();
  rerender(chat(true));
  expect(box()).toHaveTextContent('Later');
  rerender(chat(true));
  expect(onDraftChange).toHaveBeenCalledExactlyOnceWith({ ...draft, conversationId: 'later' });
  rerender(chat(false));
  rerender(chat(true));
  expect(onDraftChange).toHaveBeenCalledTimes(2);
});

const storedDraft = (text: string) => ({ text, tokens: [] });

it('UIC-CHAT-3.11 reports only the committed draft after a session reset or storage switch', () => {
  const key = 'chat-draft:later';
  const storage = createMemoryStorage({ [key]: JSON.stringify(storedDraft('Saved')) });
  const other = createMemoryStorage({ [key]: JSON.stringify(storedDraft('Other')) });
  const handle = createRef<ChatComposerHandle>();
  const onDraftChange = vi.fn<(draft: ChatDraft) => void>();
  const chat = (sessionKey: string, adapter = storage) => (
    <UiProvider storage={adapter}>
      <TestChat
        sessionKey={sessionKey}
        conversationId="later"
        composerHandleRef={handle}
        onSend={vi.fn()}
        onDraftChange={onDraftChange}
      />
    </UiProvider>
  );
  const { rerender } = render(chat('one'));
  act(() => {
    handle.current?.replaceRange({ start: 0, end: 5 }, 'Edited');
  });
  rerender(chat('two'));
  expect(handle.current?.getDraft().text).toBe('Edited');
  rerender(chat('two', other));
  expect(handle.current?.getDraft().text).toBe('Other');
  expect(onDraftChange.mock.calls.map(([value]) => value.text)).toEqual([
    'Saved',
    'Edited',
    'Edited',
    'Other',
  ]);
});

it('UIC-CHAT-3.11 reports the stored draft exactly once after hydration', async () => {
  const draft = { text: 'From storage', tokens: [] };
  const storage = createMemoryStorage({ 'chat-draft:later': JSON.stringify(draft) });
  const onDraftChange = vi.fn<(draft: ChatDraft) => void>();
  const element = (
    <UiProvider storage={storage}>
      <TestChat
        conversationId="later"
        messages={[]}
        onSend={vi.fn()}
        onDraftChange={onDraftChange}
      />
    </UiProvider>
  );
  const host = document.createElement('div');
  document.body.append(host);
  host.innerHTML = renderToString(element);
  let app: ReturnType<typeof hydrateRoot> | undefined;
  try {
    await act(async () => {
      app = hydrateRoot(host, element);
    });
    expect(box()).toHaveTextContent('From storage');
    expect(onDraftChange).toHaveBeenCalledExactlyOnceWith({ ...draft, conversationId: 'later' });
  } finally {
    act(() => app?.unmount());
    host.remove();
  }
});
