'use client';

import { memo, useId } from 'react';
import { useText } from '../../core/provider.js';
import { contentStrings, queryStrings, tableStrings } from '../../core/strings/index.js';
import {
  createFilterCondition,
  FilterConditionFields,
  isFilterConditionComplete,
} from '../filter-bar/filter-bar.js';
import { SelectListField } from '../select-field/select-field.js';
import { ConditionActions, ConditionMenuTarget } from './condition-actions.js';
import { conditionBuilderHooks as hooks, useConditionBuilder } from './condition-context.js';
import type { ConditionRule } from './condition-tree.js';

interface ConditionRuleRowProps {
  rule: ConditionRule;
  index: number;
  count: number;
}

/**
 * One rule: the field select, the operator and value of the field's type, the rule's menu and its
 * validation message. Choosing another field starts the rule over with that field's first operator.
 */
export const ConditionRuleRow = /* @__PURE__ */ memo(function ConditionRuleRow({
  rule,
  index,
  count,
}: ConditionRuleRowProps) {
  const strings = useText(contentStrings, queryStrings, tableStrings);
  const { fields, validate, actions, elementId, showActionButtons } = useConditionBuilder();
  const messageId = useId();
  const field = fields.find((candidate) => candidate.id === rule.field);
  // A rule whose field the host no longer lists cannot match anything the reader can see.
  const isIncomplete = field === undefined || !isFilterConditionComplete(rule, field);
  const ownMessage = field
    ? strings.conditionIncomplete
    : strings.conditionFieldUnavailable(rule.field);
  const message = validate?.(rule) ?? (isIncomplete ? ownMessage : null);
  const chooseField = (id: string) => {
    const next = fields.find((candidate) => candidate.id === id);
    if (next && next.id !== rule.field) actions.update({ ...rule, ...createFilterCondition(next) });
  };
  return (
    <ConditionMenuTarget id={rule.id} index={index} count={count}>
      <div
        {...hooks.slot('rule', { incomplete: isIncomplete, invalid: Boolean(message) })}
        id={elementId(rule.id)}
        role="group"
        aria-label={strings.conditionRule(index + 1)}
        aria-describedby={message ? messageId : undefined}
      >
        <SelectListField
          label={strings.filterField}
          labelLayout="control-only"
          className={hooks.slotClass('field')}
          options={fields.map(({ id, label }) => ({ id, label }))}
          value={rule.field}
          tracksChanges={false}
          onChange={(id) => (id === null ? undefined : chooseField(String(id)))}
        />
        {field ? (
          <FilterConditionFields
            field={field}
            condition={rule}
            onChange={(condition) => actions.update({ ...rule, ...condition })}
            labelLayout="control-only"
            // oxlint-disable-next-line typescript/unbound-method -- slotClass is a closure from createHooks, so it needs no `this`.
            slotClass={hooks.slotClass}
          />
        ) : null}
        {showActionButtons ? <ConditionActions id={rule.id} index={index} count={count} /> : null}
        {message ? (
          <p {...hooks.slot('message')} id={messageId}>
            {message}
          </p>
        ) : null}
      </div>
    </ConditionMenuTarget>
  );
});
