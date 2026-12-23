'use client';

// Keeps focus in a condition builder when the host removes the rule or group holding it
// (specs/CONDITION-BUILDER.md, UIC-CONDITION-BUILDER-3.3).

import { type RefObject, useLayoutEffect, useRef } from 'react';
import { isGone, useFocusRecovery } from '../../utils/use-focus-recovery.js';
import { findNeighbour } from '../../utils/use-removal-focus.js';
import {
  type ConditionGroup,
  type ConditionNode,
  findConditionNode,
  findParentGroup,
} from './condition-tree.js';

/** What takes the focus of a node that went: another node, or the add button of a group. */
interface StandIn {
  id: string;
  part?: 'add';
}

const listIds = (nodes: readonly ConditionNode[]) => nodes.map((node) => node.id);

/**
 * What stands in for the node `id` of `previous` in `tree`: the node itself while it is there, else
 * the sibling that took its place or the one before it, else its group's add button. A group that
 * went with it is stood in for the same way.
 */
function findStandIn(id: string, previous: ConditionGroup, tree: ConditionGroup): StandIn | null {
  if (findConditionNode(tree, id)) return { id };
  const parent = findParentGroup(id, previous);
  if (!parent) return null;
  const group = findConditionNode(tree, parent.id);
  if (group?.type !== 'group') return findStandIn(parent.id, previous, tree);
  const sibling = findNeighbour(listIds(parent.rules), id, new Set(listIds(group.rules)));
  return sibling === undefined ? { id: group.id, part: 'add' } : { id: sibling };
}

/** Hands focus from a node the host removed to what `findStandIn` finds, through `findTarget`. */
export function useNodeFocusRecovery(options: {
  rootRef: RefObject<HTMLElement | null>;
  tree: ConditionGroup;
  elementId: (id: string, part?: 'add') => string;
  findTarget: (elementId: string) => HTMLElement | null;
}) {
  const { rootRef, tree, elementId, findTarget } = options;
  const previous = useRef(tree);
  const recover = (lost: Element) => {
    const prefix = elementId('');
    const node = lost.closest(`[id^="${prefix}"]`);
    const standIn = node && findStandIn(node.id.slice(prefix.length), previous.current, tree);
    return standIn && findTarget(elementId(standIn.id, standIn.part));
  };
  useFocusRecovery(rootRef, recover, { isUnavailable: isGone });
  useLayoutEffect(() => {
    previous.current = tree;
  }, [tree]);
}
