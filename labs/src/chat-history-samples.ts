// The recent conversations the Chat lab's assistant presets list in their history menu: a look reply
// first, then short trip planning chats reaching back about three months from when the lab opened.

import { useCallback, useState } from 'react';
import type { ChatConversation, ChatMessageData } from '../../src/components/chat/index.js';
import { lookReply } from './chat-look-samples.js';
import { plannerId, readerId, textMessage } from './chat-samples.js';

/** One earlier chat: its title, how long ago it ended and the planner's answer. */
interface PastChat {
  title: string;
  hoursAgo: number;
  reply: string;
}

const pastChats: readonly PastChat[] = [
  {
    title: 'Plan a weekend in Lisbon',
    hoursAgo: 22,
    reply: 'Start at the castle on Saturday morning and take the ferry on Sunday.',
  },
  {
    title: 'Find a café near the station',
    hoursAgo: 4 * 24 + 1,
    reply: 'The garden café is a short walk from the main entrance.',
  },
  {
    title: 'Compare train and ferry schedules for the return journey on Sunday',
    hoursAgo: 4 * 24 + 2,
    reply: 'The train runs every hour. The last ferry leaves at six.',
  },
  {
    title: 'Pack for a day on the coast',
    hoursAgo: 10 * 24,
    reply: 'Bring a light jacket and walking shoes.',
  },
  {
    title: 'Estimate the weekend budget',
    hoursAgo: 28 * 24,
    reply: 'Allow about €240 per person for two nights.',
  },
  {
    title: 'Check museum opening hours',
    hoursAgo: 28 * 24 + 1,
    reply: 'The galleries open at ten and close at six.',
  },
  {
    title: 'Sketch a walking route',
    hoursAgo: 32 * 24,
    reply: 'Follow the river from the pier to the market.',
  },
  {
    title: 'Choose a picnic spot',
    hoursAgo: 39 * 24,
    reply: 'The orchard has shaded tables by the pond.',
  },
  {
    title: 'Reserve a table for four',
    hoursAgo: 65 * 24,
    reply: 'Would you prefer the terrace or a table inside?',
  },
  {
    title: 'Find a quiet beach',
    hoursAgo: 98 * 24,
    reply: 'Try the cove just past the lighthouse.',
  },
];

const minuteMs = 60 * 1000;
const hourMs = 60 * minuteMs;

/** The look reply moved so that it ended five minutes before `now`. */
function recentLookReply(now: number): readonly ChatMessageData[] {
  const last = new Date(lookReply.at(-1)?.createdAt ?? now).getTime();
  const shift = now - 5 * minuteMs - last;
  return lookReply.map((message) => ({
    ...message,
    createdAt: new Date(new Date(message.createdAt).getTime() + shift).toISOString(),
  }));
}

/** A conversation of the menu and the messages it opens with. */
export interface LabRecentChat {
  conversation: ChatConversation;
  messages: readonly ChatMessageData[];
}

/** The recent chats, ids led by `prefix`, timed back from `now`. */
function createRecentChats(prefix: string, now: number): LabRecentChat[] {
  const messages = recentLookReply(now);
  const first: LabRecentChat = {
    conversation: {
      id: `${prefix}-0`,
      title: 'Add a dark mode toggle',
      time: messages.at(-1)?.createdAt,
    },
    messages,
  };
  return [
    first,
    ...pastChats.map(({ title, hoursAgo, reply }, index): LabRecentChat => {
      const id = `${prefix}-${index + 1}`;
      const time = new Date(now - hoursAgo * hourMs).toISOString();
      return {
        conversation: { id, title, time },
        messages: [
          textMessage({ id: `${id}-ask`, authorId: readerId, time, text: title }),
          textMessage({ id: `${id}-answer`, authorId: plannerId, time, text: reply }),
        ],
      };
    }),
  ];
}

/**
 * The menu's conversations and the open one, each keeping its messages while another is open: the
 * rows' times follow each conversation's last message.
 */
export function useRecentChats(prefix: string) {
  const [chats, setChats] = useState(() => createRecentChats(prefix, Date.now()));
  const [openId, setOpenId] = useState(() => `${prefix}-0`);
  const open = chats.find((chat) => chat.conversation.id === openId);
  const saveMessages = useCallback(
    (id: string, messages: readonly ChatMessageData[]) =>
      setChats((list) =>
        list.map((chat) =>
          chat.conversation.id === id && chat.messages !== messages
            ? {
                messages,
                conversation: { ...chat.conversation, time: messages.at(-1)?.createdAt },
              }
            : chat,
        ),
      ),
    [],
  );
  return {
    historyMenu: chats.map((chat) => chat.conversation),
    open,
    onHistorySelect: setOpenId,
    saveMessages,
  };
}
