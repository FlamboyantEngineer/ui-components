import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { expectHooksMatchSpec } from '../../../test/hooks.js';
import type { ChatConversation } from './chat-list.js';
import { ChatListButton } from './chat-list-button.js';

const conversations: ChatConversation[] = [
  { id: 'garden', title: 'Planning a vegetable garden' },
  { id: 'bread', title: 'Sourdough starter schedule' },
  { id: 'bikes', title: 'Comparing bike tyre widths' },
];

function Switcher({ showSearch = false }: { showSearch?: boolean }) {
  const [selectedKey, setSelectedKey] = useState<string | null>('bread');
  const [started, setStarted] = useState(0);
  const title = conversations.find((item) => item.id === selectedKey)?.title ?? 'New chat';
  return (
    <>
      <ChatListButton
        label="Chats"
        heading="Recents"
        conversations={conversations}
        selectedKey={selectedKey}
        onSelectionChange={setSelectedKey}
        onNew={() => {
          setSelectedKey(null);
          setStarted((count) => count + 1);
        }}
        showSearch={showSearch}
        className="host"
        data-host-switcher="header"
      />
      <output>{`${title} (${started} started)`}</output>
    </>
  );
}

const button = () => screen.getByRole('button', { name: 'Chats', hidden: true });
const panel = () => screen.getByRole('dialog', { name: 'Conversations' });

describe('ChatListButton', () => {
  it('UIC-CHAT-16.14 opens the list from a button, with its hooks', async () => {
    const user = userEvent.setup();
    render(<Switcher />);
    expect(button()).toHaveClass('ui-chat-list-button', 'ui-button', 'host');
    expect(button()).toHaveAttribute('aria-expanded', 'false');
    expect(button()).not.toHaveAttribute('data-open');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await user.click(button());
    expect(button()).toHaveAttribute('aria-expanded', 'true');
    expect(button()).toHaveAttribute('data-open', 'true');
    const list = within(panel()).getByRole('grid', { name: 'Recents' });
    expect(within(list).getAllByRole('row')).toHaveLength(3);
    expect(panel().closest('.ui-chat-list-button__popover')).toHaveClass('ui-popover');
    expectHooksMatchSpec(document.body, 'CHAT', {
      slots: [
        'ui-chat-list-button__caret',
        'ui-chat-list-button__popover',
        'ui-chat-list-button__panel',
      ],
      callerAttributes: ['data-host-switcher'],
    });
  });

  it('UIC-CHAT-16.13 UIC-CHAT-16.14 moves focus to the selected row, and back to the button on Escape', async () => {
    const user = userEvent.setup();
    render(<Switcher />);
    await user.click(button());
    await waitFor(() =>
      expect(screen.getByRole('row', { name: /Sourdough starter schedule/ })).toHaveFocus(),
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(button()).toHaveFocus());
  });

  it('UIC-CHAT-16.13 moves focus to the search field when it shows', async () => {
    const user = userEvent.setup();
    render(<Switcher showSearch />);
    await user.click(button());
    await waitFor(() =>
      expect(screen.getByRole('searchbox', { name: 'Search conversations' })).toHaveFocus(),
    );
  });

  it('UIC-CHAT-16.14 closes when a conversation opens, by press or by key', async () => {
    const user = userEvent.setup();
    render(<Switcher />);
    await user.click(button());
    await user.click(screen.getByRole('row', { name: /Comparing bike tyre widths/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent('Comparing bike tyre widths (0 started)');
    await user.click(button());
    await waitFor(() =>
      expect(screen.getByRole('row', { name: /Comparing bike tyre widths/ })).toHaveFocus(),
    );
    await user.keyboard('{ArrowUp}{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent('Sourdough starter schedule (0 started)');
  });

  it('UIC-CHAT-16.14 closes when the open conversation is pressed again', async () => {
    const user = userEvent.setup();
    render(<Switcher />);
    await user.click(button());
    await user.click(screen.getByRole('row', { name: /Sourdough starter schedule/ }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await user.click(button());
    await waitFor(() =>
      expect(screen.getByRole('row', { name: /Sourdough starter schedule/ })).toHaveFocus(),
    );
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('UIC-CHAT-16.14 closes when New chat is pressed', async () => {
    const user = userEvent.setup();
    render(<Switcher />);
    await user.click(button());
    await user.click(within(panel()).getByRole('button', { name: 'New chat' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('status')).toHaveTextContent('New chat (1 started)');
  });

  it('UIC-CHAT-16.14 shows only the history glyph when icon-only, named by its label', () => {
    render(<ChatListButton label="Chat history" iconOnly conversations={conversations} />);
    const trigger = screen.getByRole('button', { name: 'Chat history' });
    expect(trigger).toHaveClass('ui-chat-list-button');
    expect(trigger).toHaveAttribute('data-variant', 'ghost');
    expect(trigger.querySelector('.ui-chat-list-button__caret')).toBeNull();
  });
});
