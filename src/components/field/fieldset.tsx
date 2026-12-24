'use client';

import { type PointerEvent, type ReactNode, useMemo } from 'react';
import { createHooks } from '../../core/hooks.js';
import type { BaseProps, NativeProps } from '../../core/props.js';
import { isElement } from '../../utils/is-element.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { FieldScopeContext, useFieldScope } from './field-scope.js';

export interface FieldsetProps extends Omit<NativeProps<'fieldset'>, 'disabled'>, BaseProps {
  /** The group's caption, drawn in a `<legend>`, which names the group. */
  legend?: ReactNode;
  /** Disables every field and native control inside, as an enclosing disabled fieldset does. */
  isDisabled?: boolean | undefined;
  children?: ReactNode;
}

const hooks = createHooks('fieldset', ['legend'], { root: 'field-set', legend: 'field-legend' });

/**
 * Whether a press lands on a button its fieldset disables. Chromium still sends `pointerdown` to
 * one, and React Aria, which knows only the button's own `isDisabled`, would open its menu.
 */
function isPressOnDisabledButton(target: EventTarget): boolean {
  return isElement(target) && target.closest('button')?.matches(':disabled') === true;
}

/**
 * Groups fields under a legend on a native `<fieldset>`. Disabling it disables every field inside:
 * their state refuses changes as well as their native controls.
 */
export function Fieldset({
  legend,
  isDisabled = false,
  className,
  children,
  onPointerDownCapture,
  ...rest
}: FieldsetProps) {
  const parent = useFieldScope();
  const isGroupDisabled = Boolean(parent.isDisabled || isDisabled);
  const scope = useMemo(
    () => ({ ...parent, isDisabled: isGroupDisabled }),
    [parent, isGroupDisabled],
  );
  return (
    <fieldset
      {...rest}
      {...hooks.root({ className, props: rest, data: { disabled: isGroupDisabled } })}
      disabled={isDisabled || undefined}
      onPointerDownCapture={(event: PointerEvent<HTMLFieldSetElement>) => {
        onPointerDownCapture?.(event);
        if (isPressOnDisabledButton(event.target)) event.stopPropagation();
      }}
    >
      {isEmptyNode(legend) ? null : <legend {...hooks.slot('legend')}>{legend}</legend>}
      <FieldScopeContext value={scope}>{children}</FieldScopeContext>
    </fieldset>
  );
}
