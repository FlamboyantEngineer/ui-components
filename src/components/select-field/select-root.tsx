'use client';

import { type CSSProperties, type ReactNode, type Ref, useRef } from 'react';
import {
  ButtonContext,
  CollectionBuilder,
  createHideableComponent,
  FieldErrorContext,
  LabelContext,
  ListBoxContext,
  ListStateContext,
  OverlayTriggerStateContext,
  PopoverContext,
  Provider,
  SelectContext,
  type SelectProps as AriaSelectProps,
  SelectStateContext,
  SelectValueContext,
  TextContext,
  useFocusRing,
  useSelect,
  useSelectState,
} from '../../primitives/index.js';

type Mode = 'single' | 'multiple';

/** The props a select field gives its root, React Aria's `Select` props with plain children. */
interface SelectRootProps extends Omit<
  AriaSelectProps<object, Mode>,
  'children' | 'className' | 'style'
> {
  className?: string | undefined;
  style?: CSSProperties | undefined;
  /** The trigger and the list; the list's items build the collection. */
  children: ReactNode;
}

/** The contexts React Aria's own `Select` clears inside its popover. */
const clearedInPopover = [LabelContext, ButtonContext, TextContext];

/**
 * React Aria's `Select` without its hidden native `<select>`: the field submits its own form value
 * (`FieldFormValue`) and validates through the field, so the hidden copy of every option only cost
 * a DOM node per option and a form reset of its own.
 */
export const SelectRoot = createHideableComponent(function SelectRoot(
  props: SelectRootProps,
  ref: Ref<HTMLDivElement>,
) {
  return (
    <CollectionBuilder content={props.children}>
      {(collection) => <SelectRootInner props={props} collection={collection} rootRef={ref} />}
    </CollectionBuilder>
  );
});

type SelectCollection = Parameters<Parameters<typeof CollectionBuilder>[0]['children']>[0];

function SelectRootInner({
  props,
  collection,
  rootRef,
}: {
  props: SelectRootProps;
  collection: SelectCollection;
  rootRef: Ref<HTMLDivElement>;
}) {
  const { className, style, children, ...rest } = props;
  const state = useSelectState<object, Mode>({ ...rest, collection, children: undefined });
  const { isFocusVisible, focusProps } = useFocusRing({ within: true });
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const {
    labelProps,
    triggerProps,
    valueProps,
    menuProps,
    descriptionProps,
    errorMessageProps,
    ...aria
  } = useSelect<object, Mode>(rest, state, buttonRef);
  const { hiddenSelectProps: _hidden, ...validation } = aria;
  const isOpen = state.isOpen;
  return (
    <Provider
      values={[
        [SelectContext, props],
        [SelectStateContext, state],
        [SelectValueContext, valueProps],
        [LabelContext, { ...labelProps, elementType: 'span' }],
        [
          ButtonContext,
          { ...triggerProps, ref: buttonRef, isPressed: isOpen, autoFocus: rest.autoFocus },
        ],
        [OverlayTriggerStateContext, state],
        [
          PopoverContext,
          {
            trigger: 'Select',
            triggerRef: buttonRef,
            scrollRef,
            placement: 'bottom start',
            'aria-labelledby': menuProps['aria-labelledby'],
            clearContexts: clearedInPopover,
          },
        ],
        [ListBoxContext, { ...menuProps, ref: scrollRef }],
        [ListStateContext, state],
        [
          TextContext,
          { slots: { description: descriptionProps, errorMessage: errorMessageProps } },
        ],
        [FieldErrorContext, validation],
      ]}
    >
      <div
        ref={rootRef}
        {...focusProps}
        id={undefined}
        className={className}
        style={style}
        data-focused={state.isFocused || undefined}
        data-focus-visible={isFocusVisible || undefined}
        data-open={isOpen || undefined}
        data-disabled={rest.isDisabled || undefined}
        data-invalid={validation.isInvalid || undefined}
        data-required={rest.isRequired || undefined}
      >
        {children}
      </div>
    </Provider>
  );
}
