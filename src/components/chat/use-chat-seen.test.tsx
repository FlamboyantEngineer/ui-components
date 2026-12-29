import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Activity } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getNow, message, people } from '../../../test/chat-fixtures.js';
import {
  installTranscriptLayout,
  uninstallTranscriptLayout,
} from '../../../test/transcript-layout-fixtures.js';
import { Chat } from './chat.js';
import type { ChatMessageData } from './chat-conversation.js';
import type { ChatPart } from './chat-part.js';
import type { ChatSeen, ChatUnseenItem } from './chat-seen.js';
import { useChatSeen } from './use-chat-seen.js';

beforeEach(() => {
  installTranscriptLayout({ viewportHeight: 200, messageHeight: 50 });
});

afterEach(() => {
  uninstallTranscriptLayout();
});

const history = [message('m1', 'ana'), message('m2', 'sam'), message('m3', 'ben')];
const tool = (id: string): ChatPart => ({
  type: 'tool-call',
  id,
  name: 'search',
  status: 'running',
});

/** Ben's message with the given parts. */
const fromBen = (id: string, parts: ChatPart[]): ChatMessageData => ({
  id,
  authorId: 'ben',
  createdAt: '2026-04-20T10:20:00',
  parts,
});

interface HostProps {
  messages: readonly ChatMessageData[];
  isShown?: boolean;
  defaultSeen?: ChatSeen | null;
  onUnseen?: (items: readonly ChatUnseenItem[]) => void;
  onStore?: (seen: ChatSeen) => void;
}

/** A host that shows a chat in a tab it can hide, with the tab's counts beside it. */
function Host({ messages, isShown = true, defaultSeen, onUnseen, onStore }: HostProps) {
  const seen = useChatSeen({
    messages,
    currentUserId: 'sam',
    defaultSeen,
    onUnseen,
    onSeenChange: onStore,
  });
  return (
    <>
      <output aria-label="Unseen">
        {seen.count.messages} messages, {seen.count.toolCalls} tool calls
      </output>
      <button type="button" onClick={seen.markAllSeen}>
        Mark all as read
      </button>
      <Activity mode={isShown ? 'visible' : 'hidden'}>
        <Chat
          messages={messages}
          participants={people}
          currentUserId="sam"
          getNow={getNow}
          seen={seen.seen}
          onSeenChange={seen.onSeenChange}
        />
      </Activity>
    </>
  );
}

const counts = () => screen.getByRole('status', { name: 'Unseen' });

describe('Chat seen tracking', () => {
  it('UIC-CHAT-46.3 counts what arrives while the chat is hidden, until it shows again', () => {
    const onStore = vi.fn();
    const { rerender } = render(<Host messages={history} onStore={onStore} />);
    expect(counts()).toHaveTextContent('0 messages, 0 tool calls');
    rerender(<Host messages={history} isShown={false} onStore={onStore} />);
    const arrived = [...history, fromBen('m4', [tool('t1'), { type: 'text', text: 'Found it' }])];
    rerender(<Host messages={arrived} isShown={false} onStore={onStore} />);
    expect(counts()).toHaveTextContent('1 messages, 1 tool calls');
    rerender(<Host messages={arrived} onStore={onStore} />);
    expect(counts()).toHaveTextContent('0 messages, 0 tool calls');
    expect(onStore).toHaveBeenLastCalledWith(
      expect.objectContaining({ messageId: 'm4', toolCalls: 1 }),
    );
  });

  it('UIC-CHAT-46.3 keeps a message seen as it fills in while the chat shows', () => {
    const started = [...history, fromBen('m4', [{ type: 'text', text: '' }])];
    const { rerender } = render(<Host messages={started} />);
    rerender(<Host messages={[...history, fromBen('m4', [tool('t1')])]} />);
    rerender(<Host messages={[...history, fromBen('m4', [tool('t1'), tool('t2')])]} />);
    expect(counts()).toHaveTextContent('0 messages, 0 tool calls');
  });

  it('UIC-CHAT-46.4 reports each new unseen item once for a notification', () => {
    const onUnseen = vi.fn();
    const { rerender } = render(<Host messages={history} isShown={false} onUnseen={onUnseen} />);
    expect(onUnseen).not.toHaveBeenCalled();
    const first = [...history, fromBen('m4', [tool('t1')])];
    rerender(<Host messages={first} isShown={false} onUnseen={onUnseen} />);
    rerender(
      <Host messages={[...first, message('m5', 'ana')]} isShown={false} onUnseen={onUnseen} />,
    );
    expect(onUnseen.mock.calls).toEqual([
      [[{ kind: 'tool-call', messageId: 'm4', toolCallId: 't1', authorId: 'ben' }]],
      [[{ kind: 'message', messageId: 'm5', authorId: 'ana' }]],
    ]);
  });

  it('UIC-CHAT-46.4 reports nothing for what arrives in a shown chat', () => {
    const onUnseen = vi.fn();
    const { rerender } = render(<Host messages={history} onUnseen={onUnseen} />);
    rerender(<Host messages={[...history, message('m4', 'ana')]} onUnseen={onUnseen} />);
    expect(counts()).toHaveTextContent('0 messages, 0 tool calls');
    expect(onUnseen).not.toHaveBeenCalled();
  });

  it('UIC-CHAT-46.4 starts from a stored position or from nothing, and marks all seen', async () => {
    const user = userEvent.setup();
    const stored = {
      messageId: 'm1',
      createdAt: history[0]?.createdAt ?? '',
      hasContent: true,
      toolCalls: 0,
    };
    const { unmount } = render(<Host messages={history} isShown={false} defaultSeen={stored} />);
    expect(counts()).toHaveTextContent('1 messages, 0 tool calls');
    unmount();
    render(<Host messages={history} isShown={false} defaultSeen={null} />);
    expect(counts()).toHaveTextContent('2 messages, 0 tool calls');
    await user.click(screen.getByRole('button', { name: 'Mark all as read' }));
    expect(counts()).toHaveTextContent('0 messages, 0 tool calls');
  });
});
