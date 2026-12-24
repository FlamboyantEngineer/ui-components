'use client';

import { type ReactNode, type Ref, useContext, useId, useLayoutEffect } from 'react';
import type { AriaLabellingProps } from '../../core/events.js';
import { createHooks, splitDataAttributes } from '../../core/hooks.js';
import type { BaseProps, Key, RefProps } from '../../core/props.js';
import {
  CheckboxGroupStateContext,
  RadioButton,
  RadioField,
  Text,
} from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { joinIds } from '../../utils/join-ids.js';
import { type ElementRender, renderElement } from '../../utils/render-element.js';
import { useMergedRefs } from '../../utils/use-merged-refs.js';
import { Checkbox } from '../checkbox/checkbox.js';
import { ChoiceContext } from './choice-group.js';

export interface ChoiceRenderState {
  isSelected: boolean;
  isDisabled: boolean;
  isReadOnly: boolean;
  isInvalid: boolean;
  isRequired: boolean;
}
export interface ChoiceProps extends RefProps<HTMLDivElement>, BaseProps, AriaLabellingProps {
  /** Value chosen by this item, as a picker option's `id`; submitted as text under the group's name. */
  value: Key;
  isDisabled?: boolean | undefined;
  /** Receives the native input. */
  inputRef?: Ref<HTMLInputElement> | undefined;
  /** Plain or rich visible label. */
  children?: ReactNode;
  /** Description below the label. */
  description?: ReactNode;
  /** Replaces the root div while preserving behavior and hooks. */
  render?: ElementRender<'div', ChoiceRenderState> | undefined;
}
const hooks = createHooks('choice', ['button', 'indicator', 'label', 'description'], {
  root: 'radio-group-item',
  indicator: 'radio-group-indicator',
});

/** One radio or checkbox according to its ChoiceGroup's selection mode. */
export function Choice({ ref, children, description, className, value, ...others }: ChoiceProps) {
  const settings = useContext(ChoiceContext);
  const text = String(value);
  const rest = { ...others, value: text };
  const { values } = settings;
  useLayoutEffect(() => {
    values?.set(text, value);
  }, [values, text, value]);
  const group = useContext(CheckboxGroupStateContext);
  const descriptionId = useId();
  // A `render` prop takes the ref as a callback, which nothing reads while rendering.
  const rootRef = useMergedRefs(ref);
  if (settings.selectionMode === 'single')
    return (
      <RadioField {...rest} ref={ref} {...hooks.root({ className, props: rest })}>
        <RadioButton {...hooks.slot('button')}>
          <span {...hooks.slot('indicator')} aria-hidden="true" />
          {isEmptyNode(children) ? null : <span {...hooks.slot('label')}>{children}</span>}
        </RadioButton>
        {isEmptyNode(description) ? null : (
          <Text slot="description" {...hooks.slot('description')}>
            {description}
          </Text>
        )}
      </RadioField>
    );
  // The caller's `data-*` attributes go on the root, as in single mode, not on the checkbox.
  const { render, ...withData } = rest;
  const [, props] = splitDataAttributes(withData);
  const state: ChoiceRenderState = {
    ...settings,
    isSelected: group?.value.includes(rest.value) ?? false,
    isDisabled: settings.isDisabled || Boolean(rest.isDisabled),
  };
  const describedBy = joinIds(
    rest['aria-describedby'],
    isEmptyNode(description) ? undefined : descriptionId,
  );
  return renderElement(
    'div',
    {
      ref: rootRef,
      ...hooks.root({
        className,
        props: rest,
        data: {
          selected: state.isSelected,
          disabled: state.isDisabled,
          readonly: state.isReadOnly,
          invalid: state.isInvalid,
          required: state.isRequired,
        },
      }),
      children: (
        <>
          <Checkbox
            {...props}
            {...hooks.slot('button')}
            size={settings.size}
            // The field blocks its form itself, as it does for every other control.
            validationBehavior="aria"
            aria-describedby={describedBy}
          >
            {isEmptyNode(children) ? null : <span {...hooks.slot('label')}>{children}</span>}
          </Checkbox>
          {isEmptyNode(description) ? null : (
            <span id={descriptionId} {...hooks.slot('description')}>
              {description}
            </span>
          )}
        </>
      ),
    },
    { render, state },
  );
}
