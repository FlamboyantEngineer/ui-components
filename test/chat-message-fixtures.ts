// Sample emoji for the reactions to a chat message.

import type { ChatMessageActionsProps } from '../src/components/chat/chat-message-actions.js';

type EmojiList = Awaited<ReturnType<NonNullable<ChatMessageActionsProps['loadEmoji']>>>;

export const emojiList: EmojiList = [
  {
    unicode: '🎉',
    hexcode: '1F389',
    label: 'party popper',
    category: 'smileys',
    shortcodes: ['tada'],
    keywords: [],
  },
];
