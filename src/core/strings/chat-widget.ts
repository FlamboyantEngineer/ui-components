import { english } from '../locales/en/chat-widget.js';
import { defineStrings } from '../message-format.js';

/** The unit a history menu's age counts in; `now` reads under a minute. */
export type ChatHistoryAgeUnit = 'now' | 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';

/** Strings of the `Chat` widget: its search, the reply and edit banners, the queue and sending. */
export interface ChatWidgetStrings {
  /** Names the button that opens the search within a conversation, and its find box. */
  chatSearch: string;
  /** Names the header button that opens the host's AI settings. */
  chatSettings: string;
  /** Describes the built-in `/settings` command, which opens the same AI settings. */
  chatSettingsCommand: string;
  /** Names the header button that opens the host's list of earlier conversations. */
  chatHistory: string;
  /** Names and hints the search field of the header's history menu. */
  chatHistorySearch: string;
  /** How long ago a conversation in the history menu was active, in whole units: `now`, `3m`, `22h`, `4d`, `4w`, `1mo`, `1y`. */
  chatHistoryAge: (unit: ChatHistoryAgeUnit, count: number) => string;
  /** Names the header button that starts a new conversation. */
  chatNew: string;
  /** Leads the banner above the composer while the reader writes a reply. */
  chatReplyingTo: string;
  /** Names the button that stops replying. */
  chatCancelReply: string;
  /** The banner above the composer while the reader edits one of their messages. */
  chatEditingMessage: string;
  /** The banner above the composer while the reader edits a queued message. */
  chatEditingQueued: string;
  /** Counts the messages waiting for the running reply to end. */
  chatQueuedMessages: (count: number) => string;
  /** Names the button that sends the queued message at `position` (1-based) into the conversation now. */
  chatSteerQueued: (position: number) => string;
  /** Visible action label on a queued instruction's immediate send button. */
  chatSteer: string;
  /** Names the busy indicator of a queued message's Steer button while the message waits to steer. */
  chatSteerWaiting: string;
  /** Names the button that edits the queued message at `position` (1-based). */
  chatEditQueued: (position: number) => string;
  /** Names a queued instruction's reorder handle. */
  chatReorderQueued: (position: number) => string;
  /** Names the menu of a queued instruction. */
  chatQueueActions: (position: number) => string;
  /** Names the button that removes the queued message at `position` (1-based). */
  chatRemoveQueued: (position: number) => string;
  /** The line above the composer while the host takes time to accept what the reader did. */
  chatProgress: (action: 'send' | 'queue' | 'steer' | 'save' | 'remove') => string;
  /** Heads the chat's commands in the composer's "+" menu. */
  chatCommands: string;
  /** Heads the reader's sending options in the composer's "+" menu. */
  chatSendOptions: string;
  /** Names the option that sends a message written during a reply at once instead of queuing it. */
  chatSteerWhilePending: string;
  /** Explains the option that steers during a reply. */
  chatSteerWhilePendingNote: string;
  /** Names the option that sends with Ctrl+Enter (Command+Enter on macOS), its chord after it. */
  chatSendWith: string;
  /** The effective submit chord and its action, shown in an empty composer's hint. */
  chatComposerHint: (action: 'send' | 'queue' | 'steer' | 'save', shortcut: string) => string;
}

/** The module's text, with the message values each text function reads its arguments as. */
export const chatWidgetStrings = defineStrings<ChatWidgetStrings>(english, {
  chatHistoryAge: (unit, count) => ({ unit, count }),
  chatQueuedMessages: (count) => ({ count }),
  chatSteerQueued: (position) => ({ position }),
  chatEditQueued: (position) => ({ position }),
  chatReorderQueued: (position) => ({ position }),
  chatQueueActions: (position) => ({ position }),
  chatRemoveQueued: (position) => ({ position }),
  chatProgress: (action) => ({ action }),
  chatComposerHint: (action, shortcut) => ({ action, shortcut }),
});
