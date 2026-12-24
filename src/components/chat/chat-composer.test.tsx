import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  article,
  assistantPeople,
  message,
  renderChat,
  TestChat,
} from '../../../test/chat-fixtures.js';
import { htmlElement } from '../../../test/elements.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage } from '../../core/storage.js';
import { Dialog } from '../dialog/dialog.js';
import { MessageComposerMenuButton } from '../message-composer/index.js';
import type { ChatQueuedMessage } from './chat-controller.js';
import { ChatModelPicker } from './chat-model-picker.js';

installEditorDom();

const box = () => screen.getByRole('textbox', { name: 'Message' });
const ana = { kind: 'mention', id: 'ana' } as const;
const imageFile = (name: string) => ({ id: name, name, mediaType: 'image/png' });
const quoteIn = (id: string) => within(article(id)).getByRole('button', { name: /^Quote from/ });

const getReference = (reference: { id: string }) =>
  reference.id === 'trip-uuid' ? { name: 'Lisbon weekend', href: '/trips/4' } : undefined;

function QueueHost() {
  const [queue, setQueue] = useState<readonly ChatQueuedMessage[]>([
    { id: 'q1', text: 'First' },
    { id: 'q2', text: 'Second' },
  ]);
  return (
    <TestChat
      participants={assistantPeople}
      onSend={() => undefined}
      queue={queue}
      onQueueChange={setQueue}
    />
  );
}

