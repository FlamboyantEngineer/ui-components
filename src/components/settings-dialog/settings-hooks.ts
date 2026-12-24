import { createHooks } from '../../core/hooks.js';

export const settingsViewHooks = createHooks('settings-view', [
  'layout',
  'search',
  'nav',
  'tree',
  'page',
  'page-header',
  'back',
  'page-title',
  'page-description',
  'page-error',
  'page-body',
  'results',
  'empty',
]);

export const settingsDialogHooks = createHooks('settings-dialog');
