import { createHooks } from '../../core/hooks.js';

/** The comment composer's hooks, its images' parts included (specs/COMMENT-COMPOSER.md). */
export const commentComposerHooks = createHooks('comment-composer', [
  'field',
  'actions',
  'add-image',
  'cancel',
  'submit',
  'error',
  'image',
  'image-picture',
  'image-missing',
  'image-progress',
  'image-error',
  'image-menu',
  'image-description',
]);
