'use client';

import { memo } from 'react';
import { PlusGlyph } from '../../core/glyphs.js';
import { useText } from '../../core/provider.js';
import { queryStrings } from '../../core/strings/index.js';
import { isOneOf } from '../../utils/is-one-of.js';
import { Button } from '../button/button.js';
import { SegmentedChoice } from '../segmented-choice/segmented-choice.js';
import { ConditionActions, ConditionMenuTarget } from './condition-actions.js';
import { conditionBuilderHooks as hooks, useConditionBuilder } from './condition-context.js';
import { ConditionRuleRow } from './condition-rule.js';
import type { ConditionCombinator, ConditionGroup } from './condition-tree.js';

const combinators: readonly ConditionCombinator[] = ['and', 'or'];

interface ConditionGroupViewProps {
  group: ConditionGroup;
  /** 1 for the root group. */
  depth: number;
  /** Its position among its siblings; absent for the root group. */
  index?: number | undefined;
  /** How many siblings it has, itself included. */
  count?: number | undefined;
}

/** A group's buttons that add a rule and, above the depth limit, a nested group. */
function GroupActions({ groupId, depth }: { groupId: string; depth: number }) {
  const strings = useText(queryStrings);
  const { maxDepth, actions, elementId, isLocked } = useConditionBuilder();
  return (
    <div {...hooks.slot('group-actions')}>
      <Button
        id={elementId(groupId, 'add')}
        variant="ghost"
        size="sm"
        startIcon={PlusGlyph}
        isDisabled={isLocked}
        className={hooks.slotClass('add-rule')}
        onPress={() => actions.addRule(groupId)}
      >
        {strings.addRule}
      </Button>
      {depth < maxDepth ? (
        <Button
          variant="ghost"
          size="sm"
          startIcon={PlusGlyph}
          isDisabled={isLocked}
          className={hooks.slotClass('add-group')}
          onPress={() => actions.addGroup(groupId)}
        >
          {strings.addGroup}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * A group: the choice between matching all and any of its rules, its menu (except at the root), its
 * rules and nested groups in order, and buttons that add a rule and, above the depth limit, a group.
 */
export const ConditionGroupView = /* @__PURE__ */ memo(function ConditionGroupView({
  group,
  depth,
  index,
  count,
}: ConditionGroupViewProps) {
  const strings = useText(queryStrings);
  const { actions, elementId, showActionButtons } = useConditionBuilder();
  const isRoot = index === undefined;
  const size = group.rules.length;
  const view = (
    <div
      {...hooks.slot('group', { depth, combinator: group.combinator })}
      id={elementId(group.id)}
      role={isRoot ? undefined : 'group'}
      aria-label={isRoot ? undefined : strings.conditionGroup}
    >
      <div {...hooks.slot('group-header')}>
        <SegmentedChoice
          aria-label={strings.conditionCombinator}
          size="sm"
          className={hooks.slotClass('combinator')}
          options={[
            { id: 'and', label: strings.combinatorAnd },
            { id: 'or', label: strings.combinatorOr },
          ]}
          value={group.combinator}
          onChange={(combinator) => {
            if (isOneOf(combinators, combinator)) actions.update({ ...group, combinator });
          }}
        />
        {isRoot || !showActionButtons ? null : (
          <ConditionActions id={group.id} index={index} count={count ?? 1} />
        )}
      </div>
      {size > 0 ? (
        <ul {...hooks.slot('rules')}>
          {group.rules.map((node, at) => (
            <li key={node.id} {...hooks.slot('item')}>
              {node.type === 'group' ? (
                <ConditionGroupView group={node} depth={depth + 1} index={at} count={size} />
              ) : (
                <ConditionRuleRow rule={node} index={at} count={size} />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p {...hooks.slot('empty')}>{strings.noRules}</p>
      )}
      <GroupActions groupId={group.id} depth={depth} />
    </div>
  );
  return isRoot ? (
    view
  ) : (
    <ConditionMenuTarget id={group.id} index={index} count={count ?? 1}>
      {view}
    </ConditionMenuTarget>
  );
});
