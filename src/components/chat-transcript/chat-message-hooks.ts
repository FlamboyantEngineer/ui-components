// The hook classes of a chat message and its parts (specs/CHAT-TRANSCRIPT.md, Hooks).

import { createHooks } from '../../core/hooks.js';

export const chatMessageHooks = createHooks('chat-message', [
  'avatar',
  'body',
  'header',
  'author',
  'time',
  'quote',
  'content',
  'footer',
  'edited',
  'spoken',
  'stopped',
  'delivery',
  'delivery-icon',
  'delivery-label',
  'error',
  'retry',
  'reactions',
  'readers',
  'actions',
]);
