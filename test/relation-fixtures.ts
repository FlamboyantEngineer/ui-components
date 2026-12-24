import type { RelationDirection } from '../src/components/relation-columns/relation-columns-model.js';

/** What each item leads to and comes from, from a goal to its test. */
export const relationLinks = new Map<string, Partial<Record<RelationDirection, string[]>>>([
  ['goal', { downstream: ['need'] }],
  ['need', { upstream: ['goal'], downstream: ['spec', 'plan'] }],
  ['spec', { upstream: ['need'], downstream: ['test'] }],
  ['plan', { upstream: ['need'] }],
  ['test', { upstream: ['spec'] }],
]);
