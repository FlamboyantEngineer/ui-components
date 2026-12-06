import { act, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
  article,
  assistantPeople,
  message,
  renderChat,
  TestChat,
} from '../../../test/chat-fixtures.js';
import { deferred } from '../../../test/deferred.js';
import { htmlElement } from '../../../test/elements.js';
import { installEditorDom } from '../../../test/rich-text-fixtures.js';
import { UiProvider } from '../../core/provider.js';
import { createMemoryStorage } from '../../core/storage.js';
import type { ChatProps } from './chat.js';
import { ChatModelPicker } from './chat-model-picker.js';

installEditorDom();

const box = () => screen.getByRole('textbox', { name: 'Message' });
const banner = (container: HTMLElement) => container.querySelector('.ui-chat__banner');

const assistantChat: ChatProps['messages'] = [
  message('q1', 'sam', { text: 'Which trains run on Sunday?' }),
  message('a1', 'helper', { text: 'The 9:15 and the 11:40.' }),
];

describe('Chat sending', () => {
  it('UIC-CHAT-2.4 UIC-CHAT-2.1 quotes messages in an assistant chat, named by the provider strings', async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const { container } = render(
      <UiProvider
        messages={{ reply: 'Quote', chatReplyingTo: 'Quoting', chatCancelReply: 'Cancel quote' }}
      >
        <TestChat
          participants={assistantPeople}
          messages={assistantChat}
          onSend={onSend}
          allowsReply
        />
      </UiProvider>,
    );
    await user.hover(article('a1'));
    await user.click(within(article('a1')).getByRole('button', { name: 'Quote' }));
    expect(banner(container)).toHaveTextContent('Quoting');
    expect(box()).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(banner(container)).toBeNull();
    await user.hover(article('q1'));
    await user.click(within(article('q1')).getByRole('button', { name: 'Quote' }));
    await user.click(screen.getByRole('button', { name: 'Cancel quote' }));
    expect(banner(container)).toBeNull();
    await user.hover(article('a1'));
    await user.click(within(article('a1')).getByRole('button', { name: 'Quote' }));
    await user.keyboard('Is the later one direct?{Enter}');
    expect(onSend).toHaveBeenCalledWith({
      text: 'Is the later one direct?',
      tokens: [],
      replyTo: 'a1',
    });
    expect(banner(container)).toBeNull();
    expect(within(article('a1')).queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
  });

  it('UIC-CHAT-3.7 keeps the message and its quote when sending fails, and sends once on retry', async () => {
    const failure = new Error('Service unavailable');
    const onSendError = vi.fn();
    const onSend = vi
      .fn<NonNullable<ChatProps['onSend']>>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce(undefined);
    const { user, container } = renderChat({ onSend, onSendError });
    await user.hover(article('m1'));
    await user.click(within(article('m1')).getByRole('button', { name: 'Reply' }));
    await user.keyboard('See you there{Enter}');
    expect(onSendError).toHaveBeenCalledWith(failure);
    expect(box()).toHaveTextContent('See you there');
    expect(banner(container)).toHaveTextContent('Ana Lopez');
    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledTimes(2);
    expect(onSend).toHaveBeenLastCalledWith({ text: 'See you there', tokens: [], replyTo: 'm1' });
    expect(box()).toHaveTextContent('');
    expect(banner(container)).toBeNull();
  });

  it('UIC-CHAT-3.7 sends once while the host accepts, and settles in the conversation it came from', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    const accepted = deferred();
    const onSend = vi.fn(() => accepted.promise);
    const chat = (conversationId: string) => (
      <UiProvider storage={storage}>
        <TestChat conversationId={conversationId} onSend={onSend} allowsReply />
      </UiProvider>
    );
    const { rerender, container } = render(chat('trip'));
    await user.click(box());
    await user.keyboard('Packed{Enter}{Enter}');
    expect(onSend).toHaveBeenCalledTimes(1);
    expect(container.querySelector('.ui-chat__composer')).toHaveAttribute(
      'data-submitting',
      'true',
    );
    rerender(chat('other'));
    expect(box()).toHaveTextContent('');
    await user.click(box());
    await user.keyboard('Still deciding');
    await act(async () => accepted.resolve());
    expect(box()).toHaveTextContent('Still deciding');
    rerender(chat('trip'));
    expect(box()).toHaveTextContent('');
    rerender(chat('other'));
    expect(box()).toHaveTextContent('Still deciding');
  });

  it('UIC-CHAT-3.8 fills both ends of the composer row and forwards the composer options', async () => {
    const onSend = vi.fn();
    const { user, container, rerenderWith } = renderChat({
      participants: assistantPeople,
      messages: assistantChat,
      onSend,
      onAttach: vi.fn(),
      composerStartControls: (
        <label>
          <input type="checkbox" />
          Allow changes
        </label>
      ),
      composerEndControls: <ChatModelPicker models={[{ id: 'fast', label: 'Fast' }]} />,
      shortcuts: { send: 'Ctrl+Enter' },
      allowsEmptySubmit: true,
    });
    const start = htmlElement(container.querySelector('.ui-message-composer__start'));
    const end = htmlElement(container.querySelector('.ui-message-composer__end'));
    const checkbox = within(start).getByRole('checkbox', { name: 'Allow changes' });
    expect(within(start).queryByRole('button')).not.toBeInTheDocument();
    expect(
      within(end)
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Model: Fast', 'Send']);
    await user.click(checkbox);
    expect(checkbox).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSend).toHaveBeenLastCalledWith({ text: '', tokens: [] });
    await user.click(box());
    await user.keyboard('First line{Enter}second line');
    expect(onSend).toHaveBeenCalledTimes(1);
    await user.keyboard('{Control>}{Enter}{/Control}');
    expect(onSend).toHaveBeenLastCalledWith({ text: 'First line\nsecond line', tokens: [] });
    rerenderWith({ participants: assistantPeople, messages: assistantChat, onSend });
    expect(screen.getByRole('button', { name: 'Send' })).toHaveAttribute('aria-disabled', 'true');
  });

  it('UIC-CHAT-3.8 starts the row with the attach button and, between people, the emoji button', () => {
    const { container, rerenderWith } = renderChat({ onAttach: vi.fn() });
    const start = () => htmlElement(container.querySelector('.ui-message-composer__start'));
    const names = () =>
      within(start())
        .getAllByRole('button')
        .map((button) => button.getAttribute('aria-label'));
    expect(names()).toEqual(['Attach files', 'Insert emoji']);
    rerenderWith({ participants: assistantPeople, messages: assistantChat, onAttach: vi.fn() });
    expect(names()).toEqual(['Attach files']);
    rerenderWith({ participants: assistantPeople, messages: assistantChat });
    expect(start()).toBeEmptyDOMElement();
  });
});