describe('Chat composer', () => {
  it('UIC-CHAT-3.1 UIC-CHAT-3.2 sends the text with its tokens labelled as their pills show', async () => {
    const { user, onSend, container } = renderChat({ placeholder: 'Message the group' });
    expect(container.querySelector('.ui-chat__composer')).toHaveClass('ui-message-composer');
    expect(box()).toHaveAttribute('aria-placeholder', 'Message the group');
    await user.click(box());
    await user.keyboard('@an');
    await screen.findByRole('listbox');
    await user.keyboard('{Enter}see you{Enter}');
    expect(onSend).toHaveBeenCalledWith({
      text: '@Ana Lopez see you',
      tokens: [{ start: 0, end: 10, ...ana, label: '@Ana Lopez' }],
    });
  });

  it('UIC-CHAT-3.1 has no composer without onSend, offers emoji between people, and waits while disabled', () => {
    const { container, rerenderWith } = renderChat({ onSend: undefined });
    expect(container.querySelector('.ui-message-composer')).toBeNull();
    rerenderWith({});
    expect(screen.getByRole('button', { name: 'Insert emoji' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Attach files' })).not.toBeInTheDocument();
    rerenderWith({ participants: assistantPeople, isDisabled: true });
    expect(screen.queryByRole('button', { name: 'Insert emoji' })).not.toBeInTheDocument();
    expect(box()).toHaveAttribute('aria-disabled', 'true');
  });

  it('UIC-CHAT-3.1 keeps a draft per conversation in the provider storage', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    const { rerender } = render(
      <UiProvider storage={storage}>
        <TestChat conversationId="trip" onSend={() => undefined} />
      </UiProvider>,
    );
    await user.click(box());
    await user.keyboard('Half packed');
    // Switching conversations writes the last one's draft before reading the next one's.
    rerender(
      <UiProvider storage={storage}>
        <TestChat conversationId="other" onSend={() => undefined} />
      </UiProvider>,
    );
    expect(JSON.parse(storage.getItem('chat-draft:trip') ?? '')).toEqual({
      text: 'Half packed',
      tokens: [],
    });
    expect(box()).toHaveTextContent('');
  });

  it('UIC-CHAT-3.2 UIC-CHAT-3.10 UIC-MESSAGE-COMPOSER-3.6 sends stored draft tokens with their labels and ranges', async () => {
    const user = userEvent.setup();
    const text = '👋 @Ana Lopez /summarize TRIP-4 #taken';
    const tokens = [
      { start: 3, end: 13, ...ana, label: 'Ana Lopez' },
      { start: 14, end: 24, kind: 'command', id: 'summary', label: 'summarize' },
      { start: 25, end: 31, kind: 'reference', id: 'trip-4', label: 'TRIP-4', recordType: 'trip' },
      { start: 32, end: 38, kind: 'trigger', id: 'taken', label: 'Taken', trigger: 'notes' },
    ] as const;
    const storage = createMemoryStorage({ 'chat-draft:trip': JSON.stringify({ text, tokens }) });
    const onSend = vi.fn();
    render(
      <UiProvider storage={storage}>
        <TestChat conversationId="trip" onSend={onSend} />
      </UiProvider>,
    );
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSend).toHaveBeenCalledExactlyOnceWith({
      text,
      tokens: [
        { ...tokens[0], label: '@Ana Lopez' },
        { ...tokens[1], label: '/summarize' },
        tokens[2],
        tokens[3],
      ],
    });
  });

  it('UIC-CHAT-3.1 offers Stop while a reply is pending', async () => {
    const onStop = vi.fn();
    const { user } = renderChat({ participants: assistantPeople, isPending: true, onStop });
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('UIC-CHAT-2.4 leaves a composing Escape to the input method and keeps the reply', async () => {
    const { user, container } = renderChat();
    await user.hover(article('m1'));
    await user.click(within(article('m1')).getByRole('button', { name: 'Reply' }));
    await waitFor(() => expect(box()).toHaveFocus());
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set isComposing on a keydown
    fireEvent.keyDown(box(), { key: 'Escape', isComposing: true });
    // eslint-disable-next-line testing-library/prefer-user-event -- user-event cannot set keyCode on a keydown
    fireEvent.keyDown(box(), { key: 'Escape', keyCode: 229 });
    expect(container.querySelector('.ui-chat__banner')).toHaveTextContent('Replying to');
    await user.keyboard('{Escape}');
    expect(container.querySelector('.ui-chat__banner')).toBeNull();
  });

  it('UIC-CHAT-2.4 replies to a message from its banner, and Escape cancels the reply', async () => {
    const { user, onSend, container } = renderChat();
    await user.hover(article('m1'));
    await user.click(within(article('m1')).getByRole('button', { name: 'Reply' }));
    const banner = htmlElement(container.querySelector('.ui-chat__banner'));
    expect(banner).toHaveTextContent('Replying to');
    expect(within(banner).getByText('Ana Lopez')).toBeVisible();
    await waitFor(() => expect(box()).toHaveFocus());
    expect(box()).toHaveAccessibleDescription(/Replying to Ana Lopez/);
    await user.keyboard('Still on!{Enter}');
    expect(onSend).toHaveBeenCalledWith({ text: 'Still on!', tokens: [], replyTo: 'm1' });
    expect(container.querySelector('.ui-chat__banner')).toBeNull();
    await user.click(within(article('m1')).getByRole('button', { name: 'Reply' }));
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard('{Escape}');
    expect(container.querySelector('.ui-chat__banner')).toBeNull();
    await user.click(within(article('m1')).getByRole('button', { name: 'Reply' }));
    await user.click(screen.getByRole('button', { name: 'Cancel reply' }));
    await user.click(box());
    await user.keyboard('New{Enter}');
    expect(onSend).toHaveBeenCalledWith({ text: 'New', tokens: [] });
  });

  it('UIC-CHAT-2.4 keeps a Dialog around the chat open on the Escape that ends a reply', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { container } = render(
      <Dialog isOpen onOpenChange={onOpenChange} title="Thread">
        <TestChat onSend={() => {}} allowsReply />
      </Dialog>,
    );
    await user.hover(article('m1'));
    await user.click(within(article('m1')).getByRole('button', { name: 'Reply' }));
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard('{Escape}');
    expect(container.ownerDocument.querySelector('.ui-chat__banner')).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('UIC-CHAT-2.4 quotes the words of a Markdown message, plain text as written, and the names of files', async () => {
    const plan = '# Plan\n\nI will bring **snacks** and [a map](https://example.com/x).';
    const files = message('files', 'ana', {
      parts: [{ type: 'files', attachments: [imageFile('map.png'), imageFile('gate.png')] }],
    });
    const { user, container } = renderChat({
      messages: [
        message('plan', 'ana', { text: plan }),
        message('code', 'ana', { parts: [{ type: 'text', text: '**as is**', format: 'plain' }] }),
        files,
        message('to-plan', 'ben', { replyTo: 'plan' }),
        message('to-code', 'ben', { replyTo: 'code' }),
        message('to-files', 'ben', { replyTo: 'files' }),
      ],
    });
    expect(quoteIn('to-plan')).toHaveAccessibleName(
      'Quote from Ana Lopez: Plan I will bring snacks and a map.',
    );
    expect(quoteIn('to-code')).toHaveAccessibleName('Quote from Ana Lopez: **as is**');
    expect(quoteIn('to-files')).toHaveAccessibleName('Quote from Ana Lopez: map.png, gate.png');
    await user.hover(article('plan'));
    await user.click(within(article('plan')).getByRole('button', { name: 'Reply' }));
    expect(container.querySelector('.ui-chat__banner')).toHaveTextContent(
      'Plan I will bring snacks and a map.',
    );
  });

  it('UIC-CHAT-2.4 shows the quote of a reply and jumps to the message it answers', async () => {
    const reply = message('m4', 'ana', { text: 'Gate B', replyTo: 'm2' });
    const { user, rerenderWith } = renderChat({ messages: [message('m2', 'sam'), reply] });
    const quote = within(article('m4')).getByRole('button', { name: /^Quote from Sam Reed/ });
    await user.click(quote);
    expect(article('m2')).toHaveAttribute('data-highlighted', 'true');
    await waitFor(() => expect(article('m2')).toHaveFocus());
    rerenderWith({ messages: [reply] });
    expect(article('m4').querySelector('.ui-chat-quote')).toBeNull();
  });

  it('UIC-CHAT-2.5 UIC-CHAT-3.3 edits the last own message with Up and saves through onEdit', async () => {
    const own = message('o1', 'sam', { text: 'See you at nine' });
    const { user, onEdit, container } = renderChat({ messages: [message('a', 'ana'), own] });
    await user.click(box());
    await user.keyboard('{ArrowUp}');
    expect(container.querySelector('.ui-chat__banner')).toHaveTextContent('Editing your message');
    expect(box()).toHaveTextContent('See you at nine');
    await user.keyboard('!{Enter}');
    expect(onEdit).toHaveBeenCalledWith('o1', 'See you at nine!', []);
    expect(container.querySelector('.ui-chat__banner')).toBeNull();
  });

  it('UIC-CHAT-3.10 UIC-CHAT-3.2 draws references from getReference and sends and edits them by id', async () => {
    const trip = {
      kind: 'reference',
      id: 'trip-uuid',
      label: 'TRIP-4',
      recordType: 'trip',
    } as const;
    const note = { kind: 'reference', id: 'note-uuid', label: 'NOTE-12' } as const;
    const own = message('r1', 'sam');
    own.parts = [{ type: 'text', text: 'Review TRIP-4', tokens: [{ start: 7, end: 13, ...trip }] }];
    const menu = (
      <MessageComposerMenuButton
        sections={[
          {
            id: 'references',
            title: 'References',
            items: [
              {
                id: 'note',
                label: 'Reference NOTE-12',
                onAction: (composer) => composer.insertPill(note),
              },
            ],
          },
        ]}
      />
    );
    const { user, onEdit, onSend } = renderChat({
      messages: [message('a', 'ana'), own],
      getReference,
      composerStartControls: menu,
    });
    expect(
      within(article('r1')).getByRole('link', { name: 'TRIP-4 Lisbon weekend' }),
    ).toHaveAttribute('href', '/trips/4');
    await user.click(box());
    await user.keyboard('{ArrowUp}');
    expect(within(box()).getByRole('link', { name: 'TRIP-4 Lisbon weekend' })).toBeVisible();
    await user.keyboard('!{Enter}');
    expect(onEdit).toHaveBeenCalledWith('r1', 'Review TRIP-4!', [{ start: 7, end: 13, ...trip }]);
    await user.click(screen.getByRole('button', { name: 'Add and more' }));
    await user.click(
      within(await screen.findByRole('menu')).getByRole('menuitem', { name: 'Reference NOTE-12' }),
    );
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledWith({
      text: 'NOTE-12 ',
      tokens: [{ start: 0, end: 7, ...note }],
    });
  });

  it('UIC-CHAT-3.10 UIC-MESSAGE-COMPOSER-4.16 sends a trigger entry as a reference the transcript resolves', async () => {
    const trips = {
      id: 'trips',
      character: '#',
      label: 'Trips',
      insertsReferences: true,
      getCompletions: () => [{ id: 'trip-uuid', label: 'TRIP-4' }],
    };
    const { user, rerenderWith, onSend } = renderChat({ getReference, triggers: [trips] });
    await user.click(box());
    await user.keyboard('Review #TR');
    await screen.findByRole('listbox', { name: 'Trips' });
    await user.keyboard('{Enter}{Enter}');
    const sent = {
      kind: 'reference',
      id: 'trip-uuid',
      label: '#TRIP-4',
      start: 7,
      end: 14,
    } as const;
    expect(onSend).toHaveBeenCalledWith({ text: 'Review #TRIP-4 ', tokens: [sent] });
    const own = message('t1', 'sam');
    own.parts = [{ type: 'text', text: 'Review #TRIP-4', tokens: [sent] }];
    rerenderWith({ messages: [own], getReference, triggers: [trips] });
    expect(
      within(article('t1')).getByRole('link', { name: '#TRIP-4 Lisbon weekend' }),
    ).toHaveAttribute('href', '/trips/4');
  });

  it('UIC-CHAT-2.5 edits from the action and Escape leaves the edit', async () => {
    const own = message('o2', 'sam', { text: 'Bring tea' });
    const { user, onEdit, container } = renderChat({ messages: [own] });
    await user.hover(article('o2'));
    await user.click(within(article('o2')).getByRole('button', { name: 'Edit' }));
    await waitFor(() => expect(box()).toHaveFocus());
    expect(box()).toHaveTextContent('Bring tea');
    await user.keyboard('{Escape}');
    expect(container.querySelector('.ui-chat__banner')).toBeNull();
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('UIC-CHAT-3.3 recalls earlier prompts in an assistant chat', async () => {
    const { user } = renderChat({
      participants: assistantPeople,
      history: [{ text: 'Plan a trip', tokens: [] }],
    });
    await user.click(box());
    await user.keyboard('{ArrowUp}');
    expect(box()).toHaveTextContent('Plan a trip');
  });

  it('UIC-CHAT-3.4 lists the queue, edits a queued message in the composer and removes one', async () => {
    const onQueueChange = vi.fn();
    const queue = [
      { id: 'q1', text: 'And lunch?' },
      { id: 'q2', text: 'And dinner?' },
    ];
    const { user, container } = renderChat({
      participants: assistantPeople,
      isPending: true,
      onStop: () => undefined,
      queue,
      onQueueChange,
    });
    const list = screen.getByRole('list', { name: '2 queued messages' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['And lunch?', 'And dinner?']);
    await user.click(screen.getByRole('button', { name: 'Actions for queued message 1' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit queued message 1' }));
    expect(container.querySelector('.ui-chat__queue-item')).toHaveAttribute('data-editing', 'true');
    expect(container.querySelector('.ui-chat__banner')).toHaveTextContent(
      'Editing a queued message',
    );
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard(' Soup{Enter}');
    expect(onQueueChange).toHaveBeenLastCalledWith(
      [{ ...queue[0], text: 'And lunch? Soup', tokens: [] }, queue[1]],
      { type: 'edit', id: 'q1', text: 'And lunch? Soup', tokens: [], attachments: [] },
    );
    await user.click(screen.getByRole('button', { name: 'Remove queued message 2' }));
    expect(onQueueChange).toHaveBeenLastCalledWith([queue[0]], { type: 'remove', id: 'q2' });
  });

  it('UIC-CHAT-3.4 ends the edit of a queued message that leaves the queue and sends as usual', async () => {
    const onQueueChange = vi.fn();
    const queue = [{ id: 'q1', text: 'And lunch?' }];
    const { user, container, onSend, rerenderWith } = renderChat({
      participants: assistantPeople,
      isPending: true,
      onStop: () => undefined,
      queue,
      onQueueChange,
    });
    await user.click(screen.getByRole('button', { name: 'Actions for queued message 1' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit queued message 1' }));
    expect(container.querySelector('.ui-chat__banner')).toHaveTextContent(
      'Editing a queued message',
    );
    rerenderWith({ participants: assistantPeople, queue: [], onQueueChange });
    await waitFor(() => expect(container.querySelector('.ui-chat__banner')).toBeNull());
    await user.click(box());
    await user.keyboard('And tea?{Enter}');
    expect(onSend).toHaveBeenCalledWith({ text: 'And tea?', tokens: [] });
    expect(onQueueChange).not.toHaveBeenCalled();
  });

  it('UIC-CHAT-3.4 ends the edit as soon as the edited queued message is removed', async () => {
    // A host that applies the new queue later, as after a round trip, still clears the banner at once.
    const onQueueChange = vi.fn();
    const queue = [{ id: 'q1', text: 'And lunch?' }];
    const { user, container, onSend } = renderChat({
      participants: assistantPeople,
      isPending: true,
      queue,
      onQueueChange,
    });
    await user.click(screen.getByRole('button', { name: 'Actions for queued message 1' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit queued message 1' }));
    expect(container.querySelector('.ui-chat__banner')).toHaveTextContent(
      'Editing a queued message',
    );
    await user.click(screen.getByRole('button', { name: 'Remove queued message 1' }));
    expect(onQueueChange).toHaveBeenLastCalledWith([], { type: 'remove', id: 'q1' });
    expect(container.querySelector('.ui-chat__banner')).toBeNull();
    expect(container.querySelector('.ui-chat__queue-item')).not.toHaveAttribute('data-editing');
    await user.click(box());
    await user.keyboard('And tea?{Enter}');
    expect(onSend).toHaveBeenCalledWith({ text: 'And tea?', tokens: [] });
    expect(onQueueChange).toHaveBeenCalledTimes(1);
  });

  it('UIC-CHAT-3.4 steers with a queued message, except the one the composer edits', async () => {
    const user = userEvent.setup();
    const onSteer = vi.fn();
    function SteerHost() {
      const [queue, setQueue] = useState<readonly ChatQueuedMessage[]>([
        { id: 'q1', text: 'First' },
        { id: 'q2', text: 'Second' },
      ]);
      return (
        <TestChat
          participants={assistantPeople}
          onSend={() => undefined}
          isPending
          queue={queue}
          onQueueChange={setQueue}
          onSteer={(id) => {
            onSteer(id);
            setQueue((entries) => entries.filter((entry) => entry.id !== id));
          }}
        />
      );
    }
    const { container } = render(<SteerHost />);
    const steer = container.querySelectorAll('.ui-chat__queue-steer');
    expect(steer).toHaveLength(2);
    expect(steer[0]).toHaveClass('ui-button');
    await user.click(screen.getByRole('button', { name: 'Actions for queued message 2' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit queued message 2' }));
    expect(
      screen.queryByRole('button', { name: 'Steer with queued message 2' }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Steer with queued message 1' }));
    expect(onSteer).toHaveBeenCalledWith('q1');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Remove queued message 1' })).toHaveFocus(),
    );
    expect(container.querySelector('.ui-chat__banner')).toHaveTextContent(
      'Editing a queued message',
    );
  });

  it('UIC-CHAT-3.4 tells the host which queued message is edited, and steers with any of them', async () => {
    const onQueuedEditChange = vi.fn();
    const onSteer = vi.fn();
    const queue = [
      { id: 'q1', text: 'First' },
      { id: 'q2', text: 'Second' },
      { id: 'q3', text: 'Third' },
    ];
    const { user } = renderChat({
      participants: assistantPeople,
      isPending: true,
      queue,
      onQueueChange: vi.fn(),
      onSteer,
      onQueuedEditChange,
    });
    await user.click(screen.getByRole('button', { name: 'Steer with queued message 3' }));
    await user.click(screen.getByRole('button', { name: 'Steer with queued message 2' }));
    expect(onSteer.mock.calls).toEqual([['q3'], ['q2']]);
    await user.click(screen.getByRole('button', { name: 'Actions for queued message 1' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit queued message 1' }));
    expect(onQueuedEditChange).toHaveBeenLastCalledWith('q1');
    expect(
      screen.queryByRole('button', { name: 'Steer with queued message 1' }),
    ).not.toBeInTheDocument();
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(onQueuedEditChange).toHaveBeenLastCalledWith(undefined));
    await user.click(screen.getByRole('button', { name: 'Actions for queued message 2' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit queued message 2' }));
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard(' too{Enter}');
    await waitFor(() => expect(onQueuedEditChange).toHaveBeenLastCalledWith(undefined));
    expect(onQueuedEditChange.mock.calls).toEqual([['q1'], [undefined], ['q2'], [undefined]]);
  });

  it('UIC-CHAT-3.4 reports a queued edit once to an inline handler across renders', async () => {
    const reports: (string | undefined)[] = [];
    const props = {
      participants: assistantPeople,
      isPending: true,
      queue: [{ id: 'q1', text: 'First' }],
      onQueueChange: vi.fn(),
    };
    const { user, rerenderWith } = renderChat({
      ...props,
      onQueuedEditChange: (id) => reports.push(id),
    });
    await user.click(screen.getByRole('button', { name: 'Actions for queued message 1' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit queued message 1' }));
    await waitFor(() => expect(box()).toHaveFocus());
    rerenderWith({ ...props, onQueuedEditChange: (id) => reports.push(id) });
    rerenderWith({ ...props, onQueuedEditChange: (id) => reports.push(id) });
    expect(reports).toEqual(['q1']);
  });

  it('UIC-CHAT-3.4 offers no Steer without onSteer', () => {
    renderChat({
      participants: assistantPeople,
      isPending: true,
      queue: [{ id: 'q1', text: 'First' }],
      onQueueChange: vi.fn(),
    });
    expect(screen.queryByRole('button', { name: /^Steer/ })).not.toBeInTheDocument();
  });

  it('UIC-CHAT-3.4 shows a queued message’s files and keeps them when its text is saved', async () => {
    const onQueueChange = vi.fn();
    const photo = {
      id: 'f1',
      name: 'map.png',
      mediaType: 'image/png',
      url: 'https://example.com/map.png',
    };
    const queue = [
      { id: 'q1', text: 'Which way?', attachments: [photo] },
      { id: 'q2', text: '', attachments: [{ ...photo, id: 'f2', name: 'ticket.png' }] },
    ];
    const { user, container } = renderChat({
      participants: assistantPeople,
      isPending: true,
      queue,
      onQueueChange,
    });
    const lists = container.querySelectorAll('.ui-chat__queue-attachments');
    expect(lists).toHaveLength(2);
    expect(lists[0]).toHaveClass('ui-attachment-list');
    expect(lists[0]?.querySelectorAll('.ui-attachment[data-kind="image"]')).toHaveLength(1);
    expect(container.querySelectorAll('.ui-chat__queue-text')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Actions for queued message 1' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit queued message 1' }));
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard(' Left?{Enter}');
    expect(onQueueChange).toHaveBeenLastCalledWith(
      [{ ...queue[0], text: 'Which way? Left?', tokens: [] }, queue[1]],
      { type: 'edit', id: 'q1', text: 'Which way? Left?', tokens: [], attachments: [photo] },
    );
  });

  it('UIC-CHAT-3.4 keeps focus in the queue as messages are removed, then moves it to the composer', async () => {
    const user = userEvent.setup();
    render(<QueueHost />);
    await user.click(screen.getByRole('button', { name: 'Remove queued message 1' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Remove queued message 1' })).toHaveFocus(),
    );
    await user.keyboard('{Enter}');
    await waitFor(() => expect(box()).toHaveFocus());
    expect(screen.queryByRole('list', { name: /queued/ })).not.toBeInTheDocument();
  });

  it('UIC-CHAT-3.4 sends while a reply is pending when the host queues', async () => {
    const { user, onSend } = renderChat({
      participants: assistantPeople,
      isPending: true,
      onStop: () => undefined,
      queue: [],
      onQueueChange: () => undefined,
    });
    await user.click(box());
    await user.keyboard('Then dessert{Enter}');
    expect(onSend).toHaveBeenCalledWith({ text: 'Then dessert', tokens: [] });
  });

  it('UIC-CHAT-3.4 sends now with Ctrl+Enter while a reply runs, through onSendNow', async () => {
    const onSendNow = vi.fn();
    const { user, onSend } = renderChat({
      participants: assistantPeople,
      isPending: true,
      onStop: () => undefined,
      queue: [],
      onQueueChange: () => undefined,
      onSendNow,
    });
    await user.click(box());
    await user.keyboard('Skip the museum{Control>}{Enter}{/Control}');
    expect(onSendNow).toHaveBeenCalledWith({ text: 'Skip the museum', tokens: [] });
    expect(onSend).not.toHaveBeenCalled();
  });

  it('UIC-CHAT-3.4 UIC-CHAT-3.3 edits the newest queued message on Up, and recalls prompts without a queue', async () => {
    const queue = [
      { id: 'q1', text: 'And lunch?' },
      { id: 'q2', text: 'And dinner?' },
    ];
    const props = {
      participants: assistantPeople,
      history: [{ text: 'Plan a trip', tokens: [] }],
      onQueueChange: () => undefined,
    };
    const { user, container, rerenderWith } = renderChat({ ...props, isPending: true, queue });
    await user.click(box());
    await user.keyboard('{ArrowUp}');
    expect(box()).toHaveTextContent('And dinner?');
    const items = container.querySelectorAll('.ui-chat__queue-item');
    expect(items[1]).toHaveAttribute('data-editing', 'true');
    await user.keyboard('{Escape}');
    expect(box()).toHaveTextContent('');
    rerenderWith({ ...props, queue: [] });
    await user.keyboard('{ArrowUp}');
    expect(box()).toHaveTextContent('Plan a trip');
  });

  it('UIC-CHAT-3.5 sends a file with the default complete status alone, but skips uploading and failed files', async () => {
    const file = { id: 'map', name: 'Map.pdf', mediaType: 'application/pdf' };
    const { user, onSend, rerenderWith } = renderChat({
      attachments: [
        { ...file, error: 'Offline' },
        { ...file, id: 'new', status: 'uploading' },
      ],
    });
    const send = screen.getByRole('button', { name: 'Send' });
    await user.click(box());
    await user.keyboard('{Enter}');
    expect(onSend).not.toHaveBeenCalled();
    rerenderWith({ attachments: [file] });
    expect(send).toBeEnabled();
    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledExactlyOnceWith({ text: '', tokens: [] });
  });

  it('UIC-CHAT-3.5 attaches files and lists the next message’s files with Remove and Retry', async () => {
    const onAttach = vi.fn();
    const onRemoveAttachment = vi.fn();
    const onRetryAttachment = vi.fn();
    const { user, onSend } = renderChat({
      participants: assistantPeople,
      onAttach,
      onRemoveAttachment,
      onRetryAttachment,
      attachments: [
        { id: 'f1', name: 'map.pdf', mediaType: 'application/pdf', status: 'complete' },
        { id: 'f2', name: 'photo.jpg', mediaType: 'image/jpeg', status: 'error' },
      ],
    });
    expect(screen.getByRole('button', { name: 'Attach files' })).toBeVisible();
    const files = screen.getByRole('list', { name: 'Attachments' });
    await user.click(within(files).getByRole('button', { name: 'Retry' }));
    await user.click(within(files).getByRole('button', { name: 'Remove map.pdf' }));
    expect(onRetryAttachment).toHaveBeenCalledWith('f2');
    expect(onRemoveAttachment).toHaveBeenCalledWith('f1');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSend).toHaveBeenCalledWith({ text: '', tokens: [] });
  });

  it('UIC-CHAT-3.5 drops Remove and Retry from the next message’s files while the chat is disabled', async () => {
    const onRemoveAttachment = vi.fn();
    const onRetryAttachment = vi.fn();
    const attachments = [
      { id: 'f1', name: 'map.pdf', mediaType: 'application/pdf', status: 'complete' as const },
      { id: 'f2', name: 'photo.jpg', mediaType: 'image/jpeg', status: 'error' as const },
    ];
    const base = {
      participants: assistantPeople,
      onRemoveAttachment,
      onRetryAttachment,
      attachments,
    };
    const { user, rerenderWith } = renderChat({ ...base, isDisabled: true });
    const files = screen.getByRole('list', { name: 'Attachments' });
    expect(within(files).queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    expect(within(files).queryByRole('button', { name: 'Remove map.pdf' })).not.toBeInTheDocument();
    rerenderWith(base);
    await user.click(within(files).getByRole('button', { name: 'Retry' }));
    expect(onRetryAttachment).toHaveBeenCalledWith('f2');
    expect(onRemoveAttachment).not.toHaveBeenCalled();
  });

  it('UIC-CHAT-3.6 disables a model picker among the composer controls with the chat', async () => {
    const onModelChange = vi.fn();
    const models = [
      { id: 'swift', label: 'Swift', efforts: [] },
      { id: 'deep', label: 'Deep' },
    ];
    const picker = (isDisabled?: boolean) => (
      <ChatModelPicker models={models} onModelChange={onModelChange} isDisabled={isDisabled} />
    );
    const { user, container, rerenderWith } = renderChat({ composerEndControls: picker() });
    const end = htmlElement(container.querySelector('.ui-message-composer__end'));
    const controls = within(end).getAllByRole('button');
    expect(controls.map((control) => control.getAttribute('aria-label'))).toEqual([
      'Model: Swift',
      'Send',
    ]);
    await user.click(htmlElement(controls[0]));
    const menu = await screen.findByRole('menu');
    await user.click(within(menu).getByRole('menuitemradio', { name: 'Deep' }));
    expect(onModelChange).toHaveBeenCalledWith('deep');
    rerenderWith({ composerEndControls: picker(), isDisabled: true });
    expect(screen.getByRole('button', { name: /^Model:/ })).toBeDisabled();
    rerenderWith({ composerEndControls: picker(true) });
    // Disabled on its own, the picker stays focusable.
    expect(screen.getByRole('button', { name: /^Model:/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('UIC-CHAT-3.9 runs a + menu among the composer controls on the chat composer, disabled with it', async () => {
    const onSelectedChange = vi.fn();
    const menuButton = (
      <MessageComposerMenuButton
        sections={[
          {
            id: 'add',
            title: 'Add',
            items: [
              {
                id: 'goal',
                label: 'Insert a goal prompt',
                onAction: (composer) => composer.insertText('Goal: a calm weekend'),
              },
              { id: 'plan', label: 'Plan mode', isSelected: false, onSelectedChange },
            ],
          },
        ]}
      />
    );
    const { user, onSend, rerenderWith } = renderChat({ composerStartControls: menuButton });
    await user.click(screen.getByRole('button', { name: 'Add and more' }));
    const menu = await screen.findByRole('menu', { name: 'Add and more' });
    await user.click(within(menu).getByRole('menuitemcheckbox', { name: 'Plan mode' }));
    expect(onSelectedChange).toHaveBeenCalledWith(true);
    await user.click(within(menu).getByRole('menuitem', { name: 'Insert a goal prompt' }));
    await waitFor(() => expect(box()).toHaveFocus());
    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledWith({ text: 'Goal: a calm weekend', tokens: [] });
    rerenderWith({ composerStartControls: menuButton, isDisabled: true });
    expect(screen.getByRole('button', { name: 'Add and more' })).toBeDisabled();
  });
});
