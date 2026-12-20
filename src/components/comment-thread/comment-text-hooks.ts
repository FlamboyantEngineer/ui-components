import { createHooks } from '../../core/hooks.js';

export const commentTextHooks = createHooks('comment-text', [
  'mention',
  'images',
  'image',
  'image-picture',
  'image-button',
  'math',
  'math-source',
]);
