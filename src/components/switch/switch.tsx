'use client';

import type { ComponentPropsWithRef } from 'react';
import { createHooks } from '../../core/hooks.js';
import { FormContext, Switch as AriaSwitch, useSlottedContext } from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useResetHeldValue } from '../../utils/use-reset-held-value.js';
import type { ToggleInputProps } from '../checkbox/checkbox.js';
import { useScopedLock } from '../field/field.js';

export interface SwitchProps extends ToggleInputProps {
  /**
   * Draws neither state: the thumb sits in the middle, as for an unset value. Visual only: the input
   * still reports off, so the owner names or describes the third state itself.
   */
  isIndeterminate?: boolean | undefined;
}

const hooks = createHooks('switch', ['track', 'thumb', 'label'], {
  root: 'switch',
  thumb: 'switch-thumb',
});

/** React Aria's switch, unlike its checkbox, leaves `data-required` off the label it renders. */
function renderRequiredRoot(props: ComponentPropsWithRef<'label'>) {
  return <label {...props} data-required="true" />;
}

/**
 * An on-off switch on React Aria's `Switch`, with no field around it: a native input with role
 * `switch` inside a `<label>`, a track and thumb, and an optional visible label.
 */
export function Switch({
  children,
  size = 'md',
  isIndeterminate = false,
  validationBehavior,
  className,
  ...rest
}: SwitchProps) {
  const { isDisabled, isReadOnly } = useScopedLock(rest);
  // React Aria's switch reports through ARIA unless told otherwise; like the checkbox, it follows
  // the form around it and is otherwise a native constraint.
  const formBehavior = useSlottedContext(FormContext)?.validationBehavior;
  // The browser has no read-only checkbox: `required` would block the form for good.
  const behavior = isReadOnly ? 'aria' : (validationBehavior ?? formBehavior ?? 'native');
  const [inputRef, setInputRef] = useForwardedRef(rest.inputRef);
  const held = useResetHeldValue({
    value: rest.isSelected,
    defaultValue: rest.defaultSelected ?? false,
    onChange: rest.onChange,
    ref: inputRef,
  });
  return (
    <AriaSwitch
      // React Aria's switch reads `validationBehavior` though its props type leaves it out.
      {...{ ...rest, validationBehavior: behavior }}
      isSelected={held.value}
      defaultSelected={undefined}
      onChange={held.onChange}
      inputRef={setInputRef}
      isDisabled={isDisabled}
      isReadOnly={isReadOnly}
      {...hooks.root({
        className,
        props: rest,
        data: { size, indeterminate: isIndeterminate },
      })}
      render={rest.isRequired ? renderRequiredRoot : undefined}
    >
      <span {...hooks.slot('track')} aria-hidden="true">
        <span {...hooks.slot('thumb')} />
      </span>
      {isEmptyNode(children) ? null : <span {...hooks.slot('label')}>{children}</span>}
    </AriaSwitch>
  );
}
