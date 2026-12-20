import { createHooks } from '../../core/hooks.js';

/** The hooks `ChatParts` and its part views share (specs/CHAT.md). */
export const chatPartsHooks = createHooks('chat-parts', [
  'text',
  'token',
  'math',
  'math-source',
  'diff',
  'diff-title',
]);
