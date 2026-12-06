import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { article, message, people, renderChat } from '../../../test/chat-fixtures.js';
import { stubElementSize } from '../../../test/element-size.js';
import type { CustomEmoji } from '../emoji-picker/emoji-catalog.js';
import { type ChatCommandContext, toMessageCommands } from './chat-commands.js';
import { indexParticipants } from './chat-model.js';

const parrot: CustomEmoji = {
  shortcode: 'party_parrot',
  src: '/parrot.gif',
  label: 'Party parrot',
};
const reacted = message('m1', 'ana', {
  text: 'We made it!',
  reactions: [{ emoji: ':party_parrot:', participantIds: ['ben'] }],
});

describe('Chat custom emoji', () => {
  it('UIC-CHAT-2.3 draws a custom emoji reaction as its image, named by its label', () => {
    renderChat({ messages: [reacted], customEmoji: [parrot] });
    const chip = within(article('m1')).getByRole('button', { name: /Party parrot/ });
    expect(chip.querySelector('img')).toHaveAttribute('src', '/parrot.gif');
    expect(chip).not.toHaveTextContent(':party_parrot:');
  });

  it('UIC-CHAT-2.3 hands the emoji options to the React command of a message', () => {
    const onRecentEmojiChange = vi.fn();
    const loadEmoji = vi.fn(async () => []);
    const context: ChatCommandContext = {
      handlers: { react: vi.fn() },
      currentUserId: 'sam',
      isAssistantChat: false,
      participants: indexParticipants(people),
      feedbackReasons: undefined,
      emoji: { customEmoji: [parrot], recentEmoji: ['🎉'], onRecentEmojiChange, loadEmoji },
    };
    expect(toMessageCommands(reacted, context)).toMatchObject({
      customEmoji: [parrot],
      recentEmoji: ['🎉'],
      onRecentEmojiChange,
      loadEmoji,
    });
  });

  it('UIC-CHAT-2.3 reacts with a custom emoji from the picker of a message', async () => {
    // The picker's grids are virtualized: a tall picker draws every emoji.
    stubElementSize(304, 4000);
    const { user, onReact } = renderChat({
      messages: [message('m1', 'ana', { text: 'We made it!' })],
      customEmoji: [parrot],
      loadEmoji: async () => [],
    });
    await user.hover(article('m1'));
    const toolbar = within(article('m1')).getByRole('toolbar');
    await user.click(within(toolbar).getByRole('button', { name: 'Add reaction' }));
    await user.type(await screen.findByRole('searchbox'), 'parrot');
    await user.click(await screen.findByRole('row', { name: 'Party parrot' }));
    expect(onReact).toHaveBeenCalledWith('m1', ':party_parrot:', true);
  });
});
