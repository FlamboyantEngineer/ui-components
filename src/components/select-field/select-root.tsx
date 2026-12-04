'use client';

import { type CSSProperties, type ReactNode, type Ref, type RefAttributes, useRef } from 'react';
import type { Key } from '../../core/props.js';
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
  SelectStateContext,
  SelectValueContext,
  TextContext,
  useFocusRing,
  useSelect,
  useSelectState,
} from '../../primitives/index.js';
import type { toAriaControlProps } from '../field/field.js';

type Mode = 'single' | 'multiple';

type SelectRootValue = Key | Key[] | null;

/**
 * The props a select field gives its root, in the library's own types: the control's description
 * and states, the choice and the open state. React Aria's `Select` props accept every one of them.
 */
interface SelectRootProps extends ReturnType<typeof toAriaControlProps> {
  className?: string | undefined;
  style?: CSSProperties | undefined;
  selectionMode: Mode;
  value: SelectRootValue;
  onChange: (value: SelectRootValue) => void;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  allowsEmptyCollection?: boolean | undefined;
  autoFocus?: boolean | undefined;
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
export const SelectRoot: (props: SelectRootProps & RefAttributes<HTMLDivElement>) => ReactNode =
  createHideableComponent(function SelectRoot(props: SelectRootProps, ref: Ref<HTMLDivElement>) {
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
