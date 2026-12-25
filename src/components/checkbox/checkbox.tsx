'use client';

import { CheckGlyph, MinusGlyph } from '../../core/glyphs.js';
import { createHooks } from '../../core/hooks.js';
import { Glyph } from '../../core/provider.js';
import { Checkbox as AriaCheckbox } from '../../primitives/index.js';
import { isEmptyNode } from '../../utils/is-empty-node.js';
import { useForwardedRef } from '../../utils/use-forwarded-ref.js';
import { useResetHeldValue } from '../../utils/use-reset-held-value.js';
import { useScopedDisabled, useScopedReadOnly } from '../field/field.js';
import type { ToggleInputProps } from './toggle-input-props.js';

export type { ToggleInputProps } from './toggle-input-props.js';

export interface CheckboxProps extends ToggleInputProps {
  /** Draws the mixed state, whatever the ticked state. */
  isIndeterminate?: boolean | undefined;
  /** `selection` binds the box to the selection of the list row, tree row or card it sits in. */
  slot?: 'selection' | undefined;
}

const hooks = createHooks('checkbox', ['box', 'glyph', 'label'], {
  root: 'checkbox',
  box: 'checkbox-indicator',
});

/**
 * A tick box on a native checkbox input, with an optional visible label. A native form reset
 * applies once every listener has seen it, and never when one cancelled it.
 */
export function Checkbox({ children, size = 'md', className, ...rest }: CheckboxProps) {
  const isDisabled = useScopedDisabled(rest.isDisabled);
  const isScopeReadOnly = useScopedReadOnly(rest.isReadOnly);
  // A selection checkbox picks a row, which is no value of the form or panel around the list.
  const isReadOnly = rest.slot === undefined ? isScopeReadOnly : rest.isReadOnly;
  const [inputRef, setInputRef] = useForwardedRef(rest.inputRef);
  const held = useResetHeldValue({
    value: rest.isSelected,
    defaultValue: rest.defaultSelected ?? false,
    onChange: rest.onChange,
    ref: inputRef,
  });
  // A selection checkbox takes its state from the row, card or tree row it sits in.
  const selection =
    rest.slot === undefined ? { isSelected: held.value, onChange: held.onChange } : {};
  return (
    <AriaCheckbox
      {...rest}
      {...selection}
      defaultSelected={undefined}
      inputRef={setInputRef}
      isDisabled={isDisabled}
      isReadOnly={isReadOnly}
      // The browser has no read-only checkbox: `required` would block the form for good.
      validationBehavior={isReadOnly ? 'aria' : rest.validationBehavior}
      {...hooks.root({ className, props: rest, data: { size } })}
    >
      {({ isSelected, isIndeterminate }) => (
        <>
          <span {...hooks.slot('box')} aria-hidden="true">
            {isIndeterminate || isSelected ? (
              <Glyph
                icon={isIndeterminate ? MinusGlyph : CheckGlyph}
                className={hooks.slotClass('glyph')}
              />
            ) : null}
          </span>
          {isEmptyNode(children) ? null : <span {...hooks.slot('label')}>{children}</span>}
        </>
      )}
    </AriaCheckbox>
  );
}

export { cycleCheckState } from './check-state.js';
