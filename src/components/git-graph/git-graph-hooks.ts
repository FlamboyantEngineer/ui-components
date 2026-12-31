import { createHooks } from '../../core/hooks.js';

/** The hooks of the graph, shared by its modules. */
export const gitGraphHooks = createHooks('git-graph', [
  'toolbar',
  'repository',
  'branch',
  'refresh',
  'spinner',
  'status',
  'retry',
  'list',
  'row',
  'commit',
  'graph',
  'line',
  'node',
  'message',
  'author',
  'refs',
  'ref',
  'ref-icon',
  'ref-name',
]);

/** The hooks of a commit's hover card. */
export const gitGraphCardHooks = createHooks('git-graph-card', [
  'summary',
  'avatar',
  'headline',
  'date',
  'subject',
  'body',
  'contributors',
  'contributors-title',
  'contributor',
  'contributor-avatar',
  'contributor-name',
  'contributor-email',
  'contributor-role',
  'refs',
  'hash',
  'hash-value',
  'copy',
]);
