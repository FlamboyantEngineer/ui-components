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
  'refs',
  'ref',
  'ref-icon',
  'ref-name',
]);

/** The hooks of a commit's hover card. */
export const gitGraphCardHooks = createHooks('git-graph-card', [
  'contributors',
  'contributor',
  'contributor-avatar',
  'contributor-name',
  'contributor-role',
  'date',
  'date-icon',
  'relative-date',
  'absolute-date',
  'message',
  'subject',
  'body',
  'stats',
  'files',
  'insertions',
  'deletions',
  'refs',
  'hash',
  'hash-value',
  'copy',
  'link',
]);
