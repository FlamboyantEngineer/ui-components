// Shared fixtures for the chat widget's unit tests: people, messages, and a chat that records the
// callbacks it receives.
import { render, screen, waitFor, within } from '@testing-library/react';
import { type UserEvent, userEvent } from '@testing-library/user-event';
import { expect, vi } from 'vitest';
import { Chat, type ChatProps } from '../src/components/chat/chat.js';
import type { ChatComposerOptions } from '../src/components/chat/chat-composer.js';
import type {
  ChatMessageData,
  ChatPart,
  ChatParticipant,
} from '../src/components/chat/chat-parts.js';
import { htmlElement } from './elements.js';

export const reader: ChatParticipant = { id: 'sam', name: 'Sam Reed', kind: 'person' };
export const ana: ChatParticipant = {
  id: 'ana',
  name: 'Ana Lopez',
  kind: 'person',
  status: 'active',
  statusLabel: 'Active',
};
export const ben: ChatParticipant = { id: 'ben', name: 'Ben Carter', kind: 'person' };
export const helper: ChatParticipant = { id: 'helper', name: 'Trip helper', kind: 'assistant' };

export const people = [reader, ana, ben];
export const assistantPeople = [reader, helper];

export const getNow = () => new Date('2026-04-20T10:30:00');

/** A message by `authorId` with one text part, written on 20 April unless `createdAt` says. */
export function message(
  id: string,
  authorId: string | undefined,
  fields: Partial<ChatMessageData> & { text?: string } = {},
): ChatMessageData {
  const { text = `Text of ${id}`, ...rest } = fields;
  const parts: ChatPart[] = [{ type: 'text', text }];
  return { id, authorId, createdAt: '2026-04-20T10:00:00', parts, ...rest };
}

export const conversation: ChatMessageData[] = [
  message('m1', 'ana', { text: 'Are we still on for Saturday?', createdAt: '2026-04-19T18:00:00' }),
  message('m2', 'sam', { text: 'Yes, 9 at the gate.', delivery: 'read' }),
  message('m3', 'ben', { text: 'I will bring **snacks**.', createdAt: '2026-04-20T10:10:00' }),
];

/** Test overrides apply to the selected chat and its composer independently. */
export type TestChatProps = Partial<ChatProps> & ChatComposerOptions;

/** A chat between the fixture's people about the fixture's conversation, unless props say. */
export function TestChat(props: TestChatProps) {
  return (
    <Chat
      messages={conversation}
      participants={people}
      currentUserId="sam"
      getNow={getNow}
      {...props}
      composer={props.composer ?? (props.onSend ? { ...props, onSend: props.onSend } : undefined)}
    />
  );
}

/**
 * Renders a chat (between people unless the props say), recording each callback; `rerenderWith`
 * renders it again with other props and the same callbacks.
 */
export function renderChat(props: TestChatProps = {}) {
  const user = userEvent.setup();
  const callbacks = {
    onSend: vi.fn(),
    onEdit: vi.fn(),
    onReact: vi.fn(),
    onDelete: vi.fn(),
    onCopy: vi.fn(),
    onRetry: vi.fn(),
  };
  const view = render(<TestChat allowsReply {...callbacks} {...props} />);
  const rerenderWith = (next: TestChatProps) =>
    view.rerender(<TestChat allowsReply {...callbacks} {...next} />);
  return { ...view, user, rerenderWith, ...callbacks };
}

/** The message article with logical identity `id` in a single fixture conversation. */
export const article = (id: string) =>
  htmlElement(
    [...document.querySelectorAll<HTMLElement>('.ui-chat-message')].find(
      (element) => element.getAttribute('data-message-id') === id || element.id === id,
    ),
  );

/** The composer's text box. */
export const box = () => screen.getByRole('textbox', { name: 'Message' });

/** Presses the action called `name` in message `id`, which shows its actions under the pointer. */
export async function pressAction(user: UserEvent, id: string, name: string) {
  await user.hover(article(id));
  await user.click(within(article(id)).getByRole('button', { name }));
}

/** Starts editing the queued message at `position`, up to the composer taking focus. */
export async function editQueued(user: UserEvent, position: number) {
  await user.click(screen.getByRole('button', { name: `Actions for queued message ${position}` }));
  await user.click(screen.getByRole('menuitem', { name: `Edit queued message ${position}` }));
  await waitFor(() => expect(box()).toHaveFocus());
}
